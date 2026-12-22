import { useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { BottomNavBar, type BottomNavBarItem } from '@kairos/ui/BottomNavBar';
import { DisplayPreferencesControls } from '@kairos/ui/DisplayPreferencesControls';
import { IconMusic, IconPlay, IconTuningFork } from '@kairos/ui/icons';
import { SideNav } from '@kairos/ui/SideNav';
import { spacing } from '@kairos/ui/tokens';
import { TopBar } from '@kairos/ui/TopBar';
import { useLoadingBarPlacement } from '@kairos/ui/useLoadingBar';
import { AppMark } from './AppMark';

const navItems: BottomNavBarItem[] = [
  { to: '/repertorio', label: 'Repertório', icon: <IconMusic className="h-5 w-5 shrink-0" /> },
  { to: '/setlist', label: 'Setlist', icon: <IconPlay className="h-5 w-5 shrink-0" /> },
  { to: '/ferramentas', label: 'Ferramentas', icon: <IconTuningFork className="h-5 w-5 shrink-0" /> },
];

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
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  // A área de rolagem é a mesma em todas as telas: cada uma começa do topo.
  useLayoutEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex h-[var(--app-vh)] overflow-x-hidden bg-bg">
      <SideNav
        items={navItems}
        header={(collapsed) => (collapsed ? <AppMark /> : <Brand />)}
        footer={(collapsed) => (
          <div className={collapsed ? '[&>div]:flex-col [&_span]:sr-only' : undefined}>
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
        <main
          ref={mainRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden px-4 pt-4 md:px-6 md:pt-[calc(1.5rem+var(--safe-area-top))]"
        >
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
