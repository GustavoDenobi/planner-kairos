import { Outlet } from 'react-router-dom';
import { BottomNavBar, type BottomNavBarItem } from '@kairos/ui/BottomNavBar';
import { DisplayPreferencesControls } from '@kairos/ui/DisplayPreferencesControls';
import { IconGauge, IconMusic, IconPlay } from '@kairos/ui/icons';
import { SideNav } from '@kairos/ui/SideNav';
import { spacing } from '@kairos/ui/tokens';
import { TopBar } from '@kairos/ui/TopBar';
import { useLoadingBarPlacement } from '@kairos/ui/useLoadingBar';

const navItems: BottomNavBarItem[] = [
  { to: '/repertorio', label: 'Repertório', icon: <IconMusic className="h-5 w-5 shrink-0" /> },
  { to: '/setlist', label: 'Setlist', icon: <IconPlay className="h-5 w-5 shrink-0" /> },
  { to: '/ferramentas', label: 'Ferramentas', icon: <IconGauge className="h-5 w-5 shrink-0" /> },
];

function AppMark() {
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white"
    >
      <IconMusic className="h-5 w-5" />
    </span>
  );
}

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AppMark />
      <p className="truncate font-semibold text-text">Leitor Musical</p>
    </div>
  );
}

export function AppLayout() {
  useLoadingBarPlacement('belowAppHeader');

  return (
    <div className="flex h-[var(--app-vh)] overflow-x-hidden bg-bg">
      <SideNav
        items={navItems}
        header={(collapsed) => (collapsed ? <AppMark /> : <Brand />)}
        footer={(collapsed) => (
          <div className={collapsed ? '[&>div]:flex-col' : undefined}>
            <DisplayPreferencesControls />
          </div>
        )}
      />
      <div className="flex h-full min-w-0 flex-1 flex-col">
        <TopBar>
          {/* Sem o símbolo: no celular o nome não caberia inteiro. */}
          <p className="min-w-0 truncate font-semibold text-text">Leitor Musical</p>
          <DisplayPreferencesControls variant="compact" />
        </TopBar>
        <div className="shrink-0 md:hidden" style={{ height: spacing.headerOffset }} aria-hidden />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden px-4 pt-4 md:px-6 md:pt-6">
          <div className="flex min-h-0 flex-1 flex-col">
            <Outlet />
            {/* Respiro como elemento, não padding do <main>: padding não entra na área de rolagem. */}
            <div
              className="app-bottom-spacer h-[calc(var(--app-bottom-nav-offset)+1rem)] shrink-0 md:h-6"
              aria-hidden
            />
          </div>
        </main>
        <BottomNavBar items={navItems} />
      </div>
    </div>
  );
}
