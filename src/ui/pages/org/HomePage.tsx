import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { EventListItem } from '@/domain/agenda';
import {
  describeNotification,
  isUnread,
  notificationLink,
  type Notification,
} from '@/domain/notifications';
import { isAgendaCopyOutdated } from '@/application/offline/agenda-cache-use-cases';
import type { PracticeTaskList } from '@/application/practice';
import { useAgenda, useNotifications, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import {
  addDays,
  formatDayHeader,
  formatEventTime,
  groupEventsByDay,
  startOfDay,
  toIsoRange,
} from '@/ui/features/agenda/agenda-date';
import { eventPath } from '@/ui/features/agenda/agenda-routes';
import { eventEntryKey } from '@/ui/features/agenda/agenda-updates';
import {
  describeHomeEvents,
  describeHomeTasks,
  selectHomeEvents,
  selectHomeTasks,
} from '@/ui/features/home/home-updates';
import { useNotificationInbox } from '@/ui/features/notifications/NotificationsContext';
import { formatNotificationTime } from '@/ui/features/notifications/notification-time';
import { PracticeStatusBadge } from '@/ui/features/practice/PracticeStatusBadge';
import { formatPracticeTaskSchedule } from '@/ui/features/practice/practice-labels';
import { practiceTaskNewPath, practiceTaskPath } from '@/ui/features/practice/practice-routes';
import {
  practiceTaskEntryKey,
  type PracticeTaskEntry,
} from '@/ui/features/practice/practice-task-updates';
import { usePracticeTaskList } from '@/ui/features/practice/usePracticeTaskList';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import { pageContentClass } from '@kairos/ui/ListPageLayout';

const NOTICES_LIMIT = 5;

function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function CardLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="shrink-0 text-sm font-medium text-primary hover:underline">
      {children}
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-bg px-3 py-4 text-center text-sm text-muted">{children}</p>;
}

function eventTitle(event: EventListItem): string {
  return event.title?.trim() || event.typeName;
}

