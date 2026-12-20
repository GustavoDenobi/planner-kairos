import type {
  ListMusiciansOptions,
  MusicianRepository,
} from '@/application/ports/musician-repository';
import type { MusicianInput, MusicianListItem } from '@/domain/ensemble';
import { normalizePhone, validateMusicianInput } from '@/domain/ensemble';
import { Result } from '@/domain/shared';

export async function listMusicians(
  musicianRepo: MusicianRepository,
  organizationId: string,
  options?: ListMusiciansOptions,
) {
  try {
    return Result.ok(await musicianRepo.listForOrg(organizationId, options));
  } catch {
    return Result.fail('load_failed' as const);
  }
}

const ALL_MUSICIANS_PAGE_SIZE = 100;

/** Todos os músicos, do cadastro mais recente ao mais antigo; uma página que falha invalida a lista. */
export async function listAllMusicians(
  musicianRepo: MusicianRepository,
  organizationId: string,
): Promise<Result<MusicianListItem[], 'load_failed'>> {
  const loadPage = (offset: number) =>
    musicianRepo.listForOrg(organizationId, { limit: ALL_MUSICIANS_PAGE_SIZE, offset });
  try {
    const first = await loadPage(0);
    const offsets: number[] = [];
    for (let offset = ALL_MUSICIANS_PAGE_SIZE; offset < first.totalCount; offset += ALL_MUSICIANS_PAGE_SIZE) {
      offsets.push(offset);
    }
    const rest = await Promise.all(offsets.map(loadPage));
    // Um cadastro feito durante a leitura empurra o último de uma página para a seguinte.
    const byId = new Map([first, ...rest].flatMap((page) => page.items).map((item) => [item.id, item]));
    return Result.ok([...byId.values()]);
  } catch {
    return Result.fail('load_failed');
  }
}

export async function getMusician(
  musicianRepo: MusicianRepository,
  organizationId: string,
  musicianId: string,
) {
  try {
    const musician = await musicianRepo.getById(organizationId, musicianId);
    return musician ? Result.ok(musician) : Result.fail('not_found' as const);
  } catch {
    return Result.fail('load_failed' as const);
  }
}

export async function getMyMusician(
  musicianRepo: MusicianRepository,
  organizationId: string,
  userId: string,
) {
  const musician = await musicianRepo.getByUserId(organizationId, userId);
  if (!musician) {
    return Result.fail('not_found');
  }
  return Result.ok(musician);
}

export async function updateMusician(
  musicianRepo: MusicianRepository,
  organizationId: string,
  musicianId: string,
  input: MusicianInput,
) {
  const validationError = validateMusicianInput(input);
  if (validationError) {
    return Result.fail(validationError);
  }

  const phone = input.phone?.trim() ? normalizePhone(input.phone) : null;
  const email = input.email?.trim() ? input.email.trim().toLowerCase() : null;

  try {
    const musician = await musicianRepo.update(organizationId, musicianId, {
      ...input,
      fullName: input.fullName.trim(),
      phone,
      email,
    });
    return Result.ok(musician);
  } catch {
    return Result.fail('update_failed');
  }
}

export async function deleteMusician(
  musicianRepo: MusicianRepository,
  organizationId: string,
  musicianId: string,
) {
  try {
    await musicianRepo.delete(organizationId, musicianId);
    return Result.ok(undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('musician_has_open_instrument_loans')) {
      return Result.fail('musician_has_open_instrument_loans');
    }
    return Result.fail('delete_failed');
  }
}

export async function createMusician(
  musicianRepo: MusicianRepository,
  organizationId: string,
  input: MusicianInput,
) {
  const validationError = validateMusicianInput(input);
  if (validationError) {
    return Result.fail(validationError);
  }

  const phone = input.phone?.trim() ? normalizePhone(input.phone) : null;
  const email = input.email?.trim() ? input.email.trim().toLowerCase() : null;

  try {
    const musician = await musicianRepo.create(organizationId, {
      ...input,
      fullName: input.fullName.trim(),
      phone,
      email,
    });
    return Result.ok(musician);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'create_failed';
    return Result.fail(message);
  }
}

export async function mergeMusicians(
  musicianRepo: MusicianRepository,
  organizationId: string,
  sourceId: string,
  targetId: string,
) {
  if (sourceId === targetId) {
    return Result.fail('same_musician' as const);
  }

  try {
    await musicianRepo.merge(organizationId, sourceId, targetId);
    return Result.ok(undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'merge_failed';
    return Result.fail(message);
  }
}

export async function ensureMusicianClaimToken(
  musicianRepo: MusicianRepository,
  musicianId: string,
) {
  try {
    const token = await musicianRepo.ensureClaimToken(musicianId);
    return Result.ok(token);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'claim_token_failed';
    return Result.fail(message);
  }
}
