import type { PieceCategory } from '@/domain/repertoire';
import { CategoryBadge } from '@/ui/components/CategoryBadge';
import { IconPencil } from '@/ui/components/icons';
import { SortableDragHandle, SortableList } from '@/ui/components/SortableList';
import { clickableRowClass, rowClick } from '@/ui/components/row-click';

type RepertoireCategoriesSectionProps = {
  categories: PieceCategory[];
  onEdit: (category: PieceCategory) => void;
  onReorder: (categories: PieceCategory[]) => void;
  isReordering?: boolean;
  reorderError?: string | null;
};

export function RepertoireCategoriesSection({
  categories,
  onEdit,
  onReorder,
  isReordering = false,
  reorderError = null,
}: RepertoireCategoriesSectionProps) {
  return (
    <div className="space-y-4">
      {categories.length === 0 ? (
        <p className="text-sm text-muted">Nenhuma categoria cadastrada.</p>
      ) : (
        <SortableList
          items={categories}
          onReorder={onReorder}
          disabled={isReordering}
          ariaLabel="Categorias"
          className="space-y-2"
          renderItem={(category, handle) => (
            <div
              onClick={rowClick(() => onEdit(category))}
              className={`flex items-center gap-1 rounded-lg border border-border bg-surface py-2 pr-3 pl-1.5 ${clickableRowClass}`}
            >
              <SortableDragHandle {...handle} label={`Reordenar ${category.name}`} />
              <div className="min-w-0 flex-1">
                <CategoryBadge
                  label={category.name}
                  color={category.color}
                  slug={category.slug}
                />
              </div>
              <button
                type="button"
                onClick={() => onEdit(category)}
                className="shrink-0 text-muted hover:text-text"
                aria-label={`Editar ${category.name}`}
              >
                <IconPencil className="h-4 w-4" />
              </button>
            </div>
          )}
        />
      )}
      {reorderError && <p className="text-sm text-red-600">{reorderError}</p>}
    </div>
  );
}
