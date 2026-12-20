import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { IconCheck, IconClipboardCheck, IconUsers } from '@kairos/ui/icons';
import { useNotificationInbox } from '@/ui/features/notifications/NotificationsContext';
import {
  describeNotices,
  joinNotices,
  withNoticesRead,
} from '@/ui/features/notifications/notice-updates';
import { formatNotificationTime } from '@/ui/features/notifications/notification-time';
import { PushOptInCard } from '@/ui/features/notifications/PushOptInCard';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import {
  listPageHeightClass,
  listScrollAreaClass,
  pageContentClass,
} from '@kairos/ui/ListPageLayout';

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
  highlighted,
  onOpen,
}: {
  notification: Notification;
  now: Date;
  highlighted: boolean;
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
        } ${highlighted ? 'update-highlight' : ''}`}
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

const describeRecent = (recent: { items: Notification[] }) => describeNotices(recent.items);

export function NotificationsPage() {
  const { orgSlug = '' } = useParams();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);
  const inbox = useNotificationInbox();
  const connection = useConnectionStatus();
  const online = connection === 'online';

  const orgId = org?.id ?? null;
  const { recent } = inbox;
  const { shown, hasPending, highlightedKeys, receive, applyPending } =
    useLocalFirst<NonNullable<typeof recent>>(describeRecent);
  const shownRecent = orgId && shown?.context === orgId ? shown.value : null;
  /** A próxima lista traz só o que a própria pessoa fez aqui: entra sem aviso. */
  const ownChangeRef = useRef(false);
  /** Mais antigos que os do aparelho, carregados nesta visita. */
  const [older, setOlder] = useState<{
    context: string;
    items: Notification[];
    hasMore: boolean;
  } | null>(null);
  const shownOlder = older?.context === orgId ? older : null;
  const [moreError, setMoreError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const items = useMemo(
    () => shownRecent && joinNotices(shownRecent.items, shownOlder?.items ?? []),
    [shownRecent, shownOlder],
  );
  const hasMore = online && (shownOlder ?? shownRecent)?.hasMore === true;
  const error = inbox.recentFailed && !items;
  useLoadingBar('notifications', !items && !error && connection !== 'offline');

  useEffect(() => {
    if (!orgId || !recent) {
      return;
    }
    setNow(new Date());
    const quiet = ownChangeRef.current;
    ownChangeRef.current = false;
    if (receive(orgId, recent, { quiet }).result === 'same') {
      // Só mudou o que já foi lido: entra sem aviso.
      receive(orgId, recent, { quiet: true });
    }
  }, [orgId, recent, receive]);

  async function loadMore() {
    const last = items?.[items.length - 1];
    if (!orgId || !items || !last) {
      return;
    }
    setLoadingMore(true);
    const result = await notifications.listPage(orgId, last.updatedAt);
    setLoadingMore(false);
    setMoreError(!result.ok);
    if (result.ok) {
      setOlder({
        context: orgId,
        items: joinNotices(items, result.value.items),
        hasMore: result.value.hasMore,
      });
    }
  }

  function markLocallyRead(ids: ReadonlySet<string>) {
    const readAt = new Date().toISOString();
    ownChangeRef.current = !hasPending;
    inbox.markReadLocally(ids);
    setOlder((current) =>
      current && { ...current, items: withNoticesRead(current.items, ids, readAt) },
    );
  }

  function handleOpen(notification: Notification) {
    // Sem conexão o servidor não fica sabendo: continua como não lido.
    if (online && isUnread(notification)) {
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
      applyPending();
      markLocallyRead(
        new Set([...(recent?.items ?? []), ...(items ?? [])].map((item) => item.id)),
      );
      inbox.refresh();
    }
  }

  const sections = useMemo(() => groupNotificationsByPeriod(items ?? [], now), [items, now]);
  const hasUnread = (items ?? []).some(isUnread) || inbox.unread > 0;

  return (
    <div className={`flex flex-col ${pageContentClass} ${listPageHeightClass}`}>
      <UpdateNotice
        message={hasPending ? 'Há avisos novos' : null}
        actionLabel="Mostrar"
        onAction={applyPending}
      />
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

      <div className={`mt-4 max-w-2xl ${listScrollAreaClass}`}>
        {online ? <PushOptInCard /> : null}
        {connection === 'offline' && items ? (
          <p className="mb-3 text-sm text-muted">
            Sem conexão. Estes são os avisos salvos neste aparelho.
          </p>
        ) : null}
        {connection === 'offline' && !items ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted">
            Sem conexão. Ainda não há avisos salvos neste aparelho.
          </div>
        ) : error ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm">
            <p className="text-red-600 dark:text-red-400">Não foi possível carregar os avisos.</p>
            <button
              type="button"
              onClick={inbox.refresh}
              className="mt-3 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
            >
              Tentar de novo
            </button>
          </div>
        ) : items?.length === 0 ? (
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
                      highlighted={highlightedKeys.has(item.id)}
                      onOpen={handleOpen}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {moreError ? (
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
