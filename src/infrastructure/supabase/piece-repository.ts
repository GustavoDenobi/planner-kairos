import type { PieceRepository, SearchPiecesOptions } from '@/application/ports/piece-repository';
import type { PieceCategory, PieceDetail, PieceInput, PieceListItem } from '@/domain/repertoire';
import { DEFAULT_PIECE_LIST_SORT, normalizePieceAliases, sortPieceListItems } from '@/domain/repertoire';
import { createPieceAccessRepository } from './piece-access-repository';
import { createPieceFileRepository } from './piece-file-repository';
import { supabase } from './client';

const PIECE_COLUMNS =
  'id, organization_id, title, category_id, composer, description, notes, aliases, deleted_at, created_at, file_organization, file_access_scope, allow_file_download, audio_access_scope, audio_allow_download, gradual_release_enabled, gradual_release_hide_locked';

const CATEGORY_COLUMNS = 'id, organization_id, name, slug, sort_order, color';

const THEME_COLUMNS = 'id, organization_id, name, slug, sort_order';

function mapCategory(row: {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  sort_order: number;
  color: string | null;
}): PieceCategory {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sort_order,
    color: row.color,
  };
}

async function loadThemeLinksForPieces(
  organizationId: string,
  pieceIds: string[],
): Promise<Map<string, string[]>> {
  const themeIdsByPiece = new Map<string, string[]>();

  if (pieceIds.length === 0) {
    return themeIdsByPiece;
  }

  const { data, error } = await supabase
    .from('piece_theme_links')
    .select('piece_id, theme_id')
    .eq('organization_id', organizationId)
    .in('piece_id', pieceIds);

  if (error || !data) {
    return themeIdsByPiece;
  }

  for (const row of data) {
    const list = themeIdsByPiece.get(row.piece_id) ?? [];
    list.push(row.theme_id);
    themeIdsByPiece.set(row.piece_id, list);
  }

  return themeIdsByPiece;
}

async function loadPartLabelsForPieces(
  organizationId: string,
  pieceIds: string[],
): Promise<Map<string, string[]>> {
  const labelsByPiece = new Map<string, string[]>();

  if (pieceIds.length === 0) {
    return labelsByPiece;
  }

  const { data, error } = await supabase
    .from('piece_part_links')
    .select('piece_id, part_division_id, parts(name, sort_order), part_divisions(name, sort_order)')
    .eq('organization_id', organizationId)
    .in('piece_id', pieceIds);

  if (error || !data) {
    return labelsByPiece;
  }

  type Named = { name: string; sort_order: number } | null;
  const entriesByPiece = new Map<string, Array<{ label: string; order: [number, number] }>>();
  for (const row of data) {
    const part = row.parts as unknown as Named;
    const division = row.part_divisions as unknown as Named;
    const label = division?.name ?? part?.name;
    if (!label) {
      continue;
    }
    const list = entriesByPiece.get(row.piece_id) ?? [];
    list.push({ label, order: [part?.sort_order ?? 0, division ? division.sort_order + 1 : 0] });
    entriesByPiece.set(row.piece_id, list);
  }

  for (const [pieceId, entries] of entriesByPiece) {
    entries.sort(
      (a, b) =>
        a.order[0] - b.order[0] ||
        a.order[1] - b.order[1] ||
        a.label.localeCompare(b.label, 'pt-BR'),
    );
    labelsByPiece.set(pieceId, entries.map((entry) => entry.label));
  }

  return labelsByPiece;
}

async function loadPieceIdsAccessibleForPart(
  organizationId: string,
  partId: string,
): Promise<string[]> {
  const [{ data: piecePartRows, error: piecePartError }, { data: files, error }] =
    await Promise.all([
      supabase
        .from('piece_part_links')
        .select('piece_id, part_id')
        .eq('organization_id', organizationId),
      supabase
        .from('piece_files')
        .select('piece_id, piece_file_part_links(part_id)')
        .eq('organization_id', organizationId),
    ]);

  if (piecePartError || error || !files) {
    throw new Error((piecePartError ?? error)?.message ?? 'load_failed');
  }

  const restrictedPartIdsByPiece = new Map<string, Set<string>>();
  for (const row of piecePartRows ?? []) {
    const parts = restrictedPartIdsByPiece.get(row.piece_id) ?? new Set<string>();
    parts.add(row.part_id);
    restrictedPartIdsByPiece.set(row.piece_id, parts);
  }

  const accessiblePieceIds = new Set<string>();

  for (const [pieceId, parts] of restrictedPartIdsByPiece) {
    if (parts.has(partId)) {
      accessiblePieceIds.add(pieceId);
    }
  }

  for (const file of files) {
    const pieceParts = restrictedPartIdsByPiece.get(file.piece_id);
    if (pieceParts && !pieceParts.has(partId)) {
      continue;
    }
    if (pieceParts?.has(partId)) {
      accessiblePieceIds.add(file.piece_id);
      continue;
    }

    const links = file.piece_file_part_links as { part_id: string }[] | null;
    if (!links || links.length === 0) {
      accessiblePieceIds.add(file.piece_id);
      continue;
    }
    if (links.some((link) => link.part_id === partId)) {
      accessiblePieceIds.add(file.piece_id);
    }
  }

  return [...accessiblePieceIds];
}

