import { useEffect, useState } from 'react';
import { isPieceFileScore } from '@/domain/repertoire';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { IconChevronLeft, IconChevronRight, IconAlertTriangle, IconSparkles } from '@/ui/components/icons';
import { FieldHelp } from '@/ui/components/FieldHelp';
import {
  PartLinkChecklist,
  type PartLinkSelection,
} from '@/ui/features/repertoire/PartLinkChecklist';

export type { PartLinkSelection } from '@/ui/features/repertoire/PartLinkChecklist';

export type UploadFileEntry = {
  id: string;
  file: File;
  title: string;
  partLinks: PartLinkSelection[];
  contentHash: string;
  duplicateOfTitle?: string | null;
  /** De onde vieram as partes marcadas automaticamente (null = escolha manual). */
  partLinksSource?: 'file_name' | 'ai' | null;
  /** A IA já leu este arquivo (não oferecer de novo). */
  aiChecked?: boolean;
};

/** PDFs que seguem sem parte e que a IA ainda não leu. */
export function entriesAwaitingAi(entries: UploadFileEntry[]): UploadFileEntry[] {
  return entries.filter(
    (entry) => isPieceFileScore(entry.file) && entry.partLinks.length === 0 && !entry.aiChecked,
  );
}

export type UploadAiProgress = { done: number; total: number };

type PieceFileUploadEntriesProps = {
  entries: UploadFileEntry[];
  parts: PartWithDivisions[];
  disabled?: boolean;
  onEntryChange: (id: string, patch: Partial<Pick<UploadFileEntry, 'title' | 'partLinks' | 'partLinksSource' | 'aiChecked'>>) => void;
  onRemoveEntry: (id: string) => void;
  /** Pede à IA a parte dos PDFs que o nome não resolveu (omitido = sem o recurso). */
  onIdentifyWithAi?: () => void;
  aiProgress?: UploadAiProgress | null;
  aiMessage?: string | null;
};

function UploadEntryCard({
  entry,
  parts,
  disabled,
  onEntryChange,
  onRemoveEntry,
  canRemove,
}: {
  entry: UploadFileEntry;
  parts: PartWithDivisions[];
  disabled?: boolean;
  onEntryChange: (id: string, patch: Partial<Pick<UploadFileEntry, 'title' | 'partLinks' | 'partLinksSource' | 'aiChecked'>>) => void;
  onRemoveEntry: (id: string) => void;
  canRemove: boolean;
}) {
  const isPdf = isPieceFileScore(entry.file);
  const supportsPartLinks =
    isPdf || entry.file.type.startsWith('audio/') || /\.(mp3|wav)$/i.test(entry.file.name);

  return (
    <div className="">
      <hr className="border-border my-4" />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-text truncate" title={entry.file.name}>
            {entry.file.name}
          </p>
        </div>
        {canRemove && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemoveEntry(entry.id)}
            className="shrink-0 text-xs text-red-600 hover:underline disabled:opacity-60"
          >
            Remover
          </button>
        )}
      </div>
      {entry.duplicateOfTitle && (
        <div
          role="status"
          className="mt-2 rounded-lg border border-border bg-bg px-3 py-2"
        >
          <p className="text-sm text-muted text-center">
            <IconAlertTriangle className="h-4 w-4 inline-block mr-1" /> Este arquivo já existe nesta obra com o título <br/>
          </p>
          <p className="text-sm text-muted text-center font-bold">{entry.duplicateOfTitle}</p>
        </div>
      )}
      <label className="block space-y-2 mt-4">
        <span className="text-sm font-medium text-text">Título</span>
        <input
          type="text"
          value={entry.title}
          onChange={(event) => onEntryChange(entry.id, { title: event.target.value })}
          disabled={disabled}
          required
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
      </label>

      {supportsPartLinks && (
        <fieldset className="space-y-2 mt-4">
          <legend className="flex items-center gap-1.5 text-sm font-medium text-text">
            Partes
            {entry.partLinksSource && (
              <>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-normal text-primary">
                  {entry.partLinksSource === 'ai' ? 'Sugerida pela IA' : 'Pelo nome do arquivo'}
                </span>
                <FieldHelp label="De onde veio esta parte">
                  {entry.partLinksSource === 'ai'
                    ? 'A IA leu a primeira página do PDF e indicou esta parte. Confira e ajuste se precisar antes de enviar.'
                    : 'O nome do arquivo indicou esta parte (ex.: “Clarinete Sib 2”). Confira e ajuste se precisar antes de enviar.'}
                </FieldHelp>
              </>
            )}
          </legend>
          <PartLinkChecklist
            parts={parts}
            links={entry.partLinks}
            disabled={disabled}
            heightClassName="min-h-48 max-h-80"
            onChange={(partLinks) => onEntryChange(entry.id, { partLinks, partLinksSource: null })}
          />
        </fieldset>
      )}
    </div>
  );
}

