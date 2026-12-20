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
import type { OrganizationWithRole } from '@/application/ports';
import { isBrowserOnline } from '@/application/offline/file-cache-use-cases';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useIdentity, useOffline } from '@/ui/app/AppServicesContext';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

export const ORG_STORAGE_KEY = 'planner-kairos:current-org-slug';

type OrgContextValue = {
  organizations: OrganizationWithRole[];
  currentOrg: OrganizationWithRole | null;
  isLoading: boolean;
  isOfflineData: boolean;
  /** A última busca falhou e não havia cópia offline para mostrar. */
  loadFailed: boolean;
  isPlatformAdmin: boolean;
  setCurrentOrgBySlug: (slug: string) => Promise<boolean>;
  refreshOrganizations: () => Promise<void>;
  resolveOrgBySlug: (slug: string) => OrganizationWithRole | null;
};

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { userId, session } = useAuth();
  const identity = useIdentity();
  const offline = useOffline();
  const online = useOnlineStatus();
  const [organizations, setOrganizations] = useState<OrganizationWithRole[]>([]);
  const [currentSlug, setCurrentSlug] = useState<string | null>(
    () => localStorage.getItem(ORG_STORAGE_KEY),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineData, setIsOfflineData] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const loadGenerationRef = useRef(0);

  const resolveOrgBySlug = useCallback(
    (slug: string) => organizations.find((org) => org.slug === slug) ?? null,
    [organizations],
  );

  const refreshOrganizations = useCallback(async () => {
    if (!userId) {
      loadGenerationRef.current += 1;
      setOrganizations([]);
      setIsOfflineData(false);
      setLoadFailed(false);
      setIsPlatformAdmin(false);
      setIsLoading(false);
      return;
    }

    const generation = ++loadGenerationRef.current;
    setIsLoading(true);

    if (!isBrowserOnline()) {
      const snapshot = await offline.getIdentitySnapshot();
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (snapshot && snapshot.userId === userId) {
        setOrganizations(snapshot.organizations);
        setIsOfflineData(true);
        setLoadFailed(false);
        offline.prefetchOrgImages(snapshot.organizations.map((org) => org.imageStorageKey));
        setIsLoading(false);
        return;
      }
      // Sem cópia no aparelho: consultar a rede só prenderia a tela em "Carregando…".
      setLoadFailed(true);
      setIsLoading(false);
      return;
    }

    const result = await identity.listMyOrganizations(userId);
    if (generation !== loadGenerationRef.current) {
      return;
    }
    if (result.ok) {
      setOrganizations(result.value);
      setIsOfflineData(false);
      setLoadFailed(false);
      const platformAdmin = await identity.isPlatformAdmin(userId);
      if (generation === loadGenerationRef.current) {
        setIsPlatformAdmin(platformAdmin);
      }
      offline.prefetchOrgImages(result.value.map((org) => org.imageStorageKey));
      if (session) {
        const snapshotSlug = currentSlug ?? localStorage.getItem(ORG_STORAGE_KEY);
        // O admin de plataforma enxerga todas as organizações; no aparelho fica só a que ele usa.
        const snapshotOrgs = platformAdmin
          ? result.value.filter((org) => org.slug === snapshotSlug)
          : result.value;
        if (!platformAdmin || snapshotOrgs.length > 0) {
          await offline.saveIdentitySnapshot(session, snapshotOrgs, snapshotSlug);
        }
      }
    } else {
      const snapshot = await offline.getIdentitySnapshot();
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (snapshot && snapshot.userId === userId) {
        setOrganizations(snapshot.organizations);
        setIsOfflineData(true);
        setLoadFailed(false);
        offline.prefetchOrgImages(snapshot.organizations.map((org) => org.imageStorageKey));
      } else {
        setLoadFailed(true);
      }
    }
    setIsLoading(false);
  }, [identity, userId, session, offline, currentSlug]);

  useEffect(() => {
    refreshOrganizations();
  }, [refreshOrganizations]);

  // A conexão voltou: troca a cópia do aparelho pelos dados atuais.
  const needsRefreshOnReconnect = online && (isOfflineData || loadFailed);
  const refreshedOnlineRef = useRef(online);
  useEffect(() => {
    if (!online) {
      refreshedOnlineRef.current = false;
      return;
    }
    if (needsRefreshOnReconnect && !refreshedOnlineRef.current) {
      refreshedOnlineRef.current = true;
      void refreshOrganizations();
    }
  }, [online, needsRefreshOnReconnect, refreshOrganizations]);

  const currentOrg = useMemo(() => {
    if (!currentSlug) {
      return null;
    }
    return organizations.find((o) => o.slug === currentSlug) ?? null;
  }, [organizations, currentSlug]);

  const setCurrentOrgBySlug = useCallback(
    async (slug: string) => {
      if (!userId) {
        return false;
      }

      if (!isBrowserOnline()) {
        const match = organizations.find((org) => org.slug === slug);
        if (!match) {
          return false;
        }
        setCurrentSlug(slug);
        localStorage.setItem(ORG_STORAGE_KEY, slug);
        if (session) {
          await offline.saveIdentitySnapshot(session, organizations, slug);
        }
        return true;
      }

      const result = await identity.setCurrentOrganization(userId, slug);
      if (!result.ok) {
        return false;
      }

      loadGenerationRef.current += 1;
      setOrganizations((prev) =>
        prev.some((org) => org.id === result.value.id) ? prev : [...prev, result.value],
      );
      setCurrentSlug(slug);
      localStorage.setItem(ORG_STORAGE_KEY, slug);
      setIsLoading(false);

      await refreshOrganizations();
      return true;
    },
    [identity, userId, organizations, session, offline, refreshOrganizations],
  );

  const value = useMemo(
    () => ({
      organizations,
      currentOrg,
      isLoading,
      isOfflineData,
      loadFailed,
      isPlatformAdmin,
      setCurrentOrgBySlug,
      refreshOrganizations,
      resolveOrgBySlug,
    }),
    [
      organizations,
      currentOrg,
      isLoading,
      isOfflineData,
      loadFailed,
      isPlatformAdmin,
      setCurrentOrgBySlug,
      refreshOrganizations,
      resolveOrgBySlug,
    ],
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const ctx = useContext(OrgContext);
  if (!ctx) {
    throw new Error('useOrg must be used within OrgProvider');
  }
  return ctx;
}
