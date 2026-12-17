/**
 * Datas das ferramentas MCP: a IA conversa em dias locais da organização (YYYY-MM-DD)
 * e o banco guarda instantes em UTC.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLocalDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Diferença (ms) entre o relógio local do fuso e UTC no instante dado. */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Início do dia local `YYYY-MM-DD` no fuso, como instante UTC. */
export function startOfLocalDay(date: string, timeZone: string): Date {
  if (!isLocalDate(date)) {
    throw new Error('invalid_date');
  }
  const [y, m, d] = date.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d));
  const first = new Date(guess.getTime() - zoneOffsetMs(guess, timeZone));
  // Segunda passada acerta dias de mudança de horário de verão.
  return new Date(guess.getTime() - zoneOffsetMs(first, timeZone));
}

/** Início do dia seguinte a `date` (limite exclusivo de um intervalo inclusivo). */
export function startOfNextLocalDay(date: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return startOfLocalDay(next.toISOString().slice(0, 10), timeZone);
}

/** `YYYY-MM-DD` do instante no fuso. */
export function toLocalDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** `YYYY-MM-DD HH:mm` no fuso; null passa direto. */
export function toLocalDateTime(iso: string | null, timeZone: string): string | null {
  if (!iso) {
    return null;
  }
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
  return `${toLocalDate(instant, timeZone)} ${time}`;
}

export function addLocalDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const DATE_TIME_RE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})$/;

/** `YYYY-MM-DD HH:mm` no fuso da organização → instante UTC; null se o formato for inválido. */
export function localDateTimeToInstant(value: string, timeZone: string): Date | null {
  const match = DATE_TIME_RE.exec(value.trim());
  if (!match || !isLocalDate(match[1])) {
    return null;
  }
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 23 || minutes > 59) {
    return null;
  }
  const [y, m, d] = match[1].split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hours, minutes));
  const first = new Date(guess.getTime() - zoneOffsetMs(guess, timeZone));
  return new Date(guess.getTime() - zoneOffsetMs(first, timeZone));
}
