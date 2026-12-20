import { useEffect } from 'react';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOffline } from '@/ui/app/AppServicesContext';
import { useOnlineStatus } from './useOnlineStatus';

export function useOfflineSync(): void {
  const offline = useOffline();
  const online = useOnlineStatus();
  const { userId, isOfflineSession } = useAuth();

  useEffect(() => {
    // Só com a sessão confirmada: recusado por permissão, o envio descartaria as alterações.
    if (online && userId && !isOfflineSession) {
      void offline.syncPendingOfflineChanges(userId);
    }
  }, [online, offline, userId, isOfflineSession]);
}
