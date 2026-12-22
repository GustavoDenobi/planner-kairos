import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_MEASURE_LAYOUT,
  type MeasureLayout,
} from '@kairos/reader/measures/layout';
import type {
  LocalMeasureLayout,
  OfflineMeasureLayoutStore,
} from '@/application/ports/offline-measure-layout-store';
import type {
  PieceFileMeasureLayoutRepository,
  SharedMeasureLayout,
} from '@/application/ports/piece-file-measure-layout-repository';
import {
  getMeasureLayoutForReading,
  saveMeasureLayoutChange,
  syncPendingMeasureLayouts,
} from './measure-layout-offline-use-cases';

const connection = vi.hoisted(() => ({ online: true }));
vi.mock('./file-cache-use-cases', () => ({ isBrowserOnline: () => connection.online }));

const ORG = 'org';
const FILE = 'file';

const page = (number: number, beats: number): MeasureLayout => ({
  systems: { [number]: [[1000, 9000]] },
  boundaries: { [number]: [0.1, 0.9] },
  bars: { [`${number}:0`]: [0.5] },
  measures: { [`${number}:0:0`]: { beats } },
  jumps: [],
});
const both = (a: MeasureLayout, b: MeasureLayout): MeasureLayout => ({
  systems: { ...a.systems, ...b.systems },
  boundaries: { ...a.boundaries, ...b.boundaries },
  bars: { ...a.bars, ...b.bars },
  measures: { ...a.measures, ...b.measures },
  jumps: [...a.jumps, ...b.jumps],
});

/** O servidor, com a mesma regra de revisão do banco. */
function createServer() {
  const server = {
    row: { layout: EMPTY_MEASURE_LAYOUT, revision: 0 } as SharedMeasureLayout,
    allowed: true,
    down: false,
    beforeSave: null as (() => void | Promise<void>) | null,
    saves: 0,
  };
  const repo: PieceFileMeasureLayoutRepository = {
    async get() {
      if (server.down) throw new Error('network');
      return server.row;
    },
    async save(_org, _file, layout, baseRevision) {
      if (server.down) throw new Error('network');
      const hook = server.beforeSave;
      server.beforeSave = null;
      await hook?.();
      server.saves += 1;
      if (!server.allowed) return { status: 'forbidden' };
      if (server.row.revision !== baseRevision) return { status: 'conflict', current: server.row };
      server.row = { layout, revision: baseRevision + 1 };
      return { status: 'saved', revision: server.row.revision };
    },
  };
  return { server, repo };
}

function createStore() {
  const records = new Map<string, LocalMeasureLayout>();
  const store: OfflineMeasureLayoutStore = {
    get: async (id) => records.get(id) ?? null,
    put: async (record) => void records.set(record.pieceFileId, record),
    listPending: async () => [...records.values()].filter((record) => record.pending),
    clearAll: async () => records.clear(),
  };
  return { records, store };
}

