import { useMemo } from 'react';
import { DEFAULT_ORGANIZATION_TIME_ZONE, localDateIn } from '@/domain/practice';

/** Hoje (YYYY-MM-DD) no fuso da organização. */
export function useOrgToday(timeZone: string | undefined): string {
  return useMemo(
    () => localDateIn(new Date(), timeZone ?? DEFAULT_ORGANIZATION_TIME_ZONE),
    [timeZone],
  );
}
