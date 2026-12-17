import { NavLink } from 'react-router-dom';
import { IconBell } from '@/ui/components/icons';
import { notificationsPath } from './notification-routes';
import { useNotificationInbox } from './NotificationsContext';

function badgeText(unread: number): string {
  return unread > 99 ? '99+' : String(unread);
}

function bellLabel(unread: number): string {
  if (unread === 0) {
    return 'Avisos';
  }
  return `Avisos, ${unread} ${unread === 1 ? 'não lido' : 'não lidos'}`;
}

function Badge({ unread, className }: { unread: number; className: string }) {
  if (unread === 0) {
    return null;
  }
  return (
    <span
      className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white ${className}`}
      aria-hidden
    >
      {badgeText(unread)}
    </span>
  );
}

type NotificationBellProps = {
  orgSlug: string;
  /** icon: só o ícone (cabeçalho mobile, menu recolhido); row: item do menu lateral. */
  variant: 'icon' | 'row';
  className?: string;
};

/** Sino de avisos. Some só para quem não recebe avisos (alunos). */
export function NotificationBell({ orgSlug, variant, className = '' }: NotificationBellProps) {
  const { enabled, unread } = useNotificationInbox();
  if (!enabled) {
    return null;
  }

  if (variant === 'row') {
    return (
      <NavLink
        to={notificationsPath(orgSlug)}
        aria-label={bellLabel(unread)}
        className={({ isActive }) =>
          [
            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            isActive ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-bg hover:text-text',
            className,
          ].join(' ')
        }
      >
        <IconBell className="h-5 w-5 shrink-0" />
        <span className="flex-1">Avisos</span>
        <Badge unread={unread} className="" />
      </NavLink>
    );
  }

  return (
    <NavLink
      to={notificationsPath(orgSlug)}
      title="Avisos"
      aria-label={bellLabel(unread)}
      className={({ isActive }) =>
        [
          'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors',
          isActive ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-bg hover:text-text',
          className,
        ].join(' ')
      }
    >
      <IconBell className="h-5 w-5" />
      <Badge unread={unread} className="absolute -right-0.5 -top-0.5" />
    </NavLink>
  );
}
