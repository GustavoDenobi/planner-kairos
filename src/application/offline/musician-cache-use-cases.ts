import type {
  ListMusiciansOptions,
  MusicianRepository,
} from '@/application/ports/musician-repository';
import type { GroupRepository } from '@/application/ports/group-repository';
import type { PartRepository } from '@/application/ports/part-repository';
import type { SectionRepository } from '@/application/ports/section-repository';
import type {
  CachedMusiciansSnapshot,
  OfflineMusicianCache,
} from '@/application/ports/offline-musician-cache';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type {
  AssignmentWithDetails,
  Group,
  GroupAssignmentListItem,
  GroupListItem,
  Musician,
  MusicianListItem,
  SectionListItem,
} from '@/domain/ensemble';
import { normalizePhone } from '@/domain/ensemble';
import { Result } from '@/domain/shared';
import { listGroups } from '@/application/ensemble/list-groups';
import { listAllMusicians } from '@/application/ensemble/musician-use-cases';
import { listParts } from '@/application/ensemble/part-use-cases';
import { listSections, listSectionPartIdsByGroup } from '@/application/ensemble/section-use-cases';
import { isBrowserOnline } from './file-cache-use-cases';

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

export type CachedMusicianDetail = {
  musician: Musician;
  assignments: AssignmentWithDetails[];
};

export type CachedGroupDetail = {
  group: Group;
  sections: SectionListItem[];
  /** Partes de cada naipe, pelo id do naipe. */
  sectionPartIds: Record<string, string[]>;
  assignments: GroupAssignmentListItem[];
};

export type CachedMusiciansListResult = {
  items: MusicianListItem[];
  totalCount: number;
  hasMore: boolean;
  cachedAt: string | null;
};

export type CachedGroupsListResult = {
  groups: GroupListItem[];
  cachedAt: string | null;
};

export type CachedMusiciansFilterData = {
  groups: GroupListItem[];
  parts: PartWithDivisions[];
  sections: SectionListItem[];
};

export type ListCachedGroupsOptions = {
  includeArchived?: boolean;
};

type ParsedSnapshot = {
  musicians: MusicianListItem[];
  assignmentsByMusician: Record<string, AssignmentWithDetails[]>;
  groups: GroupListItem[];
  parts: PartWithDivisions[];
  sections: SectionListItem[];
  assignmentsByGroup: Record<string, GroupAssignmentListItem[]>;
  sectionPartIdsByGroup: Record<string, Record<string, string[]>>;
  cachedAt: string;
};

function reviveGroupDates(group: GroupListItem): GroupListItem {
  const withDefaults: GroupListItem = {
    ...group,
    sortOrder: group.sortOrder ?? 0,
    fileAccessScope: group.fileAccessScope ?? 'own_parts',
    allowFileDownload: group.allowFileDownload ?? true,
    allowPieceAccessOverride: group.allowPieceAccessOverride ?? true,
  };

  if (withDefaults.archivedAt === null || withDefaults.archivedAt === undefined) {
    return { ...withDefaults, archivedAt: null };
  }
  if (withDefaults.archivedAt instanceof Date) {
    return withDefaults;
  }
  return { ...withDefaults, archivedAt: new Date(withDefaults.archivedAt as unknown as string) };
}

function parseSnapshot(snapshot: {
  musiciansJson: string;
  assignmentsJson: string;
  groupsJson: string;
  partsJson: string;
  sectionsJson: string;
  assignmentsByGroupJson?: string;
  sectionPartIdsByGroupJson?: string;
  cachedAt: string;
}): ParsedSnapshot {
  const rawGroups = JSON.parse(snapshot.groupsJson) as GroupListItem[];

  return {
    musicians: JSON.parse(snapshot.musiciansJson) as MusicianListItem[],
    assignmentsByMusician: JSON.parse(snapshot.assignmentsJson) as Record<
      string,
      AssignmentWithDetails[]
    >,
    groups: rawGroups.map(reviveGroupDates),
    parts: JSON.parse(snapshot.partsJson) as PartWithDivisions[],
    sections: JSON.parse(snapshot.sectionsJson) as SectionListItem[],
    assignmentsByGroup: JSON.parse(snapshot.assignmentsByGroupJson ?? '{}') as Record<
      string,
      GroupAssignmentListItem[]
    >,
    sectionPartIdsByGroup: JSON.parse(snapshot.sectionPartIdsByGroupJson ?? '{}') as Record<
      string,
      Record<string, string[]>
    >,
    cachedAt: snapshot.cachedAt,
  };
}

function enrichMusicianListItem(
  musician: MusicianListItem,
  assignments: AssignmentWithDetails[],
): MusicianListItem {
  return {
    ...musician,
    assignments,
    assignmentCount: assignments.length,
    groupNames: [...new Set(assignments.map((assignment) => assignment.groupName).filter(Boolean))].sort(),
  };
}

