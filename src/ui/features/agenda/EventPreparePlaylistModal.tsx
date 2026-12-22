import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { EventDetail } from '@/domain/agenda';
import { eventDisplayTitle, formatProgramUnitsSummary } from '@/domain/agenda';
import type {
  PieceFileWithLinks,
  ReadingPlaylist,
  ReadingPlaylistItemReferenceKind,
} from '@/domain/repertoire';
import {
  filterScoreCandidatesForUser,
  playlistReferenceFromProgramUnit,
  resolveDefaultScoreFile,
  snapshotSourceEventAudienceFromEvent,
} from '@/domain/repertoire';
import { useAgenda, useEnsemble, useOffline, useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { SetlistFromProgramHelp } from '@/ui/features/repertoire/SetlistHelp';
import { Modal } from '@kairos/ui/Modal';
import { IconPencil, IconPlus, IconScoreSheet, IconTrash } from '@kairos/ui/icons';
import { formatEventDateShort } from '@/ui/features/agenda/agenda-date';
import { agendaErrorMessage } from '@/ui/features/agenda/agenda-labels';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { readingPlaylistErrorMessage } from '@/ui/features/repertoire/reading-playlist-labels';
import {
  readingPlaylistEditPath,
  readingPlaylistReaderPath,
} from '@/ui/features/repertoire/reading-playlist-routes';
import { locationPath } from '@kairos/ui/return-to';
import { isOrgAdminAccess } from '@/ui/layouts/nav-config';

type PrepareRow = {
  key: string;
  pieceTitle: string;
  /** Trecho escolhido na programação; null quando a obra entra inteira. */
  position: string | null;
  programNotes: string;
  label: string | null;
  referenceKind: ReadingPlaylistItemReferenceKind | null;
  startPage: number | null;
  endPage: number | null;
  startMeasure: number | null;
  endMeasure: number | null;
  pieceFileTocEntryId: string | null;
  navigationShortcutId: string | null;
  /** Partituras possíveis quando a programação não fixou um arquivo. */
  candidates: PieceFileWithLinks[];
  selectedFileId: string | null;
  skipped: boolean;
  unavailableReason: string | null;
};

type EventPreparePlaylistModalProps = {
  open: boolean;
  onClose: () => void;
  orgSlug: string;
  organizationId: string;
  eventId: string;
};

function formatCreatedAt(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const NO_REFERENCE = {
  label: null,
  referenceKind: null,
  startPage: null,
  endPage: null,
  startMeasure: null,
  endMeasure: null,
  pieceFileTocEntryId: null,
  navigationShortcutId: null,
} as const;

/**
 * Prepara a playlist de leitura a partir da programação do evento, sem sair dele:
 * lista as playlists que já existem para o evento e cria uma nova, abrindo o leitor.
 */
export function EventPreparePlaylistModal({
  open,
  onClose,
  orgSlug,
  organizationId,
  eventId,
}: EventPreparePlaylistModalProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const agenda = useAgenda();
  const repertoire = useRepertoire();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId } = useAuth();
  const { organizations, isPlatformAdmin } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);
  const isAdmin = isOrgAdminAccess(org, isPlatformAdmin);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [existing, setExisting] = useState<ReadingPlaylist[]>([]);
  const [rows, setRows] = useState<PrepareRow[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [playlistName, setPlaylistName] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !userId) {
      return;
    }

    let cancelled = false;
    const currentUserId = userId;

    async function load() {
      setIsLoading(true);
      setError(null);
      setRows([]);
      setExisting([]);

      const [eventResult, playlistsResult, archivedResult, partsResult, musicianResult] =
        await Promise.all([
          agenda.getEvent(organizationId, eventId),
          repertoire.listReadingPlaylists(organizationId, currentUserId),
          repertoire.listArchivedReadingPlaylists(organizationId, currentUserId),
          ensemble.listParts(organizationId),
          ensemble.getMyMusician(organizationId, currentUserId),
        ]);
      if (cancelled) {
        return;
      }

      if (!eventResult.ok) {
        setError(agendaErrorMessage(eventResult.error));
        setIsLoading(false);
        return;
      }

      const eventDetail = eventResult.value;
      // Mais recentes primeiro; as arquivadas ficam depois das ativas.
      const forEvent = [
        ...(playlistsResult.ok ? playlistsResult.value : []),
        ...(archivedResult.ok ? archivedResult.value : []),
      ]
        .filter((playlist) => playlist.sourceEventId === eventId)
        .sort(
          (a, b) =>
            Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt))
            || b.createdAt.localeCompare(a.createdAt),
        );
      setEvent(eventDetail);
      setExisting(forEvent);
      setShowNewForm(forEvent.length === 0);
      setParts(partsResult.ok ? partsResult.value : []);
      setPlaylistName(
        `${eventDisplayTitle(eventDetail, { name: eventDetail.type.name })} - ${formatEventDateShort(eventDetail.startsAt)}`,
      );

      let partIds: string[] = [];
      if (musicianResult.ok) {
        const assignmentsResult = await ensemble.listAssignmentsForMusician(
          organizationId,
          musicianResult.value.id,
        );
        if (assignmentsResult.ok) {
          partIds = assignmentsResult.value
            .map((assignment) => assignment.partId)
            .filter((id): id is string => Boolean(id));
        }
      }

      const nextRows: PrepareRow[] = [];
      for (const item of eventDetail.program) {
        const base = {
          pieceTitle: item.pieceTitle,
          programNotes: item.notes ?? '',
        };

        if (item.pieceDeleted) {
          nextRows.push({
            ...base,
            ...NO_REFERENCE,
            key: item.id,
            position: null,
            candidates: [],
            selectedFileId: null,
            skipped: true,
            unavailableReason: 'Obra removida do catálogo',
          });
          continue;
        }

        if (item.units.length > 0) {
          for (const unit of item.units) {
            const reference = playlistReferenceFromProgramUnit(unit);
            nextRows.push({
              ...base,
              key: `${item.id}:${unit.id}`,
              position: formatProgramUnitsSummary([unit]),
              label: reference.label,
              referenceKind: reference.referenceKind,
              startPage: reference.startPage,
              endPage: reference.endPage,
              startMeasure: reference.startMeasure,
              endMeasure: reference.endMeasure,
              pieceFileTocEntryId: reference.pieceFileTocEntryId,
              navigationShortcutId: reference.navigationShortcutId,
              candidates: [],
              selectedFileId: unit.pieceFileId,
              skipped: false,
              unavailableReason: null,
            });
          }
          continue;
        }

        const pieceResult = await repertoire.getPiece(organizationId, item.pieceId);
        if (cancelled) {
          return;
        }
        if (!pieceResult.ok) {
          nextRows.push({
            ...base,
            ...NO_REFERENCE,
            key: item.id,
            position: null,
            candidates: [],
            selectedFileId: null,
            skipped: true,
            unavailableReason: 'Não foi possível carregar a obra.',
          });
          continue;
        }

        const ownCandidates = filterScoreCandidatesForUser(
          pieceResult.value.files,
          partIds,
          pieceResult.value.partLinks,
        );
        // Admin acessa todas as partituras; as da própria parte vêm primeiro.
        const candidates = isAdmin
          ? [
              ...ownCandidates,
              ...pieceResult.value.files.filter(
                (file) =>
                  file.kind === 'score' && !ownCandidates.some((own) => own.id === file.id),
              ),
            ]
          : ownCandidates;
        const defaultFile = resolveDefaultScoreFile(candidates);

        nextRows.push({
          ...base,
          ...NO_REFERENCE,
          key: item.id,
          position: null,
          candidates,
          selectedFileId: defaultFile?.id ?? null,
          skipped: candidates.length === 0,
          unavailableReason: candidates.length === 0 ? 'Sem partitura PDF disponível.' : null,
        });
      }

      if (!cancelled) {
        setRows(nextRows);
        setIsLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [open, userId, organizationId, eventId, isAdmin, agenda, ensemble, repertoire]);

  const includedCount = useMemo(
    () => rows.filter((row) => !row.skipped && row.selectedFileId).length,
    [rows],
  );
  const canSave = playlistName.trim().length > 0 && includedCount > 0 && !isSaving;

  function updateRow(key: string, patch: Partial<PrepareRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function openReader(playlistId: string) {
    onClose();
    navigate(readingPlaylistReaderPath(orgSlug, playlistId, 0), {
      state: { returnTo: locationPath(location) },
    });
  }

  function openEditor(playlistId: string) {
    onClose();
    navigate(readingPlaylistEditPath(orgSlug, playlistId));
  }

  async function handleCreate() {
    if (!userId || !event || !canSave) {
      return;
    }

    setIsSaving(true);
    setError(null);

    const items = rows
      .filter((row) => !row.skipped && row.selectedFileId)
      .map((row) => ({
        pieceFileId: row.selectedFileId!,
        label: row.label,
        notes: row.programNotes.trim() || null,
        referenceKind: row.referenceKind,
        startPage: row.startPage,
        endPage: row.endPage,
        startMeasure: row.startMeasure,
        endMeasure: row.endMeasure,
        pieceFileTocEntryId: row.pieceFileTocEntryId,
        navigationShortcutId: row.navigationShortcutId,
      }));

    const result = await repertoire.createReadingPlaylist(organizationId, userId, {
      name: playlistName.trim(),
      sourceEventId: eventId,
      sourceEventAudience: snapshotSourceEventAudienceFromEvent(event.musicians, event.groups),
      items,
    });

    setIsSaving(false);

    if (!result.ok) {
      setError(readingPlaylistErrorMessage(result.error));
      return;
    }

    void offline.cacheReadingPlaylistForOffline(organizationId, result.value.id, userId);
    openReader(result.value.id);
  }

  return (
    <Modal open={open} onClose={onClose} title="Setlist do evento" size="lg">
      {isLoading ? (
        <p className="py-6 text-center text-sm text-muted">Carregando programação…</p>
      ) : (
        <div className="space-y-5">
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          {existing.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-text">Já criados para este evento</h3>
              <ul className="space-y-2">
                {existing.map((playlist) => (
                  <li
                    key={playlist.id}
                    className="flex items-center gap-2 rounded-xl border border-border bg-bg px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-text">
                        {playlist.name}
                      </span>
                      <span className="block text-xs text-muted">
                        Criado em {formatCreatedAt(playlist.createdAt)}
                        {playlist.archivedAt ? ' · arquivado' : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditor(playlist.id)}
                      aria-label={`Editar ${playlist.name}`}
                      title="Editar setlist"
                      className="rounded-lg border border-border bg-surface p-2 text-muted hover:text-text"
                    >
                      <IconPencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openReader(playlist.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                    >
                      <IconScoreSheet className="h-4 w-4" />
                      Abrir
                    </button>
                  </li>
                ))}
              </ul>
              {!showNewForm && (
                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-border bg-bg px-4 py-2 text-sm font-medium text-text hover:bg-surface"
                >
                  <IconPlus className="h-4 w-4" />
                  Criar novo setlist
                </button>
              )}
            </section>
          )}

          {showNewForm && (
            <section className="space-y-3">
              {existing.length > 0 && (
                <h3 className="text-sm font-semibold text-text">Novo setlist</h3>
              )}
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Nome do setlist</span>
                <input
                  type="text"
                  value={playlistName}
                  onChange={(event) => setPlaylistName(event.target.value)}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  Partituras ({includedCount} de {rows.length})
                  <SetlistFromProgramHelp />
                </p>
                {rows.length === 0 ? (
                  <p className="rounded-lg bg-bg px-3 py-2 text-sm text-muted">
                    Nenhuma obra na programação.
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {rows.map((row) => (
                      <PrepareRowItem
                        key={row.key}
                        row={row}
                        parts={parts}
                        onChange={(patch) => updateRow(row.key, patch)}
                      />
                    ))}
                  </ol>
                )}
              </div>

              <div className="sticky bottom-0 flex justify-end bg-surface pt-2">
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  disabled={!canSave}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  <IconScoreSheet className="h-4 w-4" />
                  {isSaving ? 'Criando…' : 'Criar e abrir no leitor'}
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}

function PrepareRowItem({
  row,
  parts,
  onChange,
}: {
  row: PrepareRow;
  parts: PartWithDivisions[];
  onChange: (patch: Partial<PrepareRow>) => void;
}) {
  const canToggle = !row.unavailableReason;
  const subtitle = row.unavailableReason ?? row.position ?? 'Partitura inteira';

  return (
    <li className="flex items-start gap-2 rounded-lg bg-bg px-3 py-2">
      <div className={`min-w-0 flex-1 ${row.skipped ? 'opacity-50' : ''}`}>
        <p className="truncate text-sm font-medium text-text">{row.pieceTitle}</p>
        <p className="text-xs text-muted">
          {subtitle}
          {row.programNotes ? ` · ${row.programNotes}` : ''}
        </p>
        {!row.skipped && row.candidates.length > 1 && (
          <select
            value={row.selectedFileId ?? ''}
            onChange={(event) => onChange({ selectedFileId: event.target.value || null })}
            aria-label={`Partitura de ${row.pieceTitle}`}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="">Selecione a partitura</option>
            {row.candidates.map((file) => (
              <option key={file.id} value={file.id}>
                {file.title} - {formatPartLinks(file.partLinks, parts)}
              </option>
            ))}
          </select>
        )}
      </div>
      {canToggle &&
        (row.skipped ? (
          <button
            type="button"
            onClick={() =>
              onChange({
                skipped: false,
                selectedFileId: row.selectedFileId ?? row.candidates[0]?.id ?? null,
              })
            }
            className="shrink-0 rounded-lg p-1 text-muted hover:text-primary"
            aria-label={`Incluir ${row.pieceTitle} de novo`}
            title="Incluir de novo"
          >
            <IconPlus className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              onChange({
                skipped: true,
                ...(row.candidates.length > 0 ? { selectedFileId: null } : {}),
              })
            }
            className="shrink-0 rounded-lg p-1 text-muted hover:text-red-600"
            aria-label={`Tirar ${row.pieceTitle} do setlist`}
            title="Tirar do setlist"
          >
            <IconTrash className="h-4 w-4" />
          </button>
        ))}
    </li>
  );
}
