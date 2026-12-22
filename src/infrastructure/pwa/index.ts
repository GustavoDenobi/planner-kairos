import { createOfflineAgendaCache } from './offline-agenda-cache';
import { createOfflineAnnotationStore } from './offline-annotation-store';
import { createOfflineFileCache } from './offline-file-cache';
import { createOfflineIdentityStore } from './offline-identity-store';
import { createOfflineMusicianCache } from './offline-musician-cache';
import { createOfflineOrgImageCache } from './offline-org-image-cache';
import { createOfflineMeasureLayoutStore } from './offline-measure-layout-store';
import { createOfflineNavigationShortcutStore } from './offline-navigation-shortcut-store';
import { createOfflineTocEntryStore } from './offline-toc-entry-store';
import { createOfflinePlaylistCache } from './offline-playlist-cache';
import { createOfflineScreenCache } from './offline-screen-cache';

export type OfflineStorage = {
  fileCache: ReturnType<typeof createOfflineFileCache>;
  annotationStore: ReturnType<typeof createOfflineAnnotationStore>;
  navigationShortcutStore: ReturnType<typeof createOfflineNavigationShortcutStore>;
  tocEntryStore: ReturnType<typeof createOfflineTocEntryStore>;
  measureLayoutStore: ReturnType<typeof createOfflineMeasureLayoutStore>;
  playlistCache: ReturnType<typeof createOfflinePlaylistCache>;
  identityStore: ReturnType<typeof createOfflineIdentityStore>;
  agendaCache: ReturnType<typeof createOfflineAgendaCache>;
  musicianCache: ReturnType<typeof createOfflineMusicianCache>;
  orgImageCache: ReturnType<typeof createOfflineOrgImageCache>;
  screenCache: ReturnType<typeof createOfflineScreenCache>;
};

export function createOfflineStorage(): OfflineStorage {
  return {
    fileCache: createOfflineFileCache(),
    annotationStore: createOfflineAnnotationStore(),
    navigationShortcutStore: createOfflineNavigationShortcutStore(),
    tocEntryStore: createOfflineTocEntryStore(),
    measureLayoutStore: createOfflineMeasureLayoutStore(),
    playlistCache: createOfflinePlaylistCache(),
    identityStore: createOfflineIdentityStore(),
    agendaCache: createOfflineAgendaCache(),
    musicianCache: createOfflineMusicianCache(),
    orgImageCache: createOfflineOrgImageCache(),
    screenCache: createOfflineScreenCache(),
  };
}

export async function clearAllOfflineData(storage: OfflineStorage): Promise<void> {
  await storage.fileCache.clearAll();
  await storage.annotationStore.clearAll();
  await storage.navigationShortcutStore.clearAll();
  await storage.tocEntryStore.clearAll();
  await storage.measureLayoutStore.clearAll();
  await storage.playlistCache.clearAll();
  await storage.agendaCache.clearAll();
  await storage.musicianCache.clearAll();
  await storage.orgImageCache.clearAll();
  await storage.screenCache.clearAll();
  await storage.identityStore.clear();
}
