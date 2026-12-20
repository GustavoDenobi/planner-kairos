import { studyRecordingFileExtension } from '@kairos/tools/study-recording-format';
import {
  STUDY_RECORDING_TITLE_MAX_LENGTH,
  type StudyRecordingInput,
  type StudyRecordingPageMark,
  type StudyRecordingRecord,
  type StudyRecordingStore,
} from '@kairos/tools/recording-types';
import type { FileStorage } from './file-storage';
import type { SqlDatabase } from './sql-database';

/**
 * As ferramentas separam gravações por acervo e usuário. Aqui só existe o dono
 * do aparelho, então os dois são fixos.
 */
export const LOCAL_LIBRARY_ID = 'local';
export const LOCAL_USER_ID = 'local';

type RecordingRow = {
  id: string;
  title: string;
  duration_ms: number;
  mime_type: string;
  byte_size: number;
  storage_path: string;
  piece_id: string | null;
  piece_file_id: string | null;
  start_page: number | null;
  page_marks: string;
  recovered: number;
  created_at: string;
};

type DraftRow = Omit<RecordingRow, 'byte_size' | 'storage_path' | 'recovered' | 'created_at'> & {
  started_at: string;
};

export function createRecordingStore(db: SqlDatabase, files: FileStorage): StudyRecordingStore {
  /** Rascunhos de antes desta abertura do app são de sessões interrompidas. */
  const openedAt = new Date().toISOString();
  let recovery: Promise<StudyRecordingRecord[]> | null = null;

  async function add(input: StudyRecordingInput): Promise<StudyRecordingRecord> {
    const pageMarks = input.pageMarks ?? [];
    const record = {
      id: crypto.randomUUID(),
      organizationId: LOCAL_LIBRARY_ID,
      userId: LOCAL_USER_ID,
      title: input.title,
      createdAt: input.createdAt ?? new Date().toISOString(),
      durationMs: Math.round(input.durationMs),
      mimeType: input.mimeType,
      byteSize: input.blob.size,
      blob: input.blob,
      pieceId: input.pieceId ?? null,
      pieceFileId: input.pieceFileId ?? null,
      startPage: input.startPage ?? null,
      pageMarks,
      ...(input.recovered ? { recovered: true } : {}),
    };
    const path = `gravacoes/${record.id}.${studyRecordingFileExtension(record.mimeType)}`;
    try {
      await files.write(path, record.blob);
      await db.run([
        {
          sql: `INSERT INTO recordings
            (id, title, duration_ms, mime_type, byte_size, storage_path, piece_id, piece_file_id,
             start_page, page_marks, recovered, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [
            record.id,
            record.title,
            record.durationMs,
            record.mimeType,
            record.byteSize,
            path,
            record.pieceId,
            record.pieceFileId,
            record.startPage,
            JSON.stringify(pageMarks),
            input.recovered ? 1 : 0,
            record.createdAt,
            new Date().toISOString(),
          ],
        },
      ]);
    } catch (error) {
      await files.remove(path).catch(() => {});
      throw error;
    }
    return record;
  }

  async function removeDraft(draftId: string): Promise<void> {
    const chunks = await db.query<{ storage_path: string }>(
      'SELECT storage_path FROM recording_draft_chunks WHERE draft_id = ?',
      [draftId],
    );
    await db.run([
      { sql: 'DELETE FROM recording_draft_chunks WHERE draft_id = ?', params: [draftId] },
      { sql: 'DELETE FROM recording_drafts WHERE id = ?', params: [draftId] },
    ]);
    for (const chunk of chunks) {
      await files.remove(chunk.storage_path);
    }
  }

  async function recoverDrafts(): Promise<StudyRecordingRecord[]> {
    const drafts = await db.query<DraftRow>(
      'SELECT * FROM recording_drafts WHERE started_at < ?',
      [openedAt],
    );
    const recovered: StudyRecordingRecord[] = [];
    for (const draft of drafts) {
      const chunks = await db.query<{ storage_path: string }>(
        'SELECT storage_path FROM recording_draft_chunks WHERE draft_id = ? ORDER BY seq',
        [draft.id],
      );
      const parts: Blob[] = [];
      for (const chunk of chunks) {
        parts.push(await files.read(chunk.storage_path, draft.mime_type));
      }
      const blob = new Blob(parts, { type: draft.mime_type });
      if (blob.size > 0) {
        recovered.push(
          await add({
            organizationId: LOCAL_LIBRARY_ID,
            userId: LOCAL_USER_ID,
            title: `${draft.title} (recuperada)`,
            durationMs: draft.duration_ms,
            mimeType: draft.mime_type,
            blob,
            pieceId: draft.piece_id,
            pieceFileId: draft.piece_file_id,
            startPage: draft.start_page,
            pageMarks: JSON.parse(draft.page_marks) as StudyRecordingPageMark[],
            recovered: true,
            createdAt: draft.started_at,
          }),
        );
      }
      await removeDraft(draft.id);
    }
    return recovered;
  }

  return {
    async list() {
      // A gravação sobrevive à obra e à partitura; o que foi excluído sai como nulo.
      const rows = await db.query<RecordingRow>(
        `SELECT r.*,
                (SELECT p.id FROM pieces p
                  WHERE p.id = r.piece_id AND p.deleted_at IS NULL) AS piece_id,
                (SELECT f.id FROM piece_files f
                  WHERE f.id = r.piece_file_id AND f.deleted_at IS NULL) AS piece_file_id
           FROM recordings r
          WHERE r.deleted_at IS NULL
          ORDER BY r.created_at DESC`,
      );
      return rows.map((row): StudyRecordingRecord => ({
        id: row.id,
        organizationId: LOCAL_LIBRARY_ID,
        userId: LOCAL_USER_ID,
        title: row.title,
        createdAt: row.created_at,
        durationMs: row.duration_ms,
        mimeType: row.mime_type,
        byteSize: row.byte_size,
        pieceId: row.piece_id,
        pieceFileId: row.piece_file_id,
        startPage: row.start_page,
        pageMarks: JSON.parse(row.page_marks) as StudyRecordingPageMark[],
        ...(row.recovered ? { recovered: true } : {}),
      }));
    },
    async readAudio(id) {
      const [row] = await db.query<Pick<RecordingRow, 'storage_path' | 'mime_type'>>(
        'SELECT storage_path, mime_type FROM recordings WHERE id = ? AND deleted_at IS NULL',
        [id],
      );
      if (!row) {
        throw new Error('Gravação não encontrada');
      }
      return files.read(row.storage_path, row.mime_type);
    },
    add,
    async rename(id, title) {
      const trimmed = title.trim().slice(0, STUDY_RECORDING_TITLE_MAX_LENGTH);
      if (!trimmed) {
        return null;
      }
      await db.run([
        {
          sql: 'UPDATE recordings SET title = ?, updated_at = ? WHERE id = ?',
          params: [trimmed, new Date().toISOString(), id],
        },
      ]);
      return trimmed;
    },
    async remove(id) {
      const [row] = await db.query<{ storage_path: string }>(
        'SELECT storage_path FROM recordings WHERE id = ?',
        [id],
      );
      const at = new Date().toISOString();
      await db.run([
        {
          sql: 'UPDATE recordings SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, id],
        },
      ]);
      if (row) {
        await files.remove(row.storage_path);
      }
    },
    async createDraft(draft) {
      await db.run([
        {
          sql: `INSERT INTO recording_drafts
            (id, title, duration_ms, mime_type, piece_id, piece_file_id, start_page, page_marks,
             started_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [
            draft.id,
            draft.title,
            Math.round(draft.durationMs),
            draft.mimeType,
            draft.pieceId,
            draft.pieceFileId,
            draft.startPage,
            JSON.stringify(draft.pageMarks),
            draft.startedAt,
            draft.updatedAt,
          ],
        },
      ]);
    },
    async appendDraftChunk({ draftId, seq, blob, durationMs, pageMarks }) {
      const path = `rascunhos/${draftId}/${seq}`;
      if (blob.size > 0) {
        await files.write(path, blob);
        await db.run([
          {
            sql: `INSERT OR REPLACE INTO recording_draft_chunks (draft_id, seq, storage_path)
              VALUES (?, ?, ?)`,
            params: [draftId, seq, path],
          },
        ]);
      }
      await db.run([
        {
          sql: 'UPDATE recording_drafts SET duration_ms = ?, page_marks = ?, updated_at = ? WHERE id = ?',
          params: [
            Math.round(durationMs),
            JSON.stringify(pageMarks),
            new Date().toISOString(),
            draftId,
          ],
        },
      ]);
    },
    removeDraft,
    // Uma vez por abertura: chamadas repetidas não podem duplicar a gravação.
    recoverStaleDrafts: () => (recovery ??= recoverDrafts()),
    // Banco e arquivos do app não são apagados pelo sistema.
    requestPersistence: async () => true,
  };
}
