import type {
  InstrumentDisplayStatus,
  InstrumentPhoto,
  InstrumentPhotoStage,
  InstrumentInput,
  InstrumentLoan,
  InstrumentStoredStatus,
} from './instrument';

export const INSTRUMENT_NAME_MAX_LENGTH = 120;
export const INSTRUMENT_ASSET_TAG_MAX_LENGTH = 60;

export type InstrumentInputError = 'invalid_name' | 'invalid_asset_tag' | 'invalid_value';

export function validateInstrumentInput(input: InstrumentInput): InstrumentInputError | null {
  const name = input.name.trim();
  if (name.length === 0 || name.length > INSTRUMENT_NAME_MAX_LENGTH) {
    return 'invalid_name';
  }

  const assetTag = input.assetTag?.trim() ?? '';
  if (assetTag.length > INSTRUMENT_ASSET_TAG_MAX_LENGTH) {
    return 'invalid_asset_tag';
  }

  if (
    input.estimatedValue !== null &&
    input.estimatedValue !== undefined &&
    (!Number.isFinite(input.estimatedValue) || input.estimatedValue < 0)
  ) {
    return 'invalid_value';
  }

  return null;
}

export function isOpenLoan(loan: Pick<InstrumentLoan, 'status'>): boolean {
  return loan.status === 'pending_acceptance' || loan.status === 'active';
}

export function instrumentDisplayStatus(
  status: InstrumentStoredStatus,
  openLoan: Pick<InstrumentLoan, 'status'> | null,
): InstrumentDisplayStatus {
  if (openLoan?.status === 'pending_acceptance') {
    return 'reserved';
  }
  if (openLoan?.status === 'active') {
    return 'on_loan';
  }
  return status;
}

/** Empréstimo ativo com devolução prevista antes de hoje (datas locais YYYY-MM-DD). */
export function isLoanOverdue(
  loan: Pick<InstrumentLoan, 'status' | 'dueOn'>,
  today: string,
): boolean {
  return loan.status === 'active' && loan.dueOn !== null && loan.dueOn < today;
}

/** Converte "1.234,56", "1234.56" ou "R$ 1.234" em número. Vazio → null. Inválido → NaN. */
export function parseBrazilianMoney(raw: string): number | null {
  const cleaned = raw.replace(/R\$\s*/i, '').replace(/\s/g, '');
  if (cleaned === '') {
    return null;
  }

  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return Number.NaN;
  }

  return Number(normalized);
}

/** Foto usada como capa: a escolhida ou, sem escolha, a mais antiga do acervo. */
export function coverPhotoId(
  photos: readonly Pick<InstrumentPhoto, 'id' | 'stage' | 'isPrimary' | 'createdAt'>[],
): string | null {
  const catalog = photos.filter((photo) => photo.stage === 'catalog');
  const chosen = catalog.find((photo) => photo.isPrimary);
  if (chosen) {
    return chosen.id;
  }
  const oldest = [...catalog].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return oldest?.id ?? null;
}

/** Pode adicionar/remover fotos desta etapa com o empréstimo neste status? */
export function canEditLoanPhotos(
  stage: Exclude<InstrumentPhotoStage, 'catalog'>,
  loanStatus: InstrumentLoan['status'],
): boolean {
  if (stage === 'checkout') {
    // Depois do aceite, as fotos da entrega fazem parte do que o músico aceitou.
    return loanStatus === 'pending_acceptance';
  }
  return loanStatus === 'active' || loanStatus === 'returned';
}