describe('measure-layout-offline-use-cases', () => {
  let server: ReturnType<typeof createServer>['server'];
  let repo: PieceFileMeasureLayoutRepository;
  let records: Map<string, LocalMeasureLayout>;
  let store: OfflineMeasureLayoutStore;
  const save = (previous: MeasureLayout, next: MeasureLayout) =>
    saveMeasureLayoutChange(repo, store, ORG, FILE, previous, next);
  const read = () => getMeasureLayoutForReading(repo, store, ORG, FILE);

  beforeEach(() => {
    connection.online = true;
    ({ server, repo } = createServer());
    ({ records, store } = createStore());
  });

  it('salva no servidor e outro aparelho lê', async () => {
    expect((await save(EMPTY_MEASURE_LAYOUT, page(1, 3))).ok).toBe(true);
    expect(server.row).toEqual({ layout: page(1, 3), revision: 1 });
    expect(records.get(FILE)?.pending).toBe(false);

    expect(await getMeasureLayoutForReading(repo, createStore().store, ORG, FILE)).toEqual(
      page(1, 3),
    );
  });

  it('sem conexão guarda no aparelho, só o último estado, e envia depois', async () => {
    connection.online = false;
    await save(EMPTY_MEASURE_LAYOUT, page(1, 3));
    expect((await save(page(1, 3), page(1, 4))).ok).toBe(true);
    expect(await read()).toEqual(page(1, 4));
    expect(server.saves).toBe(0);

    connection.online = true;
    expect(await syncPendingMeasureLayouts(repo, store)).toEqual({ synced: 1, failed: 0 });
    expect(server.saves).toBe(1);
    expect(server.row.layout).toEqual(page(1, 4));
    expect(await store.listPending()).toEqual([]);
  });

  it('com o servidor fora do ar a mudança continua na fila', async () => {
    server.down = true;
    expect((await save(EMPTY_MEASURE_LAYOUT, page(1, 3))).ok).toBe(true);
    expect(await syncPendingMeasureLayouts(repo, store)).toEqual({ synced: 0, failed: 1 });
    expect(records.get(FILE)?.pending).toBe(true);
  });

  it('junta com o que outra pessoa salvou em outra página', async () => {
    connection.online = false;
    await save(EMPTY_MEASURE_LAYOUT, page(1, 3));
    server.row = { layout: page(2, 5), revision: 7 };

    connection.online = true;
    await syncPendingMeasureLayouts(repo, store);
    expect(server.row).toEqual({ layout: both(page(1, 3), page(2, 5)), revision: 8 });
    expect(records.get(FILE)?.layout).toEqual(server.row.layout);
  });

  it('a tela aberta com a versão antiga não apaga o que a cópia já juntou', async () => {
    await save(EMPTY_MEASURE_LAYOUT, page(1, 3));
    server.row = { layout: both(page(1, 3), page(2, 5)), revision: 2 };
    // Primeira mudança junta a página 2; a tela continua sem ela.
    await save(page(1, 3), page(1, 4));
    await save(page(1, 4), page(1, 6));
    expect(server.row.layout).toEqual(both(page(1, 6), page(2, 5)));
  });

  it('uma mudança feita durante o envio também chega', async () => {
    let second: Promise<unknown> | undefined;
    server.beforeSave = () => {
      second = save(page(1, 3), page(1, 4));
    };
    await save(EMPTY_MEASURE_LAYOUT, page(1, 3));
    await second;
    expect(server.row.layout).toEqual(page(1, 4));
    expect(records.get(FILE)?.pending).toBe(false);
  });

  it('se o servidor perdeu o registro, a cópia volta para lá inteira', async () => {
    server.row = { layout: page(1, 3), revision: 3 };
    await read();
    server.row = { layout: EMPTY_MEASURE_LAYOUT, revision: 0 };
    await save(page(1, 3), both(page(1, 3), page(2, 5)));
    expect(server.row).toEqual({ layout: both(page(1, 3), page(2, 5)), revision: 1 });
    expect(records.get(FILE)?.pending).toBe(false);
  });

  it('sem permissão desfaz e avisa', async () => {
    server.row = { layout: page(1, 3), revision: 1 };
    await read();
    server.allowed = false;
    expect(await save(page(1, 3), page(1, 9))).toEqual({ ok: false, error: 'forbidden' });
    expect(await read()).toEqual(page(1, 3));
    expect(await store.listPending()).toEqual([]);
  });

  it('avisa quando o aparelho não consegue guardar', async () => {
    store.put = async () => {
      throw new Error('quota');
    };
    expect(await save(EMPTY_MEASURE_LAYOUT, page(1, 3))).toEqual({
      ok: false,
      error: 'not_stored',
    });
  });

  it('sem resposta do servidor, abre com a cópia', async () => {
    server.row = { layout: page(1, 3), revision: 1 };
    await read();
    server.down = true;
    expect(await read()).toEqual(page(1, 3));
  });
});
