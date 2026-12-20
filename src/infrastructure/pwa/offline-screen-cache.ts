import type { OfflineScreenCache } from '@/application/ports/offline-screen-cache';
import { getOfflineDb } from './db';

function cacheKey(organizationId: string, userId: string, name: string): string {
  return `${organizationId}:${userId}:${name}`;
}

export function createOfflineScreenCache(): OfflineScreenCache {
  const db = getOfflineDb();

  return {
    async get(organizationId, userId, name) {
      const record = await db.cachedScreens.get(cacheKey(organizationId, userId, name));
      return record ? { json: record.json, cachedAt: record.cachedAt } : null;
    },

    async put(organizationId, userId, name, screen) {
      await db.cachedScreens.put({
        cacheKey: cacheKey(organizationId, userId, name),
        json: screen.json,
        cachedAt: screen.cachedAt,
      });
    },

    async clearAll() {
      await db.cachedScreens.clear();
    },
  };
}
