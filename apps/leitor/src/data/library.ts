import { Capacitor } from '@capacitor/core';
import { createBackups } from './backup';
import { createCategories } from './categories';
import type { FileStorage } from './file-storage';
import { migrate } from './migrations';
import { createRecordingStore } from './recordings';
import { createRepertoire } from './repertoire';
import { createScoreNavigation } from './score-navigation';
import { createSetlists } from './setlists';
import type { SqlDatabase } from './sql-database';

export function createLibrary(db: SqlDatabase, files: FileStorage) {
  return {
    repertoire: createRepertoire(db, files),
    navigation: createScoreNavigation(db),
    categories: createCategories(db),
    setlists: createSetlists(db),
    recordings: createRecordingStore(db, files),
    backups: createBackups(db, files),
  };
}

export type Library = ReturnType<typeof createLibrary>;

async function openPlatform(): Promise<{ db: SqlDatabase; files: FileStorage }> {
  if (Capacitor.isNativePlatform()) {
    const { openNativePlatform } = await import('../platform/native');
    return openNativePlatform();
  }
  // Só para desenvolver no navegador: fica fora do pacote do app.
  if (import.meta.env.DEV) {
    const { openWebPlatform } = await import('../platform/web');
    return openWebPlatform();
  }
  throw new Error('O Leitor Musical só roda como aplicativo.');
}

export async function openLibrary(): Promise<Library> {
  const { db, files } = await openPlatform();
  await migrate(db);
  return createLibrary(db, files);
}