async function loadPerformancesThisYearByPieceId(
  organizationId: string,
  pieceIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (pieceIds.length === 0) {
    return counts;
  }

  const year = new Date().getFullYear();
  const yearStart = new Date(year, 0, 1).toISOString();
  const yearEnd = new Date(year + 1, 0, 1).toISOString();

  const { data, error } = await supabase
    .from('program_items')
    .select('piece_id, events!inner(starts_at)')
    .eq('organization_id', organizationId)
    .eq('status', 'performed')
    .in('piece_id', pieceIds)
    .gte('events.starts_at', yearStart)
    .lt('events.starts_at', yearEnd);

  if (error || !data) {
    return counts;
  }

  for (const row of data) {
    const pieceId = row.piece_id;
    counts.set(pieceId, (counts.get(pieceId) ?? 0) + 1);
  }

  return counts;
}

function intersectPieceIds(current: string[] | null, next: string[]): string[] | null {
  if (current === null) {
    return next;
  }
  const nextSet = new Set(next);
  return current.filter((id) => nextSet.has(id));
}

async function loadUnlinkedPieceIds(organizationId: string): Promise<string[]> {
  const { data: linkedRows, error: linkedError } = await supabase
    .from('piece_groups')
    .select('piece_id')
    .eq('organization_id', organizationId);

  if (linkedError) {
    throw new Error(linkedError.message);
  }

  const linkedPieceIds = new Set((linkedRows ?? []).map((row) => row.piece_id));

  const { data: pieces, error: piecesError } = await supabase
    .from('pieces')
    .select('id')
    .eq('organization_id', organizationId)
    .is('deleted_at', null);

  if (piecesError || !pieces) {
    throw new Error(piecesError?.message ?? 'load_failed');
  }

  return pieces.filter((piece) => !linkedPieceIds.has(piece.id)).map((piece) => piece.id);
}

async function loadThemesForPiece(organizationId: string, pieceId: string) {
  const { data, error } = await supabase
    .from('piece_theme_links')
    .select(`theme_id, piece_themes (${THEME_COLUMNS})`)
    .eq('organization_id', organizationId)
    .eq('piece_id', pieceId);

  if (error || !data) {
    throw new Error(error?.message ?? 'load_failed');
  }

  return data
    .map((row) => {
      const theme = row.piece_themes as unknown as {
        id: string;
        organization_id: string;
        name: string;
        slug: string;
        sort_order: number;
      } | null;
      if (!theme) {
        return null;
      }
      return {
        id: theme.id,
        organizationId: theme.organization_id,
        name: theme.name,
        slug: theme.slug,
        sortOrder: theme.sort_order,
      };
    })
    .filter((theme): theme is NonNullable<typeof theme> => theme !== null);
}

async function buildPieceDetail(
  organizationId: string,
  pieceRow: {
    id: string;
    organization_id: string;
    title: string;
    category_id: string;
    composer: string | null;
    description: string | null;
    notes: string | null;
    aliases: string[] | null;
    deleted_at: string | null;
    file_organization: PieceDetail['fileOrganization'];
    file_access_scope: PieceDetail['fileAccessScope'];
    allow_file_download: boolean | null;
    audio_access_scope: PieceDetail['audioAccessScope'];
    audio_allow_download: boolean | null;
    gradual_release_enabled?: boolean | null;
    gradual_release_hide_locked?: boolean | null;
  },
  category: PieceCategory,
): Promise<PieceDetail> {
  const fileRepo = createPieceFileRepository();
  const accessRepo = createPieceAccessRepository();
  const themes = await loadThemesForPiece(organizationId, pieceRow.id);
  const files = await fileRepo.listForPiece(organizationId, pieceRow.id);
  const [audience, partLinksByPiece] = await Promise.all([
    accessRepo.loadAudience(organizationId, [pieceRow.id]),
    accessRepo.loadPartLinks(organizationId, [pieceRow.id]),
  ]);
  const pieceAudience = audience.get(pieceRow.id) ?? { groups: [], musicians: [] };

  return {
    id: pieceRow.id,
    organizationId: pieceRow.organization_id,
    title: pieceRow.title,
    categoryId: pieceRow.category_id,
    composer: pieceRow.composer,
    description: pieceRow.description,
    notes: pieceRow.notes,
    aliases: pieceRow.aliases ?? [],
    fileOrganization: pieceRow.file_organization,
    deletedAt: pieceRow.deleted_at,
    fileAccessScope: pieceRow.file_access_scope,
    allowFileDownload: pieceRow.allow_file_download,
    audioAccessScope: pieceRow.audio_access_scope,
    audioAllowDownload: pieceRow.audio_allow_download,
    category,
    themes,
    files,
    groups: pieceAudience.groups,
    musicians: pieceAudience.musicians,
    partLinks: partLinksByPiece.get(pieceRow.id) ?? [],
    gradualRelease: {
      enabled: pieceRow.gradual_release_enabled ?? false,
      hideLocked: pieceRow.gradual_release_hide_locked ?? false,
    },
  };
}

