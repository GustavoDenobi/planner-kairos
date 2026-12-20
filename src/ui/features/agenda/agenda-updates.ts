import type { AssignedPracticeTaskItem } from '@/application/practice';
import type { ViewEntry } from '@/application/offline/view-changes';
import type { EventListItem, MusicianBirthdayItem } from '@/domain/agenda';
import { eventDisplayTitle, isEventCancelled } from '@/domain/agenda';
import {
  addDays,
  formatEventTime,
  groupAgendaItemsByDay,
  isSameDay,
  startOfDay,
} from '@/ui/features/agenda/agenda-date';
import { buildAgendaPracticeTaskItems } from '@/ui/features/agenda/agenda-practice-tasks';

const IMPORTANT_DAYS_AHEAD = 7;

export type AgendaView = {
  events: EventListItem[];
  birthdays: MusicianBirthdayItem[];
  tasks: AssignedPracticeTaskItem[];
};

export const eventEntryKey = (id: string) => `event:${id}`;
export const taskEntryKey = (key: string) => `task:${key}`;
export const birthdayEntryKey = (item: MusicianBirthdayItem) =>
  `birthday:${item.musicianId}:${item.date}`;

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

function eventContent(event: EventListItem) {
  return {
    type: [event.typeId, event.typeName, event.typeKind, event.typeColor],
    title: event.title,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    location: event.location,
    programCount: event.programCount,
    recurring: event.recurrenceId !== null,
    cancelled: isEventCancelled(event),
    allAbsent: event.allParticipantsAbsent,
    groups: [...event.groups].sort(byId).map((group) => [group.id, group.name]),
    musicians: [...event.musicians].sort(byId).map((musician) => [musician.id, musician.fullName]),
  };
}

/** Os itens da semana na ordem da tela, com só o que aparece em cada cartão. */
export function describeAgendaView(
  view: AgendaView,
  range: { from: Date; to: Date },
  showTasks: boolean,
): ViewEntry[] {
  const tasks = showTasks ? buildAgendaPracticeTaskItems(view.tasks, range) : [];
  return groupAgendaItemsByDay(view.events, view.birthdays, tasks).flatMap((day) => {
    const slot = day.date.toISOString();
    return [
      ...day.birthdays.map((item) => ({
        key: birthdayEntryKey(item),
        slot,
        content: [item.fullName, item.ageTurning],
      })),
      ...day.tasks.map((item) => ({ key: taskEntryKey(item.key), slot, content: item })),
      ...day.events.map((event) => ({
        key: eventEntryKey(event.id),
        slot,
        content: eventContent(event),
      })),
    ];
  });
}

function dayLabel(date: Date, now: Date): string {
  if (isSameDay(date, now)) {
    return 'hoje';
  }
  if (isSameDay(date, addDays(now, 1))) {
    return 'amanhã';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
}

/** O que basta para dizer por extenso uma mudança de horário, local ou cancelamento. */
export type ScheduledEvent = Pick<
  EventListItem,
  'id' | 'title' | 'typeName' | 'startsAt' | 'endsAt' | 'location' | 'cancelledAt'
>;

function describeEventChange(
  before: ScheduledEvent,
  after: ScheduledEvent | undefined,
  now: Date,
): string | null {
  const start = new Date(before.startsAt);
  const day = dayLabel(start, now);
  const title = eventDisplayTitle(before, { name: before.typeName });

  if (!after) {
    return isEventCancelled(before) ? null : `${title} (${day}) saiu desta semana da agenda`;
  }
  if (isEventCancelled(before) !== isEventCancelled(after)) {
    return isEventCancelled(after)
      ? `${title} (${day}): cancelado`
      : `${title} (${day}): não está mais cancelado`;
  }
  if (before.startsAt !== after.startsAt || before.endsAt !== after.endsAt) {
    const oldTime = formatEventTime(before.startsAt, before.endsAt);
    const newTime = formatEventTime(after.startsAt, after.endsAt);
    const newStart = new Date(after.startsAt);
    if (!isSameDay(start, newStart)) {
      return `${title}: ${day}, ${oldTime} → ${dayLabel(newStart, now)}, ${newTime}`;
    }
    return oldTime === newTime ? null : `${title} (${day}): ${oldTime} → ${newTime}`;
  }
  if ((before.location ?? '') !== (after.location ?? '')) {
    return after.location
      ? `${title} (${day}): novo local, ${after.location}`
      : `${title} (${day}): sem local definido`;
  }
  return null;
}

/** Horário, local e cancelamento dos próximos dias, por extenso. `null` se nada disso mudou. */
export function describeImportantAgendaChanges(
  before: ScheduledEvent[],
  after: ScheduledEvent[],
  now = new Date(),
): string | null {
  const from = startOfDay(now);
  const to = addDays(from, IMPORTANT_DAYS_AHEAD + 1);
  const isSoon = (event: ScheduledEvent | undefined) => {
    const start = event ? new Date(event.startsAt) : null;
    return start !== null && start >= from && start < to;
  };
  const afterById = new Map(after.map((event) => [event.id, event]));

  const messages = before
    .filter((event) => isSoon(event) || isSoon(afterById.get(event.id)))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .map((event) => describeEventChange(event, afterById.get(event.id), now))
    .filter((message): message is string => message !== null);

  if (messages.length === 0) {
    return null;
  }
  const others = messages.length - 1;
  if (others === 0) {
    return messages[0];
  }
  return `${messages[0]} · e mais ${others} ${others === 1 ? 'mudança' : 'mudanças'}`;
}
