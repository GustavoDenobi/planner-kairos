import { sameContent, type ViewEntry } from '@/application/offline/view-changes';
import type { EventDetail, ProgramItemDetail } from '@/domain/agenda';
import { formatProgramUnitsSummary, isEventCancelled } from '@/domain/agenda';

export const EVENT_HEADER_KEY = 'header';
export const EVENT_NOTES_KEY = 'notes';

/** Salvar a programação recria os itens com outros ids: a obra e a repetição dela identificam a linha. */
export function programEntryKeys(program: ProgramItemDetail[]): string[] {
  const seen = new Map<string, number>();
  return program.map((item) => {
    const count = (seen.get(item.pieceId) ?? 0) + 1;
    seen.set(item.pieceId, count);
    return `program:${item.pieceId}:${count}`;
  });
}

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

/** As partes da tela do evento, na ordem em que aparecem. */
export function describeEventDetail(event: EventDetail): ViewEntry[] {
  const keys = programEntryKeys(event.program);
  return [
    {
      key: EVENT_HEADER_KEY,
      slot: 'event',
      content: {
        type: [event.type.name, event.type.kind, event.type.color],
        title: event.title,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        cancelled: isEventCancelled(event),
        recurring: event.recurrenceId !== null,
        isException: event.isException,
        groups: [...event.groups].sort(byId).map((group) => [group.id, group.name]),
        musicians: [...event.musicians]
          .sort(byId)
          .map((musician) => [musician.id, musician.fullName]),
      },
    },
    ...(event.notes ? [{ key: EVENT_NOTES_KEY, slot: 'event', content: event.notes }] : []),
    ...event.program.map((item, index) => ({
      key: keys[index],
      slot: 'program',
      content: {
        title: item.pieceTitle,
        deleted: item.pieceDeleted,
        category: item.pieceCategory,
        notes: item.notes,
        status: item.status,
        units: formatProgramUnitsSummary(item.units),
      },
    })),
  ];
}

/** Mantém os objetos que não mudaram, para só a parte alterada da tela reagir. */
export function reuseUnchangedParts(current: EventDetail, next: EventDetail): EventDetail {
  return {
    ...next,
    program: sameContent(current.program, next.program) ? current.program : next.program,
    groups: sameContent(current.groups, next.groups) ? current.groups : next.groups,
    musicians: sameContent(current.musicians, next.musicians) ? current.musicians : next.musicians,
  };
}
