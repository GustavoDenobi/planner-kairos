import { useEffect, useMemo, useState } from 'react';
import type {
  PieceFileOrganization,
  PieceFileWithLinks,
  PdfNavigationShortcut,
  PieceFileTocEntry,
} from '@/domain/repertoire';
import type { ProgramItemUnitInput } from '@/domain/agenda';
import { Modal } from '@kairos/ui/Modal';
import {
  EMPTY_MEASURE_RANGE_DRAFT,
  MeasureRangeFields,
  MeasuresMissing,
  measureRangeFromDraft,
  useMeasureSections,
} from '@/ui/features/repertoire/MeasureRangeFields';
import {
  ScoreExcerptScopeFields,
  type ScoreExcerptScopeDraft,
} from '@/ui/features/repertoire/ScoreExcerptScopeFields';

export type ProgramUnitsEditorValue = ProgramItemUnitInput[];

type EventProgramUnitsEditorProps = {
  open: boolean;
  organizationId: string;
  pieceTitle: string;
  fileOrganization: PieceFileOrganization;
  scoreFiles: PieceFileWithLinks[];
  shortcutsByFileId: Map<string, PdfNavigationShortcut[]>;
  tocEntriesByFileId: Map<string, PieceFileTocEntry[]>;
  initialUnits: ProgramUnitsEditorValue;
  onClose: () => void;
  onConfirm: (units: ProgramUnitsEditorValue) => void;
};

type UnitDraft = ScoreExcerptScopeDraft & {
  pieceFileId: string;
  selected: boolean;
};

function emptyDraft(pieceFileId: string, selected: boolean): UnitDraft {
  return {
    pieceFileId,
    selected,
    scope: 'full',
    pieceFileTocEntryId: '',
    ...EMPTY_MEASURE_RANGE_DRAFT,
    navigationShortcutId: '',
    label: '',
  };
}

/** Escolheu compassos, mas eles ainda não apontam para um lugar da partitura. */
function isIncomplete(draft: UnitDraft): boolean {
  return draft.selected && draft.scope === 'measures' && draft.startPage === '';
}

function buildDrafts(
  scoreFiles: PieceFileWithLinks[],
  initialUnits: ProgramUnitsEditorValue,
): UnitDraft[] {
  if (initialUnits.length > 0) {
    return initialUnits.map((unit) => ({
      pieceFileId: unit.pieceFileId,
      selected: true,
      scope: unit.startMeasure != null
        ? 'measures'
        : unit.pieceFileTocEntryId
          ? 'toc'
          : unit.navigationShortcutId
            ? 'shortcut'
            : unit.startPage != null || unit.endPage != null
              ? 'pages'
              : 'full',
      pieceFileTocEntryId: unit.pieceFileTocEntryId ?? '',
      startPage: unit.startPage != null ? String(unit.startPage) : '',
      endPage: unit.endPage != null ? String(unit.endPage) : '',
      startMeasure: unit.startMeasure != null ? String(unit.startMeasure) : '',
      endMeasure: unit.endMeasure != null ? String(unit.endMeasure) : '',
      navigationShortcutId: unit.navigationShortcutId ?? '',
      label: unit.label ?? '',
    }));
  }

  return scoreFiles.map((file) => emptyDraft(file.id, scoreFiles.length === 1));
}

