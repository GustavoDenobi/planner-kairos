import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { EventListItem } from '@/domain/agenda';
import {
  describeNotification,
  isUnread,
  notificationLink,
  type Notification,
} from '@/domain/notifications';
import type {
  AssignedPracticeTaskItem,
  ManagedPracticeTaskItem,
  PracticeTaskList,
} from '@/application/practice';
import { useAgenda, useNotifications, usePractice } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@/ui/app/loading-bar/useLoadingBar';
import {
  addDays,
  formatDayHeader,
  formatEventTime,
  groupEventsByDay,
  startOfDay,
  toIsoRange,
} from '@/ui/features/agenda/agenda-date';
import { eventPath } from '@/ui/features/agenda/agenda-routes';
import { useNotificationInbox } from '@/ui/features/notifications/NotificationsContext';
import { formatNotificationTime } from '@/ui/features/notifications/notification-time';
import { PracticeStatusBadge } from '@/ui/features/practice/PracticeStatusBadge';
import { formatPracticeTaskSchedule } from '@/ui/features/practice/practice-labels';
import { practiceTaskNewPath, practiceTaskPath } from '@/ui/features/practice/practice-routes';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import { orgPageContentClass } from '@/ui/layouts/OrgListPageLayout';

const UPCOMING_LIMIT = 8;
const TASKS_LIMIT = 5;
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

