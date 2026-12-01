import { isEventCancelled, type EventListItem } from "./event";
import type { EventKind } from "./event-type";

/**
 * Lembretes locais (no aparelho) antes dos eventos da agenda.
 *
 * Entrada pensada para o que existe offline no snapshot da agenda
 * (`CachedAgendaSnapshot`): `eventsJson` traz `EventListItem[]` e `audienceJson`
 * traz `myMusicianId` + `memberGroupIds` (ver `AssociableAudience`).
 *
 * O snapshot NÃO guarda as ausências individuais — só `allParticipantsAbsent`
 * por evento. Por isso as ausências do usuário entram como parâmetro opcional
 * (`absentEventIds`); sem ele, apenas `allParticipantsAbsent` é considerado.
 */

export type ReminderMode = "notification" | "alarm";

export type ReminderPreferences = {
  enabled: boolean;
  /** Antecedências em minutos (ex.: 15, 60, 1440). Valores inválidos são ignorados. */
  leadTimesMinutes: number[];
  eventKinds: EventKind[];
  mode: ReminderMode;
};

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  enabled: true,
  leadTimesMinutes: [60],
  eventKinds: ["rehearsal", "service", "class", "special"],
  mode: "notification",
};

/** Quem o usuário é dentro da organização (subconjunto de `AssociableAudience`). */
export type ReminderAudience = {
  myMusicianId: string | null;
  memberGroupIds: readonly string[];
};

export type ReminderEvent = Pick<
  EventListItem,
  | "id"
  | "typeName"
  | "typeKind"
  | "title"
  | "startsAt"
  | "location"
  | "groups"
  | "musicians"
  | "cancelledAt"
  | "allParticipantsAbsent"
>;

export type PlannedReminder = {
  /** Inteiro positivo de 31 bits, estável para (eventId, leadTimeMinutes). */
  id: number;
  eventId: string;
  organizationId: string;
  leadTimeMinutes: number;
  fireAt: string;
  eventStartsAt: string;
  title: string;
  body: string;
  mode: ReminderMode;
};

export type PlanEventRemindersInput = {
  events: readonly ReminderEvent[];
  prefs: ReminderPreferences;
  organizationId: string;
  userId: string;
  audience: ReminderAudience;
  now: Date;
  /** Eventos em que o usuário está marcado ausente (não vem no cache offline). */
  absentEventIds?: Iterable<string>;
  /** Fuso para o horário exibido no corpo; padrão: fuso do aparelho. */
  timeZone?: string;
  horizonDays?: number;
  maxReminders?: number;
};

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const KIND_LABEL: Record<EventKind, string> = {
  rehearsal: "Ensaio",
  service: "Culto",
  class: "Aula",
  special: "Evento",
};

/** FNV-1a 32 bits. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Id determinístico para o lembrete (Android exige int32). Fica em [1, 2^31 - 1].
 */
export function reminderNotificationId(
  eventId: string,
  leadTimeMinutes: number,
): number {
  const id = fnv1a(`${eventId}:${leadTimeMinutes}`) & 0x7fffffff;
  return id === 0 ? 1 : id;
}

export function formatReminderLeadTime(minutes: number): string {
  if (minutes === 0) {
    return "agora";
  }
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    if (days === 1) {
      return "amanhã";
    }
    return `em ${days} dias`;
  }
  if (minutes % 60 === 0) {
    return `em ${minutes / 60} h`;
  }
  if (minutes > 60) {
    return `em ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }
  return `em ${minutes} min`;
}

function isUserInAudience(
  event: ReminderEvent,
  userId: string,
  audience: ReminderAudience,
): boolean {
  if (
    event.musicians.some(
      (musician) =>
        musician.userId === userId ||
        (audience.myMusicianId != null &&
          musician.id === audience.myMusicianId),
    )
  ) {
    return true;
  }
  const memberGroups = new Set(audience.memberGroupIds);
  return event.groups.some((group) => memberGroups.has(group.id));
}

function normalizeLeadTimes(leadTimes: readonly number[]): number[] {
  const valid = leadTimes.filter(
    (value) => Number.isInteger(value) && value >= 0,
  );
  return [...new Set(valid)];
}

function formatTime(date: Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

function buildTexts(
  event: ReminderEvent,
  startsAt: Date,
  leadTimeMinutes: number,
  timeZone: string | undefined,
): { title: string; body: string } {
  const label =
    event.title?.trim() || event.typeName.trim() || KIND_LABEL[event.typeKind];
  const title = `${label} ${formatReminderLeadTime(leadTimeMinutes)}`;
  const parts = [`Às ${formatTime(startsAt, timeZone)}`];
  const location = event.location?.trim();
  if (location) {
    parts.push(location);
  }
  return { title, body: parts.join(" · ") };
}

export function planEventReminders(
  input: PlanEventRemindersInput,
): PlannedReminder[] {
  const {
    events,
    prefs,
    organizationId,
    userId,
    audience,
    now,
    absentEventIds,
    timeZone,
    horizonDays = 14,
    maxReminders = 60,
  } = input;

  if (!prefs.enabled || maxReminders <= 0) {
    return [];
  }
  const leadTimes = normalizeLeadTimes(prefs.leadTimesMinutes);
  if (leadTimes.length === 0) {
    return [];
  }

  const kinds = new Set(prefs.eventKinds);
  const absent = new Set(absentEventIds ?? []);
  const nowMs = now.getTime();
  const horizonMs = nowMs + horizonDays * DAY_MS;
  const reminders: PlannedReminder[] = [];

  for (const event of events) {
    if (isEventCancelled(event)) continue;
    if (!kinds.has(event.typeKind)) continue;
    if (event.allParticipantsAbsent || absent.has(event.id)) continue;
    if (!isUserInAudience(event, userId, audience)) continue;

    const startsAt = new Date(event.startsAt);
    const startsAtMs = startsAt.getTime();
    if (Number.isNaN(startsAtMs)) continue;

    for (const leadTimeMinutes of leadTimes) {
      const fireAtMs = startsAtMs - leadTimeMinutes * MINUTE_MS;
      if (fireAtMs <= nowMs || fireAtMs > horizonMs) continue;
      const { title, body } = buildTexts(
        event,
        startsAt,
        leadTimeMinutes,
        timeZone,
      );
      reminders.push({
        id: reminderNotificationId(event.id, leadTimeMinutes),
        eventId: event.id,
        organizationId,
        leadTimeMinutes,
        fireAt: new Date(fireAtMs).toISOString(),
        eventStartsAt: startsAt.toISOString(),
        title,
        body,
        mode: prefs.mode,
      });
    }
  }

  reminders.sort((a, b) => a.fireAt.localeCompare(b.fireAt) || a.id - b.id);
  return reminders.slice(0, maxReminders);
}
