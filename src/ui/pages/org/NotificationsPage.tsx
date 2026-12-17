import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  describeNotification,
  groupNotificationsByPeriod,
  isUnread,
  notificationLink,
  notificationPlainText,
  type Notification,
} from '@/domain/notifications';
import { useNotifications } from '@/ui/app/AppServicesContext';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@/ui/app/loading-bar/useLoadingBar';
import { IconCheck, IconClipboardCheck, IconUsers } from '@/ui/components/icons';
import { useNotificationInbox } from '@/ui/features/notifications/NotificationsContext';
import { formatNotificationTime } from '@/ui/features/notifications/notification-time';
import { PushOptInCard } from '@/ui/features/notifications/PushOptInCard';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import {
  orgListPageHeightClass,
  orgListScrollAreaClass,
  orgPageContentClass,
} from '@/ui/layouts/OrgListPageLayout';

function KindIcon({ notification }: { notification: Notification }) {
  const Icon = notification.kind === 'practice_submitted' ? IconClipboardCheck : IconUsers;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
      <Icon className="h-5 w-5" />
    </span>
  );
}

function NotificationCard({
  notification,
  now,
  onOpen,
}: {
  notification: Notification;
  now: Date;
  onOpen: (notification: Notification) => void;
}) {
  const unread = isUnread(notification);
  const { parts, detail } = describeNotification(notification);

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notification)}
        aria-label={`${notificationPlainText(notification)}${unread ? ', não lido' : ''}`}
        className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors hover:border-primary/40 ${
          unread ? 'border-primary/30 bg-surface' : 'border-border bg-surface'
        }`}
      >
        <KindIcon notification={notification} />
        <div className="min-w-0 flex-1">
          <p className={`text-sm ${unread ? 'text-text' : 'text-muted'}`}>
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
          {detail ? <p className="mt-0.5 text-xs text-muted">{detail}</p> : null}
          <p className="mt-1 text-xs text-muted">{formatNotificationTime(notification.updatedAt, now)}</p>
        </div>
        {unread ? (
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-hidden />
        ) : null}
      </button>
    </li>
  );
}

export function NotificationsPage() {
  const { orgSlug = '' } = useParams();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);
  const inbox = useNotificationInbox();
  const online = useOnlineStatus();

  const [items, setItems] = useState<Notification[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useLoadingBar('notifications', items === null && !error && online);

  const orgId = org?.id ?? null;

  const loadFirstPage = useCallback(async () => {
    if (!orgId) {
      return;
    }
    const result = await notifications.listPage(orgId);
    setNow(new Date());
    if (!result.ok) {
      setError(true);
      return;
    }
    setError(false);
    setItems(result.value.items);
    setHasMore(result.value.hasMore);
  }, [notifications, orgId]);

  // Recarrega quando chega aviso novo (inbox.version muda pelo Realtime).
  useEffect(() => {
    if (online) {
      void loadFirstPage();
    }
  }, [loadFirstPage, online, inbox.version]);

  async function loadMore() {
    if (!orgId || !items || items.length === 0) {
      return;
    }
    setLoadingMore(true);
    const result = await notifications.listPage(orgId, items[items.length - 1]!.updatedAt);
    setLoadingMore(false);
    if (!result.ok) {
      setError(true);
      return;
    }
    const known = new Set(items.map((item) => item.id));
    setItems([...items, ...result.value.items.filter((item) => !known.has(item.id))]);
    setHasMore(result.value.hasMore);
  }

  function markLocallyRead(ids: Set<string>) {
    const readAt = new Date().toISOString();
    setItems((current) =>
      current?.map((item) => (ids.has(item.id) && !item.readAt ? { ...item, readAt } : item)) ??
      null,
    );
  }

  async function handleOpen(notification: Notification) {
    if (isUnread(notification)) {
      markLocallyRead(new Set([notification.id]));
      void notifications.markRead([notification.id]).then(() => inbox.refresh());
    }
    const link = notificationLink(notification, { isAdmin });
    if (link) {
      navigate(`/${orgSlug}/${link}`);
    }
  }

  async function handleMarkAll() {
    if (!orgId) {
      return;
    }
    setMarkingAll(true);
    const result = await notifications.markAllRead(orgId);
    setMarkingAll(false);
    if (result.ok) {
      markLocallyRead(new Set(items?.map((item) => item.id) ?? []));
      inbox.refresh();
    }
  }

  const sections = useMemo(() => groupNotificationsByPeriod(items ?? [], now), [items, now]);
  const hasUnread = (items ?? []).some(isUnread) || inbox.unread > 0;

  return (
    <div className={`flex flex-col ${orgPageContentClass} ${orgListPageHeightClass}`}>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-text">Avisos</h1>
        <button
          type="button"
          onClick={() => void handleMarkAll()}
          disabled={!hasUnread || markingAll || !online}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconCheck className="h-4 w-4" />
          Marcar tudo como lido
        </button>
      </div>

      <div className={`mt-4 max-w-2xl ${orgListScrollAreaClass}`}>
        {online ? <PushOptInCard /> : null}
        {!online ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted">
            Sem conexão. Os avisos aparecem quando a internet voltar.
          </div>
        ) : error && items === null ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm">
            <p className="text-red-600 dark:text-red-400">Não foi possível carregar os avisos.</p>
            <button
              type="button"
              onClick={() => void loadFirstPage()}
              className="mt-3 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
            >
              Tentar de novo
            </button>
          </div>
        ) : items !== null && items.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-8 text-center text-sm text-muted">
            <p className="font-medium text-text">Nenhum aviso por aqui.</p>
            <p className="mt-1">
              Novas tarefas, prazos, retornos, lições e eventos dos seus grupos aparecem aqui.
            </p>
          </div>
        ) : (
          <>
            {sections.map((section) => (
              <section key={section.period} className="mb-6">
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
                  {section.label}
                </h2>
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <NotificationCard
                      key={item.id}
                      notification={item}
                      now={now}
                      onOpen={(n) => void handleOpen(n)}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {error ? (
              <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                Não foi possível carregar mais avisos.
              </p>
            ) : null}
            {hasMore ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="w-full rounded-lg bg-surface px-3 py-2 text-sm font-medium text-text ring-1 ring-border hover:bg-bg disabled:opacity-50"
              >
                {loadingMore ? 'Carregando…' : 'Carregar mais'}
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
