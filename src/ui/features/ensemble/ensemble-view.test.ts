import { describe, expect, it } from 'vitest';
import type { CachedGroupDetail } from '@/application/offline';
import { compareViews } from '@/application/offline/view-changes';
import type { Group, GroupAssignmentListItem, GroupListItem } from '@/domain/ensemble';
import {
  describeGroupDetail,
  describeGroupList,
  describeMusicianDetail,
  ENSEMBLE_FIELDS_KEY,
  ENSEMBLE_HEADER_KEY,
  sortGroups,
} from './ensemble-view';

const group: Group = {
  id: 'g1',
  organizationId: 'o1',
  name: 'Coral',
  kind: 'ensemble',
  notes: null,
  archivedAt: null,
  sortOrder: 1,
  fileAccessScope: 'own_parts',
  allowFileDownload: true,
  audioAccessScope: 'own_parts',
  audioAllowDownload: true,
  allowPieceAccessOverride: true,
};

const assignment: GroupAssignmentListItem = {
  id: 'a1',
  organizationId: 'o1',
  musicianId: 'm1',
  groupId: 'g1',
  sectionId: null,
  partId: null,
  ensembleRole: 'member',
  groupName: 'Coral',
  sectionName: null,
  partName: null,
  musicianName: 'Ana',
  musicianPhone: null,
};

const detail: CachedGroupDetail = {
  group,
  sections: [],
  sectionPartIds: {},
  assignments: [assignment],
};

describe('telas de músicos e grupos', () => {
  it('mudar o nome do grupo destaca o título e o formulário, sem mexer na ordem', () => {
    const changes = compareViews(
      describeGroupDetail(detail),
      describeGroupDetail({ ...detail, group: { ...group, name: 'Coro' } }),
    );
    expect(changes).toEqual({
      kind: 'inPlace',
      changedKeys: [ENSEMBLE_HEADER_KEY, ENSEMBLE_FIELDS_KEY],
    });
  });

  it('integrante novo muda a disposição; partes do naipe não aparecem', () => {
    const current = describeGroupDetail(detail);
    expect(
      compareViews(
        current,
        describeGroupDetail({ ...detail, assignments: [assignment, { ...assignment, id: 'a2' }] }),
      ).kind,
    ).toBe('layout');
    expect(
      compareViews(current, describeGroupDetail({ ...detail, sectionPartIds: { s1: ['p1'] } })).kind,
    ).toBe('same');
  });

  it('grupo arquivado sai da lista de ativos', () => {
    const items: GroupListItem[] = [
      { ...group, memberCount: 1 },
      { ...group, id: 'g2', sortOrder: 0, memberCount: 1 },
      { ...group, id: 'g3', archivedAt: new Date(), memberCount: 1 },
    ];
    const { active, archived } = sortGroups(items);
    expect(describeGroupList(active).map((entry) => entry.key)).toEqual(['g2', 'g1']);
    expect(archived.map((item) => item.id)).toEqual(['g3']);
  });

  it('músico que vinculou a conta muda o cabeçalho', () => {
    const musician = {
      id: 'm1',
      organizationId: 'o1',
      fullName: 'Ana',
      birthDate: null,
      phone: null,
      email: null,
      userId: null,
      notes: null,
    };
    expect(
      compareViews(
        describeMusicianDetail({ musician, assignments: [] }),
        describeMusicianDetail({ musician: { ...musician, userId: 'u1' }, assignments: [] }),
      ).changedKeys,
    ).toEqual([ENSEMBLE_HEADER_KEY]);
  });
});
