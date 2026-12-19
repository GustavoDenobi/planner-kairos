import { useEffect, useMemo, useState } from 'react';
import type { ScoreTocEntry } from '@kairos/reader/format';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import { isScoreFile, type PieceFile, type PieceListItem } from '../data/repertoire';
import { WHOLE_SCORE, type SetlistItemInput } from '../data/setlists';
import { inputClass, secondaryButtonClass } from './form-classes';
import { DEFAULT_PIECE_SORT, filterPieces } from './piece-list';
import { SetlistItemModal } from './SetlistItemModal';
import { tocItem } from './setlist-labels';

type ScoreChoice = { file: PieceFile; tocEntries: ScoreTocEntry[] };

type AddSetlistItemModalProps = {
  onClose: () => void;
  onAdd: (fileId: string, input: SetlistItemInput) => Promise<void>;
};

const chipClass =
  'shrink-0 rounded-md bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/20 disabled:opacity-60';

/** Escolhe a obra e, nela, a partitura inteira, uma entrada do sumário ou as páginas. */
export function AddSetlistItemModal({ onClose, onAdd }: AddSetlistItemModalProps) {
  const { navigation, repertoire } = useLibrary();
  const [pieces, setPieces] = useState<PieceListItem[] | null>(null);
  const [search, setSearch] = useState('');
  const [piece, setPiece] = useState<PieceListItem | null>(null);
  const [scores, setScores] = useState<ScoreChoice[] | null>(null);
  const [choosingPages, setChoosingPages] = useState<PieceFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    repertoire.listPieces().then(
      (listed) => !cancelled && setPieces(listed.filter((entry) => entry.scoreFileId)),
      (cause: unknown) => {
        console.error('Falha ao listar o repertório', cause);
        if (!cancelled) {
          setError('Não foi possível carregar o repertório.');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repertoire]);

  const pieceId = piece?.id;
  useEffect(() => {
    if (!pieceId) {
      return;
    }
    let cancelled = false;
    async function loadScores(id: string) {
      const loaded = await repertoire.getPiece(id);
      const choices = await Promise.all(
        (loaded?.files ?? [])
          .filter(isScoreFile)
          .map(async (file) => ({ file, tocEntries: await navigation.toc.list(file.id) })),
      );
      if (!cancelled) {
        setScores(choices);
      }
    }
    loadScores(pieceId).catch((cause: unknown) => {
      console.error('Falha ao abrir a obra', cause);
      if (!cancelled) {
        setError('Não foi possível abrir esta obra.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [navigation, pieceId, repertoire]);

  const visible = useMemo(
    () => filterPieces(pieces ?? [], { search, categoryId: '', sort: DEFAULT_PIECE_SORT }),
    [pieces, search],
  );

  async function add(fileId: string, input: SetlistItemInput) {
    setBusy(true);
    setError(null);
    try {
      await onAdd(fileId, input);
    } catch (cause) {
      console.error('Falha ao adicionar a partitura', cause);
      setError('Não foi possível adicionar a partitura.');
      setBusy(false);
    }
  }

  if (choosingPages) {
    return (
      <SetlistItemModal
        title="Adicionar partitura"
        saveLabel="Adicionar"
        file={choosingPages}
        item={null}
        onClose={() => setChoosingPages(null)}
        onSave={(input) => onAdd(choosingPages.id, input)}
      />
    );
  }

  return (
    <Modal open onClose={onClose} closable={!busy} title="Adicionar partitura">
      <div className="space-y-3">
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {!piece ? (
          <>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar obra"
              placeholder="Título ou compositor"
              className={inputClass}
            />
            {pieces === null ? null : visible.length === 0 ? (
              <p className="text-sm text-muted">
                {pieces.length === 0
                  ? 'Seu repertório ainda não tem partituras. Importe PDFs na aba Repertório.'
                  : 'Nenhuma obra encontrada.'}
              </p>
            ) : (
              <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {visible.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => setPiece(entry)}
                      className="w-full px-3 py-2 text-left text-sm hover:bg-bg"
                    >
                      <span className="block font-medium text-text">{entry.title}</span>
                      {entry.composer ? (
                        <span className="block text-muted">{entry.composer}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sm font-medium break-words text-text">{piece.title}</p>
              <button
                type="button"
                onClick={() => {
                  setPiece(null);
                  setScores(null);
                  setError(null);
                }}
                disabled={busy}
                className={secondaryButtonClass}
              >
                Outra obra
              </button>
            </div>
            <ul className="max-h-[60vh] space-y-3 overflow-y-auto">
              {(scores ?? []).map(({ file, tocEntries }) => (
                <li
                  key={file.id}
                  className="overflow-hidden rounded-lg border border-border bg-surface"
                >
                  <div className="space-y-2 bg-bg px-3 py-2">
                    <p className="text-sm font-medium break-words text-text">{file.title}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void add(file.id, WHOLE_SCORE)}
                        disabled={busy}
                        className={chipClass}
                      >
                        Partitura inteira
                      </button>
                      <button
                        type="button"
                        onClick={() => setChoosingPages(file)}
                        disabled={busy}
                        className={chipClass}
                      >
                        Escolher páginas
                      </button>
                    </div>
                  </div>
                  {tocEntries.length > 0 ? (
                    <ul className="divide-y divide-border border-t border-border">
                      {tocEntries.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => void add(file.id, tocItem(entry))}
                            disabled={busy}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-bg"
                          >
                            <span className="min-w-0 text-text">{entry.label}</span>
                            <span className="shrink-0 text-xs text-muted">
                              p. {entry.targetPageNumber}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
