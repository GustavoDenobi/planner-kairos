import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useOrg } from '@/ui/app/OrgProvider';
import { useSignOut } from '@/ui/app/auth/AuthProvider';
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconLogOut,
  IconMoreVertical,
  IconUser,
  IconSettings,
} from '@/ui/components/icons';
import { OrgAvatar } from '@/ui/components/OrgAvatar';
import { OrgPickerPanel } from '@/ui/components/OrgPickerDropdown';
import { NotificationBell } from '@/ui/features/notifications/NotificationBell';
import { DisplayPreferencesControls } from '@/ui/components/DisplayPreferencesControls';
import { PwaInstallSidebarButton } from '@/ui/features/pwa/PwaInstallSidebarButton';
import { PwaUpdateSidebarButton } from '@/ui/features/pwa/PwaUpdateIndicators';
import { PWA_INSTALL_BANNER_LABEL } from '@/ui/features/pwa/pwa-install-labels';
import { usePwaInstallContext } from '@/ui/features/pwa/PwaInstallContext';
import { UserAvatar } from '@/ui/components/UserAvatar';
import { useUserProfile } from '@/ui/hooks/useUserProfile';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import { getNavItemsForOrg, type NavItem } from '@/ui/layouts/nav-config';
import { useSidebarCollapsed } from '@/ui/layouts/useSidebarCollapsed';
import { spacing } from '@/ui/theme/tokens';

type SidebarProps = {
  orgSlug: string;
};

export function Sidebar({ orgSlug }: SidebarProps) {
  const { organizations, isPlatformAdmin } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const navItems = getNavItemsForOrg(org, isPlatformAdmin);
  const { collapsed, toggle } = useSidebarCollapsed();
  // Animações do conteúdo só depois que o usuário alterna (não ao carregar a página).
  const [animate, setAnimate] = useState(false);

  function handleToggle() {
    setAnimate(true);
    toggle();
  }

  return (
    <aside
      className={[
        'app-sidebar relative z-30 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface md:flex',
        // Expandida: recorta o conteúdo (largura fixa) enquanto a barra cresce.
        // Recolhida: sem recorte, para os pop-ups saírem pela lateral.
        collapsed ? '' : 'overflow-hidden',
      ].join(' ')}
      data-animate={animate ? '' : undefined}
      style={{ width: collapsed ? spacing.sidebarCollapsedWidth : spacing.sidebarWidth }}
    >
      {collapsed ? (
        <CollapsedSidebar orgSlug={orgSlug} navItems={navItems} onExpand={handleToggle} />
      ) : (
        <ExpandedSidebar orgSlug={orgSlug} navItems={navItems} onCollapse={handleToggle} />
      )}
    </aside>
  );
}

type SidebarContentProps = {
  orgSlug: string;
  navItems: NavItem[];
};

function useSignOutAndRedirect() {
  const signOut = useSignOut();
  const navigate = useNavigate();

  return async function handleSignOut() {
    await signOut();
    navigate('/login');
  };
}

/** Fecha um pop-up ao clicar fora dele ou apertar Esc. */
function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    if (!open) {
      return;
    }

    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, ref, onClose]);
}