function EventRow({
  orgSlug,
  event,
  highlighted,
}: {
  orgSlug: string;
  event: EventListItem;
  highlighted: boolean;
}) {
  const cancelled = event.cancelledAt !== null;
  return (
    <li>
      <Link
        to={eventPath(orgSlug, event.id)}
        className={`flex items-start gap-3 rounded-lg bg-bg px-3 py-2 hover:bg-primary/5 ${
          highlighted ? 'update-highlight' : ''
        }`}
      >
        <span
          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary"
          style={event.typeColor ? { backgroundColor: event.typeColor } : undefined}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className={`truncate font-medium ${cancelled ? 'text-muted line-through' : 'text-text'}`}>
            {eventTitle(event)}
          </p>
          <p className="truncate text-sm text-muted">
            {formatEventTime(event.startsAt, event.endsAt)}
            {event.location ? ` · ${event.location}` : ''}
            {cancelled ? ' · Cancelado' : ''}
          </p>
        </div>
      </Link>
    </li>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function TaskRow({
  orgSlug,
  entry,
  highlighted,
}: {
  orgSlug: string;
  entry: PracticeTaskEntry;
  highlighted: boolean;
}) {
  const { task } = entry.item;
  return (
    <li>
      <Link
        to={practiceTaskPath(orgSlug, task.id)}
        className={`flex items-start justify-between gap-3 rounded-lg bg-bg px-3 py-2 hover:bg-primary/5 ${
          highlighted ? 'update-highlight' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-text">{task.title}</p>
          <p className="truncate text-sm text-muted">{formatPracticeTaskSchedule(task)}</p>
        </div>
        {entry.kind === 'assigned' ? (
          <PracticeStatusBadge status={entry.item.progress.status} />
        ) : entry.item.counts.submitted > 0 ? (
          <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-white">
            {entry.item.counts.submitted} para ouvir
          </span>
        ) : null}
      </Link>
    </li>
  );
}

export function HomePage() {
  const { orgSlug = '' } = useParams();
  const navigate = useNavigate();
  const agenda = useAgenda();
  const offline = useOffline();
  const notifications = useNotifications();
  const inbox = useNotificationInbox();
  const { userId, isOfflineSession } = useAuth();
  const { resolveOrgBySlug } = useOrg();
  const org = orgSlug ? resolveOrgBySlug(orgSlug) : null;
  const isAdmin = useIsOrgAdmin(org);
  const connection = useConnectionStatus();
  const online = connection === 'online';
  const canAskServer = online && !isOfflineSession;

  const [now, setNow] = useState(() => new Date());
  const [eventsProblem, setEventsProblem] = useState<string | null>(null);
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const orgId = org?.id ?? null;
  const describeEvents = useCallback(
    (events: EventListItem[]) => describeHomeEvents(events, now),
    [now],
  );
  const {
    shown,
    hasPending: hasPendingEvents,
    highlightedKeys: highlightedEvents,
    isShowing,
    showLocal,
    receive,
    applyPending: applyPendingEvents,
  } = useLocalFirst(describeEvents);
  const describeTasks = useCallback(
    (list: PracticeTaskList) => describeHomeTasks(list, now),
    [now],
  );
  const {
    list: tasks,
    error: tasksError,
    hasPending: hasPendingTasks,
    highlightedKeys: highlightedTasks,
    applyPending: applyPendingTasks,
  } = usePracticeTaskList(orgId, describeTasks);

  const today = startOfDay(now).getTime();
  const eventsContext = JSON.stringify([orgId, userId, today]);
  const events = shown?.context === eventsContext ? shown.value : null;
  useLoadingBar('home', events === null && !eventsProblem);

  const loadEvents = useCallback(async () => {
    if (!orgId || !userId) {
      return;
    }
    const current = new Date();
    if (startOfDay(current).getTime() !== today) {
      // Virou o dia com a tela aberta: muda o período e carrega de novo.
      setNow(current);
      return;
    }
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;
    const options = {
      ...toIsoRange(new Date(today), addDays(new Date(today), 8)),
      mineOnly: false,
      typeId: null,
      kind: null,
      groupId: null,
    };

    let copyOutdated = false;
    if (!isShowing(eventsContext)) {
      const copy = await offline.listCachedEventsInRange(orgId, userId, options).catch(() => null);
      if (!isCurrent()) {
        return;
      }
      copyOutdated = isAgendaCopyOutdated(copy?.cachedAt ?? null);
      const canShowCopy = copy?.withinCachedRange === true && !(copyOutdated && canAskServer);
      if (canShowCopy) {
        showLocal(eventsContext, copy.events);
      }
      setEventsProblem(
        !canShowCopy && connection === 'offline'
          ? 'Sem conexão. A agenda destes dias ainda não foi salva neste aparelho.'
          : null,
      );
    }

    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const result = await agenda.listEventsInRange(orgId, userId, options);
    if (!isCurrent()) {
      return;
    }
    if (!result.ok) {
      // Com a agenda na tela, a falha não tira nada dela.
      setEventsProblem('Não foi possível carregar a agenda.');
      return;
    }
    setEventsProblem(null);
    const outcome = receive(eventsContext, result.value);
    if (outcome.result === 'same') {
      receive(eventsContext, result.value, { quiet: true });
    }
    if (copyOutdated || outcome.result === 'applied' || outcome.result === 'pending') {
      void offline
        .saveEventListToAgendaCopy(orgId, userId, result.value)
        .catch(() => {})
        .then(() => offline.cacheAgendaForOffline(orgId, userId));
    }
  }, [
    agenda,
    offline,
    orgId,
    userId,
    today,
    connection,
    canAskServer,
    eventsContext,
    isShowing,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    void loadEvents();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadEvents]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadEvents);

  const { todayEvents, upcomingDays } = useMemo(() => {
    const { today, upcoming } = selectHomeEvents(events ?? [], now);
    return { todayEvents: today, upcomingDays: groupEventsByDay(upcoming) };
  }, [events, now]);

  const taskEntries = useMemo(() => (tasks ? selectHomeTasks(tasks, now) : []), [tasks, now]);
  const unreadNotices = (inbox.recent?.items ?? []).filter(isUnread).slice(0, NOTICES_LIMIT);

  function openNotice(notice: Notification) {
    // Sem conexão o servidor não fica sabendo: continua como não lido.
    if (online) {
      inbox.markReadLocally(new Set([notice.id]));
      void notifications.markRead([notice.id]).then(() => inbox.refresh());
    }
    const link = notificationLink(notice, { isAdmin });
    navigate(link ? `/${orgSlug}/${link}` : `/${orgSlug}/avisos`);
  }

  if (!org) {
    return null;
  }

  const agendaLink = <CardLink to={`/${orgSlug}/agenda`}>Ver agenda</CardLink>;

  return (
    <div className={`${pageContentClass} pb-6`}>
      <UpdateNotice
        message={hasPendingEvents || hasPendingTasks ? 'Há novidades no Início' : null}
        actionLabel="Mostrar"
        onAction={() => {
          applyPendingEvents();
          applyPendingTasks();
        }}
      />
      <h1 className="text-2xl font-bold text-text">Início</h1>
      <p className="mt-1 text-sm text-muted">{capitalize(formatDayHeader(now))}</p>

      {connection === 'offline' ? (
        <p className="mt-3 text-sm text-muted">
          Sem conexão. Você está vendo o que está salvo neste aparelho.
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card title="Agenda" action={agendaLink}>
            {events === null ? (
              <Empty>{eventsProblem ?? 'Carregando…'}</Empty>
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Hoje</h3>
                  {todayEvents.length === 0 ? (
                    <Empty>Nada marcado para hoje.</Empty>
                  ) : (
                    <ul className="space-y-2">
                      {todayEvents.map((event) => (
                        <EventRow
                          key={event.id}
                          orgSlug={orgSlug}
                          event={event}
                          highlighted={highlightedEvents.has(eventEntryKey(event.id))}
                        />
                      ))}
                    </ul>
                  )}
                </div>
                {upcomingDays.length === 0 ? (
                  <div>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                      Próximos 7 dias
                    </h3>
                    <Empty>Nenhum evento nos próximos dias.</Empty>
                  </div>
                ) : (
                  upcomingDays.map((day) => (
                    <div key={day.date.toISOString()}>
                      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                        {formatDayHeader(day.date)}
                      </h3>
                      <ul className="space-y-2">
                        {day.events.map((event) => (
                          <EventRow
                          key={event.id}
                          orgSlug={orgSlug}
                          event={event}
                          highlighted={highlightedEvents.has(eventEntryKey(event.id))}
                        />
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card
            title="Tarefas"
            action={
              <div className="flex items-center gap-3">
                {tasks?.canCreate && online ? (
                  <CardLink to={practiceTaskNewPath(orgSlug)}>Nova tarefa</CardLink>
                ) : null}
                <CardLink to={`/${orgSlug}/tarefas`}>Ver todas</CardLink>
              </div>
            }
          >
            {tasks === null ? (
              <Empty>
                {tasksError === null
                  ? 'Carregando…'
                  : tasksError === 'no_copy'
                    ? 'Sem conexão. Ainda não há tarefas salvas neste aparelho.'
                    : 'Não foi possível carregar as tarefas.'}
              </Empty>
            ) : taskEntries.length === 0 ? (
              <Empty>Nenhuma tarefa pendente.</Empty>
            ) : (
              <ul className="space-y-2">
                {taskEntries.map((entry) => (
                  <TaskRow
                    key={`${entry.kind}-${entry.item.task.id}`}
                    orgSlug={orgSlug}
                    entry={entry}
                    highlighted={highlightedTasks.has(
                      practiceTaskEntryKey(entry.kind, entry.item.task.id),
                    )}
                  />
                ))}
              </ul>
            )}
          </Card>

          {inbox.enabled ? (
            <Card title="Avisos" action={<CardLink to={`/${orgSlug}/avisos`}>Ver todos</CardLink>}>
              {inbox.recent === null ? (
                <Empty>
                  {connection === 'offline'
                    ? 'Sem conexão. Ainda não há avisos salvos neste aparelho.'
                    : inbox.recentFailed
                      ? 'Não foi possível carregar os avisos.'
                      : 'Carregando…'}
                </Empty>
              ) : unreadNotices.length === 0 ? (
                <Empty>Nenhum aviso novo.</Empty>
              ) : (
                <ul className="space-y-2">
                  {unreadNotices.map((notice) => {
                    const { parts } = describeNotification(notice);
                    return (
                      <li key={notice.id}>
                        <button
                          type="button"
                          onClick={() => openNotice(notice)}
                          className="w-full rounded-lg bg-bg px-3 py-2 text-left hover:bg-primary/5"
                        >
                          <p className="text-sm text-muted">
                            {parts.map((part, index) =>
                              part.strong ? (
                                <strong key={index} className="font-semibold text-text">
                                  {part.text}
                                </strong>
                              ) : (
                                <span key={index}>{part.text}</span>
                              ),
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {formatNotificationTime(notice.updatedAt, now)}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
