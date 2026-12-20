import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { sanitizeLoginReturnPath } from '@/application/identity';
import { shouldPromptOfflineOrgSync } from '@/application/offline/identity-snapshot-use-cases';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { LegalAcceptanceGuard } from '@/ui/app/auth/LegalAcceptanceGuard';
import { useOrg } from '@/ui/app/OrgProvider';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

export function AuthGuard() {
  const { session, isLoading } = useAuth();
  const location = useLocation();
  const isReacceptanceRoute = location.pathname === '/reaceitar-termos';

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">
        Carregando…
      </div>
    );
  }

  if (!session) {
    // Consentimento do conector de IA: volta para a mesma tela depois do login.
    const returnPath = sanitizeLoginReturnPath(`${location.pathname}${location.search}`);
    return (
      <Navigate to={returnPath ? `/login?voltar=${encodeURIComponent(returnPath)}` : '/login'} replace />
    );
  }

  if (isReacceptanceRoute) {
    return <Outlet />;
  }

  return (
    <LegalAcceptanceGuard>
      <OrgGuard>
        <Outlet />
      </OrgGuard>
    </LegalAcceptanceGuard>
  );
}

function OrgGuard({ children }: { children: React.ReactNode }) {
  const { orgSlug } = useParams();
  const { organizations, isLoading, isOfflineData, isConfirming, resolveOrgBySlug, refreshOrganizations, isPlatformAdmin } =
    useOrg();
  const online = useOnlineStatus();
  const [retriedSlug, setRetriedSlug] = useState<string | null>(null);

  const isMember = orgSlug ? resolveOrgBySlug(orgSlug) !== null || isPlatformAdmin : true;

  useEffect(() => {
    if (!orgSlug || isLoading || isConfirming || isMember || retriedSlug === orgSlug) {
      return;
    }

    setRetriedSlug(orgSlug);
    void refreshOrganizations();
  }, [orgSlug, isLoading, isConfirming, isMember, retriedSlug, refreshOrganizations]);

  if (!orgSlug) {
    return <>{children}</>;
  }

  if (isMember) {
    return <>{children}</>;
  }

  if (isLoading || isConfirming || retriedSlug !== orgSlug) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">
        Carregando…
      </div>
    );
  }

  if (organizations.length > 0 || !shouldPromptOfflineOrgSync(online, isOfflineData)) {
    return <Navigate to="/orgs" replace />;
  }

  return (
    <div className="mx-auto max-w-md p-6 text-center">
      <p className="text-sm text-muted">
        Organização não encontrada. Conecte-se à internet para sincronizar seus dados.
      </p>
    </div>
  );
}
