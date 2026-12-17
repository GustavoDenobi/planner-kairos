import type { SupabaseClient } from '@supabase/supabase-js';
import type { McpDeps } from '@/mcp/types';
import { createAssignmentRepository } from '@/infrastructure/supabase/assignment-repository';
import { createEventAbsenceRepository } from '@/infrastructure/supabase/event-absence-repository';
import { createEventRepository } from '@/infrastructure/supabase/event-repository';
import { createEventTypeRepository } from '@/infrastructure/supabase/event-type-repository';
import { createGroupRepository } from '@/infrastructure/supabase/group-repository';
import { createInstrumentRepository } from '@/infrastructure/supabase/instrument-repository';
import { createPartRepository } from '@/infrastructure/supabase/part-repository';
import { createPieceCategoryRepository } from '@/infrastructure/supabase/piece-category-repository';
import { createPieceFileTocEntryRepository } from '@/infrastructure/supabase/piece-file-toc-entry-repository';
import { createPieceRepository } from '@/infrastructure/supabase/piece-repository';
import { createPieceThemeRepository } from '@/infrastructure/supabase/piece-theme-repository';
import { createRepertoireReportRepository } from '@/infrastructure/supabase/repertoire-report-repository';
import { createSectionRepository } from '@/infrastructure/supabase/section-repository';
import { createMembershipRepository } from '@/infrastructure/supabase/membership-repository';
import { createMusicianRepository } from '@/infrastructure/supabase/musician-repository';
import { createOrganizationRepository } from '@/infrastructure/supabase/organization-repository';
import { createMcpAccessGateway } from './access-gateway';
import { createMcpOrganizationGateway } from './organization-gateway';

/**
 * Repositórios do app, sem mudança. No pacote do servidor eles importam o `supabase` de
 * request-client.ts (alias em vite.mcp.ts), que aponta para o client da requisição atual.
 * Por isso só podem ser usados dentro de runWithRequestClient().
 */
const repositories = {
  events: createEventRepository(),
  eventAbsences: createEventAbsenceRepository(),
  eventTypes: createEventTypeRepository(),
  pieces: createPieceRepository(),
  pieceCategories: createPieceCategoryRepository(),
  pieceThemes: createPieceThemeRepository(),
  tocEntries: createPieceFileTocEntryRepository(),
  repertoireReport: createRepertoireReportRepository(),
  groups: createGroupRepository(),
  sections: createSectionRepository(),
  parts: createPartRepository(),
  assignments: createAssignmentRepository(),
  instruments: createInstrumentRepository(),
  memberships: createMembershipRepository(),
  musicians: createMusicianRepository(),
  orgRepo: createOrganizationRepository(),
};

export function createMcpDeps(client: SupabaseClient, appUrl: string): McpDeps {
  return {
    ...repositories,
    access: createMcpAccessGateway(client),
    organizations: createMcpOrganizationGateway(client),
    appUrl,
    now: () => new Date(),
  };
}
