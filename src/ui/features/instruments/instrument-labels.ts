import type { InstrumentErrorCode } from '@/application/instruments';
import type {
  InstrumentCondition,
  InstrumentDisplayStatus,
  InstrumentInputError,
  InstrumentLoanStatus,
  InstrumentStoredStatus,
  InstrumentSummary,
} from '@/domain/instruments';

export const INSTRUMENT_CONDITION_OPTIONS: { value: InstrumentCondition; label: string }[] = [
  { value: 'excellent', label: 'Ótimo' },
  { value: 'good', label: 'Bom' },
  { value: 'fair', label: 'Regular' },
  { value: 'needs_repair', label: 'Precisa de reparo' },
];

export function conditionLabel(condition: InstrumentCondition): string {
  return INSTRUMENT_CONDITION_OPTIONS.find((option) => option.value === condition)?.label ?? condition;
}

export const INSTRUMENT_STORED_STATUS_OPTIONS: { value: InstrumentStoredStatus; label: string }[] = [
  { value: 'available', label: 'Disponível' },
  { value: 'maintenance', label: 'Em manutenção' },
  { value: 'retired', label: 'Baixado' },
];

export const INSTRUMENT_STATUS_LABEL: Record<InstrumentDisplayStatus, string> = {
  available: 'Disponível',
  reserved: 'Aguardando aceite',
  on_loan: 'Emprestado',
  maintenance: 'Em manutenção',
  retired: 'Baixado',
};

export const INSTRUMENT_STATUS_CLASS: Record<InstrumentDisplayStatus, string> = {
  available: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  reserved: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  on_loan: 'bg-primary/10 text-primary',
  maintenance: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  retired: 'bg-bg text-muted',
};

export const LOAN_STATUS_LABEL: Record<InstrumentLoanStatus, string> = {
  pending_acceptance: 'Aguardando aceite',
  active: 'Em andamento',
  returned: 'Devolvido',
  cancelled: 'Cancelado',
};

export const LOAN_STATUS_CLASS: Record<InstrumentLoanStatus, string> = {
  pending_acceptance: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  active: 'bg-primary/10 text-primary',
  returned: 'bg-bg text-muted',
  cancelled: 'bg-bg text-muted',
};

export const OVERDUE_CLASS = 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';

/** "Violino · Eagle 4/4 · Nº V-001" */
export function instrumentDescription(instrument: InstrumentSummary): string {
  const details = [instrument.brand, instrument.model, instrument.size].filter(Boolean).join(' ');
  return [
    instrument.name,
    details || null,
    instrument.assetTag ? `Nº ${instrument.assetTag}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function formatLocalDate(date: string | null): string {
  if (!date) {
    return '—';
  }
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMoney(value: number | null): string {
  if (value === null) {
    return '—';
  }
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const ERROR_MESSAGES: Record<InstrumentErrorCode | InstrumentInputError, string> = {
  forbidden: 'Você não tem permissão para fazer isso.',
  not_found: 'Não encontramos este registro. Ele pode ter sido removido.',
  musician_not_found: 'Músico não encontrado nesta organização.',
  instrument_unavailable: 'Este instrumento não está disponível. Confira se ele está em manutenção ou baixado.',
  instrument_already_on_loan: 'Este instrumento já está emprestado ou aguardando aceite.',
  instrument_has_open_loan:
    'Este instrumento tem um empréstimo em aberto. Registre a devolução ou cancele o empréstimo antes.',
  instrument_has_loan_history:
    'Este instrumento já foi emprestado e o histórico precisa ser mantido. Marque-o como baixado em vez de excluir.',
  invalid_due_date: 'A data de devolução não pode ser no passado.',
  loan_not_pending: 'Este empréstimo não está mais aguardando aceite.',
  loan_not_active: 'Este empréstimo não está em andamento.',
  loan_closed: 'Este empréstimo já foi encerrado.',
  invalid_signer_name: 'Informe o nome de quem assinou o termo.',
  invalid_terms: 'Informe o título e o texto do termo.',
  duplicate_asset_tag: 'Já existe um instrumento com este nº de patrimônio.',
  plan_limit_storage:
    'O espaço de armazenamento do plano acabou. Apague arquivos antigos ou fale com o suporte para ampliar.',
  instrument_photo_checkout_locked:
    'As fotos da entrega ficam travadas depois do aceite, porque fazem parte do que o músico aceitou.',
  instrument_photo_return_not_allowed: 'Fotos da devolução só podem ser adicionadas a empréstimos em andamento ou devolvidos.',
  too_many_photos: 'Limite de 12 fotos atingido. Apague alguma antes de adicionar outra.',
  invalid_name: 'Informe o nome do instrumento.',
  invalid_asset_tag: 'O nº de patrimônio está longo demais.',
  invalid_value: 'Informe um valor válido, como 1.500,00.',
  unexpected: 'Algo deu errado. Verifique sua conexão e tente de novo.',
};

export function instrumentErrorMessage(error: InstrumentErrorCode | InstrumentInputError): string {
  return ERROR_MESSAGES[error] ?? ERROR_MESSAGES.unexpected;
}
