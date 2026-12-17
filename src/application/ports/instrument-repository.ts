import type {
  Instrument,
  InstrumentCondition,
  InstrumentInput,
  InstrumentListItem,
  InstrumentLoan,
  InstrumentLoanTerms,
  InstrumentLoanWithInstrument,
  InstrumentPhoto,
  InstrumentPhotoStage,
} from '@/domain/instruments';

export type CreateInstrumentLoanRecord = {
  instrumentId: string;
  musicianId: string;
  dueOn: string | null;
  checkoutNotes: string | null;
};

export type ReturnInstrumentLoanRecord = {
  loanId: string;
  returnCondition: InstrumentCondition;
  returnNotes: string | null;
  sendToMaintenance: boolean;
};

export type AddInstrumentPhotoRecord = {
  organizationId: string;
  instrumentId: string;
  loanId: string | null;
  stage: InstrumentPhotoStage;
  /** JPEG já reduzido pelo cliente. */
  jpeg: Blob;
  width: number;
  height: number;
};

/**
 * Erros de banco/RPC chegam como Error com a mensagem do RAISE (ex.: "instrument_unavailable").
 */
export type InstrumentRepository = {
  listForOrg(organizationId: string): Promise<InstrumentListItem[]>;
  getById(organizationId: string, instrumentId: string): Promise<InstrumentListItem | null>;
  create(organizationId: string, input: InstrumentInput): Promise<Instrument>;
  update(organizationId: string, instrumentId: string, input: InstrumentInput): Promise<Instrument>;
  delete(organizationId: string, instrumentId: string): Promise<void>;

  listLoansForInstrument(organizationId: string, instrumentId: string): Promise<InstrumentLoan[]>;
  listLoansForMusician(
    organizationId: string,
    musicianId: string,
  ): Promise<InstrumentLoanWithInstrument[]>;
  getLoan(organizationId: string, loanId: string): Promise<InstrumentLoanWithInstrument | null>;

  createLoan(record: CreateInstrumentLoanRecord): Promise<string>;
  acceptLoan(loanId: string): Promise<void>;
  registerInPersonAcceptance(loanId: string, signerName: string): Promise<void>;
  returnLoan(record: ReturnInstrumentLoanRecord): Promise<void>;
  cancelLoan(loanId: string): Promise<void>;
  setLoanDueOn(loanId: string, dueOn: string | null): Promise<void>;

  /** Fotos do acervo (loanId omitido) ou de um empréstimo. */
  listPhotos(
    organizationId: string,
    filter: { instrumentId: string; loanId?: undefined } | { loanId: string; instrumentId?: undefined },
  ): Promise<InstrumentPhoto[]>;
  addPhoto(record: AddInstrumentPhotoRecord): Promise<InstrumentPhoto>;
  deletePhoto(photo: InstrumentPhoto): Promise<void>;
  setPrimaryPhoto(photoId: string): Promise<void>;
  getPhotoUrl(storagePath: string): Promise<string>;

  getLoanTerms(organizationId: string): Promise<InstrumentLoanTerms>;
  saveLoanTerms(organizationId: string, title: string, markdown: string): Promise<number>;
};
