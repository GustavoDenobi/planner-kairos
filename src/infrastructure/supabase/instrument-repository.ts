import type { InstrumentRepository } from '@/application/ports/instrument-repository';
import type {
  Instrument,
  InstrumentCondition,
  InstrumentInput,
  InstrumentListItem,
  InstrumentLoan,
  InstrumentLoanAcceptanceMethod,
  InstrumentLoanStatus,
  InstrumentLoanWithInstrument,
  InstrumentPhoto,
  InstrumentPhotoStage,
  InstrumentStoredStatus,
  InstrumentSummary,
} from '@/domain/instruments';
import { coverPhotoId } from '@/domain/instruments';
import { supabase } from './client';

const INSTRUMENT_COLUMNS = `
  id, organization_id, part_id, name, asset_tag, brand, model, serial_number, size,
  estimated_value, condition, status, notes,
  parts (name)
`;

const ACCEPTANCE_COLUMNS = 'method, signer_name, accepted_at, term_version, term_hash';

const LOAN_COLUMNS = `
  id, organization_id, instrument_id, musician_id, musician_name_snapshot, status, due_on,
  checkout_condition, checkout_notes, term_title, term_markdown, term_version,
  created_at, activated_at, returned_at, return_condition, return_notes, cancelled_at,
  instrument_loan_acceptances (${ACCEPTANCE_COLUMNS})
`;

const LOAN_WITH_INSTRUMENT_COLUMNS = `
  ${LOAN_COLUMNS},
  instruments (id, name, asset_tag, brand, model, size, serial_number)
`;

const PHOTO_BUCKET = 'org-assets';

const PHOTO_COLUMNS =
  'id, organization_id, instrument_id, loan_id, stage, storage_path, byte_size, width, height, is_primary, created_at';

type PhotoRow = {
  id: string;
  organization_id: string;
  instrument_id: string;
  loan_id: string | null;
  stage: InstrumentPhotoStage;
  storage_path: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  is_primary: boolean;
  created_at: string;
};

