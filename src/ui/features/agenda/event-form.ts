import type { EventDetail } from '@/domain/agenda';
import { toDatetimeLocalValue } from '@/ui/features/agenda/agenda-date';
import {
  isFormDirty,
  mergeFormDraft,
  newFormDraft,
  type FormDraft,
} from '@/ui/features/pwa/form-draft';

export type EventForm = {
  typeId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  notes: string;
  groupIds: string[];
  musicianIds: string[];
};

export type EventFormDraft = FormDraft<EventForm>;

const FIELD_LABELS: Record<keyof EventForm, string> = {
  typeId: 'Tipo',
  title: 'Título',
  startsAt: 'Início',
  endsAt: 'Término',
  notes: 'Observações',
  groupIds: 'Grupos',
  musicianIds: 'Músicos',
};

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
  return newFormDraft(toEventForm(event));
}

export function isEventFormDirty(draft: EventFormDraft): boolean {
  return isFormDirty(draft);
}

/** `conflicts`: rótulos dos campos que a pessoa e outra mudaram, cada uma de um jeito. */
export function mergeEventForm(
  draft: EventFormDraft,
  event: EventDetail,
): { draft: EventFormDraft; conflicts: string[] } {
  const merged = mergeFormDraft(draft, toEventForm(event));
  return {
    draft: merged.draft,
    conflicts: merged.conflicts.map((field) => FIELD_LABELS[field]),
  };
}
