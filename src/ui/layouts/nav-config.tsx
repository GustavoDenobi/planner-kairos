import type { OrganizationWithRole } from '@/application/ports';
import {
  IconCalendar,
  IconHome,
  IconTuningFork,
  IconMusicStand,
  IconClipboardCheck,
  IconMusic,
  IconPlay,
  IconTrumpet,
  IconUser,
  IconGroups,
} from '@kairos/ui/icons';
import type { ReactNode } from 'react';

export type NavItem = {
  to: string;
  label: string;
  icon: ReactNode;
  adminOnly?: boolean;
  /** No mobile, fica no painel "Mais" em vez da barra inferior. */
  mobileOverflow?: boolean;
};

export const baseNavItems: NavItem[] = [
  { to: 'inicio', label: 'Início', icon: <IconHome className="h-5 w-5 shrink-0" /> },
  { to: 'agenda', label: 'Agenda', icon: <IconCalendar className="h-5 w-5 shrink-0" /> },
  { to: 'repertorio', label: 'Repertório', icon: <IconMusic className="h-5 w-5 shrink-0" /> },
  { to: 'setlist', label: 'Setlist', icon: <IconPlay className="h-5 w-5 shrink-0" /> },
  {
    to: 'ferramentas',
    label: 'Ferramentas',
    icon: <IconTuningFork className="h-5 w-5 shrink-0" />,
    mobileOverflow: true,
  },
  {
    to: 'tarefas',
    label: 'Tarefas',
    icon: <IconClipboardCheck className="h-5 w-5 shrink-0" />,
  },
];

export const adminNavItems: NavItem[] = [
  {
    to: 'musicos',
    label: 'Músicos',
    icon: <IconUser className="h-5 w-5 shrink-0" />,
    adminOnly: true,
  },
  {
    to: 'grupos',
    label: 'Grupos',
    icon: <IconGroups className="h-5 w-5 shrink-0" />,
    adminOnly: true,
  },
  {
    to: 'partes',
    label: 'Partes',
    icon: <IconMusicStand className="h-5 w-5 shrink-0" />,
    adminOnly: true,
  },
];

/** Sempre por último no menu, para todos os papéis. */
export const trailingNavItems: NavItem[] = [
  {
    to: 'instrumentos',
    label: 'Instrumentos',
    icon: <IconTrumpet className="h-5 w-5 shrink-0" />,
    mobileOverflow: true,
  },
];

export function isOrgAdminAccess(
  org: OrganizationWithRole | undefined,
  isPlatformAdmin = false,
): boolean {
  if (isPlatformAdmin) {
    return true;
  }

  return org?.accessRole === 'admin' || org?.accessRole === 'owner';
}

export function getNavItemsForOrg(
  org: OrganizationWithRole | undefined,
  isPlatformAdmin = false,
): NavItem[] {
  return isOrgAdminAccess(org, isPlatformAdmin)
    ? [...baseNavItems, ...adminNavItems, ...trailingNavItems]
    : [...baseNavItems, ...trailingNavItems];
}