function enrichMusicianListItems(
  musicians: MusicianListItem[],
  assignmentsByMusician: Record<string, AssignmentWithDetails[]>,
): MusicianListItem[] {
  return musicians.map((musician) =>
    enrichMusicianListItem(musician, assignmentsByMusician[musician.id] ?? []),
  );
}

function matchesAssignmentFilters(
  assignments: AssignmentWithDetails[],
  options: ListMusiciansOptions,
): boolean {
  const { groupId, sectionId, partId, ensembleRole } = options;
  if (!groupId && !sectionId && !partId && !ensembleRole) {
    return true;
  }

  return assignments.some((assignment) => {
    if (groupId && assignment.groupId !== groupId) {
      return false;
    }
    if (sectionId && assignment.sectionId !== sectionId) {
      return false;
    }
    if (partId && assignment.partId !== partId) {
      return false;
    }
    if (ensembleRole && assignment.ensembleRole !== ensembleRole) {
      return false;
    }
    return true;
  });
}

function matchesSearchQuery(musician: MusicianListItem, query: string): boolean {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return true;
  }

  const normalizedQuery = normalizeSearchText(trimmedQuery);
  const phoneDigits = normalizePhone(trimmedQuery);

  if (phoneDigits.length >= 3 && musician.phone?.includes(phoneDigits)) {
    return true;
  }

  return normalizeSearchText(musician.fullName).includes(normalizedQuery);
}

function sortMusicians(
  musicians: MusicianListItem[],
  options: ListMusiciansOptions,
): MusicianListItem[] {
  const sortBy = options.sortBy ?? 'created_at';
  const sortDirection = options.sortDirection ?? 'desc';

  return [...musicians].sort((a, b) => {
    const comparison =
      sortBy === 'created_at'
        ? a.createdAt.localeCompare(b.createdAt)
        : a.fullName.localeCompare(b.fullName, 'pt-BR');
    return (sortDirection === 'asc' ? comparison : -comparison) || a.id.localeCompare(b.id);
  });
}

/** Filtros, busca e ordem da lista de músicos, sem perguntar ao servidor. */
export function arrangeMusicians(
  musicians: MusicianListItem[],
  options: ListMusiciansOptions,
): MusicianListItem[] {
  return sortMusicians(
    musicians.filter(
      (musician) =>
        matchesAssignmentFilters(musician.assignments, options) &&
        matchesSearchQuery(musician, options.query ?? ''),
    ),
    options,
  );
}

/** Músicos e suas atribuições, vistos também por grupo (ordem da tela do grupo). */
function musicianJson(
  musicians: MusicianListItem[],
): Pick<
  CachedMusiciansSnapshot,
  'musiciansJson' | 'assignmentsJson' | 'assignmentsByGroupJson'
> {
  const assignmentsByGroup: Record<string, GroupAssignmentListItem[]> = {};
  for (const musician of musicians) {
    for (const assignment of musician.assignments) {
      (assignmentsByGroup[assignment.groupId] ??= []).push({
        ...assignment,
        musicianName: musician.fullName,
        musicianPhone: musician.phone,
      });
    }
  }
  for (const assignments of Object.values(assignmentsByGroup)) {
    assignments.sort((a, b) => a.musicianName.localeCompare(b.musicianName, 'pt-BR'));
  }
  return {
    musiciansJson: JSON.stringify(musicians),
    assignmentsJson: JSON.stringify(
      Object.fromEntries(musicians.map((musician) => [musician.id, musician.assignments])),
    ),
    assignmentsByGroupJson: JSON.stringify(assignmentsByGroup),
  };
}

/** Gravações uma de cada vez: cada uma parte do que a anterior deixou. */
let writing: Promise<unknown> = Promise.resolve();
/** Muda a cada gravação parcial: uma leitura completa iniciada antes dela já nasceu velha. */
let partialWrites = 0;
const FULL_READ_ATTEMPTS = 3;

function updateCopy(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  change: (copy: ParsedSnapshot) => Partial<CachedMusiciansSnapshot> | null,
): Promise<void> {
  partialWrites += 1;
  const write = writing.then(async () => {
    const snapshot = await musicianCache.get(organizationId, userId);
    const changes = snapshot && change(parseSnapshot(snapshot));
    if (snapshot && changes) {
      await musicianCache.put({ ...snapshot, ...changes });
    }
  });
  writing = write.catch(() => undefined);
  return write;
}

