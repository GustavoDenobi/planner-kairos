import { ExcerptScopeHelp } from '@/ui/features/repertoire/RepertoireHelp';
import {
  EMPTY_MEASURE_RANGE_DRAFT,
  MeasureRangeFields,
  MeasuresMissing,
  useMeasureSections,
  type MeasureRangeDraft,
} from '@/ui/features/repertoire/MeasureRangeFields';
import {
  formatMeasureRange,
  type PdfNavigationShortcut,
  type PieceFileTocEntry,
} from '@/domain/repertoire';

/** Escopo de um trecho da partitura: o mesmo na programação do evento e na tarefa. */
export type ScoreExcerptScope = 'full' | 'toc' | 'pages' | 'measures' | 'shortcut';

/** `startPage` e `endPage` também guardam as páginas dos compassos escolhidos. */
export type ScoreExcerptScopeDraft = MeasureRangeDraft & {
  scope: ScoreExcerptScope;
  pieceFileTocEntryId: string;
  navigationShortcutId: string;
  label: string;
};

/**
 * Campos do trecho: completo, item do sumário, páginas ou compassos (de/até).
 * Usado pelo editor de trechos da programação e pela tarefa de estudo.
 */
export function ScoreExcerptScopeFields({
  organizationId,
  pieceFileId,
  draft,
  shortcuts,
  tocEntries,
  onChange,
}: {
  organizationId: string;
  pieceFileId: string;
  draft: ScoreExcerptScopeDraft;
  shortcuts: PdfNavigationShortcut[];
  tocEntries: PieceFileTocEntry[];
  onChange: (patch: Partial<ScoreExcerptScopeDraft>) => void;
}) {
  const byMeasure = draft.scope === 'measures';
  const measures = useMeasureSections(organizationId, byMeasure ? pieceFileId : null, tocEntries);
  const sections = measures.status === 'ready' ? measures.sections : [];
  const section = sections.find(
    (item) => (item.tocEntryId ?? '') === draft.pieceFileTocEntryId,
  );

  return (
    <div className="space-y-2">
      <label className="block space-y-1 text-sm">
        <span className="flex items-center gap-1.5 text-muted">
          Escopo
          <ExcerptScopeHelp />
        </span>
        <select
          value={draft.scope}
          onChange={(event) =>
            onChange({
              scope: event.target.value as ScoreExcerptScope,
              pieceFileTocEntryId: '',
              navigationShortcutId: '',
              ...EMPTY_MEASURE_RANGE_DRAFT,
            })
          }
          className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
        >
          <option value="full">Completo</option>
          {tocEntries.length > 0 && <option value="toc">Selecionar do sumário</option>}
          <option value="pages">Selecionar páginas</option>
          <option value="measures">Selecionar compassos</option>
        </select>
      </label>

      {draft.scope === 'toc' && (
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Lição</span>
          <select
            value={draft.pieceFileTocEntryId}
            onChange={(event) =>
              onChange({
                pieceFileTocEntryId: event.target.value,
                label: tocEntries.find((entry) => entry.id === event.target.value)?.label ?? draft.label,
              })
            }
            className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">Selecione…</option>
            {tocEntries.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label} (p. {entry.targetPageNumber}
                {entry.endPageNumber != null && entry.endPageNumber !== entry.targetPageNumber
                  ? `–${entry.endPageNumber}`
                  : ''}
                )
              </option>
            ))}
          </select>
        </label>
      )}

      {draft.scope === 'pages' && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1 text-sm">
            <span className="text-muted">De</span>
            <input
              type="number"
              min={1}
              value={draft.startPage}
              onChange={(event) => onChange({ startPage: event.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Até</span>
            <input
              type="number"
              min={1}
              value={draft.endPage}
              onChange={(event) => onChange({ endPage: event.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
            />
          </label>
        </div>
      )}

      {byMeasure && measures.status === 'loading' && (
        <p className="text-xs text-muted">Carregando compassos…</p>
      )}

      {byMeasure && measures.status === 'ready' && sections.length === 0 && <MeasuresMissing />}

      {byMeasure && sections.length > 0 && tocEntries.length > 0 && (
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Lição</span>
          <select
            value={draft.pieceFileTocEntryId}
            onChange={(event) =>
              onChange({
                ...EMPTY_MEASURE_RANGE_DRAFT,
                pieceFileTocEntryId: event.target.value,
                label:
                  tocEntries.find((entry) => entry.id === event.target.value)?.label ?? draft.label,
              })
            }
            className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">Selecione…</option>
            {sections.map((item) => (
              <option key={item.tocEntryId} value={item.tocEntryId ?? ''}>
                {item.label} ({formatMeasureRange({ start: item.first, end: item.last })})
              </option>
            ))}
          </select>
        </label>
      )}

      {byMeasure && section && (
        <MeasureRangeFields section={section} draft={draft} onChange={onChange} />
      )}

      {draft.scope === 'shortcut' && (
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Atalho</span>
          <select
            value={draft.navigationShortcutId}
            onChange={(event) => onChange({ navigationShortcutId: event.target.value })}
            className="w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">Selecione…</option>
            {shortcuts.map((shortcut) => (
              <option key={shortcut.id} value={shortcut.id}>
                {shortcut.label} (p. {shortcut.targetPageNumber})
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
