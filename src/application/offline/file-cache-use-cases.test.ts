import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { OfflineFileCache } from '@/application/ports/offline-file-cache';
import type { PieceFileRepository } from '@/application/ports/piece-file-repository';
import type { PieceRepository } from '@/application/ports/piece-repository';
import type { FileStorage } from '@/application/ports/file-storage';
import type { PieceFileWithLinks } from '@/domain/repertoire';
import {
  cachePieceFileForOffline,
  isBrowserOnline,
  resolvePieceFileForReading,
} from '@/application/offline/file-cache-use-cases';

function createFileCache(): OfflineFileCache {
  const store = new Map<string, { blob: Blob; meta: { contentHash: string | null } }>();
  return {
    get: async (id) => {
      const entry = store.get(id);
      if (!entry) return null;
      return {
        pieceFileId: id,
        organizationId: 'org-1',
        pieceId: 'piece-1',
        contentHash: entry.meta.contentHash,
        byteSize: entry.blob.size,
        title: 'Score',
        cachedAt: new Date().toISOString(),
      };
    },
    getBlob: async (id) => store.get(id)?.blob ?? null,
    put: async (entry) => {
      store.set(entry.pieceFileId, { blob: entry.blob, meta: { contentHash: entry.contentHash } });
    },
    remove: async (id) => {
      store.delete(id);
    },
    listForOrganization: async () => [],
    isStale: async (id, hash) => {
      const entry = store.get(id);
      return entry ? entry.meta.contentHash !== hash : false;
    },
    clearAll: async () => store.clear(),
  };
}

const sampleFile: PieceFileWithLinks = {
  id: 'file-1',
  organizationId: 'org-1',
  pieceId: 'piece-1',
  kind: 'score',
  storageKey: 'org-1/piece-1/file-1',
  mimeType: 'application/pdf',
  title: 'Score',
  sortOrder: 0,
  originalName: 'score.pdf',
  byteSize: 3,
  contentHash: 'hash-1',
  partLinks: [],
};

function createPieceRepo(): PieceRepository {
  return {
    getById: vi.fn(async () => ({ id: 'piece-1' })),
  } as unknown as PieceRepository;
}

function createFileRepo(file: PieceFileWithLinks = sampleFile): PieceFileRepository {
  return {
    getById: vi.fn(async () => file),
  } as unknown as PieceFileRepository;
}

