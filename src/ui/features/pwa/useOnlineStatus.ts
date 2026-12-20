import { useSyncExternalStore } from 'react';
import {
  getConnectionStatus,
  subscribeToConnection,
  type ConnectionStatus,
} from '@/application/offline/connection';
import { isBrowserOnline } from '@/application/offline/file-cache-use-cases';

/** `true` só com o servidor respondendo; enquanto conecta, as telas usam a cópia do aparelho. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeToConnection, isBrowserOnline);
}

export function useConnectionStatus(): ConnectionStatus {
  return useSyncExternalStore(subscribeToConnection, getConnectionStatus);
}
