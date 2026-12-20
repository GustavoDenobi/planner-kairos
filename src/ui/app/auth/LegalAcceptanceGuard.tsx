import { useEffect, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useIdentity } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';

/** Espera máxima antes de liberar o app; a resposta que chegar depois ainda vale. */
const CHECK_TIMEOUT_MS = 5000;

const CLEARED_KEY = 'planner-kairos:legal-cleared-user';

/** Quem estava em dia na última checagem entra direto; a nova checagem roda por trás. */
function wasClearedBefore(userId: string | null): boolean {
  try {
    return userId !== null && localStorage.getItem(CLEARED_KEY) === userId;
  } catch {
    return false;
  }
}

function rememberCleared(userId: string, cleared: boolean): void {
  try {
    if (cleared) {
      localStorage.setItem(CLEARED_KEY, userId);
    } else {
      localStorage.removeItem(CLEARED_KEY);
    }
  } catch {
    // Sem armazenamento: a próxima abertura espera a checagem.
  }
}

/** Telas de leitura: nada pode tirar a partitura da frente de quem está tocando. */
function isReaderPath(pathname: string): boolean {
  return /\/setlist\/[^/]+\/\d+$|\/repertorio\/[^/]+\/arquivo\//.test(pathname);
}

export function LegalAcceptanceGuard({ children }: { children: React.ReactNode }) {
  const identity = useIdentity();
  const { userId, isOfflineSession } = useAuth();
  const location = useLocation();
  const { orgSlug } = useParams();
  const online = useOnlineStatus();
  const [checking, setChecking] = useState(() => !wasClearedBefore(userId));
  const [hasPending, setHasPending] = useState(false);
  // Só vale para a partitura que já estava aberta quando a pendência chegou.
  const [isReading, setIsReading] = useState(false);

  useEffect(() => {
    // Sem internet não há como consultar nem registrar aceites: o app abre com os
    // dados do aparelho e a checagem roda quando a conexão voltar.
    if (!userId || !online || isOfflineSession) {
      setChecking(false);
      return;
    }

    let cancelled = false;
    const timeout = setTimeout(() => setChecking(false), CHECK_TIMEOUT_MS);

    void identity
      .getPendingLegalAcceptances(userId, orgSlug ?? null)
      .then((pending) => {
        if (!cancelled) {
          setHasPending(pending.length > 0);
          rememberCleared(userId, pending.length === 0);
        }
      })
      .catch(() => {
        // Conexão sem resposta: não bloqueia; a próxima navegação consulta de novo.
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelled) {
          setChecking(false);
        }
      });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [identity, userId, orgSlug, online, isOfflineSession, location.pathname]);

  const inReader = isReaderPath(location.pathname);
  useEffect(() => {
    if (!inReader) {
      setIsReading(false);
    } else if (!checking && !hasPending) {
      setIsReading(true);
    }
  }, [inReader, checking, hasPending]);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">
        Carregando…
      </div>
    );
  }

  if (hasPending && !(inReader && isReading)) {
    const orgQuery = orgSlug ? `?org=${encodeURIComponent(orgSlug)}` : '';
    return <Navigate to={`/reaceitar-termos${orgQuery}`} replace />;
  }

  return <>{children}</>;
}
