import type { ScoreAnnotation } from '@kairos/reader/format';
import type { ScoreAnnotationUpdate } from '@kairos/reader/annotations';
import type { FileStorage } from './file-storage';
import type { SqlDatabase, SqlStatement } from './sql-database';

export type PieceInfo = {
  title: string;
  composer: string | null;
  categoryId: string | null;
};

export type PieceListItem = PieceInfo & {
  id: string;
  createdAt: string;
  /** Primeira partitura da obra, para abrir direto no leitor. */
  scoreFileId: string | null;
};

export type PieceFile = {
  id: string;
  title: string;
  mimeType: string;
  byteSize: number;
  storagePath: string;
};

export type Piece = PieceInfo & { id: string; files: PieceFile[] };

export type Score = {
  fileId: string;
  fileTitle: string;
  /** Partituras da obra, para só mostrar o nome do arquivo quando há mais de uma. */
  scoreCount: number;
  pieceId: string;
  title: string;
  composer: string | null;
  mimeType: string;
  storagePath: string;
};

export type AnnotationInput = Pick<ScoreAnnotation, 'pageNumber' | 'type' | 'geometry' | 'color'>;

export type ImportTarget = { pieceId: string } | { newPiece: PieceInfo };

export type ImportResult =
  | { ok: true; pieceId: string; fileId: string }
  | { ok: false; fileName: string; reason: 'unsupported' | 'storage' };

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

const AUDIO_MIME_BY_EXTENSION: Record<string, string> = {
  aac: 'audio/aac',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
};

export const isScoreFile = (file: Pick<PieceFile, 'mimeType'>) => file.mimeType === PDF_MIME;

