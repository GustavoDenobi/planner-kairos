import { useEffect, useState } from 'react';
import { Outlet, useLocation, useParams } from 'react-router-dom';
import { useLoadingBarPlacement } from '@kairos/ui/useLoadingBar';
import { NotificationInboxProvider } from '@/ui/features/notifications/NotificationsContext';
import { OfflineUnavailableMessage } from '@/ui/features/pwa/OfflineUnavailableMessage';
import { PwaInstallMobileBanner } from '@/ui/features/pwa/PwaInstallMobileBanner';
import { usePwaUpdatePending } from '@/ui/features/pwa/PwaUpdateContext';
import { PwaUpdateMobileBanner } from '@/ui/features/pwa/PwaUpdateIndicators';
import { usePwaInstallContext } from '@/ui/features/pwa/PwaInstallContext';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { BottomNav } from '@/ui/layouts/BottomNav';
import { MobileHeader } from '@/ui/layouts/MobileHeader';
import { Sidebar } from '@/ui/layouts/Sidebar';
import { spacing } from '@kairos/ui/tokens';

function isOfflineAllowedPath(pathname: string): boolean {
  if (pathname.includes('/setlist')) {
    return true;
  }
  if (pathname.includes('/agenda')) {
    return true;
  }
  if (pathname.includes('/eventos/')) {
    return true;
  }
  if (pathname.includes('/musicos')) {
    return true;
  }
  if (pathname.includes('/grupos')) {
    return true;
  }
  if (pathname.includes('/ferramentas')) {
    return true;
  }
  return false;
}

export function AppLayout() {
  const { orgSlug = 'org' } = useParams();
  useLoadingBarPlacement('belowAppHeader');
  const connection = useConnectionStatus();
  const location = useLocation();
  const { visible: installBannerVisible } = usePwaInstallContext();
  const updatePending = usePwaUpdatePending();
  // A atualização adiada ocupa o lugar do banner de instalação.
  const showInstallBanner = installBannerVisible && !updatePending;
  // A tela já aberta continua se a conexão cair: trocá-la apagaria o que está sendo digitado.
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const canOpen =
    connection === 'online' ||
    isOfflineAllowedPath(location.pathname) ||
    openedPath === location.pathname;
  useEffect(() => {
    setOpenedPath(canOpen ? location.pathname : null);
  }, [canOpen, location.pathname]);

  return (
    <NotificationInboxProvider orgSlug={orgSlug}>
      <div className="flex h-[var(--app-vh)] overflow-x-hidden bg-bg">
        <Sidebar orgSlug={orgSlug} />
        <div className="flex h-full min-w-0 flex-1 flex-col">
          <MobileHeader orgSlug={orgSlug} />
          <div
            className="shrink-0 md:hidden"
            style={{ height: spacing.headerOffset }}
            aria-hidden
          />
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden px-4 pt-4 md:px-6 md:pt-6">
            <div className="flex min-h-0 flex-1 flex-col">
              {canOpen ? (
                <Outlet />
              ) : connection === 'connecting' ? (
                <p className="text-sm text-muted">Carregando…</p>
              ) : (
                <OfflineUnavailableMessage />
              )}
              {/*
                Respiro inferior (barra de navegação no celular) como elemento, não padding do <main>:
                páginas mais altas que a tela transbordam este wrapper, e o padding do <main>
                não entra na área de rolagem — o fim da página ficava sob a barra.
              */}
              <div
                className="app-bottom-spacer h-[calc(var(--app-bottom-nav-offset)+1rem)] shrink-0 md:h-6"
                aria-hidden
              />
            </div>
          </main>
          {showInstallBanner ? <div className="h-12 shrink-0 md:hidden" aria-hidden /> : null}
          {updatePending ? <div className="h-8 shrink-0 md:hidden" aria-hidden /> : null}
          {updatePending ? <PwaUpdateMobileBanner /> : <PwaInstallMobileBanner />}
          <BottomNav orgSlug={orgSlug} />
        </div>
      </div>
    </NotificationInboxProvider>
  );
}
