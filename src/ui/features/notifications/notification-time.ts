const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const timeFormat = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

/** "agora", "há 5 min", "há 3 h", "ontem, 14:30", "4 de dez., 14:30". */
export function formatNotificationTime(iso: string, now: Date): string {
  const date = new Date(iso);
  const diff = now.getTime() - date.getTime();
  if (diff < MINUTE) {
    return 'agora';
  }
  if (diff < HOUR) {
    return `há ${Math.floor(diff / MINUTE)} min`;
  }
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return `há ${Math.floor(diff / HOUR)} h`;
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `ontem, ${timeFormat.format(date)}`;
  }
  return `${dateFormat.format(date)}, ${timeFormat.format(date)}`;
}