function draftsToUnits(drafts: UnitDraft[]): ProgramUnitsEditorValue {
  return drafts
    .filter((draft) => draft.selected)
    .map((draft, index) => {
      const unit: ProgramItemUnitInput = {
        pieceFileId: draft.pieceFileId,
        sortOrder: index,
        label: draft.label.trim() || null,
        pieceFileTocEntryId: null,
        navigationShortcutId: null,
        startPage: null,
        endPage: null,
        startMeasure: null,
        endMeasure: null,
      };

      if (draft.scope === 'measures') {
        const range = measureRangeFromDraft(draft);
        unit.pieceFileTocEntryId = draft.pieceFileTocEntryId || null;
        unit.startMeasure = range?.start ?? null;
        unit.endMeasure = range?.end ?? null;
        unit.startPage = Number(draft.startPage) || null;
        unit.endPage = Number(draft.endPage) || null;
      } else if (draft.scope === 'toc' && draft.pieceFileTocEntryId) {
        unit.pieceFileTocEntryId = draft.pieceFileTocEntryId;
      } else if (draft.scope === 'shortcut' && draft.navigationShortcutId) {
        unit.navigationShortcutId = draft.navigationShortcutId;
      } else if (draft.scope === 'pages') {
        unit.startPage = draft.startPage.trim() ? Number(draft.startPage) : null;
        unit.endPage = draft.endPage.trim() ? Number(draft.endPage) : null;
      }

      return unit;
    });
}

