import type { SqlDatabase } from './sql-database';

/**
 * Alterações do banco, em ordem. Nunca edite uma que já foi para um aparelho:
 * acrescente outra. IDs únicos, `updated_at` e `deleted_at`, para uma
 * sincronização futura saber o que mudou e o que foi apagado.
 */
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE pieces (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      composer TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`,
    `CREATE TABLE piece_files (
      id TEXT PRIMARY KEY NOT NULL,
      piece_id TEXT NOT NULL,
      title TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`,
    'CREATE INDEX piece_files_piece ON piece_files (piece_id)',
    `CREATE TABLE annotations (
      id TEXT PRIMARY KEY NOT NULL,
      piece_file_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      type TEXT NOT NULL,
      geometry TEXT NOT NULL,
      color TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`,
    'CREATE INDEX annotations_file ON annotations (piece_file_id)',
    `CREATE TABLE recordings (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      piece_id TEXT,
      piece_file_id TEXT,
      start_page INTEGER,
      page_marks TEXT NOT NULL,
      recovered INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`,
    `CREATE TABLE recording_drafts (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      piece_id TEXT,
      piece_file_id TEXT,
      start_page INTEGER,
      page_marks TEXT NOT NULL,
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE recording_draft_chunks (
      draft_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      PRIMARY KEY (draft_id, seq)
    )`,
  ],
  [
    `CREATE TABLE categories (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )`,
    'ALTER TABLE pieces ADD COLUMN category_id TEXT',
    'ALTER TABLE piece_files ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0',
  ],
];

export async function migrate(
  db: SqlDatabase,
  migrations: readonly string[][] = MIGRATIONS,
): Promise<void> {
  await db.run([
    { sql: 'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL)' },
  ]);
  const [row] = await db.query<{ version: number | null }>(
    'SELECT MAX(version) AS version FROM schema_migrations',
  );
  const current = row?.version ?? 0;
  for (let version = current + 1; version <= migrations.length; version += 1) {
    await db.run([
      ...migrations[version - 1]!.map((sql) => ({ sql })),
      { sql: 'INSERT INTO schema_migrations (version) VALUES (?)', params: [version] },
    ]);
  }
}
