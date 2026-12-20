import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { NoticesCopy } from '@/application/offline';
import { useNotifications, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';
import { withNoticesRead } from './notice-updates';

type NotificationInboxState = {
  /** Professor/regente em algum grupo ou admin/owner: só então o sino aparece. */
  enabled: boolean;
  /** Não lidas da organização atual. */
  unread: number;
  /** Não lidas por organização (para o seletor de organização). */
  unreadByOrg: Record<string, number>;
  /** O servidor já respondeu nesta organização (antes disso, vale a cópia do aparelho). */
  confirmed: boolean;
  /** Avisos recentes, da cópia ou do servidor; `null` enquanto não há nenhum dos dois. */
  recent: NoticesCopy['recent'];
  /** A última consulta da lista falhou. */
  recentFailed: boolean;
  refresh: () => void;
  markReadLocally: (ids: ReadonlySet<string>) => void;
};

type LoadedInbox = NoticesCopy & { context: string; confirmed: boolean; recentFailed: boolean };

function emptyInbox(context: string): LoadedInbox {
  return {
    context,
    enabled: false,
    unreadByOrg: {},
    recent: null,
    confirmed: false,
    recentFailed: false,
  };
}

const NotificationInboxContext = createContext<NotificationInboxState | null>(null);

const DISABLED: NotificationInboxState = {
  enabled: false,
  unread: 0,
  unreadByOrg: {},
  confirmed: false,
  recent: null,
  recentFailed: false,
  refresh: () => {},
  markReadLocally: () => {},
};

/** Contador do sino + Realtime. Fica no layout da organização. */
export function NotificationInboxProvider({
  orgSlug,
  children,
}: {
  orgSlug: string;
  children: ReactNode;
}) {
  const notifications = useNotifications();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const { organizations } = useOrg();
  const online = useOnlineStatus();
  const orgId = organizations.find((org) => org.slug === orgSlug)?.id ?? null;

  const context = `${orgId}:${userId}`;
  const [loaded, setLoaded] = useState<LoadedInbox>(() => emptyInbox(context));
  const current = loaded.context === context ? loaded : null;
  const loadedRef = useRef(loaded);
  const requestId = useRef(0);

  const canQuery = Boolean(userId && orgId && online && !isOfflineSession);

  const show = useCallback((next: LoadedInbox) => {
    loadedRef.current = next;
    setLoaded(next);
  }, []);

  const saveCopy = useCallback(
    ({ enabled, unreadByOrg, recent }: LoadedInbox) => {
      if (orgId && userId) {
        void offline.saveNoticesCopy(orgId, userId, { enabled, unreadByOrg, recent });
      }
    },
    [offline, orgId, userId],
  );

  // O que está salvo no aparelho, na hora; a resposta do servidor tem preferência.
  useEffect(() => {
    if (!orgId || !userId) {
      return;
    }
    let cancelled = false;
    void offline.getNoticesCopy(orgId, userId).then((copy) => {
      const before = loadedRef.current;
      const answered = before.context === context && (before.confirmed || before.recent !== null);
      if (!cancelled && copy && !answered) {
        show({ ...emptyInbox(context), ...copy });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [context, offline, orgId, show, userId]);

  const refresh = useCallback(() => {
    if (!canQuery || !orgId) {
      return;
    }
    const id = ++requestId.current;
    void Promise.all([
      notifications.canReceive(orgId),
      notifications.unreadCounts(),
      notifications.listRecent(orgId),
    ]).then(([canReceive, counts, recent]) => {
      if (id !== requestId.current) {
        return;
      }
      const before =
        loadedRef.current.context === context ? loadedRef.current : emptyInbox(context);
      const next: LoadedInbox = {
        context,
        enabled: canReceive.ok ? canReceive.value : before.enabled,
        unreadByOrg: counts.ok ? counts.value : before.unreadByOrg,
        recent: recent.ok ? recent.value : before.recent,
        confirmed: before.confirmed || (canReceive.ok && counts.ok),
        recentFailed: !recent.ok,
      };
      show(next);
      if (canReceive.ok || counts.ok || recent.ok) {
        saveCopy(next);
      }
    });
  }, [canQuery, context, notifications, orgId, saveCopy, show]);

  const markReadLocally = useCallback(
    (ids: ReadonlySet<string>) => {
      const before = loadedRef.current;
      if (before.context !== context || !before.recent) {
        return;
      }
      const readAt = new Date().toISOString();
      const next = {
        ...before,
        recent: { ...before.recent, items: withNoticesRead(before.recent.items, ids, readAt) },
      };
      show(next);
      saveCopy(next);
    },
    [context, saveCopy, show],
  );

  // Carga inicial e ao trocar de organização / voltar a ficar online.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const enabled = current?.enabled ?? false;

  // Tempo real: qualquer aviso novo ou alterado para este usuário.
  useEffect(() => {
    if (!canQuery || !userId) {
      return;
    }
    return notifications.watch(userId, refresh);
  }, [canQuery, notifications, refresh, userId]);

  // Aparelho já assinado: regrava para o usuário atual (troca de conta, último uso).
  useEffect(() => {
    if (enabled && canQuery) {
      void notifications.syncPush();
    }
  }, [canQuery, enabled, notifications]);

  // Rede de segurança: a conexão Realtime pode cair com a aba em segundo plano.
  useEffect(() => {
    function handleVisible() {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    }
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, [refresh]);

  const value = useMemo<NotificationInboxState>(() => {
    const { enabled, unreadByOrg, confirmed, recent, recentFailed } =
      current ?? emptyInbox(context);
    return {
      enabled,
      unread: orgId ? (unreadByOrg[orgId] ?? 0) : 0,
      unreadByOrg,
      confirmed,
      recent,
      recentFailed,
      refresh,
      markReadLocally,
    };
  }, [context, current, markReadLocally, orgId, refresh]);

  return (
    <NotificationInboxContext.Provider value={value}>{children}</NotificationInboxContext.Provider>
  );
}

export function useNotificationInbox(): NotificationInboxState {
  return useContext(NotificationInboxContext) ?? DISABLED;
}
