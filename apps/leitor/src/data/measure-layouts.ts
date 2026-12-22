import {
  EMPTY_MEASURE_LAYOUT,
  toMeasureLayout,
  type MeasureLayout,
} from '@kairos/reader/measures/layout';
import type { SqlDatabase, SqlStatement } from './sql-database';

function parseLayout(text: string): MeasureLayout {
  try {
    return toMeasureLayout(JSON.parse(text) as Partial<MeasureLayout> | null);
  } catch (error) {
    // Um ajuste ilegível não pode impedir a partitura de abrir.
    console.error('Ajustes de compassos ilegíveis', error);
    return EMPTY_MEASURE_LAYOUT;
  }
}

/** Só grava para uma partitura que ainda existe; `onConflict` diz o que fazer se já houver ajustes. */
function insertLayout(fileId: string, layout: MeasureLayout, onConflict: string): SqlStatement {
  const at = new Date().toISOString();
  return {
    sql: `INSERT INTO measure_layouts (piece_file_id, layout, created_at, updated_at)
      SELECT id, ?, ?, ? FROM piece_files WHERE id = ? AND deleted_at IS NULL
      ON CONFLICT (piece_file_id) DO ${onConflict}`,
    params: [JSON.stringify(layout), at, at, fileId],
  };
}

/** Ajustes de compassos de cada partitura. */
export function createMeasureLayouts(db: SqlDatabase) {
  // Uma gravação por vez, na ordem dos ajustes; a leitura espera as que faltam.
  let lastSave: Promise<void> = Promise.resolve();

  return {
    async get(fileId: string): Promise<MeasureLayout> {
      await lastSave;
      const [row] = await db.query<{ layout: string }>(
        'SELECT layout FROM measure_layouts WHERE piece_file_id = ? AND deleted_at IS NULL',
        [fileId],
      );
      return row ? parseLayout(row.layout) : EMPTY_MEASURE_LAYOUT;
    },

    save(fileId: string, layout: MeasureLayout): Promise<void> {
      const saved = lastSave.then(() =>
        db.run([
          insertLayout(
            fileId,
            layout,
            'UPDATE SET layout = excluded.layout, updated_at = excluded.updated_at, deleted_at = NULL',
          ),
        ]),
      );
      lastSave = saved.catch(() => {});
      return saved;
    },
  };
}

const LEGACY_KEY_PREFIX = 'leitor-musical:linhas:';

/**
 * Traz para o banco os ajustes que as primeiras versões guardavam no
 * armazenamento do navegador embutido. Só saem de lá depois de gravados; o que
 * já está no banco é mais novo e fica.
 */
export async function importLegacyMeasureLayouts(db: SqlDatabase, storage: Storage): Promise<void> {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(
    (key): key is string => key !== null && key.startsWith(LEGACY_KEY_PREFIX),
  );
  if (keys.length === 0) {
    return;
  }
  await db.run(
    keys.map((key) =>
      insertLayout(
        key.slice(LEGACY_KEY_PREFIX.length),
        parseLayout(storage.getItem(key) ?? 'null'),
        'NOTHING',
      ),
    ),
  );
  for (const key of keys) {
    storage.removeItem(key);
  }
}
