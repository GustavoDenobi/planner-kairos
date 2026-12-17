import type { NotificationRepository } from '@/application/ports/notification-repository';
import type { PushDevice, PushDeviceState } from '@/application/ports/push-device';
import type { Notification } from '@/domain/notifications';
import { Result } from '@/domain/shared';

export const NOTIFICATIONS_PAGE_SIZE = 30;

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