function ExpandedSidebar({
  orgSlug,
  navItems,
  onCollapse,
}: SidebarContentProps & { onCollapse: () => void }) {
  const { organizations, isPlatformAdmin } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const isAdmin = useIsOrgAdmin(org);

  return (
    <div
      className="app-sidebar-fade flex h-full shrink-0 flex-col"
      style={{ width: spacing.sidebarWidth }}
    >
      <div className="border-b border-border px-4 py-4">
        {org && (
          <div className="flex items-start gap-3">
            <OrgAvatar organization={org} size="lg" variant="square" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="truncate font-semibold text-text">{org.name}</p>
                {isAdmin && (
                  <Link
                    to={`/${orgSlug}/configuracao`}
                    className="shrink-0 rounded-lg p-1 text-muted hover:bg-bg hover:text-text"
                    aria-label="Editar organização"
                  >
                    <IconSettings className="h-4 w-4" />
                  </Link>
                )}
              </div>
              {(organizations.length > 1 || isPlatformAdmin) && (
                <Link
                  to="/orgs"
                  className="mt-1 text-xs text-muted hover:text-primary hover:underline"
                >
                  Trocar organização
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-3">
        {navItems.map((item, index) => (
          <NavLink
            key={item.to}
            to={`/${orgSlug}/${item.to}`}
            style={sidebarIndexStyle(index)}
            className={({ isActive }) =>
              [
                'app-sidebar-slide flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-bg hover:text-text',
              ].join(' ')
            }
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
        <NotificationBell
          orgSlug={orgSlug}
          variant="row"
          className="app-sidebar-slide"
        />
        <button
          type="button"
          onClick={onCollapse}
          style={sidebarIndexStyle(navItems.length)}
          className="app-sidebar-slide mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-bg hover:text-text"
        >
          <IconChevronLeft className="h-5 w-5 shrink-0" />
          <span>Recolher menu</span>
        </button>
      </nav>

      <div className="border-t border-border p-3">
        <UserMenuButton variant="expanded" />
        <PwaUpdateSidebarButton variant="expanded" />
        <PwaInstallSidebarButton />
      </div>
    </div>
  );
}

/** Índice para escalonar a animação de entrada dos itens (CSS --sidebar-i). */
function sidebarIndexStyle(index: number): CSSProperties {
  return { '--sidebar-i': index } as CSSProperties;
}

const iconButtonClass =
  'flex h-10 w-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-bg hover:text-text';

function CollapsedSidebar({
  orgSlug,
  navItems,
  onExpand,
}: SidebarContentProps & { onExpand: () => void }) {
  const { installable, openModal } = usePwaInstallContext();

  return (
    <div className="flex h-full flex-col items-center py-3">
      <div className="app-sidebar-pop">
        <CollapsedOrgButton orgSlug={orgSlug} />
      </div>

      <div className="app-sidebar-fade my-3 h-px w-8 bg-border" aria-hidden />

      <nav className="flex flex-1 flex-col items-center gap-1" aria-label="Navegação principal">
        {navItems.map((item, index) => (
          <NavLink
            key={item.to}
            to={`/${orgSlug}/${item.to}`}
            title={item.label}
            aria-label={item.label}
            style={sidebarIndexStyle(index + 1)}
            className={({ isActive }) =>
              [
                'app-sidebar-pop flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted hover:bg-bg hover:text-text',
              ].join(' ')
            }
          >
            {item.icon}
          </NavLink>
        ))}
        <NotificationBell orgSlug={orgSlug} variant="icon" className="app-sidebar-pop" />
        <button
          type="button"
          onClick={onExpand}
          style={sidebarIndexStyle(navItems.length + 1)}
          className={`app-sidebar-pop mt-auto ${iconButtonClass}`}
          title="Expandir menu"
          aria-label="Expandir menu"
        >
          <IconChevronRight className="h-5 w-5" />
        </button>
      </nav>

      <div className="app-sidebar-fade my-3 h-px w-8 bg-border" aria-hidden />

      <div
        className="app-sidebar-pop flex flex-col items-center gap-2"
        style={sidebarIndexStyle(navItems.length + 2)}
      >
        <UserMenuButton variant="collapsed" />
        <PwaUpdateSidebarButton variant="collapsed" />
        {installable ? (
          <button
            type="button"
            onClick={openModal}
            className={iconButtonClass}
            title={PWA_INSTALL_BANNER_LABEL}
            aria-label={PWA_INSTALL_BANNER_LABEL}
          >
            <IconDownload className="h-5 w-5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CollapsedOrgButton({ orgSlug }: { orgSlug: string }) {
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCloseCallback(setOpen);
  useDismiss(open, ref, close);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={organizations.length === 0}
        className="flex rounded-lg ring-2 ring-transparent transition hover:ring-primary/30 disabled:cursor-default disabled:hover:ring-transparent"
        title={org ? `${org.name} — trocar organização` : 'Trocar organização'}
        aria-label="Trocar organização"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        {org ? (
          <OrgAvatar organization={org} size="md" variant="square" />
        ) : (
          <span className="h-10 w-10 rounded-lg bg-bg" />
        )}
      </button>

      {open && organizations.length > 0 && (
        <OrgPickerPanel
          orgSlug={orgSlug}
          onClose={close}
          className="absolute left-full top-0 z-40 ml-3 w-64"
        />
      )}
    </div>
  );
}

/** Avatar (recolhida) ou avatar + nome + e-mail + ⋯ (expandida); ao clicar, abre o menu do usuário. */
function UserMenuButton({ variant }: { variant: 'expanded' | 'collapsed' }) {
  const profile = useUserProfile();
  const handleSignOut = useSignOutAndRedirect();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCloseCallback(setOpen);
  useDismiss(open, ref, close);
  const name = profile?.displayName ?? 'Usuário';
  const isExpanded = variant === 'expanded';

  return (
    <div ref={ref} className="relative">
      {isExpanded ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className={[
            'flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left transition-colors hover:bg-bg',
            open ? 'bg-bg' : '',
          ].join(' ')}
          aria-label="Menu do usuário"
          aria-expanded={open}
        >
          <UserAvatar size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-text">{name}</span>
            {profile?.email && (
              <span className="block truncate text-xs text-muted">{profile.email}</span>
            )}
          </span>
          <IconMoreVertical className="h-5 w-5 shrink-0 text-muted" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex rounded-full ring-2 ring-transparent transition hover:ring-primary/30"
          title={name}
          aria-label="Menu do usuário"
          aria-expanded={open}
        >
          <UserAvatar size="md" />
        </button>
      )}

      {open && (
        <div
          className={[
            'app-sidebar-menu absolute z-40 rounded-xl border border-border bg-surface py-1 shadow-lg',
            // Expandida: abre para cima, dentro da barra. Recolhida: abre ao lado.
            isExpanded ? 'inset-x-0 bottom-full mb-2' : 'bottom-0 left-full ml-3 w-60',
          ].join(' ')}
        >
          {!isExpanded && (
            <div className="border-b border-border px-3 py-2">
              <p className="truncate text-sm font-medium text-text">{name}</p>
              {profile?.email && <p className="truncate text-xs text-muted">{profile.email}</p>}
            </div>
          )}
          <div className="flex justify-center border-b border-border p-2">
            <DisplayPreferencesControls variant="menu-item" />
          </div>
          <div className="p-1">
            <Link
              to="/conta"
              onClick={close}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-text hover:bg-bg"
            >
              <IconUser className="h-5 w-5" />
              <span>Minha conta</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                close();
                void handleSignOut();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-text hover:bg-bg"
            >
              <IconLogOut className="h-5 w-5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function useCloseCallback(setOpen: (value: boolean) => void) {
  return useCallback(() => setOpen(false), [setOpen]);
}