export function PieceFileUploadEntries({
  entries,
  parts,
  disabled,
  onEntryChange,
  onRemoveEntry,
  onIdentifyWithAi,
  aiProgress = null,
  aiMessage = null,
}: PieceFileUploadEntriesProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<'next' | 'prev'>('next');
  const [shouldAnimate, setShouldAnimate] = useState(false);

  useEffect(() => {
    if (currentIndex >= entries.length) {
      setCurrentIndex(Math.max(0, entries.length - 1));
    }
  }, [entries.length, currentIndex]);

  if (entries.length === 0) {
    return null;
  }

  const entry = entries[currentIndex];
  const hasMultiple = entries.length > 1;
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex < entries.length - 1;

  function goPrev() {
    if (!canGoPrev) {
      return;
    }
    setShouldAnimate(true);
    setSlideDirection('prev');
    setCurrentIndex((index) => Math.max(0, index - 1));
  }

  function goNext() {
    if (!canGoNext) {
      return;
    }
    setShouldAnimate(true);
    setSlideDirection('next');
    setCurrentIndex((index) => Math.min(entries.length - 1, index + 1));
  }

  const slideClass = shouldAnimate
    ? slideDirection === 'next'
      ? 'upload-entry-slide-in-next'
      : 'upload-entry-slide-in-prev'
    : '';

  const awaitingAi = entriesAwaitingAi(entries).length;
  const showAiBanner = Boolean(onIdentifyWithAi) && (awaitingAi > 0 || aiProgress || aiMessage);

  return (
    <div className="space-y-3">
      {showAiBanner && (
        <div className="space-y-2 rounded-lg bg-primary/10 px-3 py-2.5">
          {(awaitingAi > 0 || aiProgress) && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm text-text">
                {aiProgress
                  ? `Lendo ${Math.min(aiProgress.done + 1, aiProgress.total)} de ${aiProgress.total}…`
                  : awaitingAi === 1
                    ? '1 PDF sem parte reconhecida.'
                    : `${awaitingAi} PDFs sem parte reconhecida.`}
              </p>
              <button
                type="button"
                onClick={onIdentifyWithAi}
                disabled={disabled || aiProgress !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                <IconSparkles className="h-4 w-4" />
                Identificar com IA
              </button>
              <FieldHelp label="Identificar partes com IA">
                <p>
                  A IA lê só a primeira página de cada PDF sem parte e indica o instrumento ou voz
                  do grupo. Você confere antes de enviar.
                </p>
                <p className="mt-1">
                  Usa 1 análise de IA do mês por arquivo. Repetir o mesmo arquivo não gasta de novo.
                </p>
              </FieldHelp>
            </div>
          )}
          {aiMessage && <p className="text-sm text-text">{aiMessage}</p>}
        </div>
      )}
      <div className="overflow-hidden">
        <div key={entry.id} className={slideClass}>
          <UploadEntryCard
            entry={entry}
            parts={parts}
            disabled={disabled}
            onEntryChange={onEntryChange}
            onRemoveEntry={onRemoveEntry}
            canRemove={hasMultiple}
          />
        </div>
      </div>

      {hasMultiple && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={disabled || !canGoPrev}
            onClick={goPrev}
            aria-label="Arquivo anterior"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm hover:bg-bg hover:text-text disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <IconChevronLeft className="h-5 w-5" />
          </button>

          <span className="text-sm tabular-nums text-muted">
            {currentIndex + 1} / {entries.length}
          </span>

          <button
            type="button"
            disabled={disabled || !canGoNext}
            onClick={goNext}
            aria-label="Próximo arquivo"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm hover:bg-bg hover:text-text disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <IconChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
