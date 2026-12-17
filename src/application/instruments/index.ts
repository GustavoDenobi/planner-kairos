import type { MusicianRepository } from '@/application/ports/musician-repository';
import type {
  CreateInstrumentLoanRecord,
  InstrumentRepository,
  ReturnInstrumentLoanRecord,
} from '@/application/ports/instrument-repository';
import type {
  InstrumentInput,
  InstrumentInputError,
  InstrumentListItem,
  InstrumentLoan,
  InstrumentLoanTerms,
  InstrumentLoanWithInstrument,
  InstrumentPhoto,
  InstrumentPhotoStage,
} from '@/domain/instruments';
import { MAX_PHOTOS_PER_GROUP, validateInstrumentInput } from '@/domain/instruments';
import { Result } from '@/domain/shared';

/** Códigos que a UI sabe explicar. O resto vira "unexpected". */
const KNOWN_ERRORS = [
  'forbidden',
  'not_found',
  'musician_not_found',
  'instrument_unavailable',
  'instrument_already_on_loan',
  'instrument_has_open_loan',
  'instrument_has_loan_history',
  'invalid_due_date',
  'loan_not_pending',
  'loan_not_active',
  'loan_closed',
  'invalid_signer_name',
  'invalid_terms',
  'duplicate_asset_tag',
  'plan_limit_storage',
  'instrument_photo_checkout_locked',
  'instrument_photo_return_not_allowed',
  'too_many_photos',
] as const;

export type InstrumentErrorCode = (typeof KNOWN_ERRORS)[number] | 'unexpected';

function toErrorCode(error: unknown): InstrumentErrorCode {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('instruments_org_asset_tag_idx')) {
    return 'duplicate_asset_tag';
  }
  const known = KNOWN_ERRORS.find((code) => message === code || message.endsWith(`: ${code}`));
  if (known) {
    return known;
  }
  console.error('instrument operation failed:', message);
  return 'unexpected';
}

async function attempt<T>(run: () => Promise<T>): Promise<Result<T, InstrumentErrorCode>> {
  try {
    return Result.ok(await run());
  } catch (error) {
    return Result.fail(toErrorCode(error));
  }
}

export type InstrumentDetail = {
  instrument: InstrumentListItem;
  loans: InstrumentLoan[];
};

/** Foto com link assinado (vale por uma hora). */
export type InstrumentPhotoWithUrl = InstrumentPhoto & { url: string };

export type AddInstrumentPhotoInput = {
  organizationId: string;
  instrumentId: string;
  loanId: string | null;
  stage: InstrumentPhotoStage;
  jpeg: Blob;
  width: number;
  height: number;
};

export type CreateInstrumentLoanInput = CreateInstrumentLoanRecord;
export type ReturnInstrumentLoanInput = ReturnInstrumentLoanRecord;

export type InstrumentUseCaseDeps = {
  instrumentRepo: InstrumentRepository;
  musicianRepo: Pick<MusicianRepository, 'getByUserId'>;
};

