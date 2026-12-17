import { Link } from 'react-router-dom';
import type { InstrumentLoan } from '@/domain/instruments';
import { isLoanOverdue } from '@/domain/instruments';
import { IconChevronRight } from '@/ui/components/icons';
import { LoanStatusBadge } from './InstrumentBadges';
import { formatLocalDate } from './instrument-labels';
import { instrumentLoanPath } from './instrument-routes';

function loanDates(loan: InstrumentLoan): string {
  if (loan.status === 'returned') {
    return `Devolvido em ${new Date(loan.returnedAt!).toLocaleDateString('pt-BR')}`;
  }
  if (loan.status === 'cancelled') {
    return `Cancelado em ${new Date(loan.cancelledAt!).toLocaleDateString('pt-BR')}`;
  }
  const since =
    loan.status === 'active'
      ? `Desde ${new Date(loan.activatedAt!).toLocaleDateString('pt-BR')}`
      : `Criado em ${new Date(loan.createdAt).toLocaleDateString('pt-BR')}`;
  return loan.dueOn ? `${since} · devolver até ${formatLocalDate(loan.dueOn)}` : since;
}

/** Linha clicável de um empréstimo. `title` é o instrumento ou o músico, conforme a tela. */
export function LoanCard({
  orgSlug,
  loan,
  title,
  today,
}: {
  orgSlug: string;
  loan: InstrumentLoan;
  title: string;
  today: string;
}) {
  return (
    <Link
      to={instrumentLoanPath(orgSlug, loan.id)}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm transition-colors hover:bg-bg"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-text">{title}</span>
          <LoanStatusBadge status={loan.status} overdue={isLoanOverdue(loan, today)} />
        </div>
        <p className="mt-0.5 text-muted">{loanDates(loan)}</p>
      </div>
      <IconChevronRight className="h-5 w-5 shrink-0 text-muted" />
    </Link>
  );
}
