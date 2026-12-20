import type { EventDetail } from '@/domain/agenda';
import { toDatetimeLocalValue } from '@/ui/features/agenda/agenda-date';

export type EventForm = {
  typeId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  notes: string;
  groupIds: string[];
  musicianIds: string[];
};

/** `base`: o evento como estava quando cada campo foi preenchido. */
export type EventFormDraft = { form: EventForm; base: EventForm };

const FIELD_LABELS: Record<keyof EventForm, string> = {
  typeId: 'Tipo',
  title: 'Título',
  startsAt: 'Início',
  endsAt: 'Término',
  notes: 'Observações',
  groupIds: 'Grupos',
  musicianIds: 'Músicos',
};
const FIELDS = Object.keys(FIELD_LABELS) as (keyof EventForm)[];

export function toEventForm(event: EventDetail): EventForm {
  return {
    typeId: event.typeId,
    title: event.title ?? '',
    startsAt: toDatetimeLocalValue(event.startsAt),
    endsAt: event.endsAt ? toDatetimeLocalValue(event.endsAt) : '',
    notes: event.notes ?? '',
    groupIds: event.groups.map((group) => group.id),
    musicianIds: event.musicians.map((musician) => musician.id),
  };
}

export function newEventFormDraft(event: EventDetail): EventFormDraft {
  const form = toEventForm(event);
  return { form, base: form };
}

function sameField(a: string | string[], b: string | string[]): boolean {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((id) => b.includes(id))
    : a === b;
}

export function isEventFormDirty({ form, base }: EventFormDraft): boolean {
  return FIELDS.some((field) => !sameField(form[field], base[field]));
}

/**
 * Traz o evento atual para o formulário sem mexer no que a pessoa alterou. `conflicts`:
 * campos que ela e outra pessoa mudaram, cada uma de um jeito.
 */
export function mergeEventForm(
  { form, base }: EventFormDraft,
  event: EventDetail,
): { draft: EventFormDraft; conflicts: string[] } {
  const next = toEventForm(event);
  const merged = { form: { ...form }, base: { ...base } };
  const conflicts: string[] = [];

  function mergeField<K extends keyof EventForm>(field: K) {
    if (sameField(form[field], base[field])) {
      merged.form[field] = next[field];
      merged.base[field] = next[field];
    } else if (sameField(form[field], next[field])) {
      merged.base[field] = next[field];
    } else if (!sameField(base[field], next[field])) {
      conflicts.push(FIELD_LABELS[field]);
    }
  }
  FIELDS.forEach((field) => mergeField(field));

  return { draft: merged, conflicts };
}
