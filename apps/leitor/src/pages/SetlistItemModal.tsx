import { useEffect, useState, type FormEvent } from 'react';
import type { ScoreTocEntry } from '@kairos/reader/format';
import { openPdfDocument } from '@kairos/reader/render';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { IntegerInput } from '@kairos/ui/IntegerInput';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import { WHOLE_SCORE, type SetlistItem, type SetlistItemInput } from '../data/setlists';
import { inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from './form-classes';
import { tocItem } from './setlist-labels';

const WHOLE = 'inteira';
const PAGES = 'paginas';

type SetlistItemModalProps = {
  title: string;
  saveLabel: string;
  file: { id: string; title: string };
  /** Sem item: começa já na escolha das páginas. */
  item: SetlistItem | null;
  onClose: () => void;
  onSave: (input: SetlistItemInput) => Promise<void>;
};

/** Trecho e observação de uma partitura do setlist. */
export function SetlistItemModal({
  title,
  saveLabel,
  file,
  item,
  onClose,
  onSave,
}: SetlistItemModalProps) {
  const { navigation, repertoire } = useLibrary();
  const fileId = file.id;
  const [tocEntries, setTocEntries] = useState<ScoreTocEntry[] | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [segment, setSegment] = useState(
    item ? (item.tocEntryId ?? (item.startPage === null ? WHOLE : PAGES)) : PAGES,
  );
  const ownPages = item && !item.tocEntryId ? item : null;
  const [label, setLabel] = useState(ownPages?.segment ?? '');
  const [startPage, setStartPage] = useState(ownPages?.startPage ?? 1);
  // Enquanto não for escolhida, vai até o fim da partitura.
  const [chosenEnd, setChosenEnd] = useState(ownPages?.endPage ?? null);
  const endPage = Math.max(startPage, chosenEnd ?? pageCount ?? startPage);
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    navigation.toc.list(fileId).then(
      (entries) => !cancelled && setTocEntries(entries),
      (error: unknown) => {
        console.error('Falha ao ler o sumário', error);
        if (!cancelled) {
          setTocEntries([]);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [fileId, navigation]);

  // Só para limitar as páginas; sem isso ainda dá para escolher.
  useEffect(() => {
    let cancelled = false;
    async function countPages() {
      const score = await repertoire.getScore(fileId);
      if (!score || cancelled) {
        return;
      }
      const data = await (await repertoire.readFile(score)).arrayBuffer();
      const task = openPdfDocument({ data });
      try {
        const { numPages } = await task.promise;
        if (!cancelled) {
          setPageCount(numPages);
        }
      } finally {
        void task.destroy();
      }
    }
    countPages().catch((error: unknown) => console.error('Falha ao contar as páginas', error));
    return () => {
      cancelled = true;
    };
  }, [fileId, repertoire]);

  function selected(): SetlistItemInput {
    if (segment === WHOLE) {
      return WHOLE_SCORE;
    }
    if (segment === PAGES) {
      return {
        ...WHOLE_SCORE,
        label: label.trim() || null,
        startPage,
        endPage: chosenEnd === null && pageCount === null ? null : endPage,
      };
    }
    const entry = tocEntries?.find(({ id }) => id === segment);
    return entry ? tocItem(entry) : WHOLE_SCORE;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await onSave({ ...selected(), notes });
    } catch (error) {
      console.error('Falha ao salvar a partitura do setlist', error);
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} closable={!busy} title={title}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <p className="text-sm font-medium break-words text-text">{file.title}</p>
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <label htmlFor="setlist-item-segment" className={labelClass}>
              Trecho
            </label>
            <FieldHelp label="Trecho">
              O leitor abre a partitura no começo do trecho, e as outras páginas continuam à mão.
              Para trocar de partitura, use a barra superior. Os trechos do sumário acompanham as
              mudanças feitas nele.
            </FieldHelp>
          </div>
          <select
            id="setlist-item-segment"
            value={segment}
            onChange={(event) => setSegment(event.target.value)}
            disabled={busy || tocEntries === null}
            className={inputClass}
          >
            <option value={WHOLE}>Partitura inteira</option>
            <option value={PAGES}>Escolher páginas</option>
            {tocEntries && tocEntries.length > 0 ? (
              <optgroup label="Sumário">
                {tocEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label} (p. {entry.targetPageNumber})
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </div>
        {segment === PAGES ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block min-w-0 space-y-1">
                <span className={labelClass}>Da página</span>
                <IntegerInput
                  value={startPage}
                  min={1}
                  max={pageCount ?? undefined}
                  onChange={setStartPage}
                  disabled={busy}
                  required
                  className={inputClass}
                />
              </label>
              <label className="block min-w-0 space-y-1">
                <span className={labelClass}>Até a página</span>
                <IntegerInput
                  value={endPage}
                  min={startPage}
                  max={pageCount ?? undefined}
                  onChange={setChosenEnd}
                  disabled={busy}
                  required
                  className={inputClass}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className={labelClass}>Nome do trecho</span>
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                disabled={busy}
                placeholder="Opcional"
                className={inputClass}
              />
            </label>
          </>
        ) : null}
        <label className="block space-y-1">
          <span className={labelClass}>Observação</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={busy}
            rows={2}
            placeholder="Opcional"
            className={inputClass}
          />
        </label>
        {failed ? (
          <p className="text-sm text-red-600">Não foi possível salvar a partitura do setlist.</p>
        ) : null}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} disabled={busy} className={secondaryButtonClass}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || tocEntries === null}
            className={primaryButtonClass}
          >
            {busy ? 'Salvando…' : saveLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
