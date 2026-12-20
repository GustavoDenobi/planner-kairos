import { describe, expect, it, vi } from 'vitest';
import type { NotificationRepository } from '@/application/ports/notification-repository';
import type { PushDevice } from '@/application/ports/push-device';
import type { Notification } from '@/domain/notifications';
import { createNotificationUseCases, NOTIFICATIONS_PAGE_SIZE } from '@/application/notifications';

const HOUR = 60 * 60 * 1000;

function notice(index: number, ageMs: number): Notification {
  return {
    id: `n${index}`,
    updatedAt: new Date(Date.now() - ageMs).toISOString(),
  } as Notification;
}

/** Responde como a consulta real: mais recentes primeiro, com os mesmos filtros. */
function setup(stored: Notification[]) {
  const list = vi.fn<NotificationRepository['list']>(async (_org, options) =>
    [...stored]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
      .filter((item) => !options.before || item.updatedAt < options.before)
      .filter((item) => !options.since || item.updatedAt >= options.since)
      .slice(options.offset ?? 0, (options.offset ?? 0) + options.limit),
  );
  const useCases = createNotificationUseCases({
    notificationRepo: { list } as unknown as NotificationRepository,
    pushDevice: {} as PushDevice,
  });
  return { list, useCases };
}

async function recent(stored: Notification[]) {
  const result = await setup(stored).useCases.listRecent('org-1');
  if (!result.ok) {
    throw new Error('falhou');
  }
  return result.value;
}

describe('listRecent', () => {
  it('keeps the latest page when the last week had few notices', async () => {
    const stored = Array.from({ length: 50 }, (_, i) => notice(i, (i + 1) * 48 * HOUR));
    const page = await recent(stored);
    expect(page.items).toHaveLength(NOTIFICATIONS_PAGE_SIZE);
    expect(page.items.length).toBeGreaterThanOrEqual(20);
    expect(page.hasMore).toBe(true);
  });

  it('keeps the whole week when it has more than one page', async () => {
    const week = Array.from({ length: 450 }, (_, i) => notice(i, (i + 1) * 0.3 * HOUR));
    const old = [notice(900, 8 * 24 * HOUR), notice(901, 9 * 24 * HOUR)];
    const page = await recent([...week, ...old]);
    expect(page.items.map((item) => item.id)).toEqual(week.map((item) => item.id));
    expect(page.hasMore).toBe(true);
  });

  it('does not lose notices with the same time', async () => {
    const same = new Date(Date.now() - HOUR).toISOString();
    const week = Array.from({ length: 260 }, (_, i) => ({ ...notice(i, 0), updatedAt: same }));
    const page = await recent(week);
    expect(new Set(page.items.map((item) => item.id)).size).toBe(260);
    expect(page.hasMore).toBe(false);
  });

  it('returns everything when there is less than one page', async () => {
    const page = await recent([notice(1, HOUR), notice(2, 90 * 24 * HOUR)]);
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(false);
  });

  it('reports a failure instead of an empty list', async () => {
    const { list, useCases } = setup([]);
    list.mockRejectedValueOnce(new Error('Failed to fetch'));
    expect(await useCases.listRecent('org-1')).toEqual({ ok: false, error: 'request_failed' });
  });
});
