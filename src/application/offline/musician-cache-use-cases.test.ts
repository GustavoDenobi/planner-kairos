import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as connection from '@/application/offline/file-cache-use-cases';
import type { OfflineMusicianCache } from '@/application/ports/offline-musician-cache';
import type { AssignmentWithDetails, GroupAssignmentListItem, GroupListItem, MusicianListItem } from '@/domain/ensemble';
import {
  arrangeMusicians,
  cacheMusiciansForOffline,
  getCachedGroup,
  getCachedGroupDetail,
  getCachedMusicianDetail,
  getCachedMusician,
  listCachedAssignmentsForGroup,
  listCachedAssignmentsForMusician,
  listCachedGroups,
  listCachedMusicians,
  saveGroupToCopy,
  saveMusiciansToCopy,
  saveMusicianToCopy,
} from '@/application/offline/musician-cache-use-cases';

function createMusicianCache(
  initial: ReturnType<typeof buildSnapshot> | null = null,
): OfflineMusicianCache {
  let snapshot = initial;

  return {
    get: async (organizationId, userId) => {
      if (!snapshot || snapshot.organizationId !== organizationId || snapshot.userId !== userId) {
        return null;
      }
      return snapshot;
    },
    put: async (value) => {
      snapshot = value;
    },
    remove: async () => {
      snapshot = null;
    },
    clearAll: async () => {
      snapshot = null;
    },
  };
}

function sampleMusician(overrides: Partial<MusicianListItem> = {}): MusicianListItem {
  return {
    id: 'musician-1',
    organizationId: 'org-1',
    fullName: 'Ana Silva',
    birthDate: null,
    phone: '11999998888',
    email: 'ana@example.com',
    userId: null,
    notes: null,
    createdAt: '2026-01-10T12:00:00.000Z',
    assignmentCount: 1,
    groupNames: ['Orquestra'],
    assignments: [
      sampleAssignment(),
    ],
    ...overrides,
  };
}

function sampleAssignment(
  overrides: Partial<AssignmentWithDetails> = {},
): AssignmentWithDetails {
  return {
    id: 'assignment-1',
    organizationId: 'org-1',
    musicianId: 'musician-1',
    groupId: 'group-1',
    sectionId: 'section-1',
    partId: 'part-1',
    ensembleRole: 'member',
    groupName: 'Orquestra',
    sectionName: 'Violinos',
    partName: 'Primeiro',
    ...overrides,
  };
}

function sampleGroup(overrides: Partial<GroupListItem> = {}): GroupListItem {
  return {
    id: 'group-1',
    organizationId: 'org-1',
    name: 'Orquestra',
    kind: 'ensemble',
    notes: null,
    archivedAt: null,
    fileAccessScope: 'own_parts',
    allowFileDownload: true,
    audioAccessScope: 'own_parts',
    audioAllowDownload: true,
    allowPieceAccessOverride: true,
    memberCount: 5,
    sortOrder: 1,
    ...overrides,
  };
}

function sampleGroupAssignment(
  overrides: Partial<GroupAssignmentListItem> = {},
): GroupAssignmentListItem {
  return {
    id: 'assignment-1',
    organizationId: 'org-1',
    musicianId: 'musician-1',
    groupId: 'group-1',
    sectionId: 'section-1',
    partId: 'part-1',
    ensembleRole: 'member',
    groupName: 'Orquestra',
    sectionName: 'Violinos',
    partName: 'Primeiro',
    musicianName: 'Ana Silva',
    musicianPhone: '11999998888',
    ...overrides,
  };
}

function buildSnapshot(params: {
  organizationId?: string;
  userId?: string;
  musicians?: MusicianListItem[];
  assignmentsByMusician?: Record<string, AssignmentWithDetails[]>;
  groups?: GroupListItem[];
  assignmentsByGroup?: Record<string, GroupAssignmentListItem[]>;
}) {
  const musicians = params.musicians ?? [sampleMusician()];
  const assignmentsByMusician = params.assignmentsByMusician ?? {
    'musician-1': [sampleAssignment()],
  };
  const groups = params.groups ?? [sampleGroup()];
  const assignmentsByGroup = params.assignmentsByGroup ?? {
    'group-1': [sampleGroupAssignment()],
  };

  return {
    organizationId: params.organizationId ?? 'org-1',
    userId: params.userId ?? 'user-1',
    cachedAt: '2026-08-20T12:00:00.000Z',
    musiciansJson: JSON.stringify(musicians),
    assignmentsJson: JSON.stringify(assignmentsByMusician),
    groupsJson: JSON.stringify(groups),
    partsJson: JSON.stringify([]),
    sectionsJson: JSON.stringify([]),
    assignmentsByGroupJson: JSON.stringify(assignmentsByGroup),
    sectionPartIdsByGroupJson: JSON.stringify({}),
  };
}

