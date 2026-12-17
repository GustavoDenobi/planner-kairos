export type InstrumentCondition = 'excellent' | 'good' | 'fair' | 'needs_repair';

/** Estado gravado no instrumento. "Reservado" e "emprestado" saem do empréstimo aberto. */
export type InstrumentStoredStatus = 'available' | 'maintenance' | 'retired';

/** Estado exibido: o gravado, ou o do empréstimo aberto quando houver. */
export type InstrumentDisplayStatus =
  | 'available'
  | 'reserved'
  | 'on_loan'
  | 'maintenance'
  | 'retired';

export type InstrumentLoanStatus = 'pending_acceptance' | 'active' | 'returned' | 'cancelled';

export type InstrumentLoanAcceptanceMethod = 'digital' | 'in_person';

export type Instrument = {
  id: string;
  organizationId: string;
  partId: string | null;
  name: string;
  assetTag: string | null;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  size: string | null;
  estimatedValue: number | null;
  condition: InstrumentCondition;
  status: InstrumentStoredStatus;
  notes: string | null;
};

export type InstrumentInput = {
  partId: string | null;
  name: string;
  assetTag?: string | null;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  size?: string | null;
  estimatedValue?: number | null;
  condition: InstrumentCondition;
  status: InstrumentStoredStatus;
  notes?: string | null;
};

export type InstrumentLoanAcceptance = {
  method: InstrumentLoanAcceptanceMethod;
  signerName: string;
  acceptedAt: string;
  termVersion: number;
  termHash: string;
};

export type InstrumentLoan = {
  id: string;
  organizationId: string;
  instrumentId: string;
  musicianId: string | null;
  musicianName: string;
  status: InstrumentLoanStatus;
  /** Data local (YYYY-MM-DD). */
  dueOn: string | null;
  checkoutCondition: InstrumentCondition;
  checkoutNotes: string | null;
  termTitle: string;
  termMarkdown: string;
  termVersion: number;
  createdAt: string;
  activatedAt: string | null;
  returnedAt: string | null;
  returnCondition: InstrumentCondition | null;
  returnNotes: string | null;
  cancelledAt: string | null;
  acceptance: InstrumentLoanAcceptance | null;
};

/** Resumo do instrumento que acompanha o empréstimo nas listas. */
export type InstrumentSummary = Pick<
  Instrument,
  'id' | 'name' | 'assetTag' | 'brand' | 'model' | 'size' | 'serialNumber'
>;

export type InstrumentLoanWithInstrument = InstrumentLoan & {
  instrument: InstrumentSummary;
};

export type InstrumentListItem = Instrument & {
  partName: string | null;
  openLoan: InstrumentLoan | null;
  /** Link assinado da capa (ou da foto do acervo mais antiga), se houver. */
  thumbnailUrl: string | null;
};

export type InstrumentLoanTerms = {
  title: string;
  markdown: string;
  /** 0 = termo padrão do sistema (a organização ainda não salvou o seu). */
  version: number;
  isDefault: boolean;
};

/** catalog = foto do acervo; checkout = estado na entrega; return = estado na devolução. */
export type InstrumentPhotoStage = 'catalog' | 'checkout' | 'return';

export type InstrumentPhoto = {
  id: string;
  organizationId: string;
  instrumentId: string;
  loanId: string | null;
  stage: InstrumentPhotoStage;
  storagePath: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  /** Capa escolhida (só fotos do acervo). */
  isPrimary: boolean;
  createdAt: string;
};

/** Quantas fotos cabem por instrumento / por etapa do empréstimo. */
export const MAX_PHOTOS_PER_GROUP = 12;

/** Variáveis aceitas no modelo de termo. */
export const INSTRUMENT_LOAN_TERM_VARIABLES = [
  { token: '{{organizacao}}', label: 'Nome da organização' },
  { token: '{{musico}}', label: 'Nome do músico' },
  { token: '{{instrumento}}', label: 'Instrumento, marca, modelo e tamanho' },
  { token: '{{patrimonio}}', label: 'Nº de patrimônio' },
  { token: '{{numero_serie}}', label: 'Nº de série' },
  { token: '{{estado}}', label: 'Estado na entrega' },
  { token: '{{valor}}', label: 'Valor estimado' },
  { token: '{{prazo}}', label: 'Devolução prevista' },
  { token: '{{data}}', label: 'Data de criação do empréstimo' },
] as const;
