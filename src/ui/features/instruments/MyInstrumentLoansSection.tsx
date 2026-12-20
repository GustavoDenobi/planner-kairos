import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { InstrumentLoanWithInstrument } from '@/domain/instruments';
import { isOpenLoan } from '@/domain/instruments';
import { useInstruments } from '@/ui/app/AppServicesContext';
import { LoanCard } from './LoanCard';
import { instrumentLoanPath } from './instrument-routes';
import { instrumentDescription, instrumentErrorMessage } from './instrument-labels';

/** Instrumentos emprestados ao usuário logado, com destaque para termos a aceitar. */
export function MyInstrumentLoansSection({
  orgSlug,
  organizationId,
  userId,
  today,
}: {
  orgSlug: string;
  organizationId: string;
  userId: string;
  today: string;
}) {
  const instruments = useInstruments();
  const [loans, setLoans] = useState<InstrumentLoanWithInstrument[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void instruments.listMyLoans(organizationId, userId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setLoans(result.value);
      } else {
        setError(instrumentErrorMessage(result.error));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [instruments, organizationId, userId]);

  if (loans === null) {
    return error ? (
      <p className="text-sm text-red-600">{error}</p>
    ) : (
      <p className="text-sm text-muted">Carregando…</p>
    );
  }

  const pending = loans.filter((loan) => loan.status === 'pending_acceptance');
  const open = loans.filter((loan) => loan.status === 'active');
  const closed = loans.filter((loan) => !isOpenLoan(loan));

  return (
    <div className="flex flex-col gap-6">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {pending.map((loan) => (
        <div
          key={loan.id}
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40"
        >
          <div>
            <h2 className="text-sm font-semibold text-text">Termo de empréstimo para aceitar</h2>
            <p className="mt-1 text-sm text-text">{instrumentDescription(loan.instrument)}</p>
          </div>
          <Link
            to={instrumentLoanPath(orgSlug, loan.id)}
            className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Ler e aceitar o termo
          </Link>
        </div>
      ))}

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold text-text">Comigo agora</h2>
        {open.length === 0 ? (
          <p className="text-sm text-muted">Nenhum instrumento da organização está com você.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {open.map((loan) => (
              <li key={loan.id}>
                <LoanCard
                  orgSlug={orgSlug}
                  loan={loan}
                  title={instrumentDescription(loan.instrument)}
                  today={today}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
          <h2 className="text-sm font-semibold text-text">Empréstimos anteriores</h2>
          <ul className="flex flex-col gap-2">
            {closed.map((loan) => (
              <li key={loan.id}>
                <LoanCard
                  orgSlug={orgSlug}
                  loan={loan}
                  title={instrumentDescription(loan.instrument)}
                  today={today}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
