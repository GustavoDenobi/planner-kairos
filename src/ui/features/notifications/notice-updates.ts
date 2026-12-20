import type { ViewEntry } from '@/application/offline/view-changes';
import { describeNotification, type Notification } from '@/domain/notifications';

/** Lido ou não lido fica fora: muda a cor, não o que o aviso diz. */
export function describeNotices(items: Notification[]): ViewEntry[] {
  return items.map((item) => ({
    key: item.id,
    slot: 'notices',
    content: [describeNotification(item), item.updatedAt],
  }));
}

/** Os mais recentes na frente; os antigos que a pessoa já carregou continuam depois deles. */
export function joinNotices(recent: Notification[], older: Notification[]): Notification[] {
  const known = new Set(recent.map((item) => item.id));
  return [...recent, ...older.filter((item) => !known.has(item.id))];
}

export function withNoticesRead(
  items: Notification[],
  ids: ReadonlySet<string>,
  readAt: string,
): Notification[] {
  return items.map((item) => (ids.has(item.id) && !item.readAt ? { ...item, readAt } : item));
}