export function titleFromFileName(fileName: string): string {
  const title = fileName
    .replace(/\.(pdf|aac|flac|m4a|mp3|oga|ogg|opus|wav)$/i, '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return title || 'Sem título';
}

async function isPdf(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  return String.fromCharCode(...head).includes('%PDF-');
}

/** O PDF é reconhecido pelo conteúdo; o áudio, pela extensão ou pelo tipo informado. */
async function detectFormat(
  file: File,
): Promise<{ mimeType: string; folder: string; extension: string } | null> {
  if (await isPdf(file)) {
    return { mimeType: PDF_MIME, folder: 'partituras', extension: 'pdf' };
  }
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? '';
  const byExtension = AUDIO_MIME_BY_EXTENSION[extension];
  if (byExtension) {
    return { mimeType: byExtension, folder: 'audios', extension };
  }
  return file.type.startsWith('audio/')
    ? { mimeType: file.type, folder: 'audios', extension: 'audio' }
    : null;
}

function cleanInfo(info: PieceInfo): PieceInfo {
  return {
    title: info.title.trim() || 'Sem título',
    composer: info.composer?.trim() || null,
    categoryId: info.categoryId,
  };
}

/** O que pertence a um arquivo e sai junto com ele. */
const FILE_CONTENT_TABLES = [
  'annotations',
  'toc_entries',
  'navigation_shortcuts',
  'measure_layouts',
  'setlist_items',
];

const PIECE_FILE_COLUMNS =
  'id, title, mime_type AS mimeType, byte_size AS byteSize, storage_path AS storagePath';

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
      return db.query<PieceListItem>(
        `SELECT p.id, p.title, p.composer, p.category_id AS categoryId, p.created_at AS createdAt,
                (SELECT f.id FROM piece_files f
                  WHERE f.piece_id = p.id AND f.deleted_at IS NULL AND f.mime_type = ?
                  ORDER BY f.sort_order, f.rowid LIMIT 1) AS scoreFileId
           FROM pieces p
          WHERE p.deleted_at IS NULL`,
        [PDF_MIME],
      );
    },

    async getPiece(pieceId: string): Promise<Piece | null> {
      const [piece] = await db.query<Omit<Piece, 'files'>>(
        `SELECT id, title, composer, category_id AS categoryId
           FROM pieces WHERE id = ? AND deleted_at IS NULL`,
        [pieceId],
      );
      if (!piece) {
        return null;
      }
      const pieceFiles = await db.query<PieceFile>(
        `SELECT ${PIECE_FILE_COLUMNS} FROM piece_files
          WHERE piece_id = ? AND deleted_at IS NULL ORDER BY sort_order, rowid`,
        [pieceId],
      );
      return { ...piece, files: pieceFiles };
    },

    async updatePiece(pieceId: string, input: PieceInfo): Promise<void> {
      const info = cleanInfo(input);
      await db.run([
        {
          sql: 'UPDATE pieces SET title = ?, composer = ?, category_id = ?, updated_at = ? WHERE id = ?',
          params: [info.title, info.composer, info.categoryId, now(), pieceId],
        },
      ]);
    },

    /** Copia o arquivo (PDF ou áudio) para dentro do app, em uma obra nova ou existente. */
    async importFile(file: File, target: ImportTarget): Promise<ImportResult> {
      const fileId = crypto.randomUUID();
      let path: string | null = null;
      try {
        const format = await detectFormat(file);
        if (!format) {
          return { ok: false, fileName: file.name, reason: 'unsupported' };
        }
        path = `${format.folder}/${fileId}.${format.extension}`;
        // Primeiro o arquivo: se algo falhar no meio, não sobra obra sem partitura.
        await files.write(path, file);
        const at = now();
        const statements: SqlStatement[] = [];
        let pieceId: string;
        if ('newPiece' in target) {
          pieceId = crypto.randomUUID();
          const info = cleanInfo(target.newPiece);
          statements.push({
            sql: `INSERT INTO pieces (id, title, composer, category_id, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
            params: [pieceId, info.title, info.composer, info.categoryId, at, at],
          });
        } else {
          pieceId = target.pieceId;
        }
        statements.push({
          sql: `INSERT INTO piece_files
            (id, piece_id, title, mime_type, byte_size, storage_path, created_at, updated_at, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?,
              (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM piece_files WHERE piece_id = ?))`,
          params: [
            fileId,
            pieceId,
            titleFromFileName(file.name),
            format.mimeType,
            file.size,
            path,
            at,
            at,
            pieceId,
          ],
        });
        await db.run(statements);
        return { ok: true, pieceId, fileId };
      } catch (error) {
        console.error('Falha ao importar o arquivo', error);
        if (path) {
          await files.remove(path).catch(() => {});
        }
        return { ok: false, fileName: file.name, reason: 'storage' };
      }
    },

    async renameFile(fileId: string, title: string): Promise<void> {
      await db.run([
        {
          sql: 'UPDATE piece_files SET title = ?, updated_at = ? WHERE id = ?',
          params: [title.trim() || 'Sem título', now(), fileId],
        },
      ]);
    },

    async reorderFiles(fileIds: string[]): Promise<void> {
      const at = now();
      await db.run(
        fileIds.map((id, index) => ({
          sql: 'UPDATE piece_files SET sort_order = ?, updated_at = ? WHERE id = ?',
          params: [index + 1, at, id],
        })),
      );
    },

    async removeFile(file: Pick<PieceFile, 'id' | 'storagePath'>): Promise<void> {
      const at = now();
      await db.run([
        ...FILE_CONTENT_TABLES.map((table) => ({
          sql: `UPDATE ${table} SET deleted_at = ?, updated_at = ?
            WHERE piece_file_id = ? AND deleted_at IS NULL`,
          params: [at, at, file.id],
        })),
        {
          sql: 'UPDATE piece_files SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, file.id],
        },
      ]);
      await files.remove(file.storagePath);
    },

    async removePiece(pieceId: string): Promise<void> {
      const rows = await db.query<{ storage_path: string }>(
        'SELECT storage_path FROM piece_files WHERE piece_id = ? AND deleted_at IS NULL',
        [pieceId],
      );
      const at = now();
      await db.run([
        ...FILE_CONTENT_TABLES.map((table) => ({
          sql: `UPDATE ${table} SET deleted_at = ?, updated_at = ?
            WHERE deleted_at IS NULL
              AND piece_file_id IN (SELECT id FROM piece_files WHERE piece_id = ?)`,
          params: [at, at, pieceId],
        })),
        {
          sql: `UPDATE piece_files SET deleted_at = ?, updated_at = ?
            WHERE piece_id = ? AND deleted_at IS NULL`,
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
        `SELECT f.id AS fileId, f.title AS fileTitle, p.id AS pieceId, p.title, p.composer,
                (SELECT COUNT(*) FROM piece_files o
                  WHERE o.piece_id = p.id AND o.deleted_at IS NULL
                    AND o.mime_type = f.mime_type) AS scoreCount,
                f.mime_type AS mimeType, f.storage_path AS storagePath
           FROM piece_files f
           JOIN pieces p ON p.id = f.piece_id
          WHERE f.id = ? AND f.deleted_at IS NULL`,
        [fileId],
      );
      return row ?? null;
    },

    readFile(file: Pick<PieceFile, 'storagePath' | 'mimeType'>): Promise<Blob> {
      return files.read(file.storagePath, file.mimeType);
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
