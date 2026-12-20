import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { ReadingPlaylist } from '@/domain/repertoire';
import { useOffline, useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { IconPencil, IconPlus, IconScoreSheet } from '@kairos/ui/icons';
import { PlaylistListRowsSkeleton } from '@/ui/components/skeletons/page-list-skeletons';
import { readingPlaylistErrorMessage } from '@/ui/features/repertoire/reading-playlist-labels';
import { eventKindLabel } from '@/ui/features/agenda/agenda-labels';
import {
  readingPlaylistEditPath,
  readingPlaylistNewPath,
  readingPlaylistReaderPath,
} from '@/ui/features/repertoire/reading-playlist-routes';
import { locationPath } from '@kairos/ui/return-to';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import { describeSetlistList } from '@/ui/features/repertoire/setlist-view';
import { matchesSearchText, normalizeSearchText } from '@kairos/ui/normalize-search-text';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';

const NO_PLAYLISTS: ReadingPlaylist[] = [];

export function ReadingPlaylistsPage() {
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const repertoire = useRepertoire();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const { resolveOrgBySlug } = useOrg();
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === 'online' && !isOfflineSession;
  const showOfflineUi = connection === 'offline';
  const org = orgSlug ? resolveOrgBySlug(orgSlug) : null;
  const organizationId = org?.id;

  const viewContext = JSON.stringify([organizationId, userId]);
  const { shown, hasPending, highlightedKeys, isShowing, showLocal, receive, applyPending } =
    useLocalFirst<ReadingPlaylist[]>(describeSetlistList);
  const shownPlaylists = shown?.context === viewContext ? shown.value : null;
  const playlists = shownPlaylists ?? NO_PLAYLISTS;
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const [archivedPlaylists, setArchivedPlaylists] = useState<ReadingPlaylist[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [cachedPlaylistIds, setCachedPlaylistIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const isLoading = !shownPlaylists && !error;
  useLoadingBar('reading-playlists', isLoading);

  const loadPlaylists = useCallback(async () => {
    if (!organizationId || !userId) {
      return;
    }
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    // 1. O que está salvo no aparelho, na hora.
    if (!isShowing(viewContext)) {
      const copies = await offline
        .listReadingPlaylistsFromCopy(organizationId, userId)
        .catch(() => []);
      if (!isCurrent()) {
        return;
      }
      setError(null);
      setCachedPlaylistIds(new Set(copies.map((playlist) => playlist.id)));
      setArchivedPlaylists(copies.filter((playlist) => playlist.archivedAt));
      const active = copies.filter((playlist) => !playlist.archivedAt);
      if (active.length > 0 || connection === 'offline') {
        showLocal(viewContext, active);
      }
    }

    // 2. O servidor, quando ele responder.
    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const [result, archivedResult] = await Promise.all([
      repertoire.listReadingPlaylists(organizationId, userId),
      repertoire.listArchivedReadingPlaylists(organizationId, userId),
    ]);
    if (!isCurrent()) {
      return;
    }
    if (archivedResult.ok) {
      setArchivedPlaylists(archivedResult.value);
    }
    if (!result.ok) {
      if (!isShowing(viewContext)) {
        setError(readingPlaylistErrorMessage(result.error));
      }
      return;
    }
    setError(null);
    receive(viewContext, result.value);

    // As partituras dos setlists, em segundo plano.
    await offline.cacheUserReadingPlaylistsForOffline(organizationId, userId);
    const copies = await offline.listReadingPlaylistsFromCopy(organizationId, userId);
    if (isCurrent()) {
      setCachedPlaylistIds(new Set(copies.map((playlist) => playlist.id)));
    }
  }, [
    organizationId,
    userId,
    repertoire,
    offline,
    connection,
    canAskServer,
    viewContext,
    isShowing,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadPlaylists);

  const isSearching = normalizeSearchText(searchQuery).length > 0;
  const filteredPlaylists = useMemo(
    () => playlists.filter((playlist) => matchesSearchText(playlist.name, searchQuery)),
    [playlists, searchQuery],
  );
  const filteredArchivedPlaylists = useMemo(
    () =>
      archivedPlaylists.filter(
        (playlist) =>
          matchesSearchText(playlist.name, searchQuery) &&
          // Recém-arquivado, ainda à espera do "Mostrar" na lista de cima.
          !playlists.some((active) => active.id === playlist.id),
      ),
    [archivedPlaylists, playlists, searchQuery],
  );
  const visiblePlaylists = showArchived
    ? [...filteredPlaylists, ...filteredArchivedPlaylists]
    : filteredPlaylists;
  const isEmpty = playlists.length === 0 && archivedPlaylists.length === 0;
  const hasSearchResults = visiblePlaylists.length > 0;
  const archivedIdSet = useMemo(
    () => new Set(filteredArchivedPlaylists.map((playlist) => playlist.id)),
    [filteredArchivedPlaylists],
  );

  if (!orgSlug) {
    return null;
  }

  const orgSlugResolved = orgSlug;

  function openReader(playlistId: string) {
    navigate(readingPlaylistReaderPath(orgSlugResolved, playlistId, 0), {
      state: { returnTo: locationPath(location) },
    });
  }

  function renderPlaylistRow(playlist: ReadingPlaylist, archived: boolean) {
    return (
      <li
        key={playlist.id}
        onClick={rowClick(() => openReader(playlist.id))}
        className={`flex items-start justify-between gap-3 rounded-xl border border-border px-4 py-3 ${clickableRowClass} ${
          archived ? 'bg-bg' : 'bg-surface'
        } ${highlightedKeys.has(playlist.id) ? 'update-highlight' : ''}`}
      >
        <div className="min-w-0 flex-1">
          <span className={`font-medium ${archived ? 'text-muted' : 'text-text'}`}>
            {playlist.name}
          </span>
          {(playlist.sourceEventKind ||
            (archived && playlist.archivedAt) ||
            cachedPlaylistIds.has(playlist.id)) && (
            <p className="mt-0.5 text-sm text-muted">
              {[
                playlist.sourceEventKind ? eventKindLabel(playlist.sourceEventKind) : null,
                archived && playlist.archivedAt
                  ? `Arquivado em ${new Date(playlist.archivedAt).toLocaleDateString('pt-BR')}`
                  : null,
                cachedPlaylistIds.has(playlist.id) ? 'Disponível offline' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => openReader(playlist.id)}
            aria-label="Abrir leitor"
            className="inline-flex items-center justify-center rounded-lg border border-border p-2 text-primary hover:bg-bg"
          >
            <IconScoreSheet className="h-4 w-4" />
          </button>
          {!showOfflineUi && (
            <button
              type="button"
              onClick={() => navigate(readingPlaylistEditPath(orgSlugResolved, playlist.id))}
              aria-label={`Editar ${playlist.name}`}
              className="rounded-lg border border-border p-2 text-muted hover:bg-bg hover:text-text"
            >
              <IconPencil className="h-4 w-4" />
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <ListPageLayout
      header={
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-text">Setlist</h1>
            {showOfflineUi && (
              <p className="mt-1 text-sm text-muted">
                Mostrando setlists salvos neste dispositivo.
              </p>
            )}
          </div>
          {!showOfflineUi && (
            <button
              type="button"
              onClick={() => navigate(readingPlaylistNewPath(orgSlug))}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
            >
              <IconPlus className="h-4 w-4" />
              Setlist
            </button>
          )}
        </div>
      }
      toolbar={
        !isLoading && !isEmpty ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="sr-only">Buscar setlists</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome…"
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
        ) : undefined
      }
    >
      <UpdateNotice
        message={hasPending ? 'Setlists atualizados' : null}
        actionLabel="Mostrar"
        onAction={applyPending}
      />
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      {isLoading ? (
        <PlaylistListRowsSkeleton />
      ) : isEmpty && !error ? (
        <p className="text-center text-sm text-muted">
          {showOfflineUi
            ? 'Nenhum setlist salvo neste dispositivo. Com conexão, as partituras dos setlists são salvas automaticamente.'
            : 'Nenhum setlist até agora.'}
        </p>
      ) : !hasSearchResults ? (
        <p className="text-center text-sm text-muted">Nenhum setlist encontrado.</p>
      ) : isSearching ? (
        <ul className="space-y-2">
          {visiblePlaylists.map((playlist) =>
            renderPlaylistRow(playlist, archivedIdSet.has(playlist.id)),
          )}
        </ul>
      ) : (
        <div className="space-y-2">
          {filteredPlaylists.length > 0 && (
            <ul className="space-y-2">
              {filteredPlaylists.map((playlist) => renderPlaylistRow(playlist, false))}
            </ul>
          )}
          {filteredPlaylists.length === 0 && filteredArchivedPlaylists.length > 0 && !showArchived && (
            <p className="text-center text-sm text-muted">Nenhum setlist ativo.</p>
          )}
          {filteredArchivedPlaylists.length > 0 && !showArchived && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className="text-sm font-medium text-primary hover:underline"
              >
                Ver arquivados
              </button>
            </div>
          )}
          {showArchived && filteredArchivedPlaylists.length > 0 && (
            <ul className="space-y-2">
              {filteredArchivedPlaylists.map((playlist) => renderPlaylistRow(playlist, true))}
            </ul>
          )}
        </div>
      )}
    </ListPageLayout>
  );
}
