import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  PieceCategory,
  PieceListItem,
  PieceTheme,
  RepertoirePieceMembership,
} from '@/domain/repertoire';
import { isRepertoireUnlinkedFilter } from '@/domain/repertoire/repertoire-filters';
import {
  resolveRepertoireCategoryChoices,
  resolveRepertoireGroupChoices,
} from '@/domain/repertoire/repertoire-picker-counts';
import { LoadFailure } from '@/ui/features/pwa/LoadFailure';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import {
  RepertoireCategoryPickerSkeleton,
  RepertoirePieceRowsSkeleton,
} from '@/ui/components/skeletons/page-list-skeletons';
import {
  RepertoireCategoryPicker,
  type RepertoireGroupPickerOption,
} from '@/ui/features/repertoire/RepertoireCategoryPicker';
import {
  REPERTOIRE_UNLINKED_FILTER,
  REPERTOIRE_UNLINKED_LABEL,
} from '@/ui/features/repertoire/repertoire-filter-ids';
import { DEFAULT_PIECE_LIST_SORT, type PieceListSort } from '@/domain/repertoire';
import { IconFilter } from '@kairos/ui/icons';
import { PIECE_LIST_SORT_OPTIONS } from '@/ui/features/repertoire/repertoire-labels';
import { useScrollRestoration } from '@kairos/ui/useScrollRestoration';
import { scrollContentEndPaddingClass } from '@kairos/ui/ListPageLayout';

type RepertoirePiecesSectionProps = {
  orgSlug: string;
  pieces: PieceListItem[];
  categories: PieceCategory[];
  themes: PieceTheme[];
  isLoading: boolean;
  /** A consulta da etapa atual (categorias ou obras) falhou. */
  loadFailed: boolean;
  onRetry: () => void;
  isCategoriesLoading?: boolean;
  showCategoryPicker?: boolean;
  pickerGroups: RepertoireGroupPickerOption[];
  showGroupPicker: boolean;
  implicitGroupId: string;
  pieceMemberships: RepertoirePieceMembership[];
  /** Escopo de grupo aplicado à lista ('' = todos). */
  groupScope: string;
  /** Grupo escolhido no seletor (da URL); `null` = etapa de grupos. */
  pickerSelectedGroupId: string | null;
  onPickerSelectGroup: (groupId: string) => void;
  onPickerBackToGroups: () => void;
  onCategoryPickerSelect: (
    selection: { groupId: string; categoryId: string },
    options: { auto: boolean },
  ) => void;
  isAdmin: boolean;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (categoryId: string) => void;
  themeFilter: string;
  onThemeFilterChange: (themeId: string) => void;
  sortFilter: PieceListSort;
  onSortFilterChange: (sort: PieceListSort) => void;
  memberCategoryId?: string;
  onOpenCategoryPicker?: () => void;
};

const MAX_VISIBLE_PART_BADGES = 2;

const partBadgeClass =
  'inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary';

function PiecePartBadges({ labels }: { labels: string[] }) {
  if (labels.length === 0) {
    return null;
  }

  const visible = labels.slice(0, MAX_VISIBLE_PART_BADGES);
  const hidden = labels.slice(MAX_VISIBLE_PART_BADGES);

  return (
    <>
      {visible.map((label) => (
        <span key={label} className={partBadgeClass}>
          {label}
        </span>
      ))}
      {hidden.length > 0 && (
        <span
          className={partBadgeClass}
          title={hidden.join(', ')}
          aria-label={`Mais ${hidden.length}: ${hidden.join(', ')}`}
        >
          +{hidden.length}
        </span>
      )}
    </>
  );
}