export function createInstrumentUseCases({ instrumentRepo, musicianRepo }: InstrumentUseCaseDeps) {
  return {
    listInstruments: (organizationId: string) =>
      attempt(() => instrumentRepo.listForOrg(organizationId)),

    async getInstrumentDetail(
      organizationId: string,
      instrumentId: string,
    ): Promise<Result<InstrumentDetail, InstrumentErrorCode>> {
      return attempt(async () => {
        const [instrument, loans] = await Promise.all([
          instrumentRepo.getById(organizationId, instrumentId),
          instrumentRepo.listLoansForInstrument(organizationId, instrumentId),
        ]);
        if (!instrument) {
          throw new Error('not_found');
        }
        return { instrument, loans };
      });
    },

    async saveInstrument(
      organizationId: string,
      instrumentId: string | null,
      input: InstrumentInput,
    ): Promise<Result<{ id: string }, InstrumentErrorCode | InstrumentInputError>> {
      const validationError = validateInstrumentInput(input);
      if (validationError) {
        return Result.fail(validationError);
      }

      return attempt(async () => {
        const saved = instrumentId
          ? await instrumentRepo.update(organizationId, instrumentId, input)
          : await instrumentRepo.create(organizationId, input);
        return { id: saved.id };
      });
    },

    deleteInstrument: (organizationId: string, instrumentId: string) =>
      attempt(() => instrumentRepo.delete(organizationId, instrumentId)),

    createLoan: (input: CreateInstrumentLoanInput) =>
      attempt(() =>
        instrumentRepo.createLoan({
          ...input,
          checkoutNotes: input.checkoutNotes?.trim() || null,
        }),
      ),

    listMusicianLoans: (organizationId: string, musicianId: string) =>
      attempt(() => instrumentRepo.listLoansForMusician(organizationId, musicianId)),

    /** Empréstimos do usuário logado nesta organização (vazio se ele não é músico aqui). */
    async listMyLoans(
      organizationId: string,
      userId: string,
    ): Promise<Result<InstrumentLoanWithInstrument[], InstrumentErrorCode>> {
      return attempt(async () => {
        const musician = await musicianRepo.getByUserId(organizationId, userId);
        if (!musician) {
          return [];
        }
        return instrumentRepo.listLoansForMusician(organizationId, musician.id);
      });
    },

    getLoan: (organizationId: string, loanId: string) =>
      attempt(async () => {
        const loan = await instrumentRepo.getLoan(organizationId, loanId);
        if (!loan) {
          throw new Error('not_found');
        }
        return loan;
      }),

    acceptLoan: (loanId: string) => attempt(() => instrumentRepo.acceptLoan(loanId)),

    registerInPersonAcceptance: (loanId: string, signerName: string) => {
      if (!signerName.trim()) {
        return Promise.resolve(Result.fail('invalid_signer_name' as const));
      }
      return attempt(() => instrumentRepo.registerInPersonAcceptance(loanId, signerName.trim()));
    },

    returnLoan: (input: ReturnInstrumentLoanInput) =>
      attempt(() =>
        instrumentRepo.returnLoan({ ...input, returnNotes: input.returnNotes?.trim() || null }),
      ),

    cancelLoan: (loanId: string) => attempt(() => instrumentRepo.cancelLoan(loanId)),

    setLoanDueOn: (loanId: string, dueOn: string | null) =>
      attempt(() => instrumentRepo.setLoanDueOn(loanId, dueOn)),

    /** Fotos do acervo (sem loanId) ou de um empréstimo, já com link para exibir. */
    listPhotos: (
      organizationId: string,
      target: { instrumentId: string } | { loanId: string },
    ): Promise<Result<InstrumentPhotoWithUrl[], InstrumentErrorCode>> =>
      attempt(async () => {
        const photos = await instrumentRepo.listPhotos(
          organizationId,
          'loanId' in target ? { loanId: target.loanId } : { instrumentId: target.instrumentId },
        );
        return Promise.all(
          photos.map(async (photo) => ({
            ...photo,
            url: await instrumentRepo.getPhotoUrl(photo.storagePath),
          })),
        );
      }),

    addPhoto: (input: AddInstrumentPhotoInput, currentCount: number) => {
      if (currentCount >= MAX_PHOTOS_PER_GROUP) {
        return Promise.resolve(Result.fail('too_many_photos' as const));
      }
      return attempt(async () => {
        const photo = await instrumentRepo.addPhoto(input);
        return { ...photo, url: await instrumentRepo.getPhotoUrl(photo.storagePath) };
      });
    },

    deletePhoto: (photo: InstrumentPhoto) => attempt(() => instrumentRepo.deletePhoto(photo)),

    setPrimaryPhoto: (photoId: string) => attempt(() => instrumentRepo.setPrimaryPhoto(photoId)),

    getLoanTerms: (organizationId: string): Promise<Result<InstrumentLoanTerms, InstrumentErrorCode>> =>
      attempt(() => instrumentRepo.getLoanTerms(organizationId)),

    saveLoanTerms(organizationId: string, title: string, markdown: string) {
      if (!title.trim() || !markdown.trim()) {
        return Promise.resolve(Result.fail('invalid_terms' as const));
      }
      return attempt(() => instrumentRepo.saveLoanTerms(organizationId, title, markdown));
    },
  };
}

export type InstrumentUseCases = ReturnType<typeof createInstrumentUseCases>;
