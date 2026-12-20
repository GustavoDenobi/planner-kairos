import { useEffect } from 'react';
import { useNotifications } from '@/ui/app/AppServicesContext';
import { useNotificationInbox } from './NotificationsContext';

/**
 * Ao abrir a página de algo (ex.: uma tarefa), marca como lidos os avisos sobre ela,
 * para o sino não continuar contando o que a pessoa já está vendo.
 */
export function useMarkSubjectNotificationsRead(subjectId: string | undefined) {
  const notifications = useNotifications();
  const { confirmed, enabled, unread, refresh } = useNotificationInbox();
  const hasUnread = unread > 0;

  useEffect(() => {
    if (!subjectId || !confirmed || !enabled || !hasUnread) {
      return;
    }
    void notifications.markSubjectRead(subjectId).then((result) => {
      if (result.ok) {
        refresh();
      }
    });
    // Só ao abrir a página (ou trocar de assunto), não a cada mudança do contador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId, confirmed, enabled]);
}