describe('musician-cache-use-cases', () => {
  it('returns empty list when no cache exists', async () => {
    const cache = createMusicianCache(null);

    const result = await listCachedMusicians(cache, 'org-1', 'user-1');

    expect(result.items).toEqual([]);
    expect(result.cachedAt).toBeNull();
  });

  it('filters musicians by search query', async () => {
    const cache = createMusicianCache(
      buildSnapshot({
        musicians: [
          sampleMusician({ id: 'musician-1', fullName: 'Ana Silva' }),
          sampleMusician({ id: 'musician-2', fullName: 'Bruno Costa' }),
        ],
        assignmentsByMusician: {
          'musician-1': [],
          'musician-2': [],
        },
      }),
    );

    const result = await listCachedMusicians(cache, 'org-1', 'user-1', {
      query: 'bruno',
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.fullName).toBe('Bruno Costa');
    expect(result.cachedAt).toBe('2026-08-20T12:00:00.000Z');
  });

  it('filters musicians by assignment group', async () => {
    const cache = createMusicianCache(
      buildSnapshot({
        musicians: [
          sampleMusician({ id: 'musician-1', fullName: 'Ana Silva' }),
          sampleMusician({ id: 'musician-2', fullName: 'Bruno Costa' }),
        ],
        assignmentsByMusician: {
          'musician-1': [sampleAssignment({ groupId: 'group-1' })],
          'musician-2': [sampleAssignment({ groupId: 'group-2', id: 'assignment-2' })],
        },
      }),
    );

    const result = await listCachedMusicians(cache, 'org-1', 'user-1', {
      groupId: 'group-2',
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.id).toBe('musician-2');
  });

  it('returns cached musician and assignments', async () => {
    const cache = createMusicianCache(buildSnapshot({}));

    const musician = await getCachedMusician(cache, 'org-1', 'user-1', 'musician-1');
    const assignments = await listCachedAssignmentsForMusician(
      cache,
      'org-1',
      'user-1',
      'musician-1',
    );

    expect(musician?.fullName).toBe('Ana Silva');
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.groupName).toBe('Orquestra');
  });

  it('filters cached groups by archived status', async () => {
    const cache = createMusicianCache(
      buildSnapshot({
        groups: [
          sampleGroup({ id: 'group-1', name: 'Ativo', archivedAt: null }),
          sampleGroup({
            id: 'group-2',
            name: 'Arquivado',
            archivedAt: new Date('2026-06-01T12:00:00.000Z'),
          }),
        ],
      }),
    );

    const activeOnly = await listCachedGroups(cache, 'org-1', 'user-1');
    const withArchived = await listCachedGroups(cache, 'org-1', 'user-1', {
      includeArchived: true,
    });

    expect(activeOnly.groups).toHaveLength(1);
    expect(activeOnly.groups[0]?.name).toBe('Ativo');
    expect(withArchived.groups).toHaveLength(2);
  });

  it('revives archivedAt dates after JSON round-trip', async () => {
    const archivedAt = new Date('2026-06-01T12:00:00.000Z');
    const cache = createMusicianCache(
      buildSnapshot({
        groups: [sampleGroup({ archivedAt })],
      }),
    );

    const group = await getCachedGroup(cache, 'org-1', 'user-1', 'group-1');

    expect(group?.archivedAt).toBeInstanceOf(Date);
    expect(group?.archivedAt?.getTime()).toBe(archivedAt.getTime());
  });

  it('returns cached group assignments', async () => {
    const cache = createMusicianCache(buildSnapshot({}));

    const group = await getCachedGroup(cache, 'org-1', 'user-1', 'group-1');
    const assignments = await listCachedAssignmentsForGroup(
      cache,
      'org-1',
      'user-1',
      'group-1',
    );

    expect(group?.name).toBe('Orquestra');
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.musicianName).toBe('Ana Silva');
  });

  it('procura sem ligar para acentos e desempata pela ordem de cadastro', () => {
    const jose = sampleMusician({ id: 'b', fullName: 'José Lima' });
    const other = sampleMusician({ id: 'a', fullName: 'Jose Dias' });
    expect(arrangeMusicians([jose, other], { query: 'jose' }).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('guarda a mudança de um músico também na lista do grupo', async () => {
    const cache = createMusicianCache(buildSnapshot({}));
    const detail = await getCachedMusicianDetail(cache, 'org-1', 'user-1', 'musician-1');

    await saveMusicianToCopy(cache, 'org-1', 'user-1', 'musician-1', {
      musician: { ...detail!.musician, fullName: 'Ana Souza' },
      assignments: detail!.assignments,
    });

    const list = await listCachedMusicians(cache, 'org-1', 'user-1');
    const members = await listCachedAssignmentsForGroup(cache, 'org-1', 'user-1', 'group-1');
    expect(list.items[0]).toMatchObject({ fullName: 'Ana Souza', assignmentCount: 1 });
    expect(members[0]?.musicianName).toBe('Ana Souza');
  });

  it('tira da cópia o músico removido e não cria cópia incompleta', async () => {
    const cache = createMusicianCache(buildSnapshot({}));
    await saveMusicianToCopy(cache, 'org-1', 'user-1', 'musician-1', null);
    expect((await listCachedMusicians(cache, 'org-1', 'user-1')).items).toEqual([]);

    const empty = createMusicianCache(null);
    await saveMusiciansToCopy(empty, 'org-1', 'user-1', [sampleMusician()]);
    expect((await listCachedMusicians(empty, 'org-1', 'user-1')).cachedAt).toBeNull();
  });

  it('guarda o grupo com naipes, partes e integrantes', async () => {
    const cache = createMusicianCache(buildSnapshot({}));
    const group = sampleGroup({ name: 'Coral' });
    const detail = {
      group,
      sections: [
        {
          id: 'section-1',
          organizationId: 'org-1',
          groupId: 'group-1',
          name: 'Sopranos',
          sortOrder: 1,
          notes: null,
          memberCount: 2,
        },
      ],
      sectionPartIds: { 'section-1': ['part-1'] },
      assignments: [sampleGroupAssignment(), sampleGroupAssignment({ id: 'assignment-2' })],
    };
    await saveGroupToCopy(cache, 'org-1', 'user-1', 'group-1', detail);

    expect(await getCachedGroupDetail(cache, 'org-1', 'user-1', 'group-1')).toMatchObject({
      group: { name: 'Coral' },
      sections: detail.sections,
      sectionPartIds: detail.sectionPartIds,
      assignments: detail.assignments,
    });
    const { groups } = await listCachedGroups(cache, 'org-1', 'user-1');
    expect(groups[0]).toMatchObject({ name: 'Coral', memberCount: 2 });
  });

  describe('cópia completa', () => {
    type Args = Parameters<typeof cacheMusiciansForOffline>;

    beforeEach(() => {
      vi.spyOn(connection, 'isBrowserOnline').mockReturnValue(true);
    });

    function save(cache: OfflineMusicianCache, musicians: MusicianListItem[], failures: string[] = []) {
      const read = async <T,>(name: string, value: T): Promise<T> => {
        if (failures.includes(name)) {
          throw new Error('load_failed');
        }
        return value;
      };
      return cacheMusiciansForOffline(
        {
          listForOrg: (_org: string, options: { limit: number; offset: number }) =>
            read(`musicians:${options.offset}`, {
              items: musicians.slice(options.offset, options.offset + options.limit),
              totalCount: musicians.length,
              hasMore: false,
            }),
        } as unknown as Args[0],
        { listForOrg: () => read('groups', [sampleGroup()]) } as unknown as Args[1],
        { listForOrg: () => read('parts', []) } as unknown as Args[2],
        {
          listForGroup: () => read('sections', []),
          listPartIdsByGroup: () => read('partIds', new Map()),
        } as unknown as Args[3],
        cache,
        'org-1',
        'user-1',
      );
    }
    const many = Array.from({ length: 230 }, (_, index) =>
      sampleMusician({ id: `m${index}`, assignments: [] }),
    );

    it('traz todas as páginas', async () => {
      const cache = createMusicianCache(null);
      expect((await save(cache, many)).ok).toBe(true);
      expect((await listCachedMusicians(cache, 'org-1', 'user-1')).totalCount).toBe(230);
    });

    it.each(['musicians:200', 'groups', 'parts', 'sections', 'partIds'])(
      'falha em %s mantém a cópia anterior',
      async (failure) => {
        const cache = createMusicianCache(buildSnapshot({}));
        expect((await save(cache, many, [failure])).ok).toBe(false);
        expect((await listCachedMusicians(cache, 'org-1', 'user-1')).totalCount).toBe(1);
      },
    );

    it('lê de novo quando algo mudou aqui durante a leitura', async () => {
      const cache = createMusicianCache(buildSnapshot({}));
      const put = vi.spyOn(cache, 'put');
      const full = save(cache, many);
      await saveMusicianToCopy(cache, 'org-1', 'user-1', 'musician-1', null);
      expect((await full).ok).toBe(true);
      // A gravação parcial e só uma completa: a que começou antes foi descartada.
      expect(put).toHaveBeenCalledTimes(2);
    });
  });
});
