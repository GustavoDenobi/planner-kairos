import type { ViewEntry } from '@/application/offline/view-changes';
import type { PracticeTaskList } from '@/application/practice';
import type { EventListItem } from '@/domain/agenda';
import { addDays, startOfDay } from '@/ui/features/agenda/agenda-date';
import { describeAgendaView } from '@/ui/features/agenda/agenda-updates';
import {
  describePracticeTaskEntries,
  pendingPracticeTasks,
  type PracticeTaskEntry,
} from '@/ui/features/practice/practice-task-updates';

const UPCOMING_LIMIT = 8;
const TASKS_LIMIT = 5;

/** Os eventos de hoje e os próximos que cabem no Início. */
export function selectHomeEvents(events: EventListItem[], now: Date) {
  const visible = events
    .filter((event) => !event.allParticipantsAbsent)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const tomorrow = addDays(startOfDay(now), 1);
  return {
    today: visible.filter((event) => new Date(event.startsAt) < tomorrow),
    upcoming: visible
      .filter((event) => new Date(event.startsAt) >= tomorrow)
      .slice(0, UPCOMING_LIMIT),
  };
}

export function selectHomeTasks(list: PracticeTaskList, now: Date): PracticeTaskEntry[] {
  return pendingPracticeTasks(list, now).slice(0, TASKS_LIMIT);
}

/** Só o que aparece no cartão: mudança fora dele não gera aviso. */
export function describeHomeEvents(events: EventListItem[], now: Date): ViewEntry[] {
  const { today, upcoming } = selectHomeEvents(events, now);
  const from = startOfDay(now);
  return describeAgendaView(
    { events: [...today, ...upcoming], birthdays: [], tasks: [] },
    { from, to: addDays(from, 8) },
    false,
  );
}

export function describeHomeTasks(list: PracticeTaskList, now: Date): ViewEntry[] {
  return describePracticeTaskEntries(selectHomeTasks(list, now), () => 'tasks');
}
