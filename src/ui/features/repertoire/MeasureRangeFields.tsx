import { useEffect, useMemo, useState } from 'react';
import {
  EMPTY_MEASURE_LAYOUT,
  measureRangePages,
  measureSections,
  type MeasureLayout,
  type MeasureSection,
} from '@kairos/reader/measures/layout';
import type { PieceFileTocEntry } from '@/domain/repertoire';
import { useOffline } from '@/ui/app/AppServicesContext';

export type MeasureSectionsState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; sections: MeasureSection[] };

/** Onde a partitura tem compassos para escolher; vazio se ela ainda não foi processada. */
export function useMeasureSections(
  organizationId: string,
  pieceFileId: string | null,
  tocEntries: readonly PieceFileTocEntry[],
): MeasureSectionsState {
  const offline = useOffline();
  const [loaded, setLoaded] = useState<{ fileId: string; layout: MeasureLayout } | null>(null);

  useEffect(() => {
    if (!pieceFileId) {
      return;
    }
    let cancelled = false;
    void offline
      .getMeasureLayoutForReading(organizationId, pieceFileId)
      .catch(() => EMPTY_MEASURE_LAYOUT)
      .then((layout) => {
        if (!cancelled) {
          setLoaded({ fileId: pieceFileId, layout });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [offline, organizationId, pieceFileId]);

  const layout = loaded?.fileId === pieceFileId ? loaded.layout : null;
  const sections = useMemo(
    () => (layout ? measureSections(layout, tocEntries) : null),
    [layout, tocEntries],
  );
  if (!pieceFileId) {
    return { status: 'idle' };
  }
  return sections ? { status: 'ready', sections } : { status: 'loading' };
}

/** Compassos digitados e as páginas onde eles ficam (vazias enquanto não valem). */
export type MeasureRangeDraft = {
  startMeasure: string;
  endMeasure: string;
  startPage: string;
  endPage: string;
};

export const EMPTY_MEASURE_RANGE_DRAFT: MeasureRangeDraft = {
  startMeasure: '',
  endMeasure: '',
  startPage: '',
  endPage: '',
};

function parseMeasure(text: string): number | null {
  return /^\d+$/.test(text.trim()) ? Number(text) : null;
}

/** Os números para gravar; null sem um compasso inicial. */
export function measureRangeFromDraft(
  draft: Pick<MeasureRangeDraft, 'startMeasure' | 'endMeasure'>,
): { start: number; end: number | null } | null {
  const start = parseMeasure(draft.startMeasure);
  return start === null ? null : { start, end: parseMeasure(draft.endMeasure) };
}

export function measureRangeDraft(
  section: MeasureSection,
  startMeasure: string,
  endMeasure: string,
): MeasureRangeDraft {
  const start = parseMeasure(startMeasure);
  const end = parseMeasure(endMeasure);
  const pages =
    start === null || (end === null && endMeasure.trim() !== '')
      ? null
      : measureRangePages(section, start, end);
  return {
    startMeasure,
    endMeasure,
    startPage: pages ? String(pages.startPage) : '',
    endPage: pages ? String(pages.endPage) : '',
  };
}

const inputClass = 'w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm';

/** De / até, em compassos de um pedaço da partitura (uma lição ou o arquivo todo). */
export function MeasureRangeFields({
  section,
  draft,
  onChange,
  optional = false,
}: {
  section: MeasureSection;
  draft: MeasureRangeDraft;
  onChange: (next: MeasureRangeDraft) => void;
  /** Vazio quer dizer o pedaço inteiro. */
  optional?: boolean;
}) {
  const empty = draft.startMeasure.trim() === '' && draft.endMeasure.trim() === '';
  const invalid = !empty && draft.startPage === '';
  const field = (label: string, key: 'startMeasure' | 'endMeasure', placeholder: number) => (
    <label className="block space-y-1 text-sm">
      <span className="text-muted">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={section.first}
        max={section.last}
        value={draft[key]}
        placeholder={String(placeholder)}
        aria-invalid={invalid}
        onChange={(event) => {
          const next = { ...draft, [key]: event.target.value };
          onChange(measureRangeDraft(section, next.startMeasure, next.endMeasure));
        }}
        className={inputClass}
      />
    </label>
  );
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-2">
        {field('Do compasso', 'startMeasure', section.first)}
        {field('Até o compasso', 'endMeasure', section.last)}
      </div>
      {invalid || (empty && !optional) ? (
        <p className={`text-xs ${invalid ? 'text-red-600' : 'text-muted'}`}>
          {section.first === section.last
            ? `Só tem o compasso ${section.first}.`
            : `Vai do compasso ${section.first} ao ${section.last}.`}
        </p>
      ) : null}
    </div>
  );
}

/** Partitura sem compassos: diz como tê-los. */
export function MeasuresMissing() {
  return (
    <p className="text-xs text-muted">
      Esta partitura ainda não tem compassos. Um administrador, maestro ou chefe de naipe pode
      processá-la no leitor, em Linha a linha.
    </p>
  );
}
