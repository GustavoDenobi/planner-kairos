import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { IconFilter, IconScoreSheet, IconTag } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { Toast } from '@kairos/ui/Toast';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useScrollRestoration } from '@kairos/ui/useScrollRestoration';
import { useImport } from '../app/import-context';
import { useLibrary } from '../app/library-context';
import type { PieceListItem } from '../data/repertoire';
import { FilePickerButton } from './FilePickerButton';
import { secondaryButtonClass } from './form-classes';
import {
  DEFAULT_PIECE_SORT,
  filterPieces,
  NO_CATEGORY,
  parsePieceSort,
  PIECE_SORT_OPTIONS,
} from './piece-list';
import { useCategories } from './useCategories';

const SEARCH_PARAM = 'busca';
const CATEGORY_PARAM = 'categoria';
const SORT_PARAM = 'ordem';
const filterSelectClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-1.5 text-sm text-text';

export function RepertoirePage() {
  const { repertoire } = useLibrary();
  const { startImport, version } = useImport();
  const { categories } = useCategories();
  const [pieces, setPieces] = useState<PieceListItem[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Na URL, para voltar da obra à mesma listagem.
  const [params, setParams] = useSearchParams();
  const search = params.get(SEARCH_PARAM) ?? '';
  const sort = parsePieceSort(params.get(SORT_PARAM));
  const requestedCategory = params.get(CATEGORY_PARAM) ?? '';
  // A categoria pode ter sido excluída depois de escolhida.
  const categoryId =
    requestedCategory === NO_CATEGORY ||
    (categories ?? []).some((category) => category.id === requestedCategory)
      ? requestedCategory
      : '';
  const activeFilterCount = Number(categoryId !== '') + Number(sort !== DEFAULT_PIECE_SORT);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const loading = pieces === null || categories === null;
  useLoadingBar('repertorio', loading);
  useScrollRestoration(scrollRef, !loading);

  useEffect(() => {
    let cancelled = false;
    repertoire.listPieces().then(
      (listed) => {
        if (!cancelled) {
          setPieces(listed);
        }
      },
      (error: unknown) => {
        console.error('Falha ao listar o repertório', error);
        if (!cancelled) {
          setPieces((current) => current ?? []);
          setMessage('Não foi possível carregar o repertório.');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repertoire, version]);

  const visible = useMemo(
    () => filterPieces(pieces ?? [], { search, categoryId, sort }),
    [pieces, search, categoryId, sort],
  );
  const categoryById = useMemo(
    () => new Map((categories ?? []).map((category) => [category.id, category])),
    [categories],
  );

  function setParam(name: string, value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) {
          next.set(name, value);
        } else {
          next.delete(name);
        }
        return next;
      },
      { replace: true },
    );
  }

  return (
    <>
      <ListPageLayout
        scrollRef={scrollRef}
        header={
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 truncate text-2xl font-semibold text-text">Repertório</h1>
            <div className="flex shrink-0 gap-2">
              <Link
                to="/repertorio/categorias"
                aria-label="Categorias"
                title="Categorias"
                className={secondaryButtonClass}
              >
                <IconTag className="h-4 w-4" />
                <span className="hidden sm:inline">Categorias</span>
              </Link>
              <FilePickerButton label="Importar" onFiles={startImport} />
            </div>
          </div>
        }
        toolbar={
          <div className="space-y-2">
            <div className="flex items-stretch gap-2">
              <input
                type="search"
                value={search}
                onChange={(event) => setParam(SEARCH_PARAM, event.target.value)}
                aria-label="Buscar no repertório"
                placeholder="Título ou compositor"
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
                {activeFilterCount > 0 ? (
                  <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-white">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </div>
            {filtersOpen ? (
              <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-xs font-medium text-muted">Categoria</span>
                  <select
                    value={categoryId}
                    onChange={(event) => setParam(CATEGORY_PARAM, event.target.value)}
                    className={filterSelectClass}
                  >
                    <option value="">Categorias (tudo)</option>
                    {(categories ?? []).map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                    <option value={NO_CATEGORY}>Sem categoria</option>
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-xs font-medium text-muted">Ordenar</span>
                  <select
                    value={sort}
                    onChange={(event) =>
                      setParam(
                        SORT_PARAM,
                        event.target.value === DEFAULT_PIECE_SORT ? '' : event.target.value,
                      )
                    }
                    className={filterSelectClass}
                  >
                    {PIECE_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
        }
      >
        {loading ? null : visible.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            {pieces.length === 0
              ? 'Seu repertório está vazio. Importe PDFs do aparelho ou do Google Drive.'
              : 'Nenhuma obra encontrada.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map((piece) => {
              const category = piece.categoryId ? categoryById.get(piece.categoryId) : undefined;
              return (
                <li
                  key={piece.id}
                  className="flex items-center rounded-xl border border-border bg-surface transition-colors hover:bg-bg"
                >
                  <Link
                    to={`/repertorio/${piece.id}`}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-text">{piece.title}</p>
                      {piece.composer ? (
                        <p className="mt-0.5 text-sm text-muted">{piece.composer}</p>
                      ) : null}
                    </div>
                    {category ? (
                      <CategoryBadge
                        label={category.name}
                        color={category.color}
                        slug={category.name}
                        className="max-w-[40%] shrink-0 truncate"
                      />
                    ) : null}
                  </Link>
                  {piece.scoreFileId ? (
                    <Link
                      to={`/partitura/${piece.scoreFileId}`}
                      aria-label={`Abrir ${piece.title} no leitor`}
                      title="Abrir no leitor"
                      className="mr-3 shrink-0 rounded-lg bg-primary p-2 text-white"
                    >
                      <IconScoreSheet className="h-4 w-4" />
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </ListPageLayout>
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
