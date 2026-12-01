import { Link } from 'react-router-dom';
import type { EventListItem } from '@/domain/agenda';
import { eventDisplayTitle, isEventCancelled } from '@/domain/agenda';
import {
  EVENT_ALL_ABSENT_BADGE_LABEL,
  EVENT_CANCELLED_LABEL,
} from '@/ui/features/agenda/agenda-labels';
import { eventPath } from '@/ui/features/agenda/agenda-routes';
import { formatEventTime } from '@/ui/features/agenda/agenda-date';
import { eventTypeBadgeStyle } from '@/ui/features/agenda/event-type-color';
import { EventAudienceChips } from '@/ui/features/agenda/EventAudienceChips';
import { IconMusic } from '@/ui/components/icons';

type AgendaEventCardProps = {
  orgSlug: string;
  event: EventListItem;
  variant?: 'list' | 'columns';
};

export function AgendaEventCard({ orgSlug, event, variant = 'list' }: AgendaEventCardProps) {
  const cancelled = isEventCancelled(event);
  const allAbsent = event.allParticipantsAbsent ?? false;
  const title = eventDisplayTitle(event, { name: event.typeName });
  const badgeStyle = eventTypeBadgeStyle({
    kind: event.typeKind,
    color: event.typeColor,
    name: event.typeName,
  });
  const programLabel = `${event.programCount} ${event.programCount === 1 ? 'obra' : 'obras'} na programação`;

  return (
    <Link
      to={eventPath(orgSlug, event.id)}
      title={allAbsent ? 'Todos os participantes ausentes' : undefined}
      className={`block max-w-full overflow-hidden rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-bg ${cancelled ? 'opacity-60' : ''}`}
    >
      <div className="min-w-0 max-w-full">
        <div className="flex items-center justify-between gap-3">
          <p className={`min-w-0 truncate font-medium text-text ${cancelled ? 'line-through' : ''}`}>
            {title}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {allAbsent && (
              <span
                className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300"
                title="Todos os participantes ausentes"
              >
                {EVENT_ALL_ABSENT_BADGE_LABEL}
              </span>
            )}
            {cancelled && (
              <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-medium text-muted">
                {EVENT_CANCELLED_LABEL}
              </span>
            )}
            {event.recurrenceId && (
              <span
                className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-medium text-muted"
                title="Evento recorrente"
              >
                ↻
              </span>
            )}
            {variant === 'columns' ? (
              <span
                className="h-4 w-4 shrink-0 rounded-full"
                style={{ backgroundColor: badgeStyle.backgroundColor }}
                title={event.typeName}
                aria-label={event.typeName}
              />
            ) : (
              <span className="rounded-full px-2.5 py-0.5 text-xs font-medium" style={badgeStyle}>
                {event.typeName}
              </span>
            )}
          </div>
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
          <span>{formatEventTime(event.startsAt, event.endsAt)}</span>
          {event.programCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className="inline-flex items-center gap-0.5"
                title={programLabel}
                aria-label={programLabel}
              >
                <IconMusic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span aria-hidden="true">{event.programCount}</span>
              </span>
            </>
          )}
        </p>
        <EventAudienceChips groups={event.groups} musicians={event.musicians} singleLine />
      </div>
    </Link>
  );
}
