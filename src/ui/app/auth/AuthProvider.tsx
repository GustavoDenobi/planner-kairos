import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isBrowserOnline } from '@/application/offline/file-cache-use-cases';
import type { AuthSession } from '@/application/ports';
import { useIdentity, useNotifications, useOffline } from '@/ui/app/AppServicesContext';

type AuthContextValue = {
  session: AuthSession | null;
  isLoading: boolean;
  userId: string | null;
  isOfflineSession: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const identity = useIdentity();
  const offline = useOffline();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const initial = await identity.getSession();
      if (!active) {
        return;
      }

      if (initial) {
        setSession(initial);
        setIsOfflineSession(false);
        setIsLoading(false);
        return;
      }

      await restoreFromSnapshotIfOffline();
    }

    async function restoreFromSnapshotIfOffline() {
      const snapshot = await offline.getIdentitySnapshot();
      if (!active) {
        return;
      }

      const restored = offline.sessionFromOfflineSnapshot(isBrowserOnline(), snapshot);
      if (restored) {
        setSession(restored);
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

      if (next) {
        setSession(next);
        setIsOfflineSession(false);
        setIsLoading(false);
        return;
      }

      void restoreFromSnapshotIfOffline();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [identity, offline]);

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
    await identity.signOut();
  }, [identity, notifications, offline]);
}
