import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getConnectionStatus, whenConnectionSettled } from '@/application/offline/connection';
import type { AuthSession } from '@/application/ports';
import { useIdentity, useNotifications, useOffline } from '@/ui/app/AppServicesContext';
import { clearAgendaTasksCopies } from '@/ui/features/agenda/agenda-tasks-copy';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

type AuthContextValue = {
  session: AuthSession | null;
  isLoading: boolean;
  userId: string | null;
  /** Aberta pela cópia do aparelho; o servidor ainda não confirmou. */
  isOfflineSession: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const identity = useIdentity();
  const offline = useOffline();
  const online = useOnlineStatus();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const confirmSession = useCallback((next: AuthSession) => {
    setSession((current) =>
      current?.user.id === next.user.id && current.accessToken === next.accessToken
        ? current
        : next,
    );
    setIsOfflineSession(false);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    let answered = false;

    async function bootstrap() {
      // Abre com a sessão do aparelho, sem esperar a rede. O servidor confirma (ou recusa)
      // depois, por onAuthStateChange.
      const stored = await identity.getStoredSession();
      if (!active || answered) {
        return;
      }
      if (stored) {
        setSession((current) => current ?? stored);
        setIsOfflineSession(true);
        setIsLoading(false);
        return;
      }

      await whenConnectionSettled();
      const initial = await identity.getSession();
      if (!active || answered) {
        return;
      }
      if (initial) {
        confirmSession(initial);
        return;
      }
      await restoreFromSnapshotIfOffline();
    }

    async function restoreFromSnapshotIfOffline() {
      const snapshot = await offline.getIdentitySnapshot();
      if (!active) {
        return;
      }

      const restored = offline.sessionFromOfflineSnapshot(
        getConnectionStatus() !== 'offline',
        snapshot,
      );
      if (restored) {
        setSession((current) => (current?.user.id === restored.user.id ? current : restored));
        setIsOfflineSession(true);
      } else {
        setSession(null);
        setIsOfflineSession(false);
      }
      setIsLoading(false);
    }

    void bootstrap();

    const unsubscribe = identity.onAuthStateChange((next) => {
      if (!active) {
        return;
      }

      answered = true;
      if (next) {
        confirmSession(next);
        return;
      }

      answered = false;
      void whenConnectionSettled().then(() => {
        if (active && !answered) {
          return restoreFromSnapshotIfOffline();
        }
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [identity, offline, confirmSession]);

  // A conexão voltou: confirma a sessão do aparelho sem esperar a renovação automática.
  // Sem resposta, segue como está; recusa chega por onAuthStateChange.
  useEffect(() => {
    if (!online || !isOfflineSession) {
      return;
    }
    let active = true;
    void identity
      .getSession()
      .then((next) => {
        if (active && next) {
          confirmSession(next);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [online, isOfflineSession, identity, confirmSession]);

  const value = useMemo(
    () => ({
      session,
      isLoading,
      userId: session?.user.id ?? null,
      isOfflineSession,
    }),
    [session, isLoading, isOfflineSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

export function useRequireAuth() {
  const auth = useAuth();
  return auth;
}

export function useSignOut() {
  const identity = useIdentity();
  const offline = useOffline();
  const notifications = useNotifications();
  return useCallback(async () => {
    // Antes de encerrar a sessão: este aparelho para de receber os avisos desta pessoa.
    // Sem conexão ou sem resposta em 3 s, segue com a saída mesmo assim.
    await Promise.race([
      notifications.forgetPushDevice(),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    await offline.clearAllOfflineData();
    clearAgendaTasksCopies();
    await identity.signOut();
  }, [identity, notifications, offline]);
}
