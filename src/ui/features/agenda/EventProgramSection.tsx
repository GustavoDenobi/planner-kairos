import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { PreviousEventProgram } from '@/application/agenda';
import type { EventDetail, ProgramItemDetail, ProgramItemStatus, ProgramItemUnitInput } from '@/domain/agenda';
import { formatProgramUnitsSummary } from '@/domain/agenda';
import type { Result } from '@/domain/shared';
import type { PieceFileOrganization, PieceFileWithLinks, PieceListItem, PdfNavigationShortcut, PieceFileTocEntry, ReadingPlaylist } from '@/domain/repertoire';
import { useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { CategoryBadge } from '@/ui/components/CategoryBadge';
import { SortableList } from '@/ui/components/SortableList';
import { IconCheck, IconGripVertical, IconPlus, IconTrash, IconPlay } from '@/ui/components/icons';
import { EventReadingPlaylistPickerModal } from '@/ui/features/agenda/EventReadingPlaylistPickerModal';
import {
  prepareReadingPlaylistPath,
  readingPlaylistEditPath,
} from '@/ui/features/repertoire/reading-playlist-routes';
import { repertoirePiecePath } from '@/ui/features/agenda/agenda-routes';
import {
  agendaErrorMessage,
  PROGRAM_PIECE_ACCESS_WARNING,
  programItemStatusLabel,
} from '@/ui/features/agenda/agenda-labels';
import {
  useEventProgramPieceAccessWarning,
  type ProgramAccessMusician,
} from '@/ui/features/agenda/useEventProgramPieceAccessWarning';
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
  hideHeading?: boolean;
  recurrenceId?: string | null;
  occurrenceIndex?: number | null;
  onProgramSaved: (program: ProgramItemDetail[]) => void;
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
};

function toUnitInputs(units: ProgramItemDetail['units']): ProgramItemUnitInput[] {
  return units.map((unit) => ({
    pieceFileId: unit.pieceFileId,
    sortOrder: unit.sortOrder,
    startPage: unit.startPage,
    endPage: unit.endPage,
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

function ProgramPieceAccessWarning({ musicians }: { musicians: ProgramAccessMusician[] }) {
  if (musicians.length === 0) {
    return null;
  }

  return (
    <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
      <p>{PROGRAM_PIECE_ACCESS_WARNING}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {musicians.map((musician) => (
          <li key={musician.musicianId}>{musician.musicianName}</li>
        ))}
      </ul>
    </div>
  );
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
  hideHeading = false,
  recurrenceId = null,
  occurrenceIndex = null,
  onProgramSaved,
  setEventProgram,
  getPreviousEventProgram,
}: EventProgramSectionProps) {
  const navigate = useNavigate();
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
          unitFileIds: row.units.map((unit) => unit.pieceFileId),
        })),
    [rows],
  );
  const blockedByRowId = useEventProgramPieceAccessWarning({
    organizationId,
    groupIds: eventGroups.map((group) => group.id),
    musicians: eventMusicians,
    items: accessItems,
    enabled: canEditProgram,
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [playlistPickerOpen, setPlaylistPickerOpen] = useState(false);
  const [existingPlaylists, setExistingPlaylists] = useState<ReadingPlaylist[]>([]);
  const [isCheckingPlaylists, setIsCheckingPlaylists] = useState(false);
  const [searchResults, setSearchResults] = useState<PieceListItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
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

  const searchPieces = useCallback(
    async (query: string) => {
      setIsSearching(true);
      const result = await repertoire.searchPieces(organizationId, { query: query || undefined });
      if (result.ok) {
        setSearchResults(result.value);
      } else {
        setSearchResults([]);
      }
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

  async function handlePreparePlaylist() {
    if (!userId) {
      return;
    }

    setIsCheckingPlaylists(true);
    const [result, archivedResult] = await Promise.all([
      repertoire.listReadingPlaylists(organizationId, userId),
      repertoire.listArchivedReadingPlaylists(organizationId, userId),
    ]);
    setIsCheckingPlaylists(false);

    if (!result.ok) {
      navigate(prepareReadingPlaylistPath(orgSlug, eventId));
      return;
    }

    const archived = archivedResult.ok ? archivedResult.value : [];
    const forEvent = [...result.value, ...archived].filter(
      (playlist) => playlist.sourceEventId === eventId,
    );
    if (forEvent.length === 0) {
      navigate(prepareReadingPlaylistPath(orgSlug, eventId));
      return;
    }

    setExistingPlaylists(forEvent);
    setPlaylistPickerOpen(true);
  }

  function handleSelectExistingPlaylist(playlistId: string) {
    setPlaylistPickerOpen(false);
    navigate(readingPlaylistEditPath(orgSlug, playlistId));
  }

  function handleCreateNewPlaylist() {
    setPlaylistPickerOpen(false);
    navigate(prepareReadingPlaylistPath(orgSlug, eventId));
  }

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
                onClick={() => void handlePreparePlaylist()}
                disabled={isCheckingPlaylists || !userId}
                className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
              >
                <IconPlay className="h-4 w-4" />
                {isCheckingPlaylists ? 'Carregando…' : 'Preparar playlist'}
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
            <div className="flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2">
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
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ProgramItemStatusControl
                    status={row.status}
                    disabled={isSaving}
                    onChange={(status) => void handleStatusChange(row.id, status)}
                  />
                </div>
                <input
                  type="text"
                  value={row.notes}
                  onChange={(event) => void handleNotesChange(row.id, event.target.value)}
                  onBlur={() => void handleNotesBlur()}
                  placeholder="Notas (opcional)"
                  className="mt-2 w-full rounded-lg border border-border bg-bg px-2 py-1 text-sm text-text"
                />
                <ProgramPieceAccessWarning musicians={blockedByRowId[row.id] ?? []} />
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
                className={row.status === 'skipped' ? 'opacity-60' : undefined}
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

      <EventReadingPlaylistPickerModal
        open={playlistPickerOpen}
        onClose={() => setPlaylistPickerOpen(false)}
        playlists={existingPlaylists}
        onSelectPlaylist={handleSelectExistingPlaylist}
        onCreateNew={handleCreateNewPlaylist}
      />

      <EventProgramPiecePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        pieces={searchResults}
        onSearch={searchPieces}
        isSearching={isSearching}
        onSelect={(pieceId) => void handleAdd(pieceId)}
      />

      <EventProgramUnitsEditor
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
          organizationId={organizationId}
          eventId={eventId}
          recurrenceId={recurrenceId!}
          occurrenceIndex={occurrenceIndex!}
          canEditProgram={canEditProgram}
          isSaving={isSaving}
          getPreviousEventProgram={getPreviousEventProgram!}
          onInclude={handleIncludePreviousProgram}
        />
      )}
    </section>
  );
}
