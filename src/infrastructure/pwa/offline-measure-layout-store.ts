import { toMeasureLayout } from '@kairos/reader/measures/layout';
import type {
  LocalMeasureLayout,
  OfflineMeasureLayoutStore,
} from '@/application/ports/offline-measure-layout-store';
import { getOfflineDb } from './db';

/** Uma cópia de versão anterior do app pode não ter tudo o que o formato tem hoje. */
const complete = (record: LocalMeasureLayout): LocalMeasureLayout => ({
  ...record,
  layout: toMeasureLayout(record.layout),
  base: toMeasureLayout(record.base),
});

export function createOfflineMeasureLayoutStore(): OfflineMeasureLayoutStore {
  const db = getOfflineDb();

  return {
    async get(pieceFileId) {
      const record = await db.cachedMeasureLayouts.get(pieceFileId);
      return record ? complete(record) : null;
    },

    async put(record) {
      await db.cachedMeasureLayouts.put(record);
    },

    async listPending() {
      return (await db.cachedMeasureLayouts.filter((record) => record.pending).toArray()).map(
        complete,
      );
    },

    async clearAll() {
      await db.cachedMeasureLayouts.clear();
    },
  };
}
