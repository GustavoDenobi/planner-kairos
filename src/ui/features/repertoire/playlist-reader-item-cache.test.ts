import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}));

vi.mock('@/ui/features/repertoire/pdf-load', () => ({
  resolvePdfDocument: vi.fn(),
  openPdfDocument: vi.fn(),
}));

import {
  PlaylistItemCache,
  PlaylistItemOpenError,
  type CachedPlaylistItem,
} from './playlist-reader-item-cache';

function fakeItem(numPages: number): CachedPlaylistItem {
  return {
    downloadUrl: null,
    annotations: [],
    navigationShortcuts: [],
    tocEntries: [],
    measureLayout: { systems: {},
      boundaries: {}, bars: {}, measures: {}, jumps: [] },
    numPages,
    pdfDocument: { numPages } as CachedPlaylistItem['pdfDocument'],
    isCachedLocally: true,
  };
}

describe('PlaylistItemCache', () => {
  it('returns null when the loader throws instead of leaving the request hanging', async () => {
    const cache = new PlaylistItemCache();

    const first = await cache.load(0, async () => {
      throw new Error('worker failed');
    });
    const second = await cache.load(0, async () => fakeItem(2));

    expect(first).toBeNull();
    expect(second).toEqual(fakeItem(2));
    expect(cache.get(0)).toEqual(fakeItem(2));
  });

  it('starts a fresh load when the in-flight request was aborted', async () => {
    const cache = new PlaylistItemCache();
    const aborted = new AbortController();
    let finishAborted: (value: CachedPlaylistItem | null) => void = () => {};
    const abortedLoader = () =>
      new Promise<CachedPlaylistItem | null>((resolve) => {
        finishAborted = resolve;
      });

    const abortedLoad = cache.load(0, abortedLoader, aborted.signal);
    aborted.abort();

    const replacement = await cache.load(0, async () => fakeItem(4), new AbortController().signal);
    finishAborted(fakeItem(9));
    await abortedLoad;

    expect(replacement).toEqual(fakeItem(4));
    expect(cache.get(0)).toEqual(fakeItem(4));
  });

  it('reuses an in-flight load for the same index', async () => {
    const cache = new PlaylistItemCache();
    let calls = 0;

    const loader = async () => {
      calls += 1;
      return fakeItem(1);
    };

    const [first, second] = await Promise.all([
      cache.load(0, loader),
      cache.load(0, loader),
    ]);

    expect(calls).toBe(1);
    expect(first).toEqual(fakeItem(1));
    expect(second).toEqual(fakeItem(1));
  });
});

describe('PlaylistItemCache failures', () => {
  it('remembers why an item did not open and clears it on the next load', async () => {
    const cache = new PlaylistItemCache();

    const failed = await cache.load(0, async () => {
      throw new PlaylistItemOpenError({ reason: 'lesson_locked' });
    });
    expect(failed).toBeNull();
    expect(cache.failureFor(0)).toEqual({ reason: 'lesson_locked' });

    const opened = await cache.load(0, async () => fakeItem(2));
    expect(opened).toEqual(fakeItem(2));
    expect(cache.failureFor(0)).toBeNull();
  });

  it('records unexpected errors as unknown', async () => {
    const cache = new PlaylistItemCache();
    await cache.load(3, async () => {
      throw new Error('boom');
    });
    expect(cache.failureFor(3)).toEqual({ reason: 'unknown' });
  });
});
