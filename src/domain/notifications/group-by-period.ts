import type { Notification } from './notification';

export type NotificationPeriod = 'today' | 'week' | 'older';

export type NotificationSection = {
  period: NotificationPeriod;
  label: string;
  items: Notification[];
};

const LABELS: Record<NotificationPeriod, string> = {
  today: 'Hoje',
  week: 'Últimos 7 dias',
  older: 'Anteriores',
};

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Separa a lista (já ordenada, mais recente primeiro) em Hoje / Últimos 7 dias / Anteriores. */
export function groupNotificationsByPeriod(
  notifications: Notification[],
  now: Date,
): NotificationSection[] {
  const today = startOfLocalDay(now).getTime();
  const weekStart = today - 6 * 24 * 60 * 60 * 1000;
  const buckets: Record<NotificationPeriod, Notification[]> = { today: [], week: [], older: [] };

  for (const notification of notifications) {
    const at = new Date(notification.updatedAt).getTime();
    if (at >= today) {
      buckets.today.push(notification);
    } else if (at >= weekStart) {
      buckets.week.push(notification);
    } else {
      buckets.older.push(notification);
    }
  }

  return (['today', 'week', 'older'] as const)
    .filter((period) => buckets[period].length > 0)
    .map((period) => ({ period, label: LABELS[period], items: buckets[period] }));
}
