import { normalizeSearchText } from '@kairos/ui/normalize-search-text';
import type { SqlDatabase } from './sql-database';

export type Category = { id: string; name: string; color: string };

export type CategoryInput = Pick<Category, 'name' | 'color'>;

export type SaveCategoryResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'empty-name' | 'duplicate-name' };

export function createCategories(db: SqlDatabase) {
  const now = () => new Date().toISOString();
  const list = () =>
    db.query<Category>(
      'SELECT id, name, color FROM categories WHERE deleted_at IS NULL ORDER BY sort_order, rowid',
    );

  return {
    list,

    /** Cria (sem `id`) ou altera. */
    async save(input: CategoryInput, id?: string): Promise<SaveCategoryResult> {
      const name = input.name.trim();
      if (!name) {
        return { ok: false, reason: 'empty-name' };
      }
      const key = normalizeSearchText(name);
      if ((await list()).some((item) => item.id !== id && normalizeSearchText(item.name) === key)) {
        return { ok: false, reason: 'duplicate-name' };
      }
      const at = now();
      if (id) {
        await db.run([
          {
            sql: 'UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?',
            params: [name, input.color, at, id],
          },
        ]);
        return { ok: true, id };
      }
      const created = crypto.randomUUID();
      await db.run([
        {
          sql: `INSERT INTO categories (id, name, color, created_at, updated_at, sort_order)
            VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories))`,
          params: [created, name, input.color, at, at],
        },
      ]);
      return { ok: true, id: created };
    },

    async reorder(ids: string[]): Promise<void> {
      const at = now();
      await db.run(
        ids.map((id, index) => ({
          sql: 'UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?',
          params: [index + 1, at, id],
        })),
      );
    },

    /** As obras continuam no repertório, sem categoria. */
    async remove(id: string): Promise<void> {
      const at = now();
      await db.run([
        {
          sql: 'UPDATE pieces SET category_id = NULL, updated_at = ? WHERE category_id = ?',
          params: [at, id],
        },
        {
          sql: 'UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?',
          params: [at, at, id],
        },
      ]);
    },
  };
}

export type Categories = ReturnType<typeof createCategories>;
