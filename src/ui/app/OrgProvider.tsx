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
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';

export const ORG_STORAGE_KEY = 'planner-kairos:current-org-slug';

/** De onde vêm as organizações agora. `waiting`: do aparelho, até o servidor responder. */
type OrgSource = 'server' | 'device' | 'waiting';

type OrgContextValue = {
  organizations: OrganizationWithRole[];
  currentOrg: OrganizationWithRole | null;
  isLoading: boolean;
  isOfflineData: boolean;
  /** Mostrando a cópia do aparelho, com a resposta do servidor ainda a caminho. */
  isConfirming: boolean;
  /** A última busca falhou e não havia cópia offline para mostrar. */
  loadFailed: boolean;
  isPlatformAdmin: boolean;
  setCurrentOrgBySlug: (slug: string) => Promise<boolean>;
  refreshOrganizations: () => Promise<void>;
  resolveOrgBySlug: (slug: string) => OrganizationWithRole | null;
};

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { userId, session, isOfflineSession } = useAuth();
  const identity = useIdentity();
  const offline = useOffline();
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante (listas vazias).
  const source: OrgSource =
    connection === 'online' && !isOfflineSession
      ? 'server'
      : connection === 'offline'
        ? 'device'
        : 'waiting';
  const [organizations, setOrganizations] = useState<OrganizationWithRole[]>([]);
  const [currentSlug, setCurrentSlug] = useState<string | null>(
    () => localStorage.getItem(ORG_STORAGE_KEY),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isOfflineData, setIsOfflineData] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [serverFailed, setServerFailed] = useState(false);
  const loadGenerationRef = useRef(0);
  const loadedFromRef = useRef<OrgSource | 'loading' | null>(null);
  const hasOrganizationsRef = useRef(false);
  const sourceRef = useRef(source);
  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const resolveOrgBySlug = useCallback(
    (slug: string) => organizations.find((org) => org.slug === slug) ?? null,
    [organizations],
  );

  /** Lista igual mantém os mesmos objetos: senão cada tela carregaria tudo de novo. */
  const showOrganizations = useCallback((next: OrganizationWithRole[]) => {
    hasOrganizationsRef.current = true;
    setOrganizations((current) =>
      JSON.stringify(current) === JSON.stringify(next) ? current : next,
    );
  }, []);

  const refreshOrganizations = useCallback(async () => {
    if (!userId) {
      loadGenerationRef.current += 1;
      hasOrganizationsRef.current = false;
      setOrganizations([]);
      setIsOfflineData(false);
      setLoadFailed(false);
      setIsPlatformAdmin(false);
      setIsLoading(false);
      return;
    }

    const generation = ++loadGenerationRef.current;
    setIsLoading(true);

    if (sourceRef.current !== 'server') {
      loadedFromRef.current = sourceRef.current;
      const snapshot = await offline.getIdentitySnapshot();
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (snapshot && snapshot.userId === userId) {
        showOrganizations(snapshot.organizations);
        setIsOfflineData(true);
        setLoadFailed(false);
        offline.prefetchOrgImages(snapshot.organizations.map((org) => org.imageStorageKey));
        setIsLoading(false);
        return;
      }
      if (sourceRef.current !== 'device') {
        // Sem cópia neste aparelho, espera o servidor: a mudança de origem recarrega.
        return;
      }
      // Sem cópia no aparelho: consultar a rede só prenderia a tela em "Carregando…".
      setLoadFailed(true);
      setIsLoading(false);
      return;
    }

    loadedFromRef.current = 'loading';
    setServerFailed(false);
    if (!hasOrganizationsRef.current) {
      // Abre com a cópia do aparelho enquanto o servidor responde.
      const snapshot = await offline.getIdentitySnapshot();
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (snapshot && snapshot.userId === userId && snapshot.organizations.length > 0) {
        showOrganizations(snapshot.organizations);
        setIsOfflineData(true);
        setLoadFailed(false);
        setIsLoading(false);
      }
    }
    const result = await identity.listMyOrganizations(userId);
    if (generation !== loadGenerationRef.current) {
      return;
    }
    loadedFromRef.current = 'server';
    if (result.ok) {
      showOrganizations(result.value);
      setIsOfflineData(false);
      setLoadFailed(false);
      const platformAdmin = await identity.isPlatformAdmin(userId).catch(() => null);
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (platformAdmin !== null) {
        setIsPlatformAdmin(platformAdmin);
      }
      offline.prefetchOrgImages(result.value.map((org) => org.imageStorageKey));
      if (session && platformAdmin !== null) {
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
      setServerFailed(true);
      const snapshot = await offline.getIdentitySnapshot();
      if (generation !== loadGenerationRef.current) {
        return;
      }
      if (snapshot && snapshot.userId === userId) {
        showOrganizations(snapshot.organizations);
        setIsOfflineData(true);
        setLoadFailed(false);
        offline.prefetchOrgImages(snapshot.organizations.map((org) => org.imageStorageKey));
      } else {
        setLoadFailed(true);
      }
    }
    setIsLoading(false);
  }, [identity, userId, session, offline, currentSlug, showOrganizations]);

  useEffect(() => {
    refreshOrganizations();
  }, [refreshOrganizations]);

  // O servidor ficou disponível: troca a cópia pelos dados atuais. Caiu no meio da busca:
  // usa a cópia. O que já veio do servidor continua na tela se a conexão cair.
  useEffect(() => {
    const loadedFrom = loadedFromRef.current;
    const serverArrived =
      source === 'server' && (loadedFrom === 'waiting' || loadedFrom === 'device');
    const serverLost =
      source === 'device' && (loadedFrom === 'waiting' || loadedFrom === 'loading');
    if (serverArrived || serverLost) {
      void refreshOrganizations();
    }
  }, [source, refreshOrganizations]);

  const isConfirming = isOfflineData && source !== 'device' && !serverFailed;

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
      isConfirming,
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
      isConfirming,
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
