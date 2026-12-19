import type { Database } from 'sql.js';
import type { SqlDatabase, SqlValue } from '../data/sql-database';

/** SQLite em memória (testes e desenvolvimento no navegador). */
export function createSqlJsDatabase(
  database: Database,
  onChange?: () => Promise<void>,
): SqlDatabase {
  return {
    query: async <T>(sql: string, params: SqlValue[] = []) => {
      const statement = database.prepare(sql, params);
      const rows: T[] = [];
      while (statement.step()) {
        rows.push(statement.getAsObject() as T);
      }
      statement.free();
      return rows;
    },
    run: async (statements) => {
      database.run('BEGIN');
      try {
        for (const { sql, params } of statements) {
          database.run(sql, params);
        }
        database.run('COMMIT');
      } catch (error) {
        database.run('ROLLBACK');
        throw error;
      }
      await onChange?.();
    },
  };
}