/** Lições de um livro: cada uma inteira, ou só alguns compassos dela. */
function LessonChecklist({
  organizationId,
  file,
  tocEntries,
  drafts,
  onToggle,
  onChange,
}: {
  organizationId: string;
  file: PieceFileWithLinks;
  tocEntries: PieceFileTocEntry[];
  drafts: UnitDraft[];
  onToggle: (entry: PieceFileTocEntry, selected: boolean) => void;
  onChange: (entryId: string, patch: Partial<UnitDraft>) => void;
}) {
  const selected = new Map(
    drafts
      .filter((draft) => draft.selected && draft.pieceFileTocEntryId)
      .map((draft) => [draft.pieceFileTocEntryId, draft]),
  );
  const anySelected = tocEntries.some((entry) => selected.has(entry.id));
  const measures = useMeasureSections(organizationId, anySelected ? file.id : null, tocEntries);
  const sections = measures.status === 'ready' ? measures.sections : [];

  return (
    <li className="rounded-lg border border-border p-3">
      <p className="font-medium text-text">{file.title}</p>
      {measures.status === 'ready' && sections.length === 0 ? <MeasuresMissing /> : null}
      <ul className="mt-3 space-y-2 pl-2">
        {tocEntries.map((entry) => {
          const draft = selected.get(entry.id);
          const section = sections.find((item) => item.tocEntryId === entry.id);
          return (
            <li key={entry.id}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft !== undefined}
                  onChange={(event) => onToggle(entry, event.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  {entry.label}
                  <span className="text-muted">
                    {' '}
                    (p. {entry.targetPageNumber}
                    {entry.endPageNumber != null && entry.endPageNumber !== entry.targetPageNumber
                      ? `–${entry.endPageNumber}`
                      : ''}
                    )
                  </span>
                </span>
              </label>
              {draft && section ? (
                <div className="mt-1 pl-6">
                  <MeasureRangeFields
                    section={section}
                    draft={draft}
                    optional
                    onChange={(next) =>
                      onChange(entry.id, {
                        ...next,
                        scope:
                          next.startMeasure.trim() || next.endMeasure.trim() ? 'measures' : 'toc',
                      })
                    }
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function EventProgramUnitsEditor({
  open,
  organizationId,
  pieceTitle,
  fileOrganization,
  scoreFiles,
  shortcutsByFileId,
  tocEntriesByFileId,
  initialUnits,
  onClose,
  onConfirm,
}: EventProgramUnitsEditorProps) {
  const [drafts, setDrafts] = useState<UnitDraft[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setDrafts(buildDrafts(scoreFiles, initialUnits));
  }, [open, scoreFiles, initialUnits]);

  const generalScoreFile = useMemo(
    () => scoreFiles.find((file) => file.partLinks.length === 0) ?? scoreFiles[0] ?? null,
    [scoreFiles],
  );

  function updateDraft(pieceFileId: string, patch: Partial<UnitDraft>, tocEntryId?: string) {
    setDrafts((current) =>
      current.map((draft) => {
        if (tocEntryId) {
          if (draft.pieceFileTocEntryId === tocEntryId) {
            return { ...draft, ...patch };
          }
          return draft;
        }
        if (draft.pieceFileId === pieceFileId && !draft.pieceFileTocEntryId) {
          return { ...draft, ...patch };
        }
        return draft;
      }),
    );
  }

  function toggleTocEntry(fileId: string, entry: PieceFileTocEntry, selected: boolean) {
    setDrafts((current) => {
      const withoutEntry = current.filter((draft) => draft.pieceFileTocEntryId !== entry.id);
      if (!selected) {
        return withoutEntry;
      }
      return [
        ...withoutEntry,
        {
          ...emptyDraft(fileId, true),
          scope: 'toc' as const,
          pieceFileTocEntryId: entry.id,
          label: entry.label,
        },
      ];
    });
  }

  function handleConfirm() {
    onConfirm(draftsToUnits(drafts));
    onClose();
  }

  const title =
    fileOrganization === 'sequential'
      ? `Lições — ${pieceTitle}`
      : fileOrganization === 'distributed'
        ? `Trecho da partitura — ${pieceTitle}`
        : `Trecho — ${pieceTitle}`;

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        {fileOrganization === 'sequential' ? (
          <ul className="max-h-80 space-y-3 overflow-y-auto">
            {scoreFiles.map((file) => {
              const tocEntries = tocEntriesByFileId.get(file.id) ?? [];
              const shortcuts = shortcutsByFileId.get(file.id) ?? [];

              if (tocEntries.length > 0) {
                return (
                  <LessonChecklist
                    key={file.id}
                    organizationId={organizationId}
                    file={file}
                    tocEntries={tocEntries}
                    drafts={drafts}
                    onToggle={(entry, selected) => toggleTocEntry(file.id, entry, selected)}
                    onChange={(entryId, patch) => updateDraft(file.id, patch, entryId)}
                  />
                );
              }

              const draft =
                drafts.find((item) => item.pieceFileId === file.id && !item.pieceFileTocEntryId) ??
                emptyDraft(file.id, false);

              return (
                <li key={file.id} className="rounded-lg border border-border p-3">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={draft.selected}
                      onChange={(event) =>
                        updateDraft(file.id, { selected: event.target.checked })
                      }
                      className="mt-1"
                    />
                    <span className="min-w-0 flex-1 font-medium text-text">{file.title}</span>
                  </label>

                  {draft.selected && (
                    <div className="mt-3 pl-6">
                      <ScoreExcerptScopeFields
                        organizationId={organizationId}
                        pieceFileId={file.id}
                        draft={draft}
                        shortcuts={shortcuts}
                        tocEntries={tocEntries}
                        onChange={(patch) => updateDraft(file.id, patch)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          generalScoreFile && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <p className="text-sm text-muted">
                Partitura: <span className="font-medium text-text">{generalScoreFile.title}</span>
              </p>
              {(() => {
                const draft = drafts[0] ?? emptyDraft(generalScoreFile.id, false);
                const shortcuts = shortcutsByFileId.get(generalScoreFile.id) ?? [];
                const tocEntries = tocEntriesByFileId.get(generalScoreFile.id) ?? [];

                return (
                  <>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={draft.selected}
                        onChange={(event) =>
                          setDrafts([
                            {
                              ...draft,
                              pieceFileId: generalScoreFile.id,
                              selected: event.target.checked,
                            },
                          ])
                        }
                      />
                      Limitar a um trecho específico
                    </label>

                    {draft.selected && (
                      <ScoreExcerptScopeFields
                        organizationId={organizationId}
                        pieceFileId={generalScoreFile.id}
                        draft={draft}
                        shortcuts={shortcuts}
                        tocEntries={tocEntries}
                        onChange={(patch) => setDrafts([{ ...draft, ...patch }])}
                      />
                    )}
                  </>
                );
              })()}
            </div>
          )
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={drafts.some(isIncomplete)}
            className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-fg disabled:opacity-50"
          >
            Confirmar
          </button>
        </div>
      </div>
    </Modal>
  );
}