export async function cacheMusiciansForOffline(
  musicianRepo: MusicianRepository,
  groupRepo: GroupRepository,
  partRepo: PartRepository,
  sectionRepo: SectionRepository,
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  attemptsLeft = FULL_READ_ATTEMPTS,
): Promise<Result<void, string>> {
  if (!isBrowserOnline()) {
    return Result.fail('offline');
  }

  const writesBefore = partialWrites;
  const [musicians, groups, parts] = await Promise.all([
    listAllMusicians(musicianRepo, organizationId),
    listGroups(groupRepo, organizationId, { includeArchived: true }),
    listParts(partRepo, organizationId),
  ]);
  if (!musicians.ok || !groups.ok || !parts.ok) {
    return Result.fail('load_failed');
  }

  const perGroup = await Promise.all(
    groups.value.map(async (group) => {
      const [sections, partIds] = await Promise.all([
        listSections(sectionRepo, organizationId, group.id),
        listSectionPartIdsByGroup(sectionRepo, organizationId, group.id),
      ]);
      return sections.ok && partIds.ok
        ? {
            groupId: group.id,
            sections: sections.value,
            partIds: Object.fromEntries(partIds.value),
          }
        : null;
    }),
  );
  // Uma parte que falhou deixaria a cópia com buracos: a anterior, completa, vale mais.
  const complete = perGroup.filter((entry) => entry !== null);
  if (complete.length < perGroup.length) {
    return Result.fail('load_failed');
  }

  const write = writing.then(async () => {
    if (writesBefore !== partialWrites && (await musicianCache.get(organizationId, userId))) {
      return Result.fail('outdated' as const);
    }
    await musicianCache.put({
      organizationId,
      userId,
      cachedAt: new Date().toISOString(),
      ...musicianJson(musicians.value),
      groupsJson: JSON.stringify(groups.value),
      partsJson: JSON.stringify(parts.value),
      sectionsJson: JSON.stringify(complete.flatMap((entry) => entry.sections)),
      sectionPartIdsByGroupJson: JSON.stringify(
        Object.fromEntries(complete.map((entry) => [entry.groupId, entry.partIds])),
      ),
    });
    return Result.ok(undefined);
  });
  writing = write.catch(() => undefined);
  const result = await write;
  if (result.ok || attemptsLeft <= 1) {
    return result;
  }
  return cacheMusiciansForOffline(
    musicianRepo,
    groupRepo,
    partRepo,
    sectionRepo,
    musicianCache,
    organizationId,
    userId,
    attemptsLeft - 1,
  );
}

/** A lista que o servidor acabou de devolver. */
export function saveMusiciansToCopy(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  musicians: MusicianListItem[],
): Promise<void> {
  return updateCopy(musicianCache, organizationId, userId, () => musicianJson(musicians));
}

/** Um músico lido ou alterado agora; `null` quando ele não existe mais. */
export function saveMusicianToCopy(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  musicianId: string,
  detail: CachedMusicianDetail | null,
): Promise<void> {
  return updateCopy(musicianCache, organizationId, userId, (copy) => {
    const musicians = enrichMusicianListItems(copy.musicians, copy.assignmentsByMusician);
    return musicianJson(
      detail
        ? musicians.map((item) =>
            item.id === musicianId
              ? enrichMusicianListItem({ ...item, ...detail.musician }, detail.assignments)
              : item,
          )
        : musicians.filter((item) => item.id !== musicianId),
    );
  });
}

/** A lista que o servidor acabou de devolver, arquivados inclusive. */
export function saveGroupsToCopy(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groups: GroupListItem[],
): Promise<void> {
  return updateCopy(musicianCache, organizationId, userId, () => ({
    groupsJson: JSON.stringify(groups),
  }));
}

/** Um grupo lido ou alterado agora; `null` quando ele não existe mais. */
export function saveGroupToCopy(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
  detail: CachedGroupDetail | null,
): Promise<void> {
  return updateCopy(musicianCache, organizationId, userId, (copy) => {
    if (!detail) {
      return { groupsJson: JSON.stringify(copy.groups.filter((group) => group.id !== groupId)) };
    }
    const item: GroupListItem = { ...detail.group, memberCount: detail.assignments.length };
    return {
      groupsJson: JSON.stringify(
        copy.groups.some((group) => group.id === groupId)
          ? copy.groups.map((group) => (group.id === groupId ? item : group))
          : [...copy.groups, item],
      ),
      sectionsJson: JSON.stringify([
        ...copy.sections.filter((section) => section.groupId !== groupId),
        ...detail.sections,
      ]),
      assignmentsByGroupJson: JSON.stringify({
        ...copy.assignmentsByGroup,
        [groupId]: detail.assignments,
      }),
      sectionPartIdsByGroupJson: JSON.stringify({
        ...copy.sectionPartIdsByGroup,
        [groupId]: detail.sectionPartIds,
      }),
    };
  });
}