export function RepertoirePiecesSection({
  orgSlug,
  pieces,
  categories,
  themes,
  isLoading,
  loadFailed,
  onRetry,
  isCategoriesLoading = false,
  showCategoryPicker = false,
  pickerGroups,
  showGroupPicker,
  implicitGroupId,
  pieceMemberships,
  groupScope,
  pickerSelectedGroupId,
  onPickerSelectGroup,
  onPickerBackToGroups,
  onCategoryPickerSelect,
  isAdmin,
  searchInput,
  onSearchInputChange,
  categoryFilter,
  onCategoryFilterChange,
  themeFilter,
  onThemeFilterChange,
  sortFilter,
  onSortFilterChange,
  memberCategoryId,
  onOpenCategoryPicker,
}: RepertoirePiecesSectionProps) {
  const themeById = new Map(themes.map((theme) => [theme.id, theme]));
  const isMemberView = !isAdmin;
  const listScrollRef = useRef<HTMLDivElement>(null);
  useScrollRestoration(listScrollRef, !showCategoryPicker && !isLoading && pieces.length > 0);

  const memberCategoryLabel = isRepertoireUnlinkedFilter(memberCategoryId ?? '')
    ? REPERTOIRE_UNLINKED_LABEL
    : memberCategoryId
      ? (categories.find((category) => category.id === memberCategoryId)?.name ?? 'Categoria')
      : 'Todas';

  const categoryChoices = useMemo(
    () =>
      resolveRepertoireCategoryChoices(
        pieceMemberships,
        categories.map((category) => category.id),
        groupScope,
        isAdmin,
      ),
    [pieceMemberships, categories, groupScope, isAdmin],
  );
  const groupChoiceCount = useMemo(
    () =>
      resolveRepertoireGroupChoices(
        pieceMemberships,
        pickerGroups.map((group) => group.id),
        isAdmin,
      ).choiceCount,
    [pieceMemberships, pickerGroups, isAdmin],
  );

  // Só oferece as categorias com obras no grupo atual (mantendo a selecionada, se houver).
  const categoryOptions = categories.filter(
    (category) =>
      categoryChoices.visibleCategoryIds.includes(category.id) || category.id === categoryFilter,
  );
  const showUnlinkedCategoryOption =
    categoryChoices.showUnlinked || isRepertoireUnlinkedFilter(categoryFilter);
  // Com uma única categoria real, filtrar não muda nada: esconde o filtro.
  const showAdminCategoryFilter = categoryOptions.length + (showUnlinkedCategoryOption ? 1 : 0) > 1;
  // Reabrir o seletor só faz sentido se ele tiver algo a escolher; senão ele voltaria direto.
  const showMemberCategoryButton =
    (showGroupPicker && groupChoiceCount > 1) || categoryChoices.choiceCount > 1;
  const showCategoryFilter = isMemberView ? showMemberCategoryButton : showAdminCategoryFilter;

  const activeFilterCount =
    (!isMemberView && showCategoryFilter && categoryFilter ? 1 : 0) +
    (themeFilter ? 1 : 0) +
    (sortFilter !== DEFAULT_PIECE_LIST_SORT ? 1 : 0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filterSelectClass =
    'w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text';

  if (showCategoryPicker) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {isCategoriesLoading ? (
          <RepertoireCategoryPickerSkeleton />
        ) : loadFailed ? (
          <LoadFailure what="o repertório" onRetry={onRetry} />
        ) : (
          <RepertoireCategoryPicker
            groups={pickerGroups}
            showGroupPicker={showGroupPicker}
            implicitGroupId={implicitGroupId}
            showUnlinkedOption={isAdmin}
            categories={categories}
            pieceMemberships={pieceMemberships}
            selectedGroupId={pickerSelectedGroupId}
            onSelectGroup={onPickerSelectGroup}
            onBackToGroups={onPickerBackToGroups}
            onSelect={onCategoryPickerSelect}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2">
        <div className="flex items-stretch gap-2">
          <input
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Título, compositor ou apelido"
            className="w-full min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text"
          />
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-surface text-text hover:bg-bg'
            }`}
          >
            <IconFilter className="h-4 w-4" />
            Filtros
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {filtersOpen && (
          <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
            {showCategoryFilter && (
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-muted">Categoria</span>
                {isMemberView ? (
                  <button
                    type="button"
                    aria-label="Categoria"
                    onClick={() => onOpenCategoryPicker?.()}
                    className={`${filterSelectClass} text-left`}
                  >
                    {memberCategoryLabel}
                  </button>
                ) : (
                  <select
                    aria-label="Categoria"
                    value={categoryFilter}
                    onChange={(event) => onCategoryFilterChange(event.target.value)}
                    className={filterSelectClass}
                  >
                    <option value="">Categorias (tudo)</option>
                    {categoryOptions.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                    {showUnlinkedCategoryOption && (
                      <option value={REPERTOIRE_UNLINKED_FILTER}>
                        {REPERTOIRE_UNLINKED_LABEL}
                      </option>
                    )}
                  </select>
                )}
              </label>
            )}

            {themes.length > 0 && (
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-muted">Tema</span>
                <select
                  aria-label="Tema"
                  value={themeFilter}
                  onChange={(event) => onThemeFilterChange(event.target.value)}
                  className={filterSelectClass}
                >
                  <option value="">Temas (tudo)</option>
                  {themes.map((theme) => (
                    <option key={theme.id} value={theme.id}>
                      {theme.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-medium text-muted">Ordenar</span>
              <select
                aria-label="Ordenar"
                value={sortFilter}
                onChange={(event) => onSortFilterChange(event.target.value as PieceListSort)}
                className={filterSelectClass}
              >
                {PIECE_LIST_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      <div
        ref={listScrollRef}
        className={`mt-3 min-h-0 flex-1 overflow-y-auto border-t border-border pt-3 overscroll-contain ${scrollContentEndPaddingClass}`}
      >
        {isLoading ? (
          <RepertoirePieceRowsSkeleton />
        ) : loadFailed ? (
          <LoadFailure what="as obras" onRetry={onRetry} />
        ) : pieces.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma obra encontrada.</p>
        ) : (
          <ul className="space-y-2">
            {pieces.map((piece) => (
              <li key={piece.id}>
                <Link
                  to={`/${orgSlug}/repertorio/${piece.id}`}
                  className="block rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-bg"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-medium text-text">{piece.title}</p>
                      </div>
                      {piece.composer && (
                        <p className="mt-0.5 text-sm text-muted">{piece.composer}</p>
                      )}
                      {piece.themeIds.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {piece.themeIds.map((themeId) => {
                            const theme = themeById.get(themeId);
                            if (!theme) {
                              return null;
                            }
                            return (
                              <span
                                key={themeId}
                                className="rounded-full border border-border px-2 py-0.5 text-xs text-muted"
                              >
                                {theme.name}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <CategoryBadge
                        label={piece.category.name}
                        color={piece.category.color}
                        slug={piece.category.slug}
                      />
                      <PiecePartBadges labels={piece.partLabels ?? []} />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
