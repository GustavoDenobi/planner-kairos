import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PieceFileOpenFailure } from '@/domain/repertoire';
import { useSignOut } from '@/ui/app/auth/AuthProvider';
import { useGoBack } from '@/ui/hooks/useGoBack';
import { describePieceFileOpenFailure } from './file-open-failure-labels';

const sectionLabelClass = 'text-xs font-semibold uppercase tracking-wide text-muted';
const primaryButtonClass =
  'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-90';
const secondaryButtonClass =
  'rounded-lg border border-border bg-bg px-4 py-2 text-sm font-medium text-text shadow-sm hover:bg-surface';

type PieceFileOpenErrorPanelProps = {
  failure: PieceFileOpenFailure;
  /** Para onde "Voltar" leva quando não há histórico. */
  backTo: string;
  backLabel?: string;
  onRetry?: () => void;
  /** Ações extras (ex.: pular para a próxima partitura da playlist). */
  extraActions?: ReactNode;
};

/**
 * Tela de erro do leitor: diz ao músico o que aconteceu, por quê e o que
 * fazer, em vez de uma linha vermelha genérica.
 */
export function PieceFileOpenErrorPanel({
  failure,
  backTo,
  backLabel = 'Voltar para a obra',
  onRetry,
  extraActions,
}: PieceFileOpenErrorPanelProps) {
  const copy = describePieceFileOpenFailure(failure);
  const goBack = useGoBack(backTo);
  const signOut = useSignOut();
  const navigate = useNavigate();

  async function handleSignIn() {
    await signOut();
    navigate('/login');
  }

  const showRetry = copy.action === 'retry' && onRetry;
  const showSignIn = copy.action === 'sign_in';

  return (
    <div className="p-4">
      <section
        role="alert"
        data-failure-reason={failure.reason}
        className="mx-auto max-w-xl space-y-4 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6"
      >
        <h2 className="text-lg font-semibold text-text">{copy.title}</h2>

        <div className="space-y-1">
          <h3 className={sectionLabelClass}>Por quê</h3>
          <p className="text-sm text-text">{copy.cause}</p>
        </div>

        <div className="space-y-1">
          <h3 className={sectionLabelClass}>O que fazer</h3>
          <p className="text-sm text-text">{copy.nextStep}</p>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {showSignIn && (
            <button type="button" onClick={() => void handleSignIn()} className={primaryButtonClass}>
              Entrar de novo
            </button>
          )}
          {showRetry && (
            <button type="button" onClick={onRetry} className={primaryButtonClass}>
              Tentar de novo
            </button>
          )}
          {extraActions}
          <button
            type="button"
            onClick={goBack}
            className={showRetry || showSignIn ? secondaryButtonClass : primaryButtonClass}
          >
            {backLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
