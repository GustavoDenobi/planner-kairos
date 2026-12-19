import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BackButton } from '@kairos/ui/BackButton';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { IconPencil, IconPlus, IconScoreSheet, IconTrash } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';
import { SortableDragHandle, SortableList } from '@kairos/ui/SortableList';
import { distinctTitleParts } from '@kairos/ui/title-parts';
import { Toast } from '@kairos/ui/Toast';
import { useGoBack } from '@kairos/ui/useGoBack';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import type { Setlist, SetlistItem, SetlistItemInput } from '../data/setlists';
import { AddSetlistItemModal } from './AddSetlistItemModal';
import { primaryButtonClass, rowButtonClass, secondaryButtonClass } from './form-classes';
import { SetlistItemModal } from './SetlistItemModal';
import { SetlistModal } from './SetlistModal';
import { itemSegment } from './setlist-labels';
import { useCategories } from './useCategories';

const SETLISTS = '/setlist';

export function SetlistPage() {
  const { setlistId = '' } = useParams();
  const { setlists } = useLibrary();
  const { categories } = useCategories();
  const navigate = useNavigate();
  const goBack = useGoBack(SETLISTS);
  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<SetlistItem | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useLoadingBar('setlist', status === 'loading');

  const reload = useCallback(async () => {
    try {
      const loaded = await setlists.get(setlistId);
      setSetlist(loaded);
      setStatus(loaded ? 'ready' : 'failed');
    } catch (error) {
      console.error('Falha ao abrir o setlist', error);
      setStatus('failed');
    }
  }, [setlistId, setlists]);
  useEffect(() => {
    void reload();
  }, [reload]);

  /** Mostra a mudança na hora; se não der para gravar, volta ao que estava salvo. */
  async function change(items: SetlistItem[], save: () => Promise<void>, failure: string) {
    setSetlist((current) => current && { ...current, items });
    try {
      await save();
    } catch (error) {
      console.error(failure, error);
      setMessage(failure);
      await reload();
    }
  }

  async function addItem(fileId: string, input: SetlistItemInput) {
    await setlists.addItem(setlistId, fileId, input);
    setAdding(false);
    await reload();
  }

  const items = setlist?.items ?? [];
  const play = (index: number) => navigate(`${SETLISTS}/${setlistId}/leitor/${index + 1}`);

  return (
    <>
      <ListPageLayout
        header={
          <>
            <div className="flex flex-wrap items-center gap-2">
              <BackButton fallbackTo={SETLISTS} />
              <h1 className="ml-1 min-w-0 flex-1 text-xl font-semibold break-words text-text sm:text-2xl">
                {setlist?.name}
              </h1>
              {setlist ? (
                <button
                  type="button"
                  onClick={() => play(0)}
                  disabled={items.length === 0}
                  className={primaryButtonClass}
                >
                  <IconScoreSheet className="h-4 w-4" />
                  Abrir no leitor
                </button>
              ) : null}
            </div>
            {setlist ? (
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-medium text-text">Partituras</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className={secondaryButtonClass}
                  >
                    <IconPencil className="h-4 w-4" />
                    Editar setlist
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className={primaryButtonClass}
                  >
                    <IconPlus className="h-4 w-4" />
                    Partitura
                  </button>
                </div>
              </div>
            ) : null}
          </>
        }
      >
        {status === 'failed' ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-red-600">
            Não foi possível abrir este setlist.
          </p>
        ) : setlist && items.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            Nenhuma partitura no setlist.
          </p>
        ) : setlist ? (
          <SortableList
            items={items}
            onReorder={(ordered) =>
              void change(
                ordered,
                () => setlists.reorderItems(ordered.map(({ id }) => id)),
                'Não foi possível salvar a nova ordem.',
              )
            }
            ariaLabel="Ordem das partituras"
            className="space-y-2"
            renderItem={(item, handle) => {
              const category = categories?.find(({ id }) => id === item.categoryId);
              const title = distinctTitleParts([item.pieceTitle, item.fileTitle]).join(' · ');
              return (
                <div
                  onClick={rowClick(() => play(items.indexOf(item)))}
                  className={`flex items-center gap-2 rounded-xl border border-border bg-surface py-3 pr-3 pl-1.5 ${clickableRowClass}`}
                >
                  <SortableDragHandle {...handle} label={`Reordenar ${title}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words text-text">{title}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {itemSegment(item) ?? 'Partitura inteira'}
                    </p>
                    {item.notes ? (
                      <p className="mt-0.5 text-sm whitespace-pre-wrap text-text">{item.notes}</p>
                    ) : null}
                    {category ? (
                      <CategoryBadge
                        label={category.name}
                        color={category.color}
                        slug={category.name}
                        className="mt-1"
                      />
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingItem(item)}
                    aria-label={`Editar ${title}`}
                    title="Editar"
                    className={rowButtonClass}
                  >
                    <IconPencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void change(
                        items.filter(({ id }) => id !== item.id),
                        () => setlists.removeItem(item.id),
                        'Não foi possível remover a partitura.',
                      )
                    }
                    aria-label={`Remover ${title} do setlist`}
                    title="Remover do setlist"
                    className={rowButtonClass}
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
              );
            }}
          />
        ) : null}
      </ListPageLayout>

      {editing && setlist ? (
        <SetlistModal
          setlist={setlist}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void reload();
          }}
          onRemoved={goBack}
        />
      ) : null}
      {adding ? <AddSetlistItemModal onClose={() => setAdding(false)} onAdd={addItem} /> : null}
      {editingItem ? (
        <SetlistItemModal
          title="Editar partitura do setlist"
          saveLabel="Salvar"
          file={{ id: editingItem.fileId, title: editingItem.fileTitle }}
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSave={async (input) => {
            await setlists.updateItem(editingItem.id, input);
            setEditingItem(null);
            await reload();
          }}
        />
      ) : null}
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
