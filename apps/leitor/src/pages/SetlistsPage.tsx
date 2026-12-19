import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconPencil, IconPlus, IconScoreSheet } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { matchesSearchText } from '@kairos/ui/normalize-search-text';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useScrollRestoration } from '@kairos/ui/useScrollRestoration';
import { useLibrary } from '../app/library-context';
import type { SetlistListItem } from '../data/setlists';
import { primaryButtonClass, rowButtonClass } from './form-classes';
import { SetlistModal } from './SetlistModal';
import { itemCountLabel } from './setlist-labels';

export function SetlistsPage() {
  const { setlists: store } = useLibrary();
  const navigate = useNavigate();
  const [setlists, setSetlists] = useState<SetlistListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const loading = setlists === null && !failed;
  useLoadingBar('setlists', loading);
  useScrollRestoration(scrollRef, !loading);

  useEffect(() => {
    let cancelled = false;
    store.list().then(
      (listed) => !cancelled && setSetlists(listed),
      (error: unknown) => {
        console.error('Falha ao listar os setlists', error);
        if (!cancelled) {
          setFailed(true);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [store]);

  const visible = useMemo(
    () => (setlists ?? []).filter(({ name }) => matchesSearchText(name, search)),
    [setlists, search],
  );

  return (
    <>
      <ListPageLayout
        scrollRef={scrollRef}
        header={
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 truncate text-2xl font-semibold text-text">Setlist</h1>
            <button type="button" onClick={() => setCreating(true)} className={primaryButtonClass}>
              <IconPlus className="h-4 w-4" />
              Setlist
            </button>
          </div>
        }
        toolbar={
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar setlists"
            placeholder="Buscar por nome…"
            className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text"
          />
        }
      >
        {failed ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-red-600">
            Não foi possível carregar os setlists.
          </p>
        ) : setlists === null ? null : visible.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            {setlists.length === 0
              ? 'Nenhum setlist até agora. Crie um para tocar várias partituras em sequência.'
              : 'Nenhum setlist encontrado.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map(({ id, name, itemCount }) => {
              const edit = () => navigate(`/setlist/${id}`);
              const play = () => navigate(`/setlist/${id}/leitor/1`);
              return (
                <li
                  key={id}
                  onClick={rowClick(itemCount > 0 ? play : edit)}
                  className={`flex items-center gap-2 rounded-xl border border-border bg-surface py-3 pr-3 pl-4 ${clickableRowClass}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words text-text">{name}</p>
                    <p className="mt-0.5 text-sm text-muted">{itemCountLabel(itemCount)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={play}
                    disabled={itemCount === 0}
                    aria-label={`Abrir ${name} no leitor`}
                    title="Abrir no leitor"
                    className="rounded-lg bg-primary p-2 text-white disabled:opacity-50"
                  >
                    <IconScoreSheet className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={edit}
                    aria-label={`Editar ${name}`}
                    title="Editar"
                    className={rowButtonClass}
                  >
                    <IconPencil className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </ListPageLayout>
      {creating ? (
        <SetlistModal
          setlist={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => navigate(`/setlist/${id}`)}
        />
      ) : null}
    </>
  );
}
