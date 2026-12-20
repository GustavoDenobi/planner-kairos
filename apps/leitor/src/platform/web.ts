import Dexie, { type EntityTable } from 'dexie';
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type { FileStorage } from '../data/file-storage';
import type { SqlDatabase } from '../data/sql-database';
import { createSqlJsDatabase } from './sqljs-database';

const DATABASE_KEY = 'banco.sqlite';

/** Simula o aparelho no navegador: banco e arquivos ficam no IndexedDB. */
export async function openWebPlatform(): Promise<{ db: SqlDatabase; files: FileStorage }> {
  const dexie = new Dexie('leitor-musical-dev') as Dexie & {
    files: EntityTable<{ path: string; data: Blob }, 'path'>;
  };
  dexie.version(1).stores({ files: 'path' });

  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const saved = await dexie.files.get(DATABASE_KEY);
  const database = new SQL.Database(
    saved ? new Uint8Array(await saved.data.arrayBuffer()) : undefined,
  );

  const db = createSqlJsDatabase(database, async () => {
    const bytes = new Uint8Array(database.export());
    await dexie.files.put({ path: DATABASE_KEY, data: new Blob([bytes]) });
  });

  return {
    db,
    files: {
      write: async (path, data) => {
        await dexie.files.put({ path, data: new Blob([await data.arrayBuffer()]) });
      },
      read: async (path, mimeType) => {
        const row = await dexie.files.get(path);
        if (!row) {
          throw new Error(`file_not_found: ${path}`);
        }
        return new Blob([row.data], { type: mimeType });
      },
      size: async (path) => (await dexie.files.get(path))?.data.size ?? null,
      remove: (path) => dexie.files.delete(path),
    },
  };
}