/** Tudo o que a tela de um músico mostra; `null` sem cópia dele. */
export async function getCachedMusicianDetail(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  musicianId: string,
): Promise<CachedMusicianDetail | null> {
  const [musician, assignments] = await Promise.all([
    getCachedMusician(musicianCache, organizationId, userId, musicianId),
    listCachedAssignmentsForMusician(musicianCache, organizationId, userId, musicianId),
  ]);
  return musician && { musician, assignments };
}

/** Tudo o que a tela de um grupo mostra; `null` sem cópia dele. */
export async function getCachedGroupDetail(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
): Promise<CachedGroupDetail | null> {
  const [group, sections, sectionPartIds, assignments] = await Promise.all([
    getCachedGroup(musicianCache, organizationId, userId, groupId),
    listCachedSectionsForGroup(musicianCache, organizationId, userId, groupId),
    getCachedSectionPartIdsByGroup(musicianCache, organizationId, userId, groupId),
    listCachedAssignmentsForGroup(musicianCache, organizationId, userId, groupId),
  ]);
  return (
    group && {
      group,
      sections,
      sectionPartIds: Object.fromEntries(sectionPartIds),
      assignments,
    }
  );
}

export async function listCachedMusicians(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  options: ListMusiciansOptions = {},
): Promise<CachedMusiciansListResult> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return { items: [], totalCount: 0, hasMore: false, cachedAt: null };
  }

  const parsed = parseSnapshot(snapshot);
  const enrichedMusicians = enrichMusicianListItems(
    parsed.musicians,
    parsed.assignmentsByMusician,
  );
  const filtered = arrangeMusicians(enrichedMusicians, options);

  const offset = options.offset ?? 0;
  const limit = options.limit ?? 30;
  const items = filtered.slice(offset, offset + limit);

  return {
    items,
    totalCount: filtered.length,
    hasMore: offset + items.length < filtered.length,
    cachedAt: parsed.cachedAt,
  };
}

export async function getCachedMusician(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  musicianId: string,
): Promise<Musician | null> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return null;
  }

  const parsed = parseSnapshot(snapshot);
  const listItem = parsed.musicians.find((musician) => musician.id === musicianId);
  if (!listItem) {
    return null;
  }

  const { createdAt: _createdAt, assignmentCount: _count, groupNames: _groups, assignments: _assignments, ...musician } =
    listItem;
  return musician;
}

export async function listCachedAssignmentsForMusician(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  musicianId: string,
): Promise<AssignmentWithDetails[]> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return [];
  }

  const parsed = parseSnapshot(snapshot);
  return parsed.assignmentsByMusician[musicianId] ?? [];
}

export async function listCachedGroups(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  options: ListCachedGroupsOptions = {},
): Promise<CachedGroupsListResult> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return { groups: [], cachedAt: null };
  }

  const parsed = parseSnapshot(snapshot);
  const includeArchived = options.includeArchived ?? false;
  const groups = includeArchived
    ? parsed.groups
    : parsed.groups.filter((group) => !group.archivedAt);

  return {
    groups,
    cachedAt: parsed.cachedAt,
  };
}

export async function getCachedGroup(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
): Promise<Group | null> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return null;
  }

  const parsed = parseSnapshot(snapshot);
  const listItem = parsed.groups.find((group) => group.id === groupId);
  if (!listItem) {
    return null;
  }

  const { memberCount: _memberCount, ...group } = listItem;
  return group;
}

export async function listCachedAssignmentsForGroup(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
): Promise<GroupAssignmentListItem[]> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return [];
  }

  const parsed = parseSnapshot(snapshot);
  return parsed.assignmentsByGroup[groupId] ?? [];
}

export async function listCachedSectionsForGroup(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
): Promise<SectionListItem[]> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return [];
  }

  const parsed = parseSnapshot(snapshot);
  return parsed.sections.filter((section) => section.groupId === groupId);
}

export async function getCachedSectionPartIdsByGroup(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
  groupId: string,
): Promise<Map<string, string[]>> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return new Map();
  }

  const parsed = parseSnapshot(snapshot);
  const bySection = parsed.sectionPartIdsByGroup[groupId] ?? {};
  return new Map(Object.entries(bySection));
}

export async function getCachedMusiciansFilterData(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
): Promise<(CachedMusiciansFilterData & { cachedAt: string }) | null> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return null;
  }

  const parsed = parseSnapshot(snapshot);
  return {
    groups: parsed.groups.filter((group) => !group.archivedAt),
    parts: parsed.parts,
    sections: parsed.sections,
    cachedAt: parsed.cachedAt,
  };
}

export async function getCachedMusiciansMeta(
  musicianCache: OfflineMusicianCache,
  organizationId: string,
  userId: string,
): Promise<{ cachedAt: string } | null> {
  const snapshot = await musicianCache.get(organizationId, userId);
  if (!snapshot) {
    return null;
  }

  return { cachedAt: snapshot.cachedAt };
}