describe('resolvePieceFileForReading', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true });
  });

  it('returns local data when file is cached', async () => {
    const fileCache = createFileCache();
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'abc',
      byteSize: blob.size,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob,
    });

    const pieceRepo = {
      getById: vi.fn(),
    } as unknown as PieceRepository;

    const fileRepo = {
      getById: vi.fn(),
    } as unknown as PieceFileRepository;

    const fileStorage = {
      getSignedUrl: vi.fn(),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      pieceRepo,
      fileRepo,
      fileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.source).toBe('local');
      if (result.value.source === 'local') {
        expect(result.value.data.byteLength).toBeGreaterThan(0);
      }
    }
    expect(pieceRepo.getById).not.toHaveBeenCalled();
  });

  it('falls through to remote when the cached blob is empty', async () => {
    const fileCache = createFileCache();
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'abc',
      byteSize: 0,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob: new Blob([], { type: 'application/pdf' }),
    });

    const fileStorage = {
      getSignedUrl: vi.fn(async () => 'https://files.test/score.pdf'),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      createFileRepo(),
      fileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({ source: 'remote', url: 'https://files.test/score.pdf' });
    }
  });

  it('fails when offline and not cached', async () => {
    vi.stubGlobal('navigator', { onLine: false });

    const result = await resolvePieceFileForReading(
      {} as PieceRepository,
      {} as PieceFileRepository,
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual({ reason: 'offline_not_cached' });
    }
  });

  it('reports a damaged local copy when offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const fileCache = createFileCache();
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'abc',
      byteSize: 0,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob: new Blob([], { type: 'application/pdf' }),
    });

    const result = await resolvePieceFileForReading(
      {} as PieceRepository,
      {} as PieceFileRepository,
      {} as FileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'offline_copy_damaged' } });
  });

  it('discards the local copy and goes to the server when asked', async () => {
    const fileCache = createFileCache();
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'abc',
      byteSize: blob.size,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob,
    });
    const fileStorage = {
      getSignedUrl: vi.fn(async () => 'https://files.test/score.pdf'),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      createFileRepo(),
      fileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
      { discardLocalCopy: true },
    );

    expect(result).toEqual({
      ok: true,
      value: { source: 'remote', url: 'https://files.test/score.pdf' },
    });
    expect(await fileCache.getBlob('file-1')).toBeNull();
  });

  it('asks the server why the file is hidden when it is not visible', async () => {
    const fileRepo = {
      getById: vi.fn(async () => null),
      explainAccess: vi.fn(async () => ({
        reason: 'file_other_parts' as const,
        filePartNames: ['Violino 2'],
        myPartNames: ['Viola'],
      })),
    } as unknown as PieceFileRepository;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({
      ok: false,
      error: { reason: 'file_other_parts', filePartNames: ['Violino 2'], myPartNames: ['Viola'] },
    });
    expect(fileRepo.explainAccess).toHaveBeenCalledWith('org-1', 'piece-1', 'file-1');
  });

  it('explains a hidden piece without querying the file', async () => {
    const fileRepo = {
      getById: vi.fn(),
      explainAccess: vi.fn(async () => ({
        reason: 'not_in_audience' as const,
        filePartNames: [],
        myPartNames: [],
      })),
    } as unknown as PieceFileRepository;
    const pieceRepo = { getById: vi.fn(async () => null) } as unknown as PieceRepository;

    const result = await resolvePieceFileForReading(
      pieceRepo,
      fileRepo,
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.reason).toBe('not_in_audience');
    }
    expect(fileRepo.getById).not.toHaveBeenCalled();
  });

  it('maps an expired session to session_expired', async () => {
    const fileRepo = {
      getById: vi.fn(async () => null),
      explainAccess: vi.fn(async () => ({
        reason: 'not_authenticated' as const,
        filePartNames: [],
        myPartNames: [],
      })),
    } as unknown as PieceFileRepository;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'session_expired' } });
  });

  it('reports a network failure when not even the explanation arrives', async () => {
    const fileRepo = {
      getById: vi.fn(async () => null),
      explainAccess: vi.fn(async () => 'unreachable' as const),
    } as unknown as PieceFileRepository;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'network' } });
  });

  it('does not guess a reason when the server cannot explain', async () => {
    const fileRepo = {
      getById: vi.fn(async () => sampleFile),
      explainAccess: vi.fn(async () => 'unavailable' as const),
    } as unknown as PieceFileRepository;
    const fileStorage = {
      getSignedUrl: vi.fn(async () => {
        throw new Error('Object not found');
      }),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      fileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'unknown' } });
  });

  it('reports a locked lesson when storage refuses the file', async () => {
    const fileRepo = {
      getById: vi.fn(async () => sampleFile),
      explainAccess: vi.fn(async () => ({
        reason: 'lesson_locked' as const,
        filePartNames: [],
        myPartNames: [],
      })),
    } as unknown as PieceFileRepository;
    const fileStorage = {
      getSignedUrl: vi.fn(async () => {
        throw new Error('Object not found');
      }),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      fileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.reason).toBe('lesson_locked');
    }
  });

  it('reports a missing object when access is fine but storage has no file', async () => {
    const fileRepo = {
      getById: vi.fn(async () => sampleFile),
      explainAccess: vi.fn(async () => ({ reason: 'ok' as const, filePartNames: [], myPartNames: [] })),
    } as unknown as PieceFileRepository;
    const fileStorage = {
      getSignedUrl: vi.fn(async () => {
        throw new Error('Object not found');
      }),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      fileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'storage_missing' } });
  });

  it('reports a network failure when the signed URL request fails with access fine', async () => {
    const fileRepo = {
      getById: vi.fn(async () => sampleFile),
      explainAccess: vi.fn(async () => ({ reason: 'ok' as const, filePartNames: [], myPartNames: [] })),
    } as unknown as PieceFileRepository;
    const fileStorage = {
      getSignedUrl: vi.fn(async () => {
        throw new Error('Failed to fetch');
      }),
    } as unknown as FileStorage;

    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      fileRepo,
      fileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'network' } });
  });

  it('refuses a file that is not a score', async () => {
    const result = await resolvePieceFileForReading(
      createPieceRepo(),
      createFileRepo({ ...sampleFile, kind: 'audio' }),
      {} as FileStorage,
      createFileCache(),
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result).toEqual({ ok: false, error: { reason: 'not_a_score' } });
  });
});

describe('cachePieceFileForOffline', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('navigator', { onLine: true });
  });

  it('skips download when the cached file is still fresh', async () => {
    const fileCache = createFileCache();
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'hash-1',
      byteSize: blob.size,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob,
    });

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const fileStorage = {
      getSignedUrl: vi.fn(),
    } as unknown as FileStorage;

    const result = await cachePieceFileForOffline(
      createPieceRepo(),
      createFileRepo(),
      fileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(true);
    expect(fileStorage.getSignedUrl).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads again when the cached file is stale', async () => {
    const fileCache = createFileCache();
    const blob = new Blob(['old'], { type: 'application/pdf' });
    await fileCache.put({
      pieceFileId: 'file-1',
      organizationId: 'org-1',
      pieceId: 'piece-1',
      contentHash: 'old-hash',
      byteSize: blob.size,
      title: 'Score',
      cachedAt: new Date().toISOString(),
      blob,
    });

    const fetchMock = vi.fn(async () => ({
      ok: true,
      blob: async () => new Blob(['pdf'], { type: 'application/pdf' }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const fileStorage = {
      getSignedUrl: vi.fn(async () => 'https://files.test/score.pdf'),
    } as unknown as FileStorage;

    const result = await cachePieceFileForOffline(
      createPieceRepo(),
      createFileRepo({ ...sampleFile, contentHash: null }),
      fileStorage,
      fileCache,
      'org-1',
      'piece-1',
      'file-1',
    );

    expect(result.ok).toBe(true);
    expect(fileStorage.getSignedUrl).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalled();
    expect(await fileCache.getBlob('file-1')).not.toBeNull();
  });
});

describe('isBrowserOnline', () => {
  it('returns navigator.onLine when available', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(isBrowserOnline()).toBe(false);
  });
});
