import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PreviousEventProgram } from '@/application/agenda';
import type { EventDetail, ProgramItemDetail, ProgramItemStatus, ProgramItemUnitInput } from '@/domain/agenda';
import { formatProgramUnitsSummary } from '@/domain/agenda';
import type { Result } from '@/domain/shared';
import type { PieceFileOrganization, PieceFileWithLinks, PieceListItem, PdfNavigationShortcut, PieceFileTocEntry } from '@/domain/repertoire';
import { useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { ExecutionHelp } from '@/ui/features/repertoire/ReportHelp';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { SortableList } from '@kairos/ui/SortableList';
import { IconCheck, IconGripVertical, IconPlus, IconTrash, IconPlay } from '@kairos/ui/icons';
import { EventPreparePlaylistModal } from '@/ui/features/agenda/EventPreparePlaylistModal';
import { repertoirePiecePath } from '@/ui/features/agenda/agenda-routes';
import {
  agendaErrorMessage,
  programItemStatusLabel,
} from '@/ui/features/agenda/agenda-labels';
import { ExcerptAccessNotice } from '@/ui/features/repertoire/ExcerptAccessNotice';
import { useExcerptAccessCheck } from '@/ui/features/repertoire/useExcerptAccessCheck';
import { EventProgramUnitsEditor } from '@/ui/features/agenda/EventProgramUnitsEditor';
import { EventProgramPiecePicker } from '@/ui/features/agenda/EventProgramPiecePicker';
import { EventPreviousProgramSection } from '@/ui/features/agenda/EventPreviousProgramSection';

const PROGRAM_ITEM_STATUSES: ProgramItemStatus[] = ['planned', 'performed', 'skipped'];
const NO_UNITS: ProgramItemUnitInput[] = [];

type ProgramRow = {
  id: string;
  pieceId: string;
  pieceTitle: string;
  pieceDeleted: boolean;
  fileOrganization: PieceFileOrganization;
  pieceCategory: {
    name: string;
    slug: string;
    color: string | null;
  } | null;
  notes: string;
  status: ProgramItemStatus;
  units: ProgramItemUnitInput[];
};

type EventProgramSectionProps = {
  orgSlug: string;
  organizationId: string;
  eventId: string;
  program: ProgramItemDetail[];
  canEditProgram: boolean;
  eventGroups?: Array<{ id: string }>;
  eventMusicians?: Array<{ id: string; fullName: string }>;
  /** Aula: o público são alunos. */
  isClass?: boolean;
  hideHeading?: boolean;
  recurrenceId?: string | null;
  occurrenceIndex?: number | null;
  onProgramSaved: (program: ProgramItemDetail[]) => void;
  /** Há algo digitado ou aberto que uma troca da programação desfaria. */
  onEditingChange?: (editing: boolean) => void;
  /** Itens que acabaram de mudar no servidor. */
  highlightedItemIds?: ReadonlySet<string>;
  setEventProgram: (
    organizationId: string,
    eventId: string,
    items: {
      pieceId: string;
      notes?: string | null;
      status?: ProgramItemStatus;
      units?: ProgramItemUnitInput[];
    }[],
  ) => Promise<Result<EventDetail>>;
  getPreviousEventProgram?: (
    organizationId: string,
    eventId: string,
  ) => Promise<Result<PreviousEventProgram | null>>;
  getMusicianPreviousEventProgram?: (
    organizationId: string,
    eventId: string,
    musicianId: string,
  ) => Promise<Result<PreviousEventProgram | null>>;
};

function toUnitInputs(units: ProgramItemDetail['units']): ProgramItemUnitInput[] {
  return units.map((unit) => ({
    pieceFileId: unit.pieceFileId,
    sortOrder: unit.sortOrder,
    startPage: unit.startPage,
    endPage: unit.endPage,
    startMeasure: unit.startMeasure,
    endMeasure: unit.endMeasure,
    navigationShortcutId: unit.navigationShortcutId,
    pieceFileTocEntryId: unit.pieceFileTocEntryId,
    label: unit.label,
  }));
}

function toRows(program: ProgramItemDetail[]): ProgramRow[] {
  return program.map((item) => ({
    id: item.id,
    pieceId: item.pieceId,
    pieceTitle: item.pieceTitle,
    pieceDeleted: item.pieceDeleted,
    fileOrganization: item.fileOrganization,
    pieceCategory: item.pieceCategory,
    notes: item.notes ?? '',
    status: item.status,
    units: toUnitInputs(item.units),
  }));
}

function statusBadgeClassName(status: ProgramItemStatus): string {
  switch (status) {
    case 'performed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    case 'skipped':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    default:
      return 'bg-bg text-muted';
  }
}

function ProgramItemStatusBadge({ status }: { status: ProgramItemStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClassName(status)}`}
    >
      {status === 'performed' && <IconCheck className="h-3 w-3" aria-hidden="true" />}
      {programItemStatusLabel(status)}
    </span>
  );
}

function ProgramItemStatusControl({
  status,
  disabled,
  onChange,
}: {
  status: ProgramItemStatus;
  disabled: boolean;
  onChange: (status: ProgramItemStatus) => void;
}) {
  return (
    <div
      className="inline-flex rounded-lg border border-border bg-bg p-0.5"
      role="group"
      aria-label="Status de execução"
    >
      {PROGRAM_ITEM_STATUSES.map((option) => {
        const selected = status === option;
        return (
          <button
            key={option}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChange(option)}
            className={`rounded-md px-2 py-0.5 text-xs font-medium transition-colors ${
              selected
                ? 'bg-primary text-white'
                : 'text-muted hover:text-text disabled:hover:text-muted'
            }`}
          >
            {programItemStatusLabel(option)}
          </button>
        );
      })}
    </div>
  );
}

export function EventProgramSection({
  orgSlug,
  organizationId,
  eventId,
  program,
  canEditProgram,
  eventGroups = [],
  eventMusicians = [],
  isClass = false,
  hideHeading = false,
  recurrenceId = null,
  occurrenceIndex = null,
  onProgramSaved,
  onEditingChange,
  highlightedItemIds,
  setEventProgram,
  getPreviousEventProgram,
  getMusicianPreviousEventProgram,
}: EventProgramSectionProps) {
  const repertoire = useRepertoire();
  const { userId } = useAuth();
  const [rows, setRows] = useState<ProgramRow[]>(() => toRows(program));
  const accessItems = useMemo(
    () =>
      rows
        .filter((row) => !row.pieceDeleted)
        .map((row) => ({
          key: row.id,
          pieceId: row.pieceId,
          excerpts: row.units.map((unit) => ({
            pieceFileId: unit.pieceFileId,
            tocEntryId: unit.pieceFileTocEntryId ?? null,
            startPage: unit.startPage ?? null,
            endPage: unit.endPage ?? null,
          })),
        })),
    [rows],
  );
  const eventGroupIds = useMemo(() => eventGroups.map((group) => group.id), [eventGroups]);
  const eventMusicianOptions = useMemo(
    () => eventMusicians.map((musician) => ({ id: musician.id, name: musician.fullName })),
    [eventMusicians],
  );
  const programAccess = useExcerptAccessCheck({
    organizationId,
    groupIds: eventGroupIds,
    musicians: eventMusicianOptions,
    items: accessItems,
    enabled: canEditProgram,
    skipOrgAdmins: true,
  });
  const { organizations } = useOrg();
  const accessRole = organizations.find((org) => org.id === organizationId)?.accessRole;
  const isOrgAdmin = accessRole === 'admin' || accessRole === 'owner';
  const [pickerOpen, setPickerOpen] = useState(false);
  const [preparePlaylistOpen, setPreparePlaylistOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<PieceListItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [unitsEditorOpen, setUnitsEditorOpen] = useState(false);
  const [unitsEditorRowId, setUnitsEditorRowId] = useState<string | null>(null);
  const [pendingPiece, setPendingPiece] = useState<PieceListItem | null>(null);
  const [editorScoreFiles, setEditorScoreFiles] = useState<PieceFileWithLinks[]>([]);
  const [editorShortcuts, setEditorShortcuts] = useState<Map<string, PdfNavigationShortcut[]>>(
    new Map(),
  );
  const [editorTocEntries, setEditorTocEntries] = useState<Map<string, PieceFileTocEntry[]>>(
    new Map(),
  );
  const [isLoadingUnitsEditor, setIsLoadingUnitsEditor] = useState(false);

  useEffect(() => {
    setRows(toRows(program));
    setDirty(false);
  }, [program]);

  const isEditing =
    dirty ||
    isSaving ||
    pickerOpen ||
    unitsEditorOpen ||
    isLoadingUnitsEditor ||
    pendingPiece !== null;
  useEffect(() => {
    onEditingChange?.(isEditing);
    return () => onEditingChange?.(false);
  }, [isEditing, onEditingChange]);

  const highlightClass = (id: string) =>
    highlightedItemIds?.has(id) ? 'update-highlight' : '';

  const searchPieces = useCallback(
    async (query: string) => {
      setIsSearching(true);
      const result = await repertoire.searchPieces(organizationId, { query: query || undefined });
      setSearchResults(result.ok ? result.value : []);
      setSearchFailed(!result.ok);
      setIsSearching(false);
    },
    [organizationId, repertoire],
  );

  async function saveProgram(nextRows: ProgramRow[]) {
    setIsSaving(true);
    setError(null);
    const result = await setEventProgram(
      organizationId,
      eventId,
      nextRows.map((row) => ({
        pieceId: row.pieceId,
        notes: row.notes.trim() || null,
        status: row.status,
        units: row.units,
      })),
    );
    setIsSaving(false);

    if (!result.ok) {
      setError(agendaErrorMessage(result.error));
      return false;
    }

    onProgramSaved(result.value.program);
    setDirty(false);
    return true;
  }

  async function handleReorder(nextRows: ProgramRow[]) {
    setRows(nextRows);
    setDirty(true);
    await saveProgram(nextRows);
  }

  async function handleRemove(rowId: string) {
    const nextRows = rows.filter((row) => row.id !== rowId);
    setRows(nextRows);
    await saveProgram(nextRows);
  }

  async function loadPieceEditorData(pieceId: string) {
    setIsLoadingUnitsEditor(true);
    const result = await repertoire.getPiece(organizationId, pieceId);
    setIsLoadingUnitsEditor(false);

    if (!result.ok) {
      setError('Não foi possível carregar os arquivos desta obra.');
      return null;
    }

    const scoreFiles = result.value.files
      .filter((file) => file.kind === 'score')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, 'pt-BR'));

    const shortcutsByFile = new Map<string, PdfNavigationShortcut[]>();
    const tocByFile = new Map<string, PieceFileTocEntry[]>();
    await Promise.all(
      scoreFiles.map(async (file) => {
        const [shortcutsResult, tocResult] = await Promise.all([
          repertoire.listPieceFileNavigationShortcuts(organizationId, file.id),
          repertoire.listPieceFileTocEntries(organizationId, file.id),
        ]);
        if (shortcutsResult.ok) {
          shortcutsByFile.set(file.id, shortcutsResult.value);
        }
        if (tocResult.ok) {
          tocByFile.set(file.id, tocResult.value);
        }
      }),
    );

    setEditorScoreFiles(scoreFiles);
    setEditorShortcuts(shortcutsByFile);
    setEditorTocEntries(tocByFile);
    return result.value;
  }

  async function openUnitsEditorForRow(row: ProgramRow) {
    const piece = await loadPieceEditorData(row.pieceId);
    if (!piece) {
      return;
    }
    setUnitsEditorRowId(row.id);
    setPendingPiece(null);
    setUnitsEditorOpen(true);
  }

  async function handleAdd(pieceId: string) {
    const piece = searchResults.find((item) => item.id === pieceId);
    if (!piece) {
      return;
    }

    setPickerOpen(false);
    setPendingPiece(piece);
    const detail = await loadPieceEditorData(piece.id);
    if (!detail) {
      return;
    }

    setUnitsEditorRowId(null);
    setUnitsEditorOpen(true);
  }

  function handleUnitsEditorConfirm(units: ProgramItemUnitInput[]) {
    if (pendingPiece) {
      const nextRows: ProgramRow[] = [
        ...rows,
        {
          id: `draft-${pendingPiece.id}-${Date.now()}`,
          pieceId: pendingPiece.id,
          pieceTitle: pendingPiece.title,
          pieceDeleted: false,
          fileOrganization: pendingPiece.fileOrganization,
          pieceCategory: {
            name: pendingPiece.category.name,
            slug: pendingPiece.category.slug,
            color: pendingPiece.category.color,
          },
          notes: '',
          status: 'planned',
          units,
        },
      ];
      setPendingPiece(null);
      setRows(nextRows);
      void saveProgram(nextRows);
      return;
    }

    if (!unitsEditorRowId) {
      return;
    }

    const nextRows = rows.map((row) =>
      row.id === unitsEditorRowId ? { ...row, units } : row,
    );
    setUnitsEditorRowId(null);
    setRows(nextRows);
    void saveProgram(nextRows);
  }

  async function handleNotesChange(rowId: string, notes: string) {
    const nextRows = rows.map((row) => (row.id === rowId ? { ...row, notes } : row));
    setRows(nextRows);
    setDirty(true);
  }

  async function handleNotesBlur() {
    if (!dirty) {
      return;
    }
    await saveProgram(rows);
  }

  async function handleStatusChange(rowId: string, status: ProgramItemStatus) {
    const nextRows = rows.map((row) => (row.id === rowId ? { ...row, status } : row));
    setRows(nextRows);
    await saveProgram(nextRows);
  }

  async function handleIncludePreviousProgram(items: ProgramItemDetail[]) {
    const nextRows: ProgramRow[] = items.map((item, index) => ({
      id: `draft-${item.pieceId}-${Date.now()}-${index}`,
      pieceId: item.pieceId,
      pieceTitle: item.pieceTitle,
      pieceDeleted: false,
      fileOrganization: item.fileOrganization,
      pieceCategory: item.pieceCategory,
      notes: item.notes ?? '',
      status: 'planned',
      units: toUnitInputs(item.units),
    }));
    setRows(nextRows);
    return saveProgram(nextRows);
  }

  const showPreviousSection =
    Boolean(recurrenceId) &&
    occurrenceIndex != null &&
    occurrenceIndex > 0 &&
    getPreviousEventProgram;

  const [lastWithMusicianId, setLastWithMusicianId] = useState<string | null>(null);
  const selectedMusicianId =
    eventMusicians.find((musician) => musician.id === lastWithMusicianId)?.id ??
    eventMusicians[0]?.id ??
    null;
  const selectedMusicianName =
    eventMusicians.find((musician) => musician.id === selectedMusicianId)?.fullName ?? '';

  return (
    <section className="space-y-3">
      {(canEditProgram || !hideHeading) && (
        <div
          className={`flex items-center gap-3 ${hideHeading ? 'justify-end' : 'justify-between'}`}
        >
          {!hideHeading && <h2 className="text-base font-semibold text-text">Programação</h2>}
          <div className="flex items-center gap-2">
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => setPreparePlaylistOpen(true)}
                disabled={!userId}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
              >
                <IconPlay className="h-4 w-4" />
                Preparar setlist
              </button>
            )}
            {canEditProgram && (
              <button
                type="button"
                onClick={() => {
                  setPickerOpen(true);
                  void searchPieces('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white"
              >
                <IconPlus className="h-4 w-4" />
                Obra
              </button>
            )}
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {isSaving && <p className="text-sm text-muted">Salvando programação…</p>}

      {rows.length === 0 ? (
        <p className="text-sm text-muted text-center">Nenhuma obra na programação.</p>
      ) : canEditProgram ? (
        <SortableList
          items={rows}
          onReorder={handleReorder}
          disabled={isSaving}
          ariaLabel="Ordem da programação"
          className="space-y-2"
          renderItem={(row, handle) => (
            <div
              className={`flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2 ${highlightClass(row.id)}`}
            >
              <button
                type="button"
                className="mt-1 shrink-0 text-muted"
                ref={handle.setActivatorNodeRef}
                {...handle.attributes}
                {...handle.listeners}
                aria-label="Reordenar"
              >
                <IconGripVertical className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Link
                      to={repertoirePiecePath(orgSlug, row.pieceId)}
                      className={`font-medium ${row.pieceDeleted ? 'text-muted line-through' : 'text-text'}`}
                    >
                      {row.pieceTitle}
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(row.id)}
                    className="shrink-0 text-muted hover:text-red-600"
                    aria-label="Remover obra"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
                {row.pieceDeleted && (
                  <p className="mt-0.5 text-xs text-muted">Obra removida do catálogo</p>
                )}
                {(() => {
                  const item = program.find((entry) => entry.id === row.id);
                  const summary = item ? formatProgramUnitsSummary(item.units) : null;
                  const canPickUnits =
                    row.fileOrganization === 'sequential' ||
                    row.fileOrganization === 'single' ||
                    row.fileOrganization === 'distributed';
                  if (!summary && !canPickUnits) {
                    return null;
                  }
                  return (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {summary && <p className="min-w-0 text-sm text-muted">{summary}</p>}
                      {canPickUnits && (
                        <button
                          type="button"
                          onClick={() => void openUnitsEditorForRow(row)}
                          disabled={isLoadingUnitsEditor || isSaving}
                          className="shrink-0 rounded-lg border border-border bg-bg px-2 py-0.5 text-xs font-medium text-text hover:bg-border/60"
                        >
                          {summary ? 'Alterar trecho' : 'Selecionar trecho'}
                        </button>
                      )}
                    </div>
                  );
                })()}
                <div className="mt-2">
                  <div className="mb-1 flex items-center gap-1.5">
                    <label
                      htmlFor={`program-notes-${row.id}`}
                      className="text-xs font-medium text-muted"
                    >
                      Observações
                    </label>
                    <FieldHelp label="Observações">
                      Aparecem na programação do evento e nos setlists gerados a partir
                      dela. Opcional.
                    </FieldHelp>
                  </div>
                  <input
                    id={`program-notes-${row.id}`}
                    type="text"
                    value={row.notes}
                    onChange={(event) => void handleNotesChange(row.id, event.target.value)}
                    onBlur={() => void handleNotesBlur()}
                    placeholder="Ex.: escala, com áudio, só leitura"
                    className="w-full rounded-lg border border-border bg-bg px-2 py-1 text-sm text-text"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ProgramItemStatusControl
                    status={row.status}
                    disabled={isSaving}
                    onChange={(status) => void handleStatusChange(row.id, status)}
                  />
                  <ExecutionHelp label="Status de execução" />
                </div>
                <div className="mt-2">
                  <ExcerptAccessNotice
                    organizationId={organizationId}
                    result={programAccess.byKey[row.id]}
                    isAdmin={isOrgAdmin}
                    audienceGroupIds={eventGroupIds}
                    audienceMusicianIds={eventMusicians.map((musician) => musician.id)}
                    people={isClass ? 'alunos' : 'músicos'}
                    consequence="abrir o trecho no evento"
                    onChanged={programAccess.recheck}
                    disabled={isSaving}
                  />
                </div>
              </div>
            </div>
          )}
        />
      ) : (
        <ol className="space-y-2">
          {rows.map((row) => {
            const item = program.find((entry) => entry.id === row.id);
            const unitsSummary = item ? formatProgramUnitsSummary(item.units) : null;
            const cardContent = (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`font-medium ${row.pieceDeleted ? 'text-muted line-through' : 'text-text'}`}
                    >
                      {row.pieceTitle}
                    </p>
                    <ProgramItemStatusBadge status={row.status} />
                  </div>
                  {row.pieceDeleted && (
                    <p className="mt-0.5 text-xs text-muted">Obra removida do catálogo</p>
                  )}
                  {unitsSummary && <p className="mt-1 text-xs text-muted">{unitsSummary}</p>}
                  {row.notes && <p className="mt-1 text-sm text-muted">{row.notes}</p>}
                </div>
                {row.pieceCategory && (
                  <CategoryBadge
                    label={row.pieceCategory.name}
                    color={row.pieceCategory.color}
                    slug={row.pieceCategory.slug}
                    className="shrink-0"
                  />
                )}
              </div>
            );

            return (
              <li
                key={row.id}
                className={`${row.status === 'skipped' ? 'opacity-60' : ''} ${highlightClass(row.id)}`.trim()}
              >
                {row.pieceDeleted ? (
                  <div className="rounded-xl border border-border bg-surface px-4 py-3">
                    {cardContent}
                  </div>
                ) : (
                  <Link
                    to={repertoirePiecePath(orgSlug, row.pieceId)}
                    className="block rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-bg"
                  >
                    {cardContent}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <EventPreparePlaylistModal
        open={preparePlaylistOpen}
        onClose={() => setPreparePlaylistOpen(false)}
        orgSlug={orgSlug}
        organizationId={organizationId}
        eventId={eventId}
      />

      <EventProgramPiecePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        pieces={searchResults}
        onSearch={searchPieces}
        isSearching={isSearching}
        searchFailed={searchFailed}
        onSelect={(pieceId) => void handleAdd(pieceId)}
      />

      <EventProgramUnitsEditor
        organizationId={organizationId}
        open={unitsEditorOpen}
        onClose={() => {
          setUnitsEditorOpen(false);
          setPendingPiece(null);
          setUnitsEditorRowId(null);
        }}
        pieceTitle={pendingPiece?.title ?? rows.find((row) => row.id === unitsEditorRowId)?.pieceTitle ?? ''}
        fileOrganization={
          pendingPiece?.fileOrganization ??
          rows.find((row) => row.id === unitsEditorRowId)?.fileOrganization ??
          'single'
        }
        scoreFiles={editorScoreFiles}
        shortcutsByFileId={editorShortcuts}
        tocEntriesByFileId={editorTocEntries}
        initialUnits={
          unitsEditorRowId
            ? rows.find((row) => row.id === unitsEditorRowId)?.units ?? NO_UNITS
            : NO_UNITS
        }
        onConfirm={handleUnitsEditorConfirm}
      />

      {showPreviousSection && (
        <EventPreviousProgramSection
          orgSlug={orgSlug}
          canEditProgram={canEditProgram}
          isSaving={isSaving}
          title="Evento anterior"
          loadKey={`series:${eventId}:${occurrenceIndex}`}
          load={() => getPreviousEventProgram!(organizationId, eventId)}
          notFoundText="Evento anterior não encontrado."
          onInclude={handleIncludePreviousProgram}
        />
      )}

      {getMusicianPreviousEventProgram && selectedMusicianId && (
        <EventPreviousProgramSection
          orgSlug={orgSlug}
          canEditProgram={canEditProgram}
          isSaving={isSaving}
          title={eventMusicians.length > 1 ? 'Último evento com' : `Último evento com ${selectedMusicianName}`}
          headerExtra={
            eventMusicians.length > 1 ? (
              <select
                value={selectedMusicianId}
                onChange={(event) => setLastWithMusicianId(event.target.value)}
                aria-label="Integrante"
                className="rounded-lg border border-border bg-surface px-2 py-1 text-sm text-text"
              >
                {eventMusicians.map((musician) => (
                  <option key={musician.id} value={musician.id}>
                    {musician.fullName}
                  </option>
                ))}
              </select>
            ) : undefined
          }
          loadKey={`musician:${eventId}:${selectedMusicianId}`}
          load={() =>
            getMusicianPreviousEventProgram(organizationId, eventId, selectedMusicianId)
          }
          notFoundText="Nenhum evento anterior deste tipo com este integrante."
          hideWhenEmpty={Boolean(showPreviousSection) && eventMusicians.length <= 1}
          onInclude={handleIncludePreviousProgram}
        />
      )}
    </section>
  );
}
