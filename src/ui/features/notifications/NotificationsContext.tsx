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
import { useNotifications } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

type NotificationInboxState = {
  /** Professor/regente em algum grupo ou admin/owner: só então o sino aparece. */
  enabled: boolean;
  /** Não lidas da organização atual. */
  unread: number;
  /** Não lidas por organização (para o seletor de organização). */
  unreadByOrg: Record<string, number>;
  /** Muda a cada aviso novo/alterado: a página de avisos usa para recarregar. */
  version: number;
  refresh: () => void;
};

const NotificationInboxContext = createContext<NotificationInboxState | null>(null);

const DISABLED: NotificationInboxState = {
  enabled: false,
  unread: 0,
  unreadByOrg: {},
  version: 0,
  refresh: () => {},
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
  const { userId, isOfflineSession } = useAuth();
  const { organizations } = useOrg();
  const online = useOnlineStatus();
  const orgId = organizations.find((org) => org.slug === orgSlug)?.id ?? null;

  const [enabled, setEnabled] = useState(false);
  const [unreadByOrg, setUnreadByOrg] = useState<Record<string, number>>({});
  const [version, setVersion] = useState(0);
  const requestId = useRef(0);

  const canQuery = Boolean(userId && orgId && online && !isOfflineSession);

  const refresh = useCallback(() => {
    if (!canQuery || !orgId) {
      return;
    }
    const id = ++requestId.current;
    void Promise.all([notifications.canReceive(orgId), notifications.unreadCounts()]).then(
      ([canReceive, counts]) => {
        if (id !== requestId.current) {
          return;
        }
        if (canReceive.ok) {
          setEnabled(canReceive.value);
        }
        if (counts.ok) {
          setUnreadByOrg(counts.value);
        }
        setVersion((value) => value + 1);
      },
    );
  }, [canQuery, notifications, orgId]);

  // Carga inicial e ao trocar de organização / voltar a ficar online.
  useEffect(() => {
    refresh();
  }, [refresh]);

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

  const value = useMemo<NotificationInboxState>(
    () => ({
      enabled,
      unread: orgId ? (unreadByOrg[orgId] ?? 0) : 0,
      unreadByOrg,
      version,
      refresh,
    }),
    [enabled, orgId, refresh, unreadByOrg, version],
  );

  return (
    <NotificationInboxContext.Provider value={value}>{children}</NotificationInboxContext.Provider>
  );
}

export function useNotificationInbox(): NotificationInboxState {
  return useContext(NotificationInboxContext) ?? DISABLED;
}
