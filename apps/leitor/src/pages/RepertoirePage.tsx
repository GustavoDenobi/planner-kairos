import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { IconPlus, IconTrash } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { normalizeSearchText } from '@kairos/ui/normalize-search-text';
import { Toast } from '@kairos/ui/Toast';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useLibrary } from '../app/library-context';
import type { ImportResult, PieceListItem } from '../data/repertoire';
import { importMessage } from './import-message';

export function RepertoirePage() {
  const { repertoire } = useLibrary();
  const [pieces, setPieces] = useState<PieceListItem[] | null>(null);
  const [search, setSearch] = useState('');
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<PieceListItem | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useLoadingBar('repertorio', pieces === null || importing);

  const reload = useCallback(
    () =>
      repertoire.listPieces().then(setPieces, (error: unknown) => {
        console.error('Falha ao listar o repertório', error);
        setPieces((current) => current ?? []);
        setMessage('Não foi possível carregar o repertório.');
      }),
    [repertoire],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const visible = useMemo(() => {
    const term = normalizeSearchText(search);
    return (pieces ?? []).filter((piece) =>
      normalizeSearchText(`${piece.title} ${piece.composer ?? ''}`).includes(term),
    );
  }, [pieces, search]);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    // Permite escolher o mesmo arquivo de novo.
    event.target.value = '';
    if (files.length === 0) {
      return;
    }
    setImporting(true);
    const results: ImportResult[] = [];
    for (const file of files) {
      results.push(await repertoire.importPdf(file));
    }
    await reload();
    setImporting(false);
    setMessage(importMessage(results));
  }

  async function confirmRemove() {
    if (!removing) {
      return;
    }
    const { id } = removing;
    setRemoving(null);
    try {
      await repertoire.removePiece(id);
    } catch (error) {
      console.error('Falha ao excluir a obra', error);
      setMessage('Não foi possível excluir a obra.');
    }
    await reload();
  }

  return (
    <>
      <ListPageLayout
        header={
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold text-text">Repertório</h1>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              <IconPlus className="h-4 w-4" />
              {importing ? 'Importando…' : 'Importar PDF'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              multiple
              hidden
              aria-label="Arquivos PDF"
              onChange={(event) => void handleFiles(event)}
            />
          </div>
        }
        toolbar={
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Buscar no repertório"
            placeholder="Título ou compositor"
            className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-text"
          />
        }
      >
        {pieces === null ? null : visible.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            {pieces.length === 0
              ? 'Seu repertório está vazio. Importe PDFs do aparelho ou do Google Drive.'
              : 'Nenhuma obra encontrada.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map((piece) => (
              <li
                key={piece.id}
                className="flex items-center rounded-xl border border-border bg-surface transition-colors hover:bg-bg"
              >
                <Link to={`/partitura/${piece.fileId}`} className="min-w-0 flex-1 px-4 py-3">
                  <p className="truncate font-medium text-text">{piece.title}</p>
                  {piece.composer ? (
                    <p className="mt-0.5 truncate text-sm text-muted">{piece.composer}</p>
                  ) : null}
                </Link>
                <button
                  type="button"
                  onClick={() => setRemoving(piece)}
                  aria-label={`Excluir ${piece.title}`}
                  title="Excluir"
                  className="mr-2 shrink-0 rounded-lg p-2 text-muted transition-colors hover:text-red-600"
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </ListPageLayout>

      <ConfirmModal
        open={removing !== null}
        title="Excluir obra"
        message={
          <span>
            Excluir <strong>{removing?.title}</strong> e suas anotações? O arquivo original, fora do
            app, não é apagado.
          </span>
        }
        confirmLabel="Excluir"
        onConfirm={() => void confirmRemove()}
        onClose={() => setRemoving(null)}
      />
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
