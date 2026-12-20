import { describe, expect, it } from 'vitest';
import { compareViews } from '@/application/offline/view-changes';
import type { EventListItem } from '@/domain/agenda';
import { describeAgendaView, describeImportantAgendaChanges } from './agenda-updates';

const now = new Date(2026, 11, 21, 10);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
const range = { from: new Date(2026, 11, 20), to: new Date(2026, 11, 27) };

function event(overrides: Partial<EventListItem> = {}): EventListItem {
  return {
    id: 'e1',
    typeId: 't1',
    typeName: 'Ensaio',
    typeKind: 'rehearsal',
    typeColor: null,
    title: 'Ensaio geral',
    startsAt: at(21, 19),
    endsAt: null,
    location: 'Sala 1',
    programCount: 0,
    createdBy: 'u1',
    groups: [],
    musicians: [],
    recurrenceId: null,
    isException: false,
    cancelledAt: null,
    allParticipantsAbsent: false,
    ...overrides,
  };
}

const important = (before: EventListItem[], after: EventListItem[]) =>
  describeImportantAgendaChanges(before, after, now);
const view = (events: EventListItem[]) =>
  describeAgendaView({ events, birthdays: [], tasks: [] }, range, true);

describe('describeImportantAgendaChanges', () => {
  it.each<[string, Partial<EventListItem>, string]>([
    ['horário', { startsAt: at(21, 20) }, 'Ensaio geral (hoje): 19:00 → 20:00'],
    ['dia', { startsAt: at(22, 19) }, 'Ensaio geral: hoje, 19:00 → amanhã, 19:00'],
    ['local', { location: 'Teatro' }, 'Ensaio geral (hoje): novo local, Teatro'],
    ['cancelamento', { cancelledAt: at(21, 9) }, 'Ensaio geral (hoje): cancelado'],
  ])('diz por extenso a mudança de %s', (_name, change, message) => {
    expect(important([event()], [event(change)])).toBe(message);
  });

  it('conta as demais mudanças', () => {
    const other = event({ id: 'e2', startsAt: at(23, 19) });
    expect(
      important([event(), other], [event({ location: null }), { ...other, location: 'Teatro' }]),
    ).toBe('Ensaio geral (hoje): sem local definido · e mais 1 mudança');
  });

  it('avisa quando o evento some', () => {
    expect(important([event()], [])).toBe('Ensaio geral (hoje) saiu desta semana da agenda');
  });

  it('cala sobre título, programa, evento novo e datas distantes ou passadas', () => {
    expect(important([event()], [event({ title: 'Outro', programCount: 3 })])).toBeNull();
    expect(important([], [event()])).toBeNull();
    const far = event({ startsAt: at(30, 19) });
    expect(important([far], [{ ...far, location: 'X' }])).toBeNull();
    const past = event({ startsAt: at(20, 19) });
    expect(important([past], [{ ...past, location: 'X' }])).toBeNull();
  });
});

describe('describeAgendaView', () => {
  it('a ordem em que grupos e eventos simultâneos chegam não conta como mudança', () => {
    const groups = [
      { id: 'g1', name: 'Coro', kind: 'other' as const },
      { id: 'g2', name: 'Orquestra', kind: 'other' as const },
    ];
    const a = event({ groups });
    const b = event({ id: 'e2' });
    expect(
      compareViews(view([a, b]), view([b, { ...a, groups: [...groups].reverse() }])).kind,
    ).toBe('same');
  });

  it('horário no mesmo lugar é troca de texto; outro dia muda a disposição', () => {
    expect(compareViews(view([event()]), view([event({ startsAt: at(21, 20) })])).kind).toBe('inPlace');
    expect(compareViews(view([event()]), view([event({ startsAt: at(22, 19) })])).kind).toBe('layout');
  });
});
