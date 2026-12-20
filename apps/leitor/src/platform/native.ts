import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type { FileStorage } from '../data/file-storage';
import type { SqlDatabase, SqlValue } from '../data/sql-database';
import { writeNativeFile } from './native-files';

const DATABASE = 'leitor-musical';

async function openDatabase(): Promise<SqlDatabase> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  // Quando a página recarrega, o lado nativo ainda tem a conexão anterior aberta.
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(DATABASE, false)).result;
  const connection =
    consistent && exists
      ? await sqlite.retrieveConnection(DATABASE, false)
      : await sqlite.createConnection(DATABASE, false, 'no-encryption', 1, false);
  await connection.open();

  return {
    query: async <T>(sql: string, params: SqlValue[] = []) =>
      ((await connection.query(sql, params)).values ?? []) as T[],
    run: async (statements) => {
      if (statements.length > 0) {
        await connection.executeSet(
          statements.map(({ sql, params }) => ({ statement: sql, values: params ?? [] })),
          true,
        );
      }
    },
  };
}

const files: FileStorage = {
  write: async (path, data) => {
    await writeNativeFile(path, Directory.Data, data);
  },
  read: async (path, mimeType) => {
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Data });
    const response = await fetch(Capacitor.convertFileSrc(uri));
    if (!response.ok) {
      throw new Error(`file_not_found: ${path}`);
    }
    return new Blob([await response.arrayBuffer()], { type: mimeType });
  },
  size: async (path) => {
    try {
      return (await Filesystem.stat({ path, directory: Directory.Data })).size;
    } catch {
      return null;
    }
  },
  remove: async (path) => {
    try {
      await Filesystem.deleteFile({ path, directory: Directory.Data });
    } catch {
      // Já não existe.
    }
  },
};

export async function openNativePlatform(): Promise<{ db: SqlDatabase; files: FileStorage }> {
  return { db: await openDatabase(), files };
}