function EventRow({ orgSlug, event }: { orgSlug: string; event: EventListItem }) {
  const cancelled = event.cancelledAt !== null;
  return (
    <li>
      <Link
        to={eventPath(orgSlug, event.id)}
        className="flex items-start gap-3 rounded-lg bg-bg px-3 py-2 hover:bg-primary/5"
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

type TaskEntry =
  | { kind: 'assigned'; item: AssignedPracticeTaskItem }
  | { kind: 'managed'; item: ManagedPracticeTaskItem };

/** Tarefas que ainda pedem atenção: as minhas por entregar e as que passei abertas. */
function pendingTasks(list: PracticeTaskList): TaskEntry[] {
  const assigned: TaskEntry[] = list.assigned
    .filter((item) => ['pending', 'late', 'redo_requested'].includes(item.progress.status))
    .map((item) => ({ kind: 'assigned', item }));
  const managed: TaskEntry[] = list.managed
    .filter((item) => item.task.closedAt === null && (item.counts.submitted > 0 || new Date(item.task.dueAt).getTime() >= Date.now()))
    .map((item) => ({ kind: 'managed', item }));
  return [...assigned, ...managed].sort(
    (a, b) => new Date(a.item.task.dueAt).getTime() - new Date(b.item.task.dueAt).getTime(),
  );
}

function TaskRow({ orgSlug, entry }: { orgSlug: string; entry: TaskEntry }) {
  const { task } = entry.item;
  return (
    <li>
      <Link
        to={practiceTaskPath(orgSlug, task.id)}
        className="flex items-start justify-between gap-3 rounded-lg bg-bg px-3 py-2 hover:bg-primary/5"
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
  const practice = usePractice();
  const notifications = useNotifications();
  const inbox = useNotificationInbox();
  const { userId } = useAuth();
  const { resolveOrgBySlug } = useOrg();
  const org = orgSlug ? resolveOrgBySlug(orgSlug) : null;
  const isAdmin = useIsOrgAdmin(org);
  const online = useOnlineStatus();

  const [events, setEvents] = useState<EventListItem[] | null>(null);
  const [eventsError, setEventsError] = useState(false);
  const [tasks, setTasks] = useState<PracticeTaskList | null>(null);
  const [tasksError, setTasksError] = useState(false);
  const [notices, setNotices] = useState<Notification[] | null>(null);
  const [now] = useState(() => new Date());

  useLoadingBar('home', events === null && !eventsError);

  const orgId = org?.id ?? null;

  const loadEvents = useCallback(async () => {
    if (!orgId || !userId) {
      return;
    }
    const today = startOfDay(new Date());
    const result = await agenda.listEventsInRange(orgId, userId, {
      ...toIsoRange(today, addDays(today, 8)),
      mineOnly: false,
      typeId: null,
      kind: null,
      groupId: null,
    });
    if (result.ok) {
      setEvents(result.value);
      setEventsError(false);
    } else {
      setEvents([]);
      setEventsError(true);
    }
  }, [agenda, orgId, userId]);

  const loadTasks = useCallback(async () => {
    if (!orgId || !userId) {
      return;
    }
    const result = await practice.listTasks(orgId, userId);
    if (result.ok) {
      setTasks(result.value);
      setTasksError(false);
    } else {
      setTasksError(true);
    }
  }, [practice, orgId, userId]);

  useEffect(() => {
    void loadEvents();
    void loadTasks();
  }, [loadEvents, loadTasks]);

  useEffect(() => {
    if (!orgId || !inbox.enabled || !online) {
      return;
    }
    void notifications.listPage(orgId).then((result) => {
      setNotices(result.ok ? result.value.items : []);
    });
  }, [notifications, orgId, inbox.enabled, inbox.version, online]);

  const { todayEvents, upcomingDays } = useMemo(() => {
    const visible = (events ?? []).filter((event) => !event.allParticipantsAbsent);
    const tomorrow = addDays(startOfDay(now), 1);
    const today = visible.filter((event) => new Date(event.startsAt) < tomorrow);
    const later = visible.filter((event) => new Date(event.startsAt) >= tomorrow).slice(0, UPCOMING_LIMIT);
    return { todayEvents: groupEventsByDay(today)[0]?.events ?? [], upcomingDays: groupEventsByDay(later) };
  }, [events, now]);

  const taskEntries = useMemo(() => (tasks ? pendingTasks(tasks) : []), [tasks]);
  const unreadNotices = (notices ?? []).filter(isUnread).slice(0, NOTICES_LIMIT);

  function openNotice(notice: Notification) {
    void notifications.markRead([notice.id]).then(() => inbox.refresh());
    const link = notificationLink(notice, { isAdmin });
    navigate(link ? `/${orgSlug}/${link}` : `/${orgSlug}/avisos`);
  }

  if (!org) {
    return null;
  }

  const agendaLink = <CardLink to={`/${orgSlug}/agenda`}>Ver agenda</CardLink>;

  return (
    <div className={`${orgPageContentClass} pb-6`}>
      <h1 className="text-2xl font-bold text-text">Início</h1>
      <p className="mt-1 text-sm text-muted">{capitalize(formatDayHeader(now))}</p>

      {!online ? (
        <p className="mt-3 text-sm text-muted">Sem conexão. Algumas informações podem estar desatualizadas.</p>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card title="Agenda" action={agendaLink}>
            {events === null ? (
              <Empty>Carregando…</Empty>
            ) : eventsError ? (
              <Empty>Não foi possível carregar a agenda.</Empty>
            ) : (
              <div className="space-y-4">
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Hoje</h3>
                  {todayEvents.length === 0 ? (
                    <Empty>Nada marcado para hoje.</Empty>
                  ) : (
                    <ul className="space-y-2">
                      {todayEvents.map((event) => (
                        <EventRow key={event.id} orgSlug={orgSlug} event={event} />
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
                          <EventRow key={event.id} orgSlug={orgSlug} event={event} />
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
            {tasks === null && !tasksError ? (
              <Empty>Carregando…</Empty>
            ) : tasksError ? (
              <Empty>Não foi possível carregar as tarefas.</Empty>
            ) : taskEntries.length === 0 ? (
              <Empty>Nenhuma tarefa pendente.</Empty>
            ) : (
              <ul className="space-y-2">
                {taskEntries.slice(0, TASKS_LIMIT).map((entry) => (
                  <TaskRow key={`${entry.kind}-${entry.item.task.id}`} orgSlug={orgSlug} entry={entry} />
                ))}
              </ul>
            )}
          </Card>

          {inbox.enabled ? (
            <Card title="Avisos" action={<CardLink to={`/${orgSlug}/avisos`}>Ver todos</CardLink>}>
              {!online ? (
                <Empty>Os avisos aparecem quando a internet voltar.</Empty>
              ) : notices === null ? (
                <Empty>Carregando…</Empty>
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