function mapPhoto(row: PhotoRow): InstrumentPhoto {
  return {
    id: row.id,
    organizationId: row.organization_id,
    instrumentId: row.instrument_id,
    loanId: row.loan_id,
    stage: row.stage,
    storagePath: row.storage_path,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}

const OPEN_LOAN_STATUSES: InstrumentLoanStatus[] = ['pending_acceptance', 'active'];

type InstrumentRow = {
  id: string;
  organization_id: string;
  part_id: string | null;
  name: string;
  asset_tag: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  size: string | null;
  estimated_value: number | string | null;
  condition: InstrumentCondition;
  status: InstrumentStoredStatus;
  notes: string | null;
  parts: { name: string } | null;
};

type AcceptanceRow = {
  method: InstrumentLoanAcceptanceMethod;
  signer_name: string;
  accepted_at: string;
  term_version: number;
  term_hash: string;
};

type LoanRow = {
  id: string;
  organization_id: string;
  instrument_id: string;
  musician_id: string | null;
  musician_name_snapshot: string;
  status: InstrumentLoanStatus;
  due_on: string | null;
  checkout_condition: InstrumentCondition;
  checkout_notes: string | null;
  term_title: string;
  term_markdown: string;
  term_version: number;
  created_at: string;
  activated_at: string | null;
  returned_at: string | null;
  return_condition: InstrumentCondition | null;
  return_notes: string | null;
  cancelled_at: string | null;
  // Um-para-um (loan_id é único): o PostgREST devolve objeto, mas aceitamos lista.
  instrument_loan_acceptances: AcceptanceRow | AcceptanceRow[] | null;
};

type LoanWithInstrumentRow = LoanRow & {
  instruments: {
    id: string;
    name: string;
    asset_tag: string | null;
    brand: string | null;
    model: string | null;
    size: string | null;
    serial_number: string | null;
  } | null;
};

function mapInstrument(row: InstrumentRow): Instrument {
  return {
    id: row.id,
    organizationId: row.organization_id,
    partId: row.part_id,
    name: row.name,
    assetTag: row.asset_tag,
    brand: row.brand,
    model: row.model,
    serialNumber: row.serial_number,
    size: row.size,
    estimatedValue: row.estimated_value === null ? null : Number(row.estimated_value),
    condition: row.condition,
    status: row.status,
    notes: row.notes,
  };
}

function mapLoan(row: LoanRow): InstrumentLoan {
  const acceptanceRow = Array.isArray(row.instrument_loan_acceptances)
    ? (row.instrument_loan_acceptances[0] ?? null)
    : row.instrument_loan_acceptances;

  return {
    id: row.id,
    organizationId: row.organization_id,
    instrumentId: row.instrument_id,
    musicianId: row.musician_id,
    musicianName: row.musician_name_snapshot,
    status: row.status,
    dueOn: row.due_on,
    checkoutCondition: row.checkout_condition,
    checkoutNotes: row.checkout_notes,
    termTitle: row.term_title,
    termMarkdown: row.term_markdown,
    termVersion: row.term_version,
    createdAt: row.created_at,
    activatedAt: row.activated_at,
    returnedAt: row.returned_at,
    returnCondition: row.return_condition,
    returnNotes: row.return_notes,
    cancelledAt: row.cancelled_at,
    acceptance: acceptanceRow
      ? {
          method: acceptanceRow.method,
          signerName: acceptanceRow.signer_name,
          acceptedAt: acceptanceRow.accepted_at,
          termVersion: acceptanceRow.term_version,
          termHash: acceptanceRow.term_hash,
        }
      : null,
  };
}

function mapLoanWithInstrument(row: LoanWithInstrumentRow): InstrumentLoanWithInstrument {
  const instrument: InstrumentSummary = row.instruments
    ? {
        id: row.instruments.id,
        name: row.instruments.name,
        assetTag: row.instruments.asset_tag,
        brand: row.instruments.brand,
        model: row.instruments.model,
        size: row.instruments.size,
        serialNumber: row.instruments.serial_number,
      }
    : {
        id: row.instrument_id,
        name: 'Instrumento',
        assetTag: null,
        brand: null,
        model: null,
        size: null,
        serialNumber: null,
      };

  return { ...mapLoan(row), instrument };
}

function toInstrumentColumns(input: InstrumentInput) {
  const text = (value: string | null | undefined) => {
    const trimmed = value?.trim() ?? '';
    return trimmed === '' ? null : trimmed;
  };

  return {
    part_id: input.partId,
    name: input.name.trim(),
    asset_tag: text(input.assetTag),
    brand: text(input.brand),
    model: text(input.model),
    serial_number: text(input.serialNumber),
    size: text(input.size),
    estimated_value: input.estimatedValue ?? null,
    condition: input.condition,
    status: input.status,
    notes: text(input.notes),
  };
}

function rpcError(error: { message: string } | null, fallback: string): Error {
  return new Error(error?.message ?? fallback);
}

export function createInstrumentRepository(): InstrumentRepository {
  async function listOpenLoans(organizationId: string, instrumentId?: string) {
    let query = supabase
      .from('instrument_loans')
      .select(LOAN_COLUMNS)
      .eq('organization_id', organizationId)
      .in('status', OPEN_LOAN_STATUSES);

    if (instrumentId) {
      query = query.eq('instrument_id', instrumentId);
    }

    const { data, error } = await query;
    if (error || !data) {
      throw rpcError(error, 'instrument_loans_list_failed');
    }

    const byInstrument = new Map<string, InstrumentLoan>();
    for (const row of data as unknown as LoanRow[]) {
      byInstrument.set(row.instrument_id, mapLoan(row));
    }
    return byInstrument;
  }

  /** Link assinado da capa de cada instrumento (escolhida ou a foto do acervo mais antiga). */
  async function listThumbnails(organizationId: string, instrumentId?: string) {
    let query = supabase
      .from('instrument_photos')
      .select('id, instrument_id, stage, storage_path, is_primary, created_at')
      .eq('organization_id', organizationId)
      .eq('stage', 'catalog');
    if (instrumentId) {
      query = query.eq('instrument_id', instrumentId);
    }

    const { data, error } = await query;
    const urls = new Map<string, string>();
    if (error || !data || data.length === 0) {
      if (error) {
        console.error('instrument thumbnails not loaded:', error.message);
      }
      return urls;
    }

    const byInstrument = new Map<string, typeof data>();
    for (const row of data) {
      byInstrument.set(row.instrument_id, [...(byInstrument.get(row.instrument_id) ?? []), row]);
    }

    const coverPaths = new Map<string, string>();
    for (const [id, rows] of byInstrument) {
      const coverId = coverPhotoId(
        rows.map((row) => ({
          id: row.id,
          stage: row.stage,
          isPrimary: row.is_primary,
          createdAt: row.created_at,
        })),
      );
      const cover = rows.find((row) => row.id === coverId);
      if (cover) {
        coverPaths.set(cover.storage_path, id);
      }
    }

    const { data: signed, error: signError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls([...coverPaths.keys()], 3600);
    if (signError || !signed) {
      console.error('instrument thumbnails not signed:', signError?.message);
      return urls;
    }
    for (const entry of signed) {
      const id = entry.path ? coverPaths.get(entry.path) : undefined;
      if (id && entry.signedUrl) {
        urls.set(id, entry.signedUrl);
      }
    }
    return urls;
  }

  function toListItem(
    row: InstrumentRow,
    openLoans: Map<string, InstrumentLoan>,
    thumbnails: Map<string, string>,
  ) {
    return {
      ...mapInstrument(row),
      partName: row.parts?.name ?? null,
      openLoan: openLoans.get(row.id) ?? null,
      thumbnailUrl: thumbnails.get(row.id) ?? null,
    } satisfies InstrumentListItem;
  }

  return {
    async listForOrg(organizationId) {
      const [{ data, error }, openLoans, thumbnails] = await Promise.all([
        supabase
          .from('instruments')
          .select(INSTRUMENT_COLUMNS)
          .eq('organization_id', organizationId)
          .order('name'),
        listOpenLoans(organizationId),
        listThumbnails(organizationId),
      ]);

      if (error || !data) {
        throw rpcError(error, 'instruments_list_failed');
      }

      return (data as unknown as InstrumentRow[]).map((row) => toListItem(row, openLoans, thumbnails));
    },

    async getById(organizationId, instrumentId) {
      const { data, error } = await supabase
        .from('instruments')
        .select(INSTRUMENT_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('id', instrumentId)
        .maybeSingle();

      if (error) {
        throw rpcError(error, 'instrument_get_failed');
      }
      if (!data) {
        return null;
      }

      const [openLoans, thumbnails] = await Promise.all([
        listOpenLoans(organizationId, instrumentId),
        listThumbnails(organizationId, instrumentId),
      ]);
      return toListItem(data as unknown as InstrumentRow, openLoans, thumbnails);
    },

    async create(organizationId, input) {
      const { data, error } = await supabase
        .from('instruments')
        .insert({ organization_id: organizationId, ...toInstrumentColumns(input) })
        .select(INSTRUMENT_COLUMNS)
        .single();

      if (error || !data) {
        throw rpcError(error, 'instrument_create_failed');
      }
      return mapInstrument(data as unknown as InstrumentRow);
    },

    async update(organizationId, instrumentId, input) {
      const { data, error } = await supabase
        .from('instruments')
        .update(toInstrumentColumns(input))
        .eq('organization_id', organizationId)
        .eq('id', instrumentId)
        .select(INSTRUMENT_COLUMNS)
        .single();

      if (error || !data) {
        throw rpcError(error, 'instrument_update_failed');
      }
      return mapInstrument(data as unknown as InstrumentRow);
    },

    async delete(organizationId, instrumentId) {
      // As linhas das fotos saem em cascata; os arquivos, depois que o instrumento sumir.
      const { data: photoRows } = await supabase
        .from('instrument_photos')
        .select('storage_path')
        .eq('organization_id', organizationId)
        .eq('instrument_id', instrumentId);

      const { error } = await supabase
        .from('instruments')
        .delete()
        .eq('organization_id', organizationId)
        .eq('id', instrumentId);

      if (error) {
        // 23503: chave estrangeira (há empréstimos no histórico).
        throw new Error(error.code === '23503' ? 'instrument_has_loan_history' : error.message);
      }

      const paths = (photoRows ?? []).map((row) => row.storage_path);
      if (paths.length > 0) {
        const { error: storageError } = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
        if (storageError) {
          console.error('instrument photo files not removed:', storageError.message);
        }
      }
    },

    async listLoansForInstrument(organizationId, instrumentId) {
      const { data, error } = await supabase
        .from('instrument_loans')
        .select(LOAN_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('instrument_id', instrumentId)
        .order('created_at', { ascending: false });

      if (error || !data) {
        throw rpcError(error, 'instrument_loans_list_failed');
      }
      return (data as unknown as LoanRow[]).map(mapLoan);
    },

    async listLoansForMusician(organizationId, musicianId) {
      const { data, error } = await supabase
        .from('instrument_loans')
        .select(LOAN_WITH_INSTRUMENT_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('musician_id', musicianId)
        .order('created_at', { ascending: false });

      if (error || !data) {
        throw rpcError(error, 'instrument_loans_list_failed');
      }
      return (data as unknown as LoanWithInstrumentRow[]).map(mapLoanWithInstrument);
    },

    async getLoan(organizationId, loanId) {
      const { data, error } = await supabase
        .from('instrument_loans')
        .select(LOAN_WITH_INSTRUMENT_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('id', loanId)
        .maybeSingle();

      if (error) {
        throw rpcError(error, 'instrument_loan_get_failed');
      }
      return data ? mapLoanWithInstrument(data as unknown as LoanWithInstrumentRow) : null;
    },

    async createLoan(record) {
      const { data, error } = await supabase.rpc('create_instrument_loan', {
        p_instrument_id: record.instrumentId,
        p_musician_id: record.musicianId,
        p_due_on: record.dueOn as string,
        p_checkout_notes: record.checkoutNotes as string,
      });

      if (error || !data) {
        throw rpcError(error, 'instrument_loan_create_failed');
      }
      return data as string;
    },

    async acceptLoan(loanId) {
      const { error } = await supabase.rpc('accept_instrument_loan', { p_loan_id: loanId });
      if (error) {
        throw rpcError(error, 'instrument_loan_accept_failed');
      }
    },

    async registerInPersonAcceptance(loanId, signerName) {
      const { error } = await supabase.rpc('register_in_person_instrument_loan_acceptance', {
        p_loan_id: loanId,
        p_signer_name: signerName,
      });
      if (error) {
        throw rpcError(error, 'instrument_loan_accept_failed');
      }
    },

    async returnLoan(record) {
      const { error } = await supabase.rpc('return_instrument_loan', {
        p_loan_id: record.loanId,
        p_return_condition: record.returnCondition,
        p_return_notes: record.returnNotes as string,
        p_send_to_maintenance: record.sendToMaintenance,
      });
      if (error) {
        throw rpcError(error, 'instrument_loan_return_failed');
      }
    },

    async cancelLoan(loanId) {
      const { error } = await supabase.rpc('cancel_instrument_loan', { p_loan_id: loanId });
      if (error) {
        throw rpcError(error, 'instrument_loan_cancel_failed');
      }
    },

    async setLoanDueOn(loanId, dueOn) {
      const { error } = await supabase.rpc('set_instrument_loan_due_on', {
        p_loan_id: loanId,
        p_due_on: dueOn as string,
      });
      if (error) {
        throw rpcError(error, 'instrument_loan_due_failed');
      }
    },

    async listPhotos(organizationId, filter) {
      let query = supabase
        .from('instrument_photos')
        .select(PHOTO_COLUMNS)
        .eq('organization_id', organizationId)
        .order('created_at');

      query = filter.loanId
        ? query.eq('loan_id', filter.loanId)
        : query.eq('instrument_id', filter.instrumentId).is('loan_id', null);

      const { data, error } = await query;
      if (error || !data) {
        throw rpcError(error, 'instrument_photos_list_failed');
      }
      return (data as PhotoRow[]).map(mapPhoto);
    },

    async addPhoto(record) {
      // A linha vem antes do arquivo: o gatilho confere a cota e a política do bucket exige a linha.
      const id = crypto.randomUUID();
      const storagePath = `${record.organizationId}/instruments/${record.instrumentId}/${id}.jpg`;

      const { data, error } = await supabase
        .from('instrument_photos')
        .insert({
          id,
          organization_id: record.organizationId,
          instrument_id: record.instrumentId,
          loan_id: record.loanId,
          stage: record.stage,
          storage_path: storagePath,
          mime_type: 'image/jpeg',
          byte_size: record.jpeg.size,
          width: record.width,
          height: record.height,
        })
        .select(PHOTO_COLUMNS)
        .single();

      if (error || !data) {
        throw rpcError(error, 'instrument_photo_add_failed');
      }

      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(storagePath, record.jpeg, { upsert: false, contentType: 'image/jpeg' });

      if (uploadError) {
        await supabase.from('instrument_photos').delete().eq('id', id);
        throw new Error(uploadError.message);
      }

      return mapPhoto(data as PhotoRow);
    },

    async deletePhoto(photo) {
      const { error } = await supabase.from('instrument_photos').delete().eq('id', photo.id);
      if (error) {
        throw rpcError(error, 'instrument_photo_delete_failed');
      }

      const { error: storageError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .remove([photo.storagePath]);
      if (storageError) {
        console.error('instrument photo file not removed:', storageError.message);
      }
    },

    async setPrimaryPhoto(photoId) {
      const { error } = await supabase.rpc('set_instrument_primary_photo', { p_photo_id: photoId });
      if (error) {
        throw rpcError(error, 'instrument_photo_primary_failed');
      }
    },

    async getPhotoUrl(storagePath) {
      const { data, error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrl(storagePath, 3600);
      if (error || !data?.signedUrl) {
        throw new Error(error?.message ?? 'signed_url_failed');
      }
      return data.signedUrl;
    },

    async getLoanTerms(organizationId) {
      const { data, error } = await supabase
        .from('instrument_loan_terms')
        .select('title, markdown, version')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (error) {
        throw rpcError(error, 'instrument_loan_terms_get_failed');
      }
      if (data) {
        return { title: data.title, markdown: data.markdown, version: data.version, isDefault: false };
      }

      const [titleResult, markdownResult] = await Promise.all([
        supabase.rpc('default_instrument_loan_terms_title'),
        supabase.rpc('default_instrument_loan_terms_markdown'),
      ]);
      if (titleResult.error || markdownResult.error) {
        throw rpcError(titleResult.error ?? markdownResult.error, 'instrument_loan_terms_get_failed');
      }

      return {
        title: titleResult.data as string,
        markdown: markdownResult.data as string,
        version: 0,
        isDefault: true,
      };
    },

    async saveLoanTerms(organizationId, title, markdown) {
      const { data, error } = await supabase.rpc('save_instrument_loan_terms', {
        p_organization_id: organizationId,
        p_title: title,
        p_markdown: markdown,
      });
      if (error || data === null) {
        throw rpcError(error, 'instrument_loan_terms_save_failed');
      }
      return data as number;
    },
  };
}
