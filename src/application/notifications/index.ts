import type { NotificationRepository } from '@/application/ports/notification-repository';
import type { PushDevice, PushDeviceState } from '@/application/ports/push-device';
import type { Notification } from '@/domain/notifications';
import { Result } from '@/domain/shared';

export const NOTIFICATIONS_PAGE_SIZE = 30;
/** Estes dias ficam inteiros no aparelho, mesmo que passem de uma página. */
const RECENT_DAYS = 7;
const RECENT_BATCH_SIZE = 200;

export type NotificationPage = {
  items: Notification[];
  /** Há mais avisos antes do último desta página. */
  hasMore: boolean;
};

export type NotificationUseCaseDeps = {
  notificationRepo: NotificationRepository;
  pushDevice: PushDevice;
};

export type { PushDeviceState };

async function attempt<T>(run: () => Promise<T>): Promise<Result<T, 'request_failed'>> {
  try {
    return Result.ok(await run());
  } catch {
    return Result.fail('request_failed');
  }
}

/**
 * Os avisos que abrem sem internet: todos os dos últimos 7 dias e nunca menos que a
 * primeira página (os 30 mais recentes).
 */
async function loadRecentNotifications(
  repo: NotificationRepository,
  organizationId: string,
  now: Date,
): Promise<NotificationPage> {
  const first = await repo.list(organizationId, { limit: NOTIFICATIONS_PAGE_SIZE + 1 });
  const firstPage = first.slice(0, NOTIFICATIONS_PAGE_SIZE);
  const next = first[NOTIFICATIONS_PAGE_SIZE];
  const since = new Date(now);
  since.setDate(since.getDate() - RECENT_DAYS);
  if (!next || new Date(next.updatedAt) < since) {
    return { items: firstPage, hasMore: next !== undefined };
  }

  const byId = new Map<string, Notification>();
  let batch: Notification[];
  let offset = 0;
  do {
    batch = await repo.list(organizationId, {
      limit: RECENT_BATCH_SIZE,
      since: since.toISOString(),
      offset,
    });
    batch.forEach((item) => byId.set(item.id, item));
    offset += batch.length;
  } while (batch.length === RECENT_BATCH_SIZE);

  const older = await repo.list(organizationId, { limit: 1, before: since.toISOString() });
  return { items: [...byId.values()], hasMore: older.length > 0 };
}

export function createNotificationUseCases({ notificationRepo, pushDevice }: NotificationUseCaseDeps) {
  return {
    /** Primeira página, ou a seguinte quando `before` é o updatedAt do último aviso. */
    listPage: (organizationId: string, before?: string) =>
      attempt<NotificationPage>(async () => {
        // Busca um a mais para saber se há outra página.
        const items = await notificationRepo.list(organizationId, {
          limit: NOTIFICATIONS_PAGE_SIZE + 1,
          before,
        });
        return {
          items: items.slice(0, NOTIFICATIONS_PAGE_SIZE),
          hasMore: items.length > NOTIFICATIONS_PAGE_SIZE,
        };
      }),
    listRecent: (organizationId: string) =>
      attempt(() => loadRecentNotifications(notificationRepo, organizationId, new Date())),
    unreadCounts: () => attempt(() => notificationRepo.countUnreadByOrg()),
    canReceive: (organizationId: string) =>
      attempt(() => notificationRepo.canReceive(organizationId)),
    markRead: (ids: string[]) => attempt(() => notificationRepo.markRead(ids)),
    markSubjectRead: (subjectId: string) =>
      attempt(() => notificationRepo.markSubjectRead(subjectId)),
    markAllRead: (organizationId: string) =>
      attempt(() => notificationRepo.markAllRead(organizationId)),
    watch: (userId: string, onChange: () => void) =>
      notificationRepo.subscribe(userId, onChange),

    /** Push neste aparelho (Fase 3a: navegador/PWA). */
    pushState: () => attempt(() => pushDevice.getState()),
    enablePush: () => attempt(() => pushDevice.enable()),
    disablePush: () => attempt(() => pushDevice.disable()),
    /** Regrava a assinatura deste aparelho para o usuário atual. Silencioso. */
    syncPush: () => attempt(() => pushDevice.sync()),
    /** Ao sair da conta: o aparelho para de receber os avisos desta pessoa. */
    forgetPushDevice: () => attempt(() => pushDevice.disable()),
  };
}

export type NotificationUseCases = ReturnType<typeof createNotificationUseCases>;
