import type { AssignmentRepository } from '@/application/ports/assignment-repository';
import type { MembershipRepository } from '@/application/ports/membership-repository';
import type { MusicianRepository } from '@/application/ports/musician-repository';
import type { OrganizationRepository } from '@/application/ports/organization-repository';
import type { EventInput } from '@/domain/agenda';
import { uniqueIds, validateEventAudienceForGroupWriter } from '@/domain/agenda';
import { isGroupWriterRole } from '@/domain/ensemble';
import { Result } from '@/domain/shared';

export type EventWriterContext = {
  isPrivileged: boolean;
  isGroupWriter: boolean;
  writableGroupIds: string[];
  memberGroupIds: string[];
  myMusicianId: string | null;
  musicianGroupIdsByMusicianId: Record<string, string[]>;
};

type WriterContextResult = Result<EventWriterContext, 'not_a_member' | 'load_failed'>;

// Quase todo caso de uso de agenda, prática e anotações começa carregando este
// contexto (membership, platform admin, músico, assignments). Ele muda pouco, então
// fica em memória por um curto período. O cache é por instância de repositório:
// cada conjunto de repositórios (app ou teste) tem o seu.
// Escritas feitas pelo próprio app chamam invalidateWriterContextCache(); o TTL
// cobre mudanças feitas por outras pessoas (ex.: admin muda o papel do usuário).
const WRITER_CONTEXT_TTL_MS = 60_000;

type WriterContextCacheEntry = {
  generation: number;
  expiresAt: number;
  promise: Promise<WriterContextResult>;
};

const writerContextCache = new WeakMap<AssignmentRepository, Map<string, WriterContextCacheEntry>>();
let writerContextGeneration = 0;

export function invalidateWriterContextCache(): void {
  writerContextGeneration += 1;
}

export function loadWriterContext(
  membershipRepo: MembershipRepository,
  musicianRepo: MusicianRepository,
  assignmentRepo: AssignmentRepository,
  orgRepo: OrganizationRepository,
  organizationId: string,
  userId: string,
): Promise<WriterContextResult> {
  let byKey = writerContextCache.get(assignmentRepo);
  if (!byKey) {
    byKey = new Map();
    writerContextCache.set(assignmentRepo, byKey);
  }

  const key = `${organizationId}:${userId}`;
  const now = Date.now();
  const cached = byKey.get(key);
  if (cached && cached.generation === writerContextGeneration && cached.expiresAt > now) {
    return cached.promise;
  }

  const entry: WriterContextCacheEntry = {
    generation: writerContextGeneration,
    expiresAt: now + WRITER_CONTEXT_TTL_MS,
    // Falha de rede não é "não é membro".
    promise: fetchWriterContext(
      membershipRepo,
      musicianRepo,
      assignmentRepo,
      orgRepo,
      organizationId,
      userId,
    ).catch(() => Result.fail('load_failed')),
  };
  byKey.set(key, entry);

  const cache = byKey;
  // Só guarda sucesso: "não é membro" e erros são buscados de novo na próxima vez.
  void entry.promise.then((result) => {
    if (!result.ok && cache.get(key) === entry) {
      cache.delete(key);
    }
  });

  return entry.promise;
}

async function fetchWriterContext(
  membershipRepo: MembershipRepository,
  musicianRepo: MusicianRepository,
  assignmentRepo: AssignmentRepository,
  orgRepo: OrganizationRepository,
  organizationId: string,
  userId: string,
): Promise<WriterContextResult> {
  const [membership, isPlatformAdmin] = await Promise.all([
    membershipRepo.getByUserAndOrg(organizationId, userId, { failOnError: true }),
    orgRepo.isPlatformAdmin(userId),
  ]);

  if (!membership && !isPlatformAdmin) {
    return Result.fail('not_a_member');
  }

  const isPrivileged =
    isPlatformAdmin ||
    membership?.accessRole === 'owner' ||
    membership?.accessRole === 'admin';
  const musician = await musicianRepo.getByUserId(organizationId, userId, { failOnError: true });
  const assignments = musician
    ? await assignmentRepo.listForMusician(organizationId, musician.id)
    : [];
  const writableGroupIds = [
    ...new Set(
      assignments
        .filter((assignment) => isGroupWriterRole(assignment.ensembleRole))
        .map((assignment) => assignment.groupId),
    ),
  ];
  const memberGroupIds = [...new Set(assignments.map((assignment) => assignment.groupId))];
  const isGroupWriter = writableGroupIds.length > 0;

  const audienceRows = isGroupWriter
    ? await assignmentRepo.listForGroups(organizationId, writableGroupIds)
    : [];
  const musicianGroupIdsByMusicianId: Record<string, string[]> = {};
  for (const row of audienceRows) {
    const current = musicianGroupIdsByMusicianId[row.musicianId] ?? [];
    current.push(row.groupId);
    musicianGroupIdsByMusicianId[row.musicianId] = current;
  }

  return Result.ok({
    isPrivileged,
    isGroupWriter,
    writableGroupIds,
    memberGroupIds,
    myMusicianId: musician?.id ?? null,
    musicianGroupIdsByMusicianId,
  });
}

export function mergeAudienceIds(
  input: EventInput,
  creatorMusicianId: string | null,
): { groupIds: string[]; musicianIds: string[] } {
  const groupIds = uniqueIds(input.groupIds ?? []);
  const musicianIds = uniqueIds([
    ...(input.musicianIds ?? []),
    ...(creatorMusicianId ? [creatorMusicianId] : []),
  ]);
  return { groupIds, musicianIds };
}

export function validateGroupWriterAudience(
  context: EventWriterContext,
  groupIds: string[],
  musicianIds: string[],
): string | null {
  if (context.isPrivileged) {
    return null;
  }
  return validateEventAudienceForGroupWriter({
    groupIds,
    musicianIds,
    writableGroupIds: context.writableGroupIds,
    musicianGroupIdsByMusicianId: context.musicianGroupIdsByMusicianId,
    creatorMusicianId: context.myMusicianId,
  });
}
