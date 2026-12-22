import type { FileStorage } from './file-storage';
import type { SqlDatabase, SqlStatement, SqlValue } from './sql-database';
import {
  createZipWriter,
  readStoredZip,
  ZIP_MAX_BYTES,
  ZIP_MAX_ENTRIES,
  type ZipEntry,
  type ZipSink,
} from './stored-zip';

/** Tudo o que é do usuário. Tabela nova com conteúdo entra aqui. */
export const BACKUP_TABLES = [
  'categories',
  'pieces',
  'piece_files',
  'annotations',
  'toc_entries',
  'navigation_shortcuts',
  'measure_layouts',
  'setlists',
  'setlist_items',
  'recordings',
] as const;
/** As que apontam para um arquivo, por `storage_path`. */
const FILE_TABLES = ['piece_files', 'recordings'] as const;

const FORMAT = 'leitor-musical-backup';
const MANIFEST = 'backup.json';
/** O caminho vem do arquivo escolhido: só as pastas do app, sem subir de nível. */
const STORAGE_PATH = /^(partituras|audios|gravacoes)\/[a-z0-9-]+\.[a-z0-9]+$/i;
/** Folga para o índice do ZIP e para o manifesto. */
const SIZE_MARGIN_BYTES = 64 * 1024 * 1024;

type Row = Record<string, SqlValue>;
type Tables = Record<(typeof BACKUP_TABLES)[number], Row[]>;
type Manifest = { format: typeof FORMAT; schemaVersion: number; createdAt: string; tables: Tables };

export type BackupErrorReason = 'invalid' | 'newer' | 'too_large';

export class BackupError extends Error {
  constructor(readonly reason: BackupErrorReason) {
    super(`backup_${reason}`);
  }
}

export type BackupSummary = { pieces: number; setlists: number; recordings: number };

export type BackupProgress = (done: number, total: number) => void;

/** Um backup já conferido, pronto para restaurar. */
export type OpenedBackup = {
  createdAt: string;
  summary: BackupSummary;
  manifest: Manifest;
  entries: Map<string, ZipEntry>;
};

const summarize = (tables: Tables): BackupSummary => ({
  pieces: tables.pieces.length,
  setlists: tables.setlists.length,
  recordings: tables.recordings.length,
});

const filePaths = (tables: Tables): string[] =>
  FILE_TABLES.flatMap((table) => tables[table].map((row) => String(row.storage_path)));

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' &&
  value !== null &&
  Object.values(value).every(
    (item) => item === null || typeof item === 'string' || typeof item === 'number',
  );

function parseManifest(text: string, currentVersion: number): Manifest {
  let manifest: Manifest;
  try {
    manifest = JSON.parse(text) as Manifest;
  } catch {
    throw new BackupError('invalid');
  }
  if (manifest?.format !== FORMAT || !Number.isInteger(manifest.schemaVersion)) {
    throw new BackupError('invalid');
  }
  if (manifest.schemaVersion > currentVersion) {
    throw new BackupError('newer');
  }
  const tables = {} as Tables;
  for (const table of BACKUP_TABLES) {
    // Backup de uma versão anterior pode não ter as tabelas mais novas.
    const rows: unknown = manifest.tables?.[table] ?? [];
    if (!Array.isArray(rows) || !rows.every(isRow)) {
      throw new BackupError('invalid');
    }
    tables[table] = rows;
  }
  if (
    Number.isNaN(Date.parse(manifest.createdAt)) ||
    !filePaths(tables).every((path) => STORAGE_PATH.test(path))
  ) {
    throw new BackupError('invalid');
  }
  return { ...manifest, tables };
}

