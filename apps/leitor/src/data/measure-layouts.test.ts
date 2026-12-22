// @vitest-environment node
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from '@kairos/reader/measures/layout';
import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqlJsDatabase } from '../platform/sqljs-database';
import { createLibrary, type Library } from './library';
import { importLegacyMeasureLayouts } from './measure-layouts';
import { migrate } from './migrations';
import type { SqlDatabase } from './sql-database';

let db: SqlDatabase;
let library: Library;
let fileId: string;
let pieceId: string;

const withBeats = (beats: number): MeasureLayout => ({
  ...EMPTY_MEASURE_LAYOUT,
  measures: { '1:0:0': { beats } },
});

function storageWith(entries: Record<string, string>): Storage {
  const items = new Map(Object.entries(entries));
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
}

const keysOf = (storage: Storage) =>
  Array.from({ length: storage.length }, (_, index) => storage.key(index));

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = createSqlJsDatabase(new SQL.Database());
  await migrate(db);
  library = createLibrary(db, {
    write: async () => {},
    read: async () => new Blob(),
    size: async () => null,
    remove: async () => {},
  });
  const result = await library.repertoire.importFile(new File(['%PDF-1.7'], 'Sonata.pdf'), {
    newPiece: { title: 'Sonata', composer: null, categoryId: null },
  });
  if (!result.ok) {
    throw new Error(result.reason);
  }
  ({ fileId, pieceId } = result);
});

describe('ajustes de compassos', () => {
  it('sem ajustes vem vazio; o último salvo é o que vale', async () => {
    const { measureLayouts } = library;
    expect(await measureLayouts.get(fileId)).toEqual(EMPTY_MEASURE_LAYOUT);
    void measureLayouts.save(fileId, withBeats(2));
    void measureLayouts.save(fileId, withBeats(3));
    // A leitura espera as gravações que ainda faltam.
    expect(await measureLayouts.get(fileId)).toEqual(withBeats(3));
  });

  it('uma gravação que falha avisa e não trava as próximas', async () => {
    const { measureLayouts } = library;
    vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('sem espaço'));
    await expect(measureLayouts.save(fileId, withBeats(2))).rejects.toThrow('sem espaço');
    await measureLayouts.save(fileId, withBeats(3));
    expect(await measureLayouts.get(fileId)).toEqual(withBeats(3));
  });

  it('sai junto com a partitura e não volta por uma gravação atrasada', async () => {
    const { measureLayouts, repertoire } = library;
    await measureLayouts.save(fileId, withBeats(3));
    await repertoire.removePiece(pieceId);
    await measureLayouts.save(fileId, withBeats(4));
    expect(await measureLayouts.get(fileId)).toEqual(EMPTY_MEASURE_LAYOUT);
  });

  it('conteúdo ilegível não impede abrir', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await library.measureLayouts.save(fileId, withBeats(3));
    await db.run([{ sql: "UPDATE measure_layouts SET layout = '{'" }]);
    expect(await library.measureLayouts.get(fileId)).toEqual(EMPTY_MEASURE_LAYOUT);
    log.mockRestore();
  });
});

describe('importLegacyMeasureLayouts', () => {
  const legacy = () =>
    storageWith({
      [`leitor-musical:linhas:${fileId}`]: JSON.stringify(withBeats(5)),
      'leitor-musical:linhas:excluida': JSON.stringify(withBeats(2)),
      'leitor-musical:leitor': '{}',
    });

  it('traz os ajustes uma vez e deixa as preferências onde estão', async () => {
    const storage = legacy();
    await importLegacyMeasureLayouts(db, storage);
    expect(await library.measureLayouts.get(fileId)).toEqual(withBeats(5));
    expect(await db.query('SELECT * FROM measure_layouts')).toHaveLength(1);
    expect(keysOf(storage)).toEqual(['leitor-musical:leitor']);
  });

  it('não passa por cima do que já está no banco', async () => {
    await library.measureLayouts.save(fileId, withBeats(3));
    await importLegacyMeasureLayouts(db, legacy());
    expect(await library.measureLayouts.get(fileId)).toEqual(withBeats(3));
  });

  it('se o banco falhar, nada sai do armazenamento antigo', async () => {
    const storage = legacy();
    vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('sem espaço'));
    await expect(importLegacyMeasureLayouts(db, storage)).rejects.toThrow('sem espaço');
    expect(storage.length).toBe(3);
  });
});
