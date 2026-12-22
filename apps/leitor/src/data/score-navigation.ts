import {
  type ScoreTocEntry,
  type ScoreTocEntryInput,
} from '@kairos/reader/format';
import type { SqlDatabase, SqlValue } from './sql-database';

type Item = { id: string; sortOrder: number };

/** Itens ordenados de uma partitura; `columns` liga cada campo à coluna dele. */
function createItems<T extends Item, Input extends object>(
  db: SqlDatabase,
  table: string,
  columns: Record<Exclude<keyof T, keyof Item> & string, string>,
) {
  const now = () => new Date().toISOString();
  const fields = Object.entries<string>(columns);
  const selection = [
    'id',
    'sort_order AS sortOrder',
    ...fields.map(([field, column]) => `${column} AS ${field}`),
  ].join(', ');
  const valueOf = (input: Input, field: string) =>
    (input as Record<string, SqlValue | undefined>)[field];

  async function list(fileId: string): Promise<T[]> {
    return db.query<T>(
      `SELECT ${selection} FROM ${table}
        WHERE piece_file_id = ? AND deleted_at IS NULL ORDER BY sort_order, rowid`,
      [fileId],
    );
  }

  return {
    list,

    async create(fileId: string, input: Input): Promise<T> {
      const id = crypto.randomUUID();
      const at = now();
      await db.run([
        {
          sql: `INSERT INTO ${table}
            (id, piece_file_id, created_at, updated_at, ${fields.map(([, column]) => column).join(', ')}, sort_order)
            VALUES (?, ?, ?, ?, ${fields.map(() => '?').join(', ')},
              (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM ${table}
                WHERE piece_file_id = ? AND deleted_at IS NULL))`,
          params: [
            id,
            fileId,
            at,
            at,
            ...fields.map(([field]) => valueOf(input, field) ?? null),
            fileId,
          ],
        },
      ]);
      return (await list(fileId)).find((item) => item.id === id)!;
    },

    async update(id: string, input: Partial<Input>): Promise<void> {
      const changed = fields.filter(([field]) => valueOf(input as Input, field) !== undefined);
      await db.run([
        {
          sql: `UPDATE ${table}
              SET ${changed.map(([, column]) => `${column} = ?, `).join('')}updated_at = ?
            WHERE id = ?`,
          params: [...changed.map(([field]) => valueOf(input as Input, field) ?? null), now(), id],
        },
      ]);
    },

    async remove(id: string): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`,
          params: [at, at, id],
        },
      ]);
    },

    async reorder(ids: string[]): Promise<void> {
      const at = now();
      await db.run(
        ids.map((id, index) => ({
          sql: `UPDATE ${table} SET sort_order = ?, updated_at = ? WHERE id = ?`,
          params: [index, at, id],
        })),
      );
    },
  };
}

/** Sumário de cada partitura. */
export function createScoreNavigation(db: SqlDatabase) {
  return {
    toc: createItems<ScoreTocEntry, ScoreTocEntryInput>(db, 'toc_entries', {
      label: 'label',
      targetPageNumber: 'target_page_number',
      targetX: 'target_x',
      targetY: 'target_y',
      endPageNumber: 'end_page_number',
    }),
  };
}
