import { IconWifiOff } from '@/ui/components/icons';
import { useOnlineStatus } from './useOnlineStatus';

type OfflineBannerProps = {
  isCached?: boolean;
};

export function OfflineBanner({ isCached = false }: OfflineBannerProps) {
  const online = useOnlineStatus();

  if (online) {
    return null;
  }

  return (
    <div
      className="shrink-0 border-b border-amber-200 bg-amber-50 py-2 text-center text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
      style={{
        paddingLeft: 'max(1rem, var(--safe-area-left))',
        paddingRight: 'max(1rem, var(--safe-area-right))',
      }}
      role="status"
    >
      {isCached
        ? 'Sem conexão. Lendo arquivos salvos no dispositivo.'
        : 'Sem conexão. Alguns conteúdos podem não estar disponíveis.'}
    </div>
  );
}

/** Indicador discreto de falta de conexão, para telas onde o espaço vertical é precioso (leitor). */
export function OfflineIndicator({ isCached = false }: OfflineBannerProps) {
  const online = useOnlineStatus();

  if (online) {
    return null;
  }

  const label = isCached
    ? 'Sem conexão. Lendo arquivos salvos no dispositivo.'
    : 'Sem conexão. Alguns conteúdos podem não estar disponíveis.';

  return (
    <span
      role="status"
      title={label}
      aria-label={label}
      className="inline-flex shrink-0 items-center text-amber-600 dark:text-amber-400"
    >
      <IconWifiOff className="h-4 w-4" aria-hidden />
    </span>
  );
}