export function createBackups(db: SqlDatabase, files: FileStorage) {
  async function schemaVersion(): Promise<number> {
    const [row] = await db.query<{ version: number }>(
      'SELECT MAX(version) AS version FROM schema_migrations',
    );
    return row!.version;
  }

  async function readTables(): Promise<Tables> {
    const tables = {} as Tables;
    for (const table of BACKUP_TABLES) {
      tables[table] = await db.query<Row>(
        `SELECT * FROM ${table} WHERE deleted_at IS NULL ORDER BY rowid`,
      );
    }
    return tables;
  }

  async function insertRows(table: string, rows: Row[]): Promise<SqlStatement[]> {
    const info = await db.query<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`);
    const columns = info.map(({ name }) => name);
    return rows.map((row) => {
      // Coluna ausente (backup antigo) fica com o valor padrão; desconhecida é ignorada.
      const present = columns.filter((column) => row[column] !== undefined);
      return {
        sql: `INSERT INTO ${table} (${present.join(', ')})
          VALUES (${present.map(() => '?').join(', ')})`,
        params: present.map((column) => row[column]!),
      };
    });
  }

  return {
    async summary(): Promise<BackupSummary> {
      const [row] = await db.query<BackupSummary>(
        `SELECT (SELECT COUNT(*) FROM pieces WHERE deleted_at IS NULL) AS pieces,
                (SELECT COUNT(*) FROM setlists WHERE deleted_at IS NULL) AS setlists,
                (SELECT COUNT(*) FROM recordings WHERE deleted_at IS NULL) AS recordings`,
      );
      return row!;
    },

    /** Escreve o backup em `write`. Um arquivo perdido não impede salvar o resto. */
    async create(write: ZipSink, onProgress: BackupProgress): Promise<{ missingFiles: number }> {
      const tables = await readTables();
      const sources = FILE_TABLES.flatMap((table) => tables[table]);
      const bytes = sources.reduce((total, row) => total + Number(row.byte_size), 0);
      if (bytes + SIZE_MARGIN_BYTES > ZIP_MAX_BYTES || sources.length >= ZIP_MAX_ENTRIES) {
        throw new BackupError('too_large');
      }

      const createdAt = new Date();
      const manifest: Manifest = {
        format: FORMAT,
        schemaVersion: await schemaVersion(),
        createdAt: createdAt.toISOString(),
        tables,
      };
      const zip = createZipWriter(write, createdAt);
      await zip.add(MANIFEST, new Blob([JSON.stringify(manifest)]));

      let missingFiles = 0;
      for (const [index, row] of sources.entries()) {
        onProgress(index, sources.length);
        const path = String(row.storage_path);
        let data: Blob;
        try {
          data = await files.read(path, String(row.mime_type));
        } catch (error) {
          console.error('Arquivo fora do backup', error);
          missingFiles += 1;
          continue;
        }
        await zip.add(path, data);
      }
      await zip.finish();
      onProgress(sources.length, sources.length);
      return { missingFiles };
    },

    /** Confere o arquivo escolhido, sem mudar nada no aparelho. */
    async open(file: Blob): Promise<OpenedBackup> {
      let entries: Map<string, ZipEntry>;
      let text: string;
      try {
        entries = await readStoredZip(file);
        text = await (await entries.get(MANIFEST)!.read()).text();
      } catch (error) {
        console.error('Falha ao abrir o backup', error);
        throw new BackupError('invalid');
      }
      const manifest = parseManifest(text, await schemaVersion());
      return {
        createdAt: manifest.createdAt,
        summary: summarize(manifest.tables),
        manifest,
        entries,
      };
    },

    /**
     * Troca todo o acervo pelo do backup. O atual só sai depois que os arquivos
     * novos estão gravados e o banco mudou; antes disso, uma falha não altera nada.
     */
    async restore({ manifest, entries }: OpenedBackup, onProgress: BackupProgress): Promise<void> {
      const currentPaths = new Set(filePaths(await readTables()));
      const nextPaths = new Set(filePaths(manifest.tables));
      const written: string[] = [];
      try {
        let done = 0;
        for (const path of nextPaths) {
          onProgress(done, nextPaths.size);
          done += 1;
          const entry = entries.get(path);
          // O conteúdo de um caminho nunca muda: se o tamanho bate, já está no aparelho.
          if (!entry || (await files.size(path)) === entry.size) {
            continue;
          }
          const data = await entry.read();
          written.push(path);
          await files.write(path, data);
        }
        const inserts: SqlStatement[] = [];
        for (const table of BACKUP_TABLES) {
          inserts.push(...(await insertRows(table, manifest.tables[table])));
        }
        await db.run([
          ...BACKUP_TABLES.map((table) => ({ sql: `DELETE FROM ${table}` })),
          ...inserts,
        ]);
      } catch (error) {
        for (const path of written) {
          if (!currentPaths.has(path)) {
            await files.remove(path).catch(() => {});
          }
        }
        throw error;
      }
      // Daqui em diante o acervo já é o novo; sobra de arquivo não é falha.
      for (const path of currentPaths) {
        if (!nextPaths.has(path)) {
          await files.remove(path).catch(() => {});
        }
      }
      onProgress(nextPaths.size, nextPaths.size);
    },
  };
}
