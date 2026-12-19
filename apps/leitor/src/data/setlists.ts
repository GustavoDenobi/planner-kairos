import type { SqlDatabase } from './sql-database';

export type SetlistListItem = { id: string; name: string; itemCount: number };

export type SetlistItem = {
  id: string;
  fileId: string;
  fileTitle: string;
  pieceId: string;
  pieceTitle: string;
  categoryId: string | null;
  notes: string | null;
  /** Entrada do sumário que o item acompanha, se ela ainda existir. */
  tocEntryId: string | null;
  segment: string | null;
  /** Sem início, é a partitura inteira. */
  startPage: number | null;
  endPage: number | null;
};

export type Setlist = { id: string; name: string; items: SetlistItem[] };

/** O que o usuário escolhe em cada item. */
export type SetlistItemInput = {
  tocEntryId: string | null;
  label: string | null;
  startPage: number | null;
  endPage: number | null;
  notes: string | null;
};

export const WHOLE_SCORE: SetlistItemInput = {
  tocEntryId: null,
  label: null,
  startPage: null,
  endPage: null,
  notes: null,
};

/**
 * Sem página final no sumário, a entrada vai até onde começa a próxima: a
 * página anterior ou, se a próxima tem posição marcada, a mesma página dela.
 * Várias entradas podem dividir a página (ex.: um hinário).
 */
const TOC_END_PAGE = `COALESCE(t.end_page_number, MAX(t.target_page_number, (
  SELECT MIN(n.target_page_number - (n.target_y IS NULL)) FROM toc_entries n
   WHERE n.piece_file_id = t.piece_file_id AND n.deleted_at IS NULL
     AND (n.target_page_number, COALESCE(n.target_y, 0), n.sort_order)
       > (t.target_page_number, COALESCE(t.target_y, 0), t.sort_order))))`;

const cleanName = (name: string) => name.trim() || 'Sem nome';

export function createSetlists(db: SqlDatabase) {
  const now = () => new Date().toISOString();

  return {
    async list(): Promise<SetlistListItem[]> {
      return db.query<SetlistListItem>(
        `SELECT s.id, s.name,
                (SELECT COUNT(*) FROM setlist_items i
                  WHERE i.setlist_id = s.id AND i.deleted_at IS NULL) AS itemCount
           FROM setlists s WHERE s.deleted_at IS NULL
          ORDER BY s.created_at DESC, s.rowid DESC`,
      );
    },

    async get(id: string): Promise<Setlist | null> {
      const [setlist] = await db.query<{ id: string; name: string }>(
        'SELECT id, name FROM setlists WHERE id = ? AND deleted_at IS NULL',
        [id],
      );
      if (!setlist) {
        return null;
      }
      // Se a entrada do sumário foi apagada, vale o que ela era ao ser escolhida.
      const items = await db.query<SetlistItem>(
        `SELECT i.id, i.notes, f.id AS fileId, f.title AS fileTitle, p.id AS pieceId,
                p.title AS pieceTitle, p.category_id AS categoryId, t.id AS tocEntryId,
                COALESCE(t.label, i.label) AS segment,
                COALESCE(t.target_page_number, i.start_page) AS startPage,
                CASE WHEN t.id IS NULL THEN i.end_page ELSE ${TOC_END_PAGE} END AS endPage
           FROM setlist_items i
           JOIN piece_files f ON f.id = i.piece_file_id
           JOIN pieces p ON p.id = f.piece_id
           LEFT JOIN toc_entries t ON t.id = i.toc_entry_id AND t.deleted_at IS NULL
          WHERE i.setlist_id = ? AND i.deleted_at IS NULL
          ORDER BY i.sort_order, i.rowid`,
        [id],
      );
      return { ...setlist, items };
    },

    async create(name: string): Promise<string> {
      const id = crypto.randomUUID();
      const at = now();
      await db.run([
        {
          sql: 'INSERT INTO setlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
          params: [id, cleanName(name), at, at],
        },
      ]);
      return id;
    },

    async rename(id: string, name: string): Promise<void> {
      await db.run([
        {
          sql: 'UPDATE setlists SET name = ?, updated_at = ? WHERE id = ?',
          params: [cleanName(name), now(), id],
        },
      ]);
    },

    /** As obras continuam no repertório. */
    async remove(id: string): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: `UPDATE setlist_items SET deleted_at = ?, updated_at = ?
            WHERE setlist_id = ? AND deleted_at IS NULL`,
          params: [at, at, id],
        },
        {
          sql: 'UPDATE setlists SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, id],
        },
      ]);
    },

    async addItem(setlistId: string, fileId: string, input: SetlistItemInput): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: `INSERT INTO setlist_items
            (id, setlist_id, piece_file_id, toc_entry_id, label, start_page, end_page, notes,
             created_at, updated_at, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
              (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM setlist_items WHERE setlist_id = ?))`,
          params: [
            crypto.randomUUID(),
            setlistId,
            fileId,
            input.tocEntryId,
            input.label,
            input.startPage,
            input.endPage,
            input.notes?.trim() || null,
            at,
            at,
            setlistId,
          ],
        },
      ]);
    },

    async updateItem(id: string, input: SetlistItemInput): Promise<void> {
      await db.run([
        {
          sql: `UPDATE setlist_items
              SET toc_entry_id = ?, label = ?, start_page = ?, end_page = ?, notes = ?, updated_at = ?
            WHERE id = ?`,
          params: [
            input.tocEntryId,
            input.label,
            input.startPage,
            input.endPage,
            input.notes?.trim() || null,
            now(),
            id,
          ],
        },
      ]);
    },

    async removeItem(id: string): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: 'UPDATE setlist_items SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, id],
        },
      ]);
    },

    async reorderItems(ids: string[]): Promise<void> {
      const at = now();
      await db.run(
        ids.map((id, index) => ({
          sql: 'UPDATE setlist_items SET sort_order = ?, updated_at = ? WHERE id = ?',
          params: [index, at, id],
        })),
      );
    },
  };
}

export type Setlists = ReturnType<typeof createSetlists>;
