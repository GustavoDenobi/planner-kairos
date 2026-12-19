import { createContext, useContext, type ReactNode } from 'react';
import type { PlatformUseCases } from '@/application/platform';
import type { DevicePlatform } from '@/application/ports/device-platform';
import type { OfflineUseCases } from '@/application/offline';
import type { AgendaUseCases } from '@/application/agenda';
import type { EnsembleUseCases } from '@/application/ensemble';
import type { IdentityUseCases } from '@/application/identity';
import type { InstrumentUseCases } from '@/application/instruments';
import type { NotificationUseCases } from '@/application/notifications';
import type { McpConnectorUseCases } from '@/application/mcp';
import type { PracticeUseCases } from '@/application/practice';
import type { RepertoireUseCases } from '@/application/repertoire';
import type { PlannerStudyRecordingStore } from '@/application/ports/study-recording-store';

export type AppServices = {
  identity: IdentityUseCases;
  ensemble: EnsembleUseCases;
  repertoire: RepertoireUseCases;
  agenda: AgendaUseCases;
  offline: OfflineUseCases;
  platform: PlatformUseCases;
  practice: PracticeUseCases;
  instruments: InstrumentUseCases;
  notifications: NotificationUseCases;
  mcpConnector: McpConnectorUseCases;
  device: DevicePlatform;
  studyRecordings: PlannerStudyRecordingStore;
};

const AppServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return (
    <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>
  );
}

export function useAppServices(): AppServices {
  const ctx = useContext(AppServicesContext);
  if (!ctx) {
    throw new Error('useAppServices must be used within AppServicesProvider');
  }
  return ctx;
}

export function useIdentity() {
  return useAppServices().identity;
}

export function useEnsemble() {
  return useAppServices().ensemble;
}

export function useRepertoire() {
  return useAppServices().repertoire;
}

export function useAgenda() {
  return useAppServices().agenda;
}

export function useOffline() {
  return useAppServices().offline;
}

export function usePlatform() {
  return useAppServices().platform;
}

export function usePractice() {
  return useAppServices().practice;
}

export function useInstruments() {
  return useAppServices().instruments;
}

export function useNotifications() {
  return useAppServices().notifications;
}

export function useMcpConnector() {
  return useAppServices().mcpConnector;
}

/** Gravações de estudo guardadas neste aparelho. */
export function useStudyRecordingsStore() {
  return useAppServices().studyRecordings;
}

/** Navegador/PWA ou app nativo. */
export function useDevice() {
  return useAppServices().device;
}
