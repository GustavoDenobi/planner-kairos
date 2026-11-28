import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { EventDetail } from '@/domain/agenda';
import { eventDisplayTitle } from '@/domain/agenda';
import type { PieceFileWithLinks, ReadingPlaylistItemReferenceKind } from '@/domain/repertoire';
import {
  filterScoreCandidatesForUser,
  playlistReferenceFromProgramUnit,
  resolveDefaultScoreFile,
  snapshotSourceEventAudienceFromEvent,
} from '@/domain/repertoire';
import { formatProgramUnitDetail } from '@/domain/agenda';
import { useAgenda, useEnsemble, useOffline, useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@/ui/app/loading-bar/useLoadingBar';
import { BackButton } from '@/ui/components/BackButton';
import { CategoryBadge } from '@/ui/components/CategoryBadge';
import { IconPlus, IconTrash } from '@/ui/components/icons';
import { formatEventDateShort } from '@/ui/features/agenda/agenda-date';
import { agendaErrorMessage } from '@/ui/features/agenda/agenda-labels';
import { eventPath } from '@/ui/features/agenda/agenda-routes';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { readingPlaylistErrorMessage } from '@/ui/features/repertoire/reading-playlist-labels';
import {
  readingPlaylistEditPath,
  readingPlaylistsPath,
} from '@/ui/features/repertoire/reading-playlist-routes';
import {
  orgListPageHeightClass,
  orgPageContentClass,
  scrollContentEndPaddingClass,
} from '@/ui/layouts/OrgListPageLayout';
import { isOrgAdminAccess } from '@/ui/layouts/nav-config';

type ProgramRowState = {
  programItemId: string;
  pieceId: string;
  pieceTitle: string;
  pieceDeleted: boolean;
  pieceCategory: {
    name: string;
    slug: string;
    color: string | null;
  } | null;
  programNotes: string;
  label: string | null;
  referenceKind: ReadingPlaylistItemReferenceKind | null;
  startPage: number | null;
  endPage: number | null;
  pieceFileTocEntryId: string | null;
  navigationShortcutId: string | null;
  candidates: PieceFileWithLinks[];
  selectedFileId: string | null;
  skipped: boolean;
};

export function PrepareReadingPlaylistPage() {
  const { orgSlug, eventId } = useParams();
  const navigate = useNavigate();
  const agenda = useAgenda();
  const repertoire = useRepertoire();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId } = useAuth();
  const { organizations, isPlatformAdmin } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);
  const isAdmin = isOrgAdminAccess(org, isPlatformAdmin);

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [rows, setRows] = useState<ProgramRowState[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [playlistName, setPlaylistName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  useLoadingBar('prepare-reading-playlist', isLoading);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const backTo = orgSlug && eventId ? eventPath(orgSlug, eventId) : readingPlaylistsPath(orgSlug ?? '');

  useEffect(() => {
    if (!org || !eventId || !userId) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const orgId = org.id;
    const currentUserId = userId;

    async function load() {
      setIsLoading(true);
      setError(null);

      const eventResult = await agenda.getEvent(orgId, eventId!);
      if (cancelled) {
        return;
      }

      if (!eventResult.ok) {
        setError(agendaErrorMessage(eventResult.error));
        setIsLoading(false);
        return;
      }

      const eventDetail = eventResult.value;
      setEvent(eventDetail);

      const partsResult = await ensemble.listParts(orgId);
      if (!cancelled && partsResult.ok) {
        setParts(partsResult.value);
      }

      let partIds: string[] = [];
      const musicianResult = await ensemble.getMyMusician(orgId, currentUserId);
      if (!cancelled && musicianResult.ok) {
        const assignmentsResult = await ensemble.listAssignmentsForMusician(
          orgId,
          musicianResult.value.id,
        );
        if (assignmentsResult.ok) {
          partIds = assignmentsResult.value
            .map((assignment) => assignment.partId)
            .filter((id): id is string => Boolean(id));
        }
      }
      const nextRows: ProgramRowState[] = [];

      for (const item of eventDetail.program) {
        if (item.pieceDeleted) {
          nextRows.push({
            programItemId: item.id,
            pieceId: item.pieceId,
            pieceTitle: item.pieceTitle,
            pieceDeleted: true,
            pieceCategory: item.pieceCategory,
            programNotes: item.notes ?? '',
            label: null,
            referenceKind: null,
            startPage: null,
            endPage: null,
            pieceFileTocEntryId: null,
            navigationShortcutId: null,
            candidates: [],
            selectedFileId: null,
            skipped: true,
          });
          continue;
        }

        if (item.units.length > 0) {
          for (const unit of item.units) {
            const reference = playlistReferenceFromProgramUnit(unit);
            nextRows.push({
              programItemId: `${item.id}:${unit.id}`,
              pieceId: item.pieceId,
              pieceTitle: `${item.pieceTitle} — ${formatProgramUnitDetail(unit)}`,
              pieceDeleted: false,
              pieceCategory: item.pieceCategory,
              programNotes: item.notes ?? '',
              label: reference.label,
              referenceKind: reference.referenceKind,
              startPage: reference.startPage,
              endPage: reference.endPage,
              pieceFileTocEntryId: reference.pieceFileTocEntryId,
              navigationShortcutId: reference.navigationShortcutId,
              candidates: [],
              selectedFileId: unit.pieceFileId,
              skipped: false,
            });
          }
          continue;
        }

        const pieceResult = await repertoire.getPiece(orgId, item.pieceId);
        if (!pieceResult.ok) {
          nextRows.push({
            programItemId: item.id,
            pieceId: item.pieceId,
            pieceTitle: item.pieceTitle,
            pieceDeleted: false,
            pieceCategory: item.pieceCategory,
            programNotes: item.notes ?? '',
            label: null,
            referenceKind: null,
            startPage: null,
            endPage: null,
            pieceFileTocEntryId: null,
            navigationShortcutId: null,
            candidates: [],
            selectedFileId: null,
            skipped: true,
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
                  file.kind === 'score' &&
                  !ownCandidates.some((own) => own.id === file.id),
              ),
            ]
          : ownCandidates;
        const defaultFile = resolveDefaultScoreFile(candidates);

        nextRows.push({
          programItemId: item.id,
          pieceId: item.pieceId,
          pieceTitle: item.pieceTitle,
          pieceDeleted: false,
          pieceCategory: item.pieceCategory,
          programNotes: item.notes ?? '',
          label: null,
          referenceKind: null,
          startPage: null,
          endPage: null,
          pieceFileTocEntryId: null,
          navigationShortcutId: null,
          candidates,
          selectedFileId: defaultFile?.id ?? null,
          skipped: candidates.length === 0,
        });
      }

      if (!cancelled) {
        setRows(nextRows);
        const displayTitle = eventDisplayTitle(eventDetail, {
          name: eventDetail.type.name,
        });
        const dateLabel = formatEventDateShort(eventDetail.startsAt);
        setPlaylistName(`${displayTitle} - ${dateLabel}`);
        setIsLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [org, isAdmin, eventId, userId, agenda, ensemble, repertoire]);

  const resolvedCount = useMemo(
    () => rows.filter((row) => !row.skipped && row.selectedFileId).length,
    [rows],
  );

  const canSave = useMemo(
    () =>
      playlistName.trim().length > 0 &&
      rows.some((row) => !row.skipped && row.selectedFileId),
    [playlistName, rows],
  );

  function updateRow(programItemId: string, patch: Partial<ProgramRowState>) {
    setRows((current) =>
      current.map((row) =>
        row.programItemId === programItemId ? { ...row, ...patch } : row,
      ),
    );
  }

  async function handleSave() {
    if (!org || !userId || !event || !eventId || !canSave) {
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
        pieceFileTocEntryId: row.pieceFileTocEntryId,
        navigationShortcutId: row.navigationShortcutId,
      }));

    const result = await repertoire.createReadingPlaylist(org.id, userId, {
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

    void offline.cacheReadingPlaylistForOffline(org.id, result.value.id, userId);
    navigate(readingPlaylistEditPath(orgSlug!, result.value.id));
  }

  if (!orgSlug || !eventId) {
    return null;
  }

  if (isLoading) {
    return (
      <div className={`${orgPageContentClass} ${orgListPageHeightClass}`}>
        <p className="text-sm text-muted">Carregando programação…</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className={`${orgPageContentClass} ${orgListPageHeightClass}`}>
        <div className="space-y-4">
          <BackButton fallbackTo={backTo} />
          <p className="text-sm text-muted">{error ?? 'Evento não encontrado.'}</p>
        </div>
      </div>
    );
  }

  const eventTitle = eventDisplayTitle(event, { name: event.type.name });

  return (
    <div
      className={`flex min-h-0 flex-col overflow-y-auto ${scrollContentEndPaddingClass} ${orgPageContentClass} ${orgListPageHeightClass}`}
    >
      <section className="mb-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <BackButton fallbackTo={backTo} />
          <div className="min-w-0 flex-1 ml-1">
            <input
              type="text"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              placeholder="Insira um nome"
              aria-label="Nome da playlist"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xl font-semibold text-text outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 sm:text-2xl"
            />
          </div>
        </div>
        {orgSlug && eventId && (
          <p className="text-sm text-muted">
            Playlist do evento:{' '}
            <Link
              to={eventPath(orgSlug, eventId)}
              className="font-medium text-primary hover:underline"
            >
              {eventTitle}
            </Link>
          </p>
        )}
        <p className="text-sm text-muted">
          {resolvedCount} de {rows.length} resolvidas
        </p>
      </section>

      <div className="space-y-6">
        {error && <p className="text-sm text-red-600">{error}</p>}

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-text">Partituras</h2>

          {rows.length === 0 ? (
            <p className="text-center text-sm text-muted">Nenhuma partitura na programação.</p>
          ) : (
            <ol className="space-y-2">
              {rows.map((row) => {
                const selectedFile =
                  row.candidates.find((file) => file.id === row.selectedFileId) ??
                  row.candidates[0] ??
                  null;

                return (
                  <li
                    key={row.programItemId}
                    className="flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2"
                  >
                    <div
                      className={`min-w-0 flex-1 ${row.skipped ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-text">
                            {selectedFile && !row.skipped ? selectedFile.title : row.pieceTitle}
                          </p>
                          {selectedFile && !row.skipped && (
                            <p className="text-sm text-muted">
                              {row.pieceTitle}
                              {' · '}
                              {formatPartLinks(selectedFile.partLinks, parts)}
                            </p>
                          )}
                          {row.pieceDeleted && (
                            <p className="mt-0.5 text-xs text-muted">Obra removida do catálogo</p>
                          )}
                          {row.skipped && row.candidates.length === 0 && !row.pieceDeleted && (
                            <p className="mt-0.5 text-sm text-muted">
                              Sem partitura PDF disponível.
                            </p>
                          )}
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

                      {row.programNotes && (
                        <p className="mt-2 rounded-lg bg-primary/10 px-2.5 py-1.5 text-sm text-text">
                          {row.programNotes}
                        </p>
                      )}

                      {!row.skipped && row.candidates.length > 1 && (
                        <select
                          value={row.selectedFileId ?? ''}
                          onChange={(e) =>
                            updateRow(row.programItemId, {
                              selectedFileId: e.target.value || null,
                            })
                          }
                          className="mt-2 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-primary"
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
                    {row.skipped ? (
                      row.candidates.length > 0 && !row.pieceDeleted ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateRow(row.programItemId, {
                              skipped: false,
                              selectedFileId:
                                row.selectedFileId ?? row.candidates[0]?.id ?? null,
                            })
                          }
                          className="shrink-0 text-muted hover:text-primary"
                          aria-label="Incluir de novo"
                        >
                          <IconPlus className="h-4 w-4" />
                        </button>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          updateRow(row.programItemId, {
                            skipped: true,
                            selectedFileId: null,
                          })
                        }
                        className="shrink-0 text-muted hover:text-red-600"
                        aria-label="Remover"
                      >
                        <IconTrash className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!canSave || isSaving}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isSaving ? 'Salvando…' : 'Salvar e abrir'}
          </button>
        </div>
      </div>
    </div>
  );
}
