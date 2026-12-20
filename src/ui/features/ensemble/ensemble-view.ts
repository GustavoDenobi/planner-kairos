import type { CachedGroupDetail, CachedMusicianDetail } from '@/application/offline';
import type { ViewEntry } from '@/application/offline/view-changes';
import type {
  AssignmentWithDetails,
  Group,
  GroupListItem,
  Musician,
  MusicianListItem,
} from '@/domain/ensemble';

/** Chave do cabeçalho com o nome, nas telas de músico e de grupo. */
export const ENSEMBLE_HEADER_KEY = 'header';
/** Chave dos dados do formulário, nas telas de músico e de grupo. */
export const ENSEMBLE_FIELDS_KEY = 'fields';

function assignmentContent(assignment: AssignmentWithDetails) {
  return [
    assignment.groupName,
    assignment.ensembleRole,
    assignment.sectionName,
    assignment.partName,
  ];
}

export function describeMusicianList(musicians: MusicianListItem[]): ViewEntry[] {
  return musicians.map((musician) => ({
    key: musician.id,
    slot: 'musicians',
    content: [
      musician.fullName,
      musician.phone,
      musician.userId !== null,
      musician.assignments.map(assignmentContent),
    ],
  }));
}

export function sortGroups(groups: GroupListItem[]) {
  const active = groups
    .filter((group) => !group.archivedAt)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name));
  const archived = groups
    .filter((group) => group.archivedAt)
    .sort((left, right) => right.archivedAt!.getTime() - left.archivedAt!.getTime());
  return { active, archived };
}

export function describeGroupList(groups: GroupListItem[]): ViewEntry[] {
  return groups.map((group) => ({
    key: group.id,
    slot: group.archivedAt ? 'archived' : 'active',
    content: [group.name, group.kind, group.memberCount],
  }));
}

export function describeMusicianDetail({ musician, assignments }: CachedMusicianDetail): ViewEntry[] {
  return [
    {
      key: ENSEMBLE_HEADER_KEY,
      slot: 'musician',
      content: [musician.fullName, musician.userId !== null],
    },
    {
      key: ENSEMBLE_FIELDS_KEY,
      slot: 'musician',
      content: [musician.birthDate, musician.phone, musician.email],
    },
    ...assignments.map((assignment) => ({
      key: assignment.id,
      slot: 'assignments',
      content: assignmentContent(assignment),
    })),
  ];
}

export function describeGroupDetail({ group, sections, assignments }: CachedGroupDetail): ViewEntry[] {
  return [
    {
      key: ENSEMBLE_HEADER_KEY,
      slot: 'group',
      content: [group.name, group.archivedAt !== null],
    },
    {
      key: ENSEMBLE_FIELDS_KEY,
      slot: 'group',
      content: toGroupForm(group),
    },
    ...assignments.map((assignment) => ({
      key: assignment.id,
      slot: 'members',
      content: [
        assignment.musicianName,
        assignment.musicianPhone,
        assignmentContent(assignment).slice(1),
      ],
    })),
    ...sections.map((section) => ({
      key: section.id,
      slot: 'sections',
      content: [section.name, section.memberCount],
    })),
  ];
}

export type MusicianForm = {
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
};

export const MUSICIAN_FIELD_LABELS: Record<keyof MusicianForm, string> = {
  fullName: 'Nome completo',
  birthDate: 'Data de nascimento',
  phone: 'Telefone',
  email: 'E-mail',
};

export function toMusicianForm(musician: Musician): MusicianForm {
  return {
    fullName: musician.fullName,
    birthDate: musician.birthDate ?? '',
    phone: musician.phone ?? '',
    email: musician.email ?? '',
  };
}

export type GroupForm = Pick<
  Group,
  | 'name'
  | 'kind'
  | 'fileAccessScope'
  | 'allowFileDownload'
  | 'audioAccessScope'
  | 'audioAllowDownload'
  | 'allowPieceAccessOverride'
> & { notes: string };

export const GROUP_FIELD_LABELS: Record<keyof GroupForm, string> = {
  name: 'Nome',
  kind: 'Tipo',
  notes: 'Observações',
  fileAccessScope: 'Acesso às partituras',
  allowFileDownload: 'Download de partituras',
  audioAccessScope: 'Acesso aos áudios',
  audioAllowDownload: 'Download de áudios',
  allowPieceAccessOverride: 'Regra da obra no lugar da do grupo',
};

/** Cada cartão da tela tem o seu botão de salvar. */
export const GROUP_FORM_CARDS = {
  details: ['name', 'kind', 'notes'],
  access: [
    'fileAccessScope',
    'allowFileDownload',
    'audioAccessScope',
    'audioAllowDownload',
    'allowPieceAccessOverride',
  ],
} as const satisfies Record<string, readonly (keyof GroupForm)[]>;

export type GroupFormCard = keyof typeof GROUP_FORM_CARDS;

export function toGroupForm(group: Group): GroupForm {
  return {
    name: group.name,
    kind: group.kind,
    notes: group.notes ?? '',
    fileAccessScope: group.fileAccessScope,
    allowFileDownload: group.allowFileDownload,
    audioAccessScope: group.audioAccessScope,
    audioAllowDownload: group.audioAllowDownload,
    allowPieceAccessOverride: group.allowPieceAccessOverride,
  };
}
