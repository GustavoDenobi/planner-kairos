import type { InstrumentDisplayStatus, InstrumentLoanStatus } from '@/domain/instruments';
import {
  INSTRUMENT_STATUS_CLASS,
  INSTRUMENT_STATUS_LABEL,
  LOAN_STATUS_CLASS,
  LOAN_STATUS_LABEL,
  OVERDUE_CLASS,
} from './instrument-labels';

const BADGE_CLASS = 'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium';

export function InstrumentStatusBadge({ status }: { status: InstrumentDisplayStatus }) {
  return (
    <span className={`${BADGE_CLASS} ${INSTRUMENT_STATUS_CLASS[status]}`}>
      {INSTRUMENT_STATUS_LABEL[status]}
    </span>
  );
}

export function LoanStatusBadge({
  status,
  overdue = false,
}: {
  status: InstrumentLoanStatus;
  overdue?: boolean;
}) {
  if (overdue) {
    return <span className={`${BADGE_CLASS} ${OVERDUE_CLASS}`}>Atrasado</span>;
  }
  return (
    <span className={`${BADGE_CLASS} ${LOAN_STATUS_CLASS[status]}`}>{LOAN_STATUS_LABEL[status]}</span>
  );
}
