import { describe, expect, it } from 'vitest';
import type { CachedScreen, OfflineScreenCache } from '@/application/ports/offline-screen-cache';
import type { PracticeTaskList } from '@/application/practice';
import type { PracticeSubmission, PracticeTask } from '@/domain/practice';
import { resolvePracticeTaskStudentProgress } from '@/domain/practice';
import {
  getNoticesCopy,
  getPracticeTasksCopy,
  isTasksCopyOutdated,
  noteOwnTaskChange,
  saveNoticesCopy,
  savePracticeTasksCopy,
} from './screen-copy-use-cases';

function memoryCache(): OfflineScreenCache {
  const screens = new Map<string, CachedScreen>();
  return {
    get: async (org, user, name) => screens.get(`${org}:${user}:${name}`) ?? null,
    put: async (org, user, name, screen) => {
      screens.set(`${org}:${user}:${name}`, screen);
    },
    clearAll: async () => screens.clear(),
  };
}

const DUE = '2026-12-10T12:00:00.000Z';
const task = {
  id: 't1',
  title: 'Escala',
  cadence: 'once',
  daily: null,
  dueAt: DUE,
  acceptLateSubmissions: true,
  closedAt: null,
} as unknown as PracticeTask;

function listWith(submissions: PracticeSubmission[]): PracticeTaskList {
  return {
    canCreate: false,
    managed: [],
    assigned: [
      {
        task,
        progress: resolvePracticeTaskStudentProgress({
          task,
          submissions,
          now: new Date('2026-12-08T12:00:00.000Z'),
        }),
      },
    ],
  };
}

describe('cópia das tarefas', () => {
  it('belongs to one person in one organization', async () => {
    const cache = memoryCache();
    await savePracticeTasksCopy(cache, 'org', 'ana', listWith([]));
    expect(await getPracticeTasksCopy(cache, 'org', 'bruno')).toBeNull();
    expect(await getPracticeTasksCopy(cache, 'other', 'ana')).toBeNull();
    expect((await getPracticeTasksCopy(cache, 'org', 'ana'))?.list.assigned).toHaveLength(1);
  });

  it('shows as late a task whose deadline passed after the copy', async () => {
    const cache = memoryCache();
    await savePracticeTasksCopy(cache, 'org', 'ana', listWith([]));
    const status = async (now: string) =>
      (await getPracticeTasksCopy(cache, 'org', 'ana', new Date(now)))?.list.assigned[0]?.progress
        .status;
    expect(await status('2026-12-09T12:00:00.000Z')).toBe('pending');
    expect(await status('2026-12-11T12:00:00.000Z')).toBe('late');
  });

  it('keeps a delivered task as delivered after the deadline', async () => {
    const cache = memoryCache();
    const submission = {
      id: 's1',
      attempt: 1,
      status: 'submitted',
      submittedAt: '2026-12-08T10:00:00.000Z',
    } as PracticeSubmission;
    await savePracticeTasksCopy(cache, 'org', 'ana', listWith([submission]));
    const copy = await getPracticeTasksCopy(cache, 'org', 'ana', new Date('2026-12-12T00:00:00Z'));
    expect(copy?.list.assigned[0]?.progress.status).toBe('submitted');
  });

  it('is outdated after a change made on this device', () => {
    const before = new Date(Date.now() - 1000).toISOString();
    noteOwnTaskChange();
    expect(isTasksCopyOutdated(before)).toBe(true);
    expect(isTasksCopyOutdated(new Date(Date.now() + 1000).toISOString())).toBe(false);
  });
});

describe('cópia dos avisos', () => {
  it('returns what was saved', async () => {
    const cache = memoryCache();
    const copy = { enabled: true, unreadByOrg: { org: 2 }, recent: { items: [], hasMore: false } };
    await saveNoticesCopy(cache, 'org', 'ana', copy);
    expect(await getNoticesCopy(cache, 'org', 'ana')).toEqual(copy);
  });

  it('treats an unreadable copy as no copy, and a full disk as no error', async () => {
    const broken: OfflineScreenCache = {
      get: async () => ({ json: '{', cachedAt: DUE }),
      put: async () => {
        throw new Error('QuotaExceededError');
      },
      clearAll: async () => {},
    };
    expect(await getNoticesCopy(broken, 'org', 'ana')).toBeNull();
    await expect(
      saveNoticesCopy(broken, 'org', 'ana', { enabled: true, unreadByOrg: {}, recent: null }),
    ).resolves.toBeUndefined();
  });
});
