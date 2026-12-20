import { useEffect } from 'react';
import {
  isAgendaCopyOutdated,
  offlineAgendaCacheMatchesCurrentRange,
} from '@/application/offline/agenda-cache-use-cases';
import { useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useOnlineStatus } from './useOnlineStatus';

/** Mudanças fora da semana aberta só chegam à cópia quando ela é refeita. */
const MAX_COPY_AGE_MS = 12 * 60 * 60 * 1000;

export function useAutoCacheAgenda(): void {
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const { currentOrg, isLoading, isOfflineData } = useOrg();
  const online = useOnlineStatus();
  const organizationId = currentOrg?.id;

  useEffect(() => {
    if (!online || isOfflineSession || isOfflineData || isLoading) {
      return;
    }
    if (!userId || !organizationId) {
      return;
    }

    let cancelled = false;

    async function ensureAgendaCache() {
      const meta = await offline.getCachedAgendaMeta(organizationId!, userId!);
      if (cancelled) {
        return;
      }
      if (
        meta &&
        offlineAgendaCacheMatchesCurrentRange(meta.rangeFrom, meta.rangeTo) &&
        !isAgendaCopyOutdated(meta.cachedAt) &&
        Date.now() - new Date(meta.cachedAt).getTime() < MAX_COPY_AGE_MS
      ) {
        return;
      }

      await offline.cacheAgendaForOffline(organizationId!, userId!);
    }

    void ensureAgendaCache();

    return () => {
      cancelled = true;
    };
  }, [online, isOfflineSession, isOfflineData, isLoading, userId, organizationId, offline]);
}
