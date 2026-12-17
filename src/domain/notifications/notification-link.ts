import type { Notification } from './notification';

export type NotificationLinkContext = {
  /** Admin/owner: só eles abrem as páginas de músicos e grupos. */
  isAdmin: boolean;
};

/**
 * Caminho dentro da organização (sem o slug) para onde o aviso leva,
 * ou null quando o destinatário não tem uma página para abrir.
 */
export function notificationLink(
  notification: Notification,
  context: NotificationLinkContext,
): string | null {
  switch (notification.subjectType) {
    case 'practice_task':
      return `tarefas/${notification.subjectId}`;
    case 'piece':
      return `repertorio/${notification.subjectId}`;
    case 'event':
      // Várias datas de uma série fundidas: a agenda mostra todas.
      return notification.kind === 'event_cancelled' && notification.eventCount > 1
        ? 'agenda'
        : `eventos/${notification.subjectId}`;
    case 'group':
      return context.isAdmin ? `grupos/${notification.subjectId}` : null;
    case 'musician':
      if (!context.isAdmin) {
        return null;
      }
      return notification.actorMusicianIds.length > 1
        ? 'musicos'
        : `musicos/${notification.subjectId}`;
  }
}
