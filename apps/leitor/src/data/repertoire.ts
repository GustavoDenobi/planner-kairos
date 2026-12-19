import type { ScoreAnnotation } from '@kairos/reader/format';
import type { ScoreAnnotationUpdate } from '@kairos/reader/annotations';
import type { FileStorage } from './file-storage';
import type { SqlDatabase } from './sql-database';

export type PieceListItem = {
  id: string;
  title: string;
  composer: string | null;
  fileId: string;
};

export type Score = {
  fileId: string;
  pieceId: string;
  title: string;
  composer: string | null;
  mimeType: string;
  storagePath: string;
};

export type AnnotationInput = Pick<ScoreAnnotation, 'pageNumber' | 'type' | 'geometry' | 'color'>;

export type ImportResult =
  | { ok: true; pieceId: string; fileId: string }
  | { ok: false; fileName: string; reason: 'not-pdf' | 'storage' };

type AnnotationRow = {
  id: string;
  page_number: number;
  type: string;
  geometry: string;
  color: string;
  updated_at: string;
};

const PDF_MIME = 'application/pdf';
/** O cabeçalho pode vir depois de alguns bytes de lixo; os leitores de PDF toleram isso. */
const PDF_HEADER_SEARCH_BYTES = 1024;

export function titleFromFileName(fileName: string): string {
  const title = fileName
    .replace(/\.pdf$/i, '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return title || 'Sem título';
}

async function isPdf(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  return String.fromCharCode(...head).includes('%PDF-');
}

function toAnnotation(row: AnnotationRow): ScoreAnnotation {
  return {
    id: row.id,
    pageNumber: row.page_number,
    layer: 'personal',
    type: row.type as ScoreAnnotation['type'],
    geometry: JSON.parse(row.geometry) as ScoreAnnotation['geometry'],
    color: row.color,
    updatedAt: row.updated_at,
  };
}

export function createRepertoire(db: SqlDatabase, files: FileStorage) {
  const now = () => new Date().toISOString();

  return {
    async listPieces(): Promise<PieceListItem[]> {
      const rows = await db.query<PieceListItem>(
        `SELECT p.id, p.title, p.composer, f.id AS fileId
           FROM pieces p
           JOIN piece_files f ON f.piece_id = p.id AND f.deleted_at IS NULL
          WHERE p.deleted_at IS NULL`,
      );
      // O SQLite não ordena acentos como em português.
      return rows.sort((a, b) =>
        a.title.localeCompare(b.title, 'pt-BR', { numeric: true, sensitivity: 'base' }),
      );
    },

    /** Copia o PDF para dentro do app e cria a obra. */
    async importPdf(file: File): Promise<ImportResult> {
      const fileId = crypto.randomUUID();
      const pieceId = crypto.randomUUID();
      const path = `partituras/${fileId}.pdf`;
      try {
        if (!(await isPdf(file))) {
          return { ok: false, fileName: file.name, reason: 'not-pdf' };
        }
        // Primeiro o arquivo: se algo falhar no meio, não sobra obra sem partitura.
        await files.write(path, file);
        const at = now();
        const title = titleFromFileName(file.name);
        await db.run([
          {
            sql: 'INSERT INTO pieces (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
            params: [pieceId, title, at, at],
          },
          {
            sql: `INSERT INTO piece_files
              (id, piece_id, title, mime_type, byte_size, storage_path, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [fileId, pieceId, title, PDF_MIME, file.size, path, at, at],
          },
        ]);
        return { ok: true, pieceId, fileId };
      } catch (error) {
        console.error('Falha ao importar o PDF', error);
        await files.remove(path).catch(() => {});
        return { ok: false, fileName: file.name, reason: 'storage' };
      }
    },

    async removePiece(pieceId: string): Promise<void> {
      const rows = await db.query<{ storage_path: string }>(
        'SELECT storage_path FROM piece_files WHERE piece_id = ? AND deleted_at IS NULL',
        [pieceId],
      );
      const at = now();
      await db.run([
        {
          sql: `UPDATE annotations SET deleted_at = ?, updated_at = ?
            WHERE deleted_at IS NULL
              AND piece_file_id IN (SELECT id FROM piece_files WHERE piece_id = ?)`,
          params: [at, at, pieceId],
        },
        {
          sql: 'UPDATE piece_files SET deleted_at = ?, updated_at = ? WHERE piece_id = ?',
          params: [at, at, pieceId],
        },
        {
          sql: 'UPDATE pieces SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, pieceId],
        },
      ]);
      for (const row of rows) {
        await files.remove(row.storage_path);
      }
    },

    async getScore(fileId: string): Promise<Score | null> {
      const [row] = await db.query<Score>(
        `SELECT f.id AS fileId, p.id AS pieceId, p.title, p.composer,
                f.mime_type AS mimeType, f.storage_path AS storagePath
           FROM piece_files f
           JOIN pieces p ON p.id = f.piece_id
          WHERE f.id = ? AND f.deleted_at IS NULL`,
        [fileId],
      );
      return row ?? null;
    },

    readScore(score: Score): Promise<Blob> {
      return files.read(score.storagePath, score.mimeType);
    },

    async listAnnotations(fileId: string): Promise<ScoreAnnotation[]> {
      const rows = await db.query<AnnotationRow>(
        `SELECT * FROM annotations
          WHERE piece_file_id = ? AND deleted_at IS NULL
          ORDER BY created_at, rowid`,
        [fileId],
      );
      return rows.map(toAnnotation);
    },

    async createAnnotations(
      fileId: string,
      inputs: AnnotationInput[],
    ): Promise<ScoreAnnotation[]> {
      const at = now();
      const created = inputs.map(
        ({ pageNumber, type, geometry, color }): ScoreAnnotation => ({
          id: crypto.randomUUID(),
          pageNumber,
          layer: 'personal',
          type,
          geometry,
          color,
          updatedAt: at,
        }),
      );
      await db.run(
        created.map((item) => ({
          sql: `INSERT INTO annotations
            (id, piece_file_id, page_number, type, geometry, color, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [
            item.id,
            fileId,
            item.pageNumber,
            item.type,
            JSON.stringify(item.geometry),
            item.color,
            at,
            at,
          ],
        })),
      );
      return created;
    },

    async updateAnnotation(
      id: string,
      update: ScoreAnnotationUpdate,
    ): Promise<ScoreAnnotation | null> {
      await db.run([
        {
          sql: `UPDATE annotations
              SET geometry = COALESCE(?, geometry), color = COALESCE(?, color), updated_at = ?
            WHERE id = ? AND deleted_at IS NULL`,
          params: [
            update.geometry ? JSON.stringify(update.geometry) : null,
            update.color ?? null,
            now(),
            id,
          ],
        },
      ]);
      const [row] = await db.query<AnnotationRow>(
        'SELECT * FROM annotations WHERE id = ? AND deleted_at IS NULL',
        [id],
      );
      return row ? toAnnotation(row) : null;
    },

    async removeAnnotation(id: string): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: 'UPDATE annotations SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, id],
        },
      ]);
    },
  };
}

export type Repertoire = ReturnType<typeof createRepertoire>;
