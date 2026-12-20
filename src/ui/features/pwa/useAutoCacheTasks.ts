import { useEffect } from 'react';
import { useOffline, usePractice } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useOnlineStatus } from './useOnlineStatus';

/** Início e Tarefas renovam a cópia ao abrir; aqui só para quem fica dias sem passar por elas. */
const MAX_COPY_AGE_MS = 12 * 60 * 60 * 1000;

export function useAutoCacheTasks(): void {
  const offline = useOffline();
  const practice = usePractice();
  const { userId, isOfflineSession } = useAuth();
  const { currentOrg, isLoading, isOfflineData } = useOrg();
  const online = useOnlineStatus();
  const organizationId = currentOrg?.id;

  useEffect(() => {
    if (!online || isOfflineSession || isOfflineData || isLoading || !userId || !organizationId) {
      return;
    }
    let cancelled = false;

    async function ensureTasksCopy(orgId: string, user: string) {
      const copy = await offline.getPracticeTasksCopy(orgId, user);
      if (cancelled || (copy && Date.now() - new Date(copy.cachedAt).getTime() < MAX_COPY_AGE_MS)) {
        return;
      }
      const result = await practice.listTasks(orgId, user);
      if (!cancelled && result.ok) {
        await offline.savePracticeTasksCopy(orgId, user, result.value);
      }
    }

    void ensureTasksCopy(organizationId, userId);
    return () => {
      cancelled = true;
    };
  }, [online, isOfflineSession, isOfflineData, isLoading, userId, organizationId, offline, practice]);
}
