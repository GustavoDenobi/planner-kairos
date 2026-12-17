import type {
  EventRepository,
  EventTypeRepository,
  GroupRepository,
  PartRepository,
  PieceCategoryRepository,
  PieceRepository,
  PieceThemeRepository,
  SectionRepository,
} from '@/application/ports';
import type { AssignmentRepository } from '@/application/ports/assignment-repository';
import type { EventAbsenceRepository } from '@/application/ports/event-absence-repository';
import type { MembershipRepository } from '@/application/ports/membership-repository';
import type { MusicianRepository } from '@/application/ports/musician-repository';
import type { OrganizationRepository } from '@/application/ports/organization-repository';
import type { InstrumentRepository } from '@/application/ports/instrument-repository';
import type { PieceFileTocEntryRepository } from '@/application/ports/piece-file-toc-entry-repository';
import type { RepertoireReportRepository } from '@/application/ports/repertoire-report-repository';

/** Organização já autorizada para a chamada (admin/owner, conector liberado e ligado). */
export type McpOrganization = {
  id: string;
  slug: string;
  name: string;
  timeZone: string;
  /** Usuário dono do token (autor das alterações). */
  userId: string;
  /** Permissão separada para ferramentas que alteram dados. */
  writeEnabled: boolean;
  /** Ferramentas ligadas/desligadas pelo owner (só as mudadas). */
  toolSettings: Record<string, boolean>;
};

export type McpOrganizationSummary = Pick<McpOrganization, 'id' | 'slug' | 'name' | 'timeZone'> & {
  accessRole: 'owner' | 'admin';
};

export type McpToolLog = {
  organizationId: string | null;
  tool: string;
  ok: boolean;
  errorCode: string | null;
  durationMs: number;
  resultCount: number | null;
};

export type McpAccessGateway = {
  /** Lança `McpAccessError` quando a org não está liberada para o usuário/sessão. */
  authorize(orgSlug: string): Promise<McpOrganization>;
  listOrganizations(): Promise<McpOrganizationSummary[]>;
  log(entry: McpToolLog): Promise<void>;
};

export type McpAccessErrorCode =
  | 'mcp_org_not_allowed'
  | 'mcp_session_invalid'
  | 'rate_limited'
  | 'not_authenticated';

export class McpAccessError extends Error {
  readonly code: McpAccessErrorCode;

  constructor(code: McpAccessErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Ficha da organização e a imagem (logo) dela, lidas com o token do usuário. */
export type McpOrganizationProfile = {
  rulesTitle: string | null;
  imageStorageKey: string | null;
};

export type McpOrganizationImage = {
  /** Conteúdo em base64. */
  data: string;
  mimeType: string;
  /** Link temporário para baixar a imagem. */
  url: string | null;
};

export type McpOrganizationGateway = {
  getProfile(organizationId: string): Promise<McpOrganizationProfile>;
  /** null quando a org não tem imagem ou ela não pôde ser lida. */
  loadImage(organizationId: string, storageKey: string): Promise<McpOrganizationImage | null>;
};

export type McpDeps = {
  access: McpAccessGateway;
  organizations: McpOrganizationGateway;
  events: EventRepository;
  eventAbsences: EventAbsenceRepository;
  eventTypes: EventTypeRepository;
  pieces: PieceRepository;
  pieceCategories: PieceCategoryRepository;
  pieceThemes: PieceThemeRepository;
  tocEntries: PieceFileTocEntryRepository;
  repertoireReport: RepertoireReportRepository;
  groups: GroupRepository;
  sections: SectionRepository;
  parts: PartRepository;
  assignments: AssignmentRepository;
  instruments: InstrumentRepository;
  /** Usados pelo caso de uso de agendamento (mesmas regras do app). */
  memberships: MembershipRepository;
  musicians: MusicianRepository;
  orgRepo: OrganizationRepository;
  /** Origem do app, sem barra final (para links). */
  appUrl: string;
  now: () => Date;
};
