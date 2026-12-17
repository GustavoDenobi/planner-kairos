import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { InstrumentLoanWithInstrument } from '@/domain/instruments';
import { isOpenLoan } from '@/domain/instruments';
import { useInstruments } from '@/ui/app/AppServicesContext';
import { CreateLoanModal } from './CreateLoanModal';
import { LoanCard } from './LoanCard';
import { instrumentLoanPath } from './instrument-routes';
import { instrumentDescription, instrumentErrorMessage } from './instrument-labels';

/** Aba "Instrumentos" do detalhe do músico (admin): o que está com ele e o histórico. */
export function MusicianInstrumentLoansSection({
  orgSlug,
  organizationId,
  musician,
  today,
  canEdit,
}: {
  orgSlug: string;
  organizationId: string;
  musician: { id: string; fullName: string; partNames: string[] };
  today: string;
  canEdit: boolean;
}) {
  const instruments = useInstruments();
  const navigate = useNavigate();
  const [loans, setLoans] = useState<InstrumentLoanWithInstrument[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    const result = await instruments.listMusicianLoans(organizationId, musician.id);
    if (result.ok) {
      setLoans(result.value);
      setError(null);
    } else {
      setLoans([]);
      setError(instrumentErrorMessage(result.error));
    }
  }, [instruments, organizationId, musician.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = loans?.filter(isOpenLoan) ?? [];
  const closed = loans?.filter((loan) => !isOpenLoan(loan)) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text">Com o músico agora</h2>
          {canEdit && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Emprestar instrumento
            </button>
          )}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {loans === null ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : open.length === 0 ? (
          <p className="text-sm text-muted">Nenhum instrumento emprestado.</p>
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

      <CreateLoanModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        organizationId={organizationId}
        today={today}
        musician={musician}
        onCreated={(loanId) => {
          setCreateOpen(false);
          navigate(instrumentLoanPath(orgSlug, loanId));
        }}
      />
    </div>
  );
}
