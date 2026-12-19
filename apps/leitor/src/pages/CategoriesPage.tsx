import { useState } from 'react';
import { BackButton } from '@kairos/ui/BackButton';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { IconPencil, IconPlus } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';
import { SortableDragHandle, SortableList } from '@kairos/ui/SortableList';
import { Toast } from '@kairos/ui/Toast';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import type { Category } from '../data/categories';
import { CategoryModal } from './CategoryModal';
import { primaryButtonClass } from './form-classes';
import { useCategories } from './useCategories';

export function CategoriesPage() {
  const { categories: store } = useLibrary();
  const { categories, setCategories, reload } = useCategories();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useLoadingBar('categorias', categories === null);

  async function reorder(reordered: Category[]) {
    setCategories(reordered);
    try {
      await store.reorder(reordered.map(({ id }) => id));
    } catch (error) {
      console.error('Falha ao reordenar as categorias', error);
      setMessage('Não foi possível salvar a nova ordem.');
      await reload();
    }
  }

  return (
    <>
      <ListPageLayout
        header={
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <BackButton fallbackTo="/repertorio" />
              <h1 className="ml-1 text-2xl font-semibold text-text">Categorias</h1>
            </div>
            <button type="button" onClick={() => setEditing('new')} className={primaryButtonClass}>
              <IconPlus className="h-4 w-4" />
              Categoria
            </button>
          </div>
        }
      >
        {categories === null ? null : categories.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            Nenhuma categoria cadastrada.
          </p>
        ) : (
          <SortableList
            items={categories}
            onReorder={(reordered) => void reorder(reordered)}
            ariaLabel="Categorias"
            className="space-y-2"
            renderItem={(category, handle) => (
              <div
                onClick={rowClick(() => setEditing(category))}
                className={`flex items-center gap-1 rounded-lg border border-border bg-surface py-2 pr-3 pl-1.5 ${clickableRowClass}`}
              >
                <SortableDragHandle {...handle} label={`Reordenar ${category.name}`} />
                <div className="min-w-0 flex-1">
                  <CategoryBadge label={category.name} color={category.color} slug={category.name} />
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(category)}
                  aria-label={`Editar ${category.name}`}
                  className="shrink-0 p-1 text-muted hover:text-text"
                >
                  <IconPencil className="h-4 w-4" />
                </button>
              </div>
            )}
          />
        )}
      </ListPageLayout>
      {editing ? (
        <CategoryModal
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void reload();
          }}
        />
      ) : null}
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