export function createPieceRepository(): PieceRepository {
  return {
    async search(organizationId, options?: SearchPiecesOptions) {
      let pieceIdsFilter: string[] | null = null;

      if (options?.themeIds && options.themeIds.length > 0) {
        const { data: linkRows, error: linkError } = await supabase
          .from('piece_theme_links')
          .select('piece_id')
          .eq('organization_id', organizationId)
          .in('theme_id', options.themeIds);

        if (linkError || !linkRows) {
          throw new Error(linkError?.message ?? 'load_failed');
        }

        const counts = new Map<string, number>();
        for (const row of linkRows) {
          counts.set(row.piece_id, (counts.get(row.piece_id) ?? 0) + 1);
        }

        pieceIdsFilter = [...counts.entries()]
          .filter(([, count]) => count === options.themeIds!.length)
          .map(([pieceId]) => pieceId);

        if (pieceIdsFilter.length === 0) {
          return [];
        }
      }

      if (options?.unlinkedOnly) {
        const unlinkedIds = await loadUnlinkedPieceIds(organizationId);
        if (unlinkedIds.length === 0) {
          return [];
        }
        pieceIdsFilter = intersectPieceIds(pieceIdsFilter, unlinkedIds);
        if (pieceIdsFilter && pieceIdsFilter.length === 0) {
          return [];
        }
      } else if (options?.groupId) {
        const { data: groupRows, error: groupError } = await supabase
          .from('piece_groups')
          .select('piece_id')
          .eq('organization_id', organizationId)
          .eq('group_id', options.groupId);

        if (groupError || !groupRows) {
          throw new Error(groupError?.message ?? 'load_failed');
        }

        const groupPieceIds = groupRows.map((row) => row.piece_id);
        if (groupPieceIds.length === 0) {
          return [];
        }
        pieceIdsFilter = intersectPieceIds(pieceIdsFilter, groupPieceIds);
        if (pieceIdsFilter && pieceIdsFilter.length === 0) {
          return [];
        }
      }

      if (options?.accessibleForPartId) {
        const accessibleIds = await loadPieceIdsAccessibleForPart(
          organizationId,
          options.accessibleForPartId,
        );
        if (accessibleIds.length === 0) {
          return [];
        }
        pieceIdsFilter = intersectPieceIds(pieceIdsFilter, accessibleIds);
        if (pieceIdsFilter && pieceIdsFilter.length === 0) {
          return [];
        }
      }

      let query = supabase
        .from('pieces')
        .select(`${PIECE_COLUMNS}, piece_categories (${CATEGORY_COLUMNS})`)
        .eq('organization_id', organizationId)
        .is('deleted_at', null);

      if (options?.categoryId) {
        query = query.eq('category_id', options.categoryId);
      }

      if (pieceIdsFilter) {
        query = query.in('id', pieceIdsFilter);
      }

      const { data, error } = await query;

      if (error || !data) {
        throw new Error(error?.message ?? 'load_failed');
      }

      const normalizedQuery = options?.query?.trim().toLowerCase() ?? '';
      const filtered = normalizedQuery
        ? data.filter((row) => {
            const title = row.title.toLowerCase();
            const composer = (row.composer ?? '').toLowerCase();
            const aliasText = (row.aliases ?? []).join(' ').toLowerCase();
            return (
              title.includes(normalizedQuery) ||
              composer.includes(normalizedQuery) ||
              aliasText.includes(normalizedQuery)
            );
          })
        : data;

      const pieceIds = filtered.map((row) => row.id);
      const [themeIdsByPiece, performancesByPiece, partLabelsByPiece] = await Promise.all([
        loadThemeLinksForPieces(organizationId, pieceIds),
        loadPerformancesThisYearByPieceId(organizationId, pieceIds),
        loadPartLabelsForPieces(organizationId, pieceIds),
      ]);

      const items = filtered.map((row): PieceListItem => {
        const categoryRow = row.piece_categories as unknown as {
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          sort_order: number;
          color: string | null;
        };

        return {
          id: row.id,
          title: row.title,
          composer: row.composer,
          aliases: row.aliases ?? [],
          fileOrganization: row.file_organization,
          category: {
            id: categoryRow.id,
            name: categoryRow.name,
            slug: categoryRow.slug,
            color: categoryRow.color,
          },
          themeIds: themeIdsByPiece.get(row.id) ?? [],
          createdAt: row.created_at,
          performancesThisYear: performancesByPiece.get(row.id) ?? 0,
          partLabels: partLabelsByPiece.get(row.id) ?? [],
        };
      });

      return sortPieceListItems(items, options?.sort ?? DEFAULT_PIECE_LIST_SORT);
    },

    async getById(organizationId, pieceId, options) {
      const { data, error } = await supabase
        .from('pieces')
        .select(`${PIECE_COLUMNS}, piece_categories (${CATEGORY_COLUMNS})`)
        .eq('organization_id', organizationId)
        .eq('id', pieceId)
        .maybeSingle();

      if (error && options?.failOnError) {
        throw new Error(error.message);
      }
      if (error || !data) {
        return null;
      }

      const categoryRow = data.piece_categories as unknown as {
        id: string;
        organization_id: string;
        name: string;
        slug: string;
        sort_order: number;
        color: string | null;
      };

      const detail = buildPieceDetail(organizationId, data, mapCategory(categoryRow));
      return options?.failOnError ? detail : detail.catch(() => null);
    },

    async create(organizationId, input: PieceInput) {
      const { data, error } = await supabase
        .from('pieces')
        .insert({
          organization_id: organizationId,
          title: input.title.trim(),
          category_id: input.categoryId,
          composer: input.composer?.trim() || null,
          description: input.description?.trim() || null,
          notes: input.notes?.trim() || null,
          aliases: normalizePieceAliases(input.aliases),
          file_organization: input.fileOrganization ?? 'single',
        })
        .select(`${PIECE_COLUMNS}, piece_categories (${CATEGORY_COLUMNS})`)
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'create_failed');
      }

      if (input.themeIds && input.themeIds.length > 0) {
        await this.setThemeLinks(organizationId, data.id, input.themeIds);
      }

      const detail = await this.getById(organizationId, data.id);
      if (!detail) {
        throw new Error('create_failed');
      }

      return detail;
    },

    async update(organizationId, pieceId, input: PieceInput) {
      const patch: Record<string, unknown> = {
          title: input.title.trim(),
          category_id: input.categoryId,
          composer: input.composer?.trim() || null,
          description: input.description?.trim() || null,
          notes: input.notes?.trim() || null,
          aliases: normalizePieceAliases(input.aliases),
      };
      if (input.fileOrganization !== undefined) {
        patch.file_organization = input.fileOrganization;
      }

      const { data, error } = await supabase
        .from('pieces')
        .update(patch)
        .eq('organization_id', organizationId)
        .eq('id', pieceId)
        .is('deleted_at', null)
        .select('id')
        .maybeSingle();

      if (error || !data) {
        throw new Error(error?.message ?? 'update_failed');
      }

      if (input.themeIds !== undefined) {
        await this.setThemeLinks(organizationId, pieceId, input.themeIds);
      }

      const detail = await this.getById(organizationId, pieceId);
      if (!detail) {
        throw new Error('update_failed');
      }

      return detail;
    },

    async softDelete(organizationId, pieceId) {
      const { error } = await supabase
        .from('pieces')
        .update({ deleted_at: new Date().toISOString() })
        .eq('organization_id', organizationId)
        .eq('id', pieceId)
        .is('deleted_at', null);

      if (error) {
        throw new Error(error.message);
      }
    },

    async setThemeLinks(organizationId, pieceId, themeIds) {
      const { error: deleteError } = await supabase
        .from('piece_theme_links')
        .delete()
        .eq('organization_id', organizationId)
        .eq('piece_id', pieceId);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      if (themeIds.length === 0) {
        return;
      }

      const { error: insertError } = await supabase.from('piece_theme_links').insert(
        themeIds.map((themeId) => ({
          organization_id: organizationId,
          piece_id: pieceId,
          theme_id: themeId,
        })),
      );

      if (insertError) {
        throw new Error(insertError.message);
      }
    },
  };
}
