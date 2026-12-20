import { describe, expect, it } from 'vitest';
import type { EventListItem } from '@/domain/agenda';
import type { Notification } from '@/domain/notifications';
import { compareViews } from '@/application/offline/view-changes';
import { joinNotices, withNoticesRead } from '@/ui/features/notifications/notice-updates';
import { describeHomeEvents, selectHomeEvents } from './home-updates';

const NOW = new Date(2026, 11, 20, 9);

function event(id: string, day: number, hour = 19, extra: Partial<EventListItem> = {}) {
  return {
    id,
    title: id,
    typeId: 't',
    typeName: 'Ensaio',
    startsAt: new Date(2026, 11, day, hour).toISOString(),
    endsAt: null,
    location: null,
    cancelledAt: null,
    recurrenceId: null,
    allParticipantsAbsent: false,
    programCount: 0,
    groups: [],
    musicians: [],
    ...extra,
  } as unknown as EventListItem;
}

describe('eventos do Início', () => {
  it('splits today from the next days, in order', () => {
    const { today, upcoming } = selectHomeEvents(
      [event('d', 23), event('b', 20, 20), event('a', 20, 10), event('x', 21, 9, { allParticipantsAbsent: true })],
      NOW,
    );
    expect(today.map((item) => item.id)).toEqual(['a', 'b']);
    expect(upcoming.map((item) => item.id)).toEqual(['d']);
  });

  it('ignores changes outside the visible limit', () => {
    const base = Array.from({ length: 9 }, (_, i) => event(`e${i}`, 21, 8 + i));
    const changed = base.map((item, i) => (i === 8 ? { ...item, title: 'novo' } : item));
    const visible = base.map((item, i) => (i === 0 ? { ...item, title: 'novo' } : item));
    const compare = (next: EventListItem[]) =>
      compareViews(describeHomeEvents(base, NOW), describeHomeEvents(next, NOW)).kind;
    expect(compare(changed)).toBe('same');
    expect(compare(visible)).toBe('inPlace');
  });
});

describe('avisos', () => {
  const item = (id: string, readAt: string | null = null) => ({ id, readAt }) as Notification;

  it('keeps older notices after the recent ones, without repeating', () => {
    const joined = joinNotices([item('3'), item('2', 'x')], [item('2'), item('1')]);
    expect(joined).toEqual([item('3'), item('2', 'x'), item('1')]);
  });

  it('marks as read only what was not read yet', () => {
    expect(withNoticesRead([item('1'), item('2', 'antes'), item('3')], new Set(['1', '2']), 'agora'))
      .toEqual([item('1', 'agora'), item('2', 'antes'), item('3')]);
  });
});
