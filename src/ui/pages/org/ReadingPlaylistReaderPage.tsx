import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useReaderPracticeTaskUi } from '@/ui/features/practice/useReaderPracticeTaskUi';

import type { CreatePdfAnnotationInput, CreateAnnotationSetInput, CreatePdfNavigationShortcutInput, PdfAnnotation, PdfNavigationShortcut, PieceDetail, PieceFileOpenFailure, PieceFileTocEntry, PieceFileWithLinks, ReadingPlaylistDetail, UpdateAnnotationSetInput, UpdatePdfNavigationShortcutInput, AnnotationSet } from '@/domain/repertoire';

import {
  annotationSetAudienceFingerprint,
  annotationSetMatchesLessonSession,
  defaultLessonDirectedLayerTitle,
  fingerprintsEqual,
  formatAnnotationSetLabel,
  formatSourceEventAudienceLabel,
  matchDirectedAnnotationSetIds,
  normalizeSourceEventAudience,
  pickDirectedAnnotationSetForLesson,
  playlistItemObservation,
  resolveAnnotationSetAudience,
  resolvePlaylistItemLastPage,
  resolvePlaylistItemOpenPage,
} from '@/domain/repertoire';

import { compareViews } from '@/application/offline/view-changes';

import {
  annotationViewerContextsEqual,
  type AnnotationViewerContext,
} from '@/application/ports/offline-annotation-store';

import { useEnsemble, useOffline, useRepertoire, useAgenda } from '@/ui/app/AppServicesContext';

import { useAuth } from '@/ui/app/auth/AuthProvider';

import { useOrg } from '@/ui/app/OrgProvider';

import { useLoadingBar } from '@kairos/ui/useLoadingBar';

import { BackLink } from '@kairos/ui/BackButton';

import { usePieceLessonGate } from '@/ui/features/repertoire/usePieceLessonGate';
import { SetlistHeading, SetlistItemsButton, SetlistPosition } from '@kairos/reader/setlist';
import { PdfViewer, type DirectedSetOption, type SectionLeadOption } from '@/ui/features/repertoire/PdfViewer';
import { mapTransposePartOptions } from '@/ui/features/repertoire/transpose-part-options';

import { DirectedAnnotationSetModal } from '@/ui/features/repertoire/DirectedAnnotationSetModal';

import { DirectedAnnotationSetManageModal } from '@/ui/features/repertoire/DirectedAnnotationSetManageModal';
import {
  LessonAnnotationAudienceChip,
  type LessonAudiencePreset,
} from '@/ui/features/repertoire/LessonAnnotationAudienceChip';
import { LessonDirectedSetPickModal } from '@/ui/features/repertoire/LessonDirectedSetPickModal';
import { LessonMissingDirectedLayerBanner } from '@/ui/features/repertoire/LessonMissingDirectedLayerBanner';
import {
  createInitialLessonSession,
  loadPlaylistLessonSession,
  savePlaylistLessonSession,
  type PlaylistLessonSessionState,
} from '@/ui/features/repertoire/playlist-lesson-session-storage';

import { eventPath } from '@/ui/features/agenda/agenda-routes';

import { readingPlaylistErrorMessage } from '@/ui/features/repertoire/reading-playlist-labels';

import {

  isPlaylistItemAvailable,

  loadPlaylistItemData,

  PlaylistItemCache,

} from '@/ui/features/repertoire/playlist-reader-item-cache';

import { ReaderLoadProgress } from '@kairos/reader/ui/load-progress';

import { PieceFileOpenErrorPanel } from '@/ui/features/repertoire/PieceFileOpenErrorPanel';

import { useHybridLoadProgress } from '@kairos/reader/ui/load-progress';

import { useGoBack } from '@kairos/ui/useGoBack';

import {

  readingPlaylistEditPath,

  readingPlaylistReaderPath,

  readingPlaylistsPath,

} from '@/ui/features/repertoire/reading-playlist-routes';

import { ReaderLayout } from '@kairos/ui/ReaderLayout';

import { readReturnTo } from '@kairos/ui/return-to';

import { ConnectionIndicator } from '@/ui/features/pwa/ConnectionIndicator';

import {
  OfflineDownloadButton,
} from '@/ui/features/pwa/OfflineDownloadButton';

import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import {
  describeSetlist,
  findSetlistEntry,
  keepSetlistItemIds,
} from '@/ui/features/repertoire/setlist-view';

import { resolveCanManageNavigationShortcuts } from '@/ui/features/repertoire/resolve-can-manage-navigation-shortcuts';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { ReadingPlaylistItemsModal } from '@/ui/features/repertoire/ReadingPlaylistItemsModal';

import type { AssignmentWithDetails } from '@/domain/ensemble';

import type { PartWithDivisions } from '@/application/ports/part-repository';

import { PieceAudioPickerModal } from '@/ui/features/repertoire/PieceAudioPickerModal';

import { InlineAudioBar } from '@kairos/ui/InlineAudioBar';

import { loadPieceViewerAudioContext } from '@/ui/features/repertoire/piece-viewer-audio';



type ReaderNavigationState = {

  initialPage?: number;

  direction?: 'next' | 'prev';

  sequential?: boolean;

  returnTo?: string;

};



function findNextAvailableIndex(

  playlist: ReadingPlaylistDetail,

  fromIndex: number,

): number | null {

  for (let index = fromIndex + 1; index < playlist.items.length; index += 1) {

    if (isPlaylistItemAvailable(playlist.items[index])) {

      return index;

    }

  }

  return null;

}



function findPreviousAvailableIndex(

  playlist: ReadingPlaylistDetail,

  fromIndex: number,

): number | null {

  for (let index = fromIndex - 1; index >= 0; index -= 1) {

    if (isPlaylistItemAvailable(playlist.items[index])) {

      return index;

    }

  }

  return null;

}



export function ReadingPlaylistReaderPage() {

  const { orgSlug, playlistId, itemIndex: itemIndexParam } = useParams();

  const navigate = useNavigate();

  const location = useLocation();

  const navState = (location.state as ReaderNavigationState | null) ?? {};

  const repertoire = useRepertoire();

  const offline = useOffline();

  const ensemble = useEnsemble();

  const agenda = useAgenda();

  const { userId, isOfflineSession } = useAuth();

  const { resolveOrgBySlug } = useOrg();

  const org = orgSlug ? resolveOrgBySlug(orgSlug) : null;

  const organizationId = org?.id;



  const routeIndex = Number.parseInt(itemIndexParam ?? '0', 10);

  /** A lista mudou em volta da partitura aberta, e o endereço ainda tem a posição antiga. */
  const [indexShift, setIndexShift] = useState<{ from: number; to: number } | null>(null);

  const itemIndex = indexShift?.from === routeIndex ? indexShift.to : routeIndex;

  useEffect(() => {
    setIndexShift((current) => (current && current.from !== routeIndex ? null : current));
  }, [routeIndex]);

  const itemIndexRef = useRef(itemIndex);
  itemIndexRef.current = itemIndex;
  const routeIndexRef = useRef(routeIndex);
  routeIndexRef.current = routeIndex;
  const locationStateRef = useRef(location.state);
  locationStateRef.current = location.state;

  const itemCacheRef = useRef(new PlaylistItemCache());

  const activeItemLoadRef = useRef(0);

  const itemLoadAbortRef = useRef<AbortController | null>(null);

  const activeReaderItemRef = useRef<{ index: number; pieceFileId: string | null }>({
    index: itemIndex,
    pieceFileId: null,
  });

  const sequentialSkipRef = useRef<{ direction: 'next' | 'prev' } | null>(null);

  const sectionLeadsLoadedRef = useRef(false);



  const [playlist, setPlaylist] = useState<ReadingPlaylistDetail | null>(null);
  const playlistRef = useRef<ReadingPlaylistDetail | null>(null);
  /** Versão nova do servidor, à espera do usuário. */
  const [pendingPlaylist, setPendingPlaylist] = useState<ReadingPlaylistDetail | null>(null);
  const [isRemoved, setIsRemoved] = useState(false);
  /** Aviso que a pessoa fechou; uma mudança nova avisa de novo. */
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);
  const playlistLoadRef = useRef(0);
  const lastServerLoadRef = useRef(0);
  const downloadedRef = useRef(false);
  /** Há uma partitura na tela. */
  const scoreVisibleRef = useRef(false);
  const openPageRef = useRef({ key: '', page: 1 });

  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const [infoModalOpen, setInfoModalOpen] = useState(false);
  // Tela cheia sobrevive à troca de item (o PdfViewer é recriado por item).
  const [readerFullscreen, setReaderFullscreen] = useState(false);
  const [pieceDetailForInfo, setPieceDetailForInfo] = useState<PieceDetail | null>(null);

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);

  const [navigationShortcuts, setNavigationShortcuts] = useState<PdfNavigationShortcut[]>([]);
  const [tocEntries, setTocEntries] = useState<PieceFileTocEntry[]>([]);

  const [canManageNavigationShortcuts, setCanManageNavigationShortcuts] = useState(false);

  const [sectionLeadOptions, setSectionLeadOptions] = useState<SectionLeadOption[]>([]);

  const [annotationSets, setAnnotationSets] = useState<AnnotationSet[]>([]);

  const [includeThirdPartyDirectedLayers, setIncludeThirdPartyDirectedLayers] = useState(false);
  const [isLoadingThirdPartyDirectedLayers, setIsLoadingThirdPartyDirectedLayers] = useState(false);
  const [authorNameByUserId, setAuthorNameByUserId] = useState<Record<string, string>>({});

  const [canEditDirectedLayer, setCanEditDirectedLayer] = useState(false);

  const [viewerContext, setViewerContext] = useState<AnnotationViewerContext | null>(null);

  const [associableGroups, setAssociableGroups] = useState<Array<{ id: string; name: string; kind: import('@/domain/ensemble').GroupKind }>>([]);

  const [associableMusicians, setAssociableMusicians] = useState<Array<{ id: string; name: string; partNames?: string[] }>>([]);

  const [directedSetModalOpen, setDirectedSetModalOpen] = useState(false);
  const [directedSetManageModalOpen, setDirectedSetManageModalOpen] = useState(false);
  const [directedSetModalMode, setDirectedSetModalMode] = useState<'create' | 'edit'>('create');
  const [directedSetSelectRequest, setDirectedSetSelectRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [lessonSession, setLessonSession] = useState<PlaylistLessonSessionState | null>(null);
  const [disambiguationSetIds, setDisambiguationSetIds] = useState<string[] | null>(null);
  const [missingLessonLayer, setMissingLessonLayer] = useState(false);
  const [isEnsuringLessonLayer, setIsEnsuringLessonLayer] = useState(false);
  const lessonSyncKeyRef = useRef<string | null>(null);
  const ensureLessonLayerInFlightRef = useRef<string | null>(null);
  const [manageHighlightedSetId, setManageHighlightedSetId] = useState<string | null>(null);
  const [editingSetId, setEditingSetId] = useState<string | null>(null);

  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(true);

  const [isLoadingItem, setIsLoadingItem] = useState(true);

  useLoadingBar('reading-playlist-reader', isLoadingPlaylist || isLoadingItem);

  const [error, setError] = useState<string | null>(null);

  const [itemFailure, setItemFailure] = useState<PieceFileOpenFailure | null>(null);

  const [skipUnavailable, setSkipUnavailable] = useState(false);


  const connection = useConnectionStatus();
  const online = connection === 'online';
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = online && !isOfflineSession;

  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';

  const [accessibleAudios, setAccessibleAudios] = useState<PieceFileWithLinks[]>([]);

  const [audioParts, setAudioParts] = useState<PartWithDivisions[]>([]);
  const [catalogParts, setCatalogParts] = useState<PartWithDivisions[]>([]);
  const [playlistItemsOpen, setPlaylistItemsOpen] = useState(false);

  const [audioPickerOpen, setAudioPickerOpen] = useState(false);

  const [activeAudio, setActiveAudio] = useState<PieceFileWithLinks | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);



  const currentItem = playlist?.items[itemIndex] ?? null;
  const observation = playlistItemObservation(currentItem);

  useEffect(() => {
    if (!organizationId) {
      return;
    }

    let cancelled = false;
    void ensemble.listParts(organizationId).then((result) => {
      if (!cancelled && result.ok) {
        setCatalogParts(result.value);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [organizationId, ensemble]);

  const annotationReadingOptions = useMemo(
    () =>
      includeThirdPartyDirectedLayers
        ? { includeThirdPartyDirectedLayers: true as const }
        : undefined,
    [includeThirdPartyDirectedLayers],
  );
  const viewerContextRef = useRef(viewerContext);
  viewerContextRef.current = viewerContext;
  const annotationReadingOptionsRef = useRef(annotationReadingOptions);
  annotationReadingOptionsRef.current = annotationReadingOptions;
  const annotationEditGenerationRef = useRef(0);

  const transposePartOptions = useMemo(
    () => mapTransposePartOptions(catalogParts),
    [catalogParts],
  );

  useEffect(() => {
    activeReaderItemRef.current = {
      index: itemIndex,
      pieceFileId: currentItem?.pieceFileId ?? null,
    };
  }, [itemIndex, currentItem?.pieceFileId]);

  useEffect(() => {
    setIncludeThirdPartyDirectedLayers(false);
    setAuthorNameByUserId({});
  }, [currentItem?.pieceFileId]);

  useEffect(() => {
    if (!includeThirdPartyDirectedLayers) {
      return;
    }
    itemCacheRef.current = new PlaylistItemCache();
  }, [includeThirdPartyDirectedLayers]);

  const handleIncludeThirdPartyDirectedLayers = useCallback(async () => {
    if (!organizationId || !isAdmin) {
      return;
    }

    setIsLoadingThirdPartyDirectedLayers(true);
    try {
      const musiciansResult = await ensemble.listMusicians(organizationId, {
        limit: 5000,
        offset: 0,
      });
      if (musiciansResult.ok) {
        const names: Record<string, string> = {};
        for (const musician of musiciansResult.value.items) {
          if (musician.userId) {
            names[musician.userId] = musician.fullName;
          }
        }
        setAuthorNameByUserId(names);
      }
      setIncludeThirdPartyDirectedLayers(true);
    } finally {
      setIsLoadingThirdPartyDirectedLayers(false);
    }
  }, [organizationId, isAdmin, ensemble]);

  const cachedCurrentItem = itemCacheRef.current.get(itemIndex);
  const openPageLookup = useMemo(() => {
    if (!currentItem || online || !currentItem.referenceKind || !cachedCurrentItem) {
      return undefined;
    }
    if (currentItem.referenceKind === 'toc' && currentItem.pieceFileTocEntryId) {
      const entry = cachedCurrentItem.tocEntries.find(
        (item) => item.id === currentItem.pieceFileTocEntryId,
      );
      if (entry) {
        return { tocTargetPage: entry.targetPageNumber };
      }
    }
    if (currentItem.referenceKind === 'shortcut' && currentItem.navigationShortcutId) {
      const shortcut = cachedCurrentItem.navigationShortcuts.find(
        (item) => item.id === currentItem.navigationShortcutId,
      );
      if (shortcut) {
        return { shortcutTargetPage: shortcut.targetPageNumber };
      }
    }
    return undefined;
  }, [currentItem, online, cachedCurrentItem]);
  const startPage = currentItem
    ? resolvePlaylistItemOpenPage(currentItem, openPageLookup)
    : null;
  const waitingForLocalReference =
    !online &&
    (currentItem?.referenceKind === 'toc' || currentItem?.referenceKind === 'shortcut') &&
    !cachedCurrentItem;

  const showBlockingLoading =
    waitingForLocalReference || ((isLoadingPlaylist || isLoadingItem) && !cachedCurrentItem);

  scoreVisibleRef.current =
    !showBlockingLoading &&
    !error &&
    !itemFailure &&
    !skipUnavailable &&
    Boolean(currentItem && (downloadUrl || cachedCurrentItem?.pdfDocument));

  // A página de abertura não muda depois: a conexão que volta ou a lista que muda levariam
  // o leitor de volta ao começo.
  const openKey = [currentItem?.id, navState.initialPage, navState.direction].join('|');
  if (!showBlockingLoading && openPageRef.current.key !== openKey) {
    openPageRef.current = { key: openKey, page: navState.initialPage ?? startPage ?? 1 };
  }

  const downloadProgressRef = useRef<(loaded: number, total: number) => void>(() => {});

  const { progress: readerLoadProgress, reportDownloadProgress } =
    useHybridLoadProgress(showBlockingLoading);

  downloadProgressRef.current = reportDownloadProgress;

  const reportItemDownloadProgress = useCallback((loaded: number, total: number) => {
    downloadProgressRef.current(loaded, total);
  }, []);

  useEffect(() => {
    if (!organizationId || !currentItem?.pieceId || !online) {
      setPieceDetailForInfo(null);
      return;
    }

    let cancelled = false;

    void repertoire.getPiece(organizationId, currentItem.pieceId).then((result) => {
      if (!cancelled) {
        setPieceDetailForInfo(result.ok ? result.value : null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [organizationId, currentItem?.pieceId, online, repertoire]);

  const lessonGateState = usePieceLessonGate({
    organizationId: organizationId ?? null,
    pieceId: currentItem?.pieceId ?? null,
    piece: pieceDetailForInfo,
    isAdmin,
    userId: userId ?? null,
    online,
  });
  const lessonGate = lessonGateState.gate;
  const lessonLock = useMemo(
    () =>
      lessonGate && currentItem?.pieceFileId
        ? { gate: lessonGate, pieceFileId: currentItem.pieceFileId }
        : null,
    [lessonGate, currentItem?.pieceFileId],
  );

  const backTo = useMemo(() => {

    if (!orgSlug || !playlistId) {

      return readingPlaylistsPath(orgSlug ?? '');

    }

    if (!online) {

      return readingPlaylistsPath(orgSlug);

    }

    if (playlist?.sourceEventId) {

      return eventPath(orgSlug, playlist.sourceEventId);

    }

    return readingPlaylistEditPath(orgSlug, playlistId);

  }, [orgSlug, playlistId, playlist?.sourceEventId, online]);

  const closeReader = useGoBack(backTo);

  useEffect(() => {
    return () => {
      activeItemLoadRef.current += 1;
      itemLoadAbortRef.current?.abort();
    };
  }, []);



  /** Troca a lista em volta da partitura aberta: ela continua aberta, na página em que está. */
  const showNewPlaylist = useCallback(
    (next: ReadingPlaylistDetail, options: { keepPosition?: boolean } = {}) => {
      const current = playlistRef.current;
      if (!current) {
        return;
      }
      const index = itemIndexRef.current;
      const found = findSetlistEntry(current, index, next);
      const target = options.keepPosition
        ? index
        : found >= 0
          ? found
          : Math.max(0, Math.min(index, next.items.length - 1));

      itemCacheRef.current = itemCacheRef.current.moved((old) =>
        findSetlistEntry(current, old, next),
      );
      const kept = keepSetlistItemIds(current, next);
      playlistRef.current = kept;
      setPlaylist(kept);
      setPendingPlaylist(null);

      if (target !== index && orgSlug && playlistId) {
        setIndexShift({ from: routeIndexRef.current, to: target });
        const state = locationStateRef.current;
        const returnTo = readReturnTo(state);
        navigate(readingPlaylistReaderPath(orgSlug, playlistId, target), {
          replace: true,
          // A página de abertura só vale para a partitura que já estava aberta.
          state: found >= 0 ? state : returnTo ? { returnTo } : {},
        });
      }
    },
    [navigate, orgSlug, playlistId],
  );

  const loadPlaylist = useCallback(async () => {
    if (!organizationId || !userId || !playlistId) {
      setIsLoadingPlaylist(false);
      return;
    }
    const generation = ++playlistLoadRef.current;
    const isCurrent = () => generation === playlistLoadRef.current;

    // 1. O que está salvo no aparelho, na hora.
    if (!playlistRef.current) {
      const cached = await offline.getCachedReadingPlaylist(playlistId).catch(() => null);
      if (!isCurrent()) {
        return;
      }
      if (cached && cached.organizationId === organizationId && cached.ownerUserId === userId) {
        playlistRef.current = cached;
        setError(null);
        setPlaylist(cached);
        setIsLoadingPlaylist(false);
      } else if (connection === 'offline') {
        setError(
          'Setlist não disponível offline. Com conexão, as partituras são salvas automaticamente neste dispositivo.',
        );
        setIsLoadingPlaylist(false);
      } else {
        setError(null);
        setIsLoadingPlaylist(true);
      }
    }

    // 2. O servidor, quando ele responder.
    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const result = await repertoire.getReadingPlaylist(organizationId, playlistId, userId);
    if (!isCurrent()) {
      return;
    }
    const current = playlistRef.current;
    if (!result.ok) {
      if (!current) {
        setError(readingPlaylistErrorMessage(result.error));
        setIsLoadingPlaylist(false);
      } else if (result.error === 'not_found') {
        setIsRemoved(true);
      }
      return;
    }

    const next = result.value;
    setIsRemoved(false);
    const changed =
      !current || compareViews(describeSetlist(current), describeSetlist(next)).kind !== 'same';
    if (!current) {
      playlistRef.current = next;
      setError(null);
      setPlaylist(next);
      setIsLoadingPlaylist(false);
    } else if (!changed) {
      setPendingPlaylist(null);
    } else if (scoreVisibleRef.current) {
      // Partitura aberta nunca troca sozinha: espera o "Mostrar".
      setPendingPlaylist(next);
    } else {
      showNewPlaylist(next, { keepPosition: itemIndexRef.current === 0 });
    }

    void offline.saveReadingPlaylistToCopy(next).catch(() => {});
    if (changed || !downloadedRef.current) {
      downloadedRef.current = true;
      void offline.cacheReadingPlaylistForOffline(organizationId, playlistId, userId);
    }
  }, [
    organizationId,
    userId,
    playlistId,
    repertoire,
    offline,
    connection,
    canAskServer,
    showNewPlaylist,
  ]);

  useEffect(() => {
    sectionLeadsLoadedRef.current = false;
    itemCacheRef.current = new PlaylistItemCache();
    playlistRef.current = null;
    downloadedRef.current = false;
    setPlaylist(null);
    setPendingPlaylist(null);
    setIndexShift(null);
    setIsRemoved(false);
    setIsLoadingPlaylist(true);
    setIsLoadingItem(true);
    setError(null);
  }, [organizationId, playlistId, userId]);

  useEffect(() => {
    void loadPlaylist();
  }, [loadPlaylist]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadPlaylist);

  const loadSectionLeads = useCallback(async () => {

    if (!organizationId || !userId || sectionLeadsLoadedRef.current) {

      return;

    }



    const musicianResult = await ensemble.getMyMusician(organizationId, userId);

    const assignmentsResult = musicianResult.ok
      ? await ensemble.listAssignmentsForMusician(organizationId, musicianResult.value.id)
      : null;

    if (!musicianResult.ok) {
      const viewer = { userId, myMusicianId: null, memberGroupIds: [] };
      setViewerContext((current) =>
        current && annotationViewerContextsEqual(current, viewer) ? current : viewer,
      );
      return;
    }

    if (!assignmentsResult?.ok) {
      const viewer = {
        userId,
        myMusicianId: musicianResult.value.id,
        memberGroupIds: [],
      };
      setViewerContext((current) =>
        current && annotationViewerContextsEqual(current, viewer) ? current : viewer,
      );
      return;
    }



    const leads: SectionLeadOption[] = [];

    const seen = new Set<string>();

    for (const assignment of assignmentsResult.value) {

      if (

        assignment.ensembleRole !== 'section_lead' ||

        !assignment.sectionId ||

        seen.has(assignment.sectionId)

      ) {

        continue;

      }

      seen.add(assignment.sectionId);

      leads.push({

        id: assignment.sectionId,

        name: assignment.sectionName ?? 'Naipe',

        groupName: assignment.groupName,

      });

    }

    setSectionLeadOptions(leads);

    const viewer = {
      userId,
      myMusicianId: musicianResult.value.id,
      memberGroupIds: [...new Set(assignmentsResult.value.map((assignment) => assignment.groupId))],
    };
    setViewerContext((current) =>
      current && annotationViewerContextsEqual(current, viewer) ? current : viewer,
    );

    sectionLeadsLoadedRef.current = true;

  }, [organizationId, userId, ensemble]);



  const loadItemAtIndex = useCallback(

    async (index: number, options?: { showLoading?: boolean }) => {

      if (!organizationId || !playlist) {

        return null;

      }

      const loadId = ++activeItemLoadRef.current;

      setItemFailure(null);

      itemLoadAbortRef.current?.abort();

      const abortController = new AbortController();

      itemLoadAbortRef.current = abortController;

      const isActive = () => loadId === activeItemLoadRef.current;



      const item = playlist.items[index];

      if (!item) {

        return null;

      }



      if (!isPlaylistItemAvailable(item)) {

        if (!isActive()) {

          return null;

        }

        setDownloadUrl(null);

        setAnnotations([]);

        setNavigationShortcuts([]);

        setTocEntries([]);

        setSkipUnavailable(true);

        setIsLoadingItem(false);

        return null;

      }



      const cached = itemCacheRef.current.get(index);

      if (cached) {

        if (!isActive()) {

          return cached;

        }

        setDownloadUrl(cached.downloadUrl);

        setAnnotations(cached.annotations);

        setNavigationShortcuts(cached.navigationShortcuts);

        setTocEntries(cached.tocEntries);


        setSkipUnavailable(false);

        setIsLoadingItem(false);

        return cached;

      }



      if (options?.showLoading !== false) {

        setIsLoadingItem(true);

      }

      setSkipUnavailable(false);



      const result = await itemCacheRef.current.load(
        index,
        () =>
          loadPlaylistItemData(
            offline,
            organizationId,
            item,
            () => viewerContextRef.current ?? undefined,
            () => annotationReadingOptionsRef.current,
            reportItemDownloadProgress,
            abortController.signal,
          ),
        abortController.signal,
      );



      if (!isActive() || abortController.signal.aborted) {

        return result;

      }



      if (!result) {

        if (abortController.signal.aborted) {

          return null;

        }

        setDownloadUrl(null);

        setAnnotations([]);

        setSkipUnavailable(false);

        setItemFailure(

          itemCacheRef.current.failureFor(index) ??

            (online ? { reason: 'unknown' } : { reason: 'offline_not_cached' }),

        );

        setIsLoadingItem(false);

        return null;

      }



      setDownloadUrl(result.downloadUrl);

      setAnnotations(result.annotations);

      const viewer = viewerContextRef.current;
      if (viewer) {
        const setsResult = await offline.listAnnotationSetsForReading(
          organizationId,
          item.pieceFileId,
          viewer,
          annotationReadingOptionsRef.current,
        );
        if (!isActive()) {
          return result;
        }
        if (setsResult.ok) {
          setAnnotationSets(setsResult.value);
        }
      }

      setNavigationShortcuts(result.navigationShortcuts);

      setTocEntries(result.tocEntries);


      setSkipUnavailable(false);

      setIsLoadingItem(false);

      return result;

    },

    [
      organizationId,
      playlist,
      offline,
      online,
      reportItemDownloadProgress,
    ],

  );



  useEffect(() => {

    if (!playlist || !organizationId) {

      return;

    }



    if (itemIndex < 0 || itemIndex >= playlist.items.length) {

      setError('Item não encontrado no setlist. Volte e selecione outra partitura.');

      setIsLoadingItem(false);

      return;

    }



    sequentialSkipRef.current = navState.sequential

      ? { direction: navState.direction ?? 'next' }

      : null;



    async function load() {

      setError(null);

      if (online) {

        void loadSectionLeads();

      }



      const hasCachedItem = Boolean(itemCacheRef.current.get(itemIndex));

      await loadItemAtIndex(itemIndex, { showLoading: !hasCachedItem });

    }



    void load();

  }, [

    playlist,

    org?.id,

    itemIndex,

    loadItemAtIndex,

    loadSectionLeads,

    online,

    navState.sequential,

    navState.direction,

    includeThirdPartyDirectedLayers,

  ]);



  useEffect(() => {

    if (!playlist || !organizationId) {

      return;

    }



    for (const offset of [-1, 1]) {

      const index = itemIndex + offset;

      if (index < 0 || index >= playlist.items.length) {

        continue;

      }

      const item = playlist.items[index];

      if (!isPlaylistItemAvailable(item)) {

        continue;

      }

      itemCacheRef.current.prefetch(index, () =>
        loadPlaylistItemData(
          offline,
          organizationId,
          item,
          () => viewerContextRef.current ?? undefined,
          () => annotationReadingOptionsRef.current,
        ),
      );

    }

  }, [playlist, organizationId, itemIndex, offline]);



  useEffect(() => {
    if (!viewerContext || !organizationId || !playlist) {
      return;
    }

    const item = playlist.items[itemIndex];
    if (!item || !isPlaylistItemAvailable(item) || !itemCacheRef.current.get(itemIndex)) {
      return;
    }

    const editGeneration = annotationEditGenerationRef.current;
    let cancelled = false;

    void (async () => {
      const annotationsResult = await offline.listAnnotationsForReading(
        organizationId,
        item.pieceFileId,
        viewerContext,
        annotationReadingOptions,
      );
      if (
        cancelled ||
        !annotationsResult.ok ||
        annotationEditGenerationRef.current !== editGeneration ||
        activeReaderItemRef.current.index !== itemIndex ||
        activeReaderItemRef.current.pieceFileId !== item.pieceFileId
      ) {
        return;
      }

      itemCacheRef.current.updateAnnotations(itemIndex, () => annotationsResult.value);
      setAnnotations(annotationsResult.value);

      const setsResult = await offline.listAnnotationSetsForReading(
        organizationId,
        item.pieceFileId,
        viewerContext,
        annotationReadingOptions,
      );
      if (
        cancelled ||
        annotationEditGenerationRef.current !== editGeneration ||
        activeReaderItemRef.current.index !== itemIndex ||
        activeReaderItemRef.current.pieceFileId !== item.pieceFileId
      ) {
        return;
      }
      if (setsResult.ok) {
        setAnnotationSets(setsResult.value);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [viewerContext, annotationReadingOptions, itemIndex, organizationId, playlist, offline]);



  const applyAnnotationChangeForItem = useCallback(
    (
      target: { index: number; pieceFileId: string },
      updater: (current: PdfAnnotation[]) => PdfAnnotation[],
    ) => {
      annotationEditGenerationRef.current += 1;
      itemCacheRef.current.updateAnnotations(target.index, updater);
      setAnnotations((current) => {
        const active = activeReaderItemRef.current;
        if (active.index !== target.index || active.pieceFileId !== target.pieceFileId) {
          return current;
        }
        return updater(current);
      });
    },
    [],
  );



  const goToItem = useCallback(

    (

      index: number,

      options?: {

        page?: number;

        direction?: 'next' | 'prev';

        sequential?: boolean;

      },

    ) => {

      if (!orgSlug || !playlistId) {

        return;

      }

      const returnTo = readReturnTo(location.state);

      navigate(readingPlaylistReaderPath(orgSlug, playlistId, index), {

        state: {

          initialPage: options?.page,

          direction: options?.direction,

          sequential: options?.sequential,

          ...(returnTo ? { returnTo } : {}),

        },

        replace: true,

      });

    },

    [navigate, orgSlug, playlistId, location.state],

  );



  const continueToNextItem = useCallback(() => {

    if (!playlist) {

      return;

    }

    const nextIndex = findNextAvailableIndex(playlist, itemIndex);

    if (nextIndex === null) {

      return;

    }

    goToItem(nextIndex, {

      direction: 'next',

      sequential: true,

    });

  }, [playlist, itemIndex, goToItem]);



  const continueToPreviousItem = useCallback(async () => {

    if (!playlist || !organizationId) {

      return;

    }

    const previousIndex = findPreviousAvailableIndex(playlist, itemIndex);

    if (previousIndex === null) {

      return;

    }



    const cached = await itemCacheRef.current.load(previousIndex, () =>

      loadPlaylistItemData(
        offline,
        organizationId,
        playlist.items[previousIndex],
        () => viewerContextRef.current ?? undefined,
        () => annotationReadingOptionsRef.current,
      ),

    );

    const lastPage = resolvePlaylistItemLastPage(
      playlist.items[previousIndex],
      cached?.numPages ?? 1,
    );



    goToItem(previousIndex, {

      page: lastPage,

      direction: 'prev',

      sequential: true,

    });

  }, [playlist, organizationId, itemIndex, goToItem, offline]);



  useEffect(() => {

    if (!skipUnavailable || !sequentialSkipRef.current || !playlist) {

      return;

    }



    const { direction } = sequentialSkipRef.current;

    sequentialSkipRef.current = null;



    if (direction === 'next') {

      const nextIndex = findNextAvailableIndex(playlist, itemIndex);

      if (nextIndex !== null) {

        goToItem(nextIndex, {

          direction: 'next',

          sequential: true,

        });

      }

      return;

    }



    const previousIndex = findPreviousAvailableIndex(playlist, itemIndex);

    if (previousIndex !== null) {

      void continueToPreviousItem();

    }

  }, [skipUnavailable, playlist, itemIndex, goToItem, continueToPreviousItem]);



  useEffect(() => {

    if (!organizationId || !currentItem?.pieceId || !online) {

      setAccessibleAudios([]);

      setAudioParts([]);

      setActiveAudio(null);

      setAudioUrl(null);

      return;

    }



    let cancelled = false;



    void loadPieceViewerAudioContext({

      repertoire,

      ensemble,

      organizationId,

      pieceId: currentItem.pieceId,

      isAdmin,

      userId,

      online,

    }).then((context) => {

      if (cancelled) {

        return;

      }

      setAccessibleAudios(context?.audios ?? []);

      setAudioParts(context?.parts ?? []);

      setActiveAudio(null);

      setAudioUrl(null);

    });



    return () => {

      cancelled = true;

    };

  }, [organizationId, currentItem?.pieceId, online, isAdmin, userId, repertoire, ensemble]);



  const handleSelectAudio = useCallback(

    async (selected: PieceFileWithLinks) => {

      if (!organizationId || !currentItem?.pieceId) {

        return;

      }



      setActiveAudio(selected);

      setAudioUrl(null);



      const result = await repertoire.getPieceFileDownloadUrl(

        organizationId,

        currentItem.pieceId,

        selected.id,

      );

      if (!result.ok) {

        setActiveAudio(null);

        return;

      }



      setAudioUrl(result.value);

    },

    [organizationId, currentItem?.pieceId, repertoire],

  );



  const handleCloseAudio = useCallback(() => {

    setActiveAudio(null);

    setAudioUrl(null);

  }, []);



  const handleAnnotationCreateMany = useCallback(
    async (inputs: Array<Omit<CreatePdfAnnotationInput, 'pieceFileId'>>) => {
      if (!organizationId || !userId || !currentItem?.pieceId || inputs.length === 0) {
        return null;
      }

      if (
        !online
        && inputs.some((input) => input.layer === 'section' || input.layer === 'directed')
      ) {
        return null;
      }

      const target = {
        index: itemIndex,
        pieceId: currentItem.pieceId,
        pieceFileId: currentItem.pieceFileId,
      };

      const result = await offline.createPieceFileAnnotations(
        organizationId,
        target.pieceId,
        userId,
        inputs.map((input) => ({
          ...input,
          pieceFileId: target.pieceFileId,
        })),
      );

      if (!result.ok) {
        return null;
      }

      applyAnnotationChangeForItem(
        { index: target.index, pieceFileId: target.pieceFileId },
        (current) => [...current, ...result.value],
      );
      return result.value;
    },
    [organizationId, userId, currentItem, itemIndex, offline, online, applyAnnotationChangeForItem],
  );



  const handleAnnotationDelete = useCallback(

    async (annotationId: string) => {

      if (!organizationId || !currentItem) {

        return;

      }

      const target = { index: itemIndex, pieceFileId: currentItem.pieceFileId };

      const result = await offline.deletePieceFileAnnotation(

        organizationId,

        target.pieceFileId,

        annotationId,

      );

      if (!result.ok) {

        return;

      }

      applyAnnotationChangeForItem(target, (current) =>
        current.filter((annotation) => annotation.id !== annotationId),
      );

    },

    [organizationId, currentItem, itemIndex, offline, applyAnnotationChangeForItem],

  );



  const handleAnnotationUpdate = useCallback(

    async (annotationId: string, input: import('@/domain/repertoire').UpdatePdfAnnotationInput) => {

      if (!organizationId || !currentItem) {

        return null;

      }

      const target = { index: itemIndex, pieceFileId: currentItem.pieceFileId };

      const result = await offline.updatePieceFileAnnotation(

        organizationId,

        target.pieceFileId,

        annotationId,

        input,

      );

      if (!result.ok) {

        return null;

      }

      applyAnnotationChangeForItem(target, (current) =>
        current.map((annotation) =>
          annotation.id === annotationId ? result.value : annotation,
        ),
      );

      return result.value;

    },

    [organizationId, currentItem, itemIndex, offline, applyAnnotationChangeForItem],

  );



  useEffect(() => {

    if (!organizationId || !userId) {

      setCanEditDirectedLayer(false);

      setAssociableGroups([]);

      setAssociableMusicians([]);

      return;

    }

    const resolvedOrganizationId = organizationId;
    const resolvedUserId = userId;

    async function loadAudience() {

      const audienceResult = online

        ? await agenda.listAssociableAudience(resolvedOrganizationId, resolvedUserId)

        : null;

      const cachedAudience = online

        ? null

        : await offline.getCachedAssociableAudience(resolvedOrganizationId, resolvedUserId);



      if (audienceResult?.ok) {

        setCanEditDirectedLayer(isAdmin || audienceResult.value.isGroupWriter);

        setAssociableGroups(audienceResult.value.groups);

        setAssociableMusicians(

          audienceResult.value.musicians.map((musician) => ({

            id: musician.id,

            name: musician.name,

            partNames: musician.partNames,

          })),

        );

      } else if (cachedAudience) {

        setCanEditDirectedLayer(isAdmin || cachedAudience.isGroupWriter);

        setAssociableGroups(cachedAudience.groups);

        setAssociableMusicians(

          cachedAudience.musicians.map((musician) => ({

            id: musician.id,

            name: musician.name,

            partNames: musician.partNames,

          })),

        );

      }

    }



    void loadAudience();

  }, [organizationId, userId, online, agenda, offline, isAdmin]);



  const audienceLookup = useMemo(
    () => ({
      groups: associableGroups,
      musicians: associableMusicians.map((musician) => ({
        id: musician.id,
        name: musician.name,
      })),
    }),
    [associableGroups, associableMusicians],
  );

  const playlistSourceAudience = useMemo(
    () => normalizeSourceEventAudience(playlist?.sourceEventAudience ?? null),
    [playlist?.sourceEventAudience],
  );

  // Modo aula = camadas dirigidas para a audiência da aula; só existe para quem cria camadas
  // dirigidas. Aluno não vê o chip de audiência nem o aviso de "sem camada".
  const lessonMode = Boolean(playlistSourceAudience) && canEditDirectedLayer;

  useEffect(() => {
    if (!playlist?.id || !playlistSourceAudience) {
      setLessonSession(null);
      return;
    }

    const stored = loadPlaylistLessonSession(playlist.id);
    if (stored) {
      setLessonSession(stored);
      return;
    }

    setLessonSession(createInitialLessonSession(playlistSourceAudience));
  }, [playlist?.id, playlistSourceAudience]);

  useEffect(() => {
    if (!playlist?.id || !lessonSession) {
      return;
    }
    savePlaylistLessonSession(playlist.id, lessonSession);
  }, [playlist?.id, lessonSession]);

  const lessonAudienceLabelLookup = useMemo(
    () => ({
      musicians: associableMusicians.map((musician) => ({
        id: musician.id,
        name: musician.name,
      })),
      groups: associableGroups,
    }),
    [associableMusicians, associableGroups],
  );

  const lessonAudiencePresets = useMemo((): LessonAudiencePreset[] => {
    if (!playlistSourceAudience) {
      return [];
    }

    const presets: LessonAudiencePreset[] = [
      {
        id: 'full',
        label: formatSourceEventAudienceLabel(playlistSourceAudience, lessonAudienceLabelLookup),
        audience: {
          musicianIds: [...playlistSourceAudience.musicianIds],
          groupIds: [...playlistSourceAudience.groupIds],
        },
      },
    ];

    for (const musicianId of playlistSourceAudience.musicianIds) {
      const musicianName =
        associableMusicians.find((musician) => musician.id === musicianId)?.name ?? 'Aluno';
      presets.push({
        id: `musician:${musicianId}`,
        label: musicianName,
        audience: { musicianIds: [musicianId], groupIds: [] },
      });
    }

    if (
      playlistSourceAudience.groupIds.length > 0 &&
      playlistSourceAudience.musicianIds.length > 0
    ) {
      presets.push({
        id: 'groups-only',
        label: formatSourceEventAudienceLabel(
          { musicianIds: [], groupIds: playlistSourceAudience.groupIds },
          lessonAudienceLabelLookup,
        ),
        audience: { musicianIds: [], groupIds: [...playlistSourceAudience.groupIds] },
      });
    }

    return presets;
  }, [playlistSourceAudience, associableMusicians, lessonAudienceLabelLookup]);

  const sessionAudience = lessonSession?.audience ?? playlistSourceAudience;

  const directedSetOptions = useMemo((): DirectedSetOption[] => {
    const audience = normalizeSourceEventAudience(sessionAudience ?? null);
    const options = annotationSets.map((set) => {
      const isThirdParty = Boolean(userId && set.authorUserId !== userId);
      return {
        id: set.id,
        label: formatAnnotationSetLabel(resolveAnnotationSetAudience(set, audienceLookup)),
        authorLabel: isThirdParty
          ? authorNameByUserId[set.authorUserId] ?? 'Autor desconhecido'
          : undefined,
        canEdit: Boolean(userId && set.authorUserId === userId),
        matchesLessonAudience: audience
          ? annotationSetMatchesLessonSession(set, audience)
          : false,
      };
    });

    return options.sort((left, right) => {
      const leftLesson = left.matchesLessonAudience ? 0 : 1;
      const rightLesson = right.matchesLessonAudience ? 0 : 1;
      if (leftLesson !== rightLesson) {
        return leftLesson - rightLesson;
      }
      return left.label.localeCompare(right.label, 'pt-BR', { sensitivity: 'base' });
    });
  }, [annotationSets, userId, audienceLookup, authorNameByUserId, sessionAudience]);

  const directedLayerAutoVisibleSetIds = useMemo(() => {
    const audience = normalizeSourceEventAudience(sessionAudience ?? null);
    if (!audience) {
      return [];
    }
    return matchDirectedAnnotationSetIds(annotationSets, audience);
  }, [annotationSets, sessionAudience]);

  const lessonAudienceLabel = useMemo(() => {
    const audience = normalizeSourceEventAudience(sessionAudience ?? null);
    if (!audience) {
      return '';
    }
    return formatSourceEventAudienceLabel(audience, lessonAudienceLabelLookup);
  }, [sessionAudience, lessonAudienceLabelLookup]);

  const rememberDirectedLayer = useCallback((set: AnnotationSet) => {
    const fingerprint = annotationSetAudienceFingerprint(set);
    setLessonSession((current) => {
      if (!current) {
        return current;
      }
      if (current.rememberedFingerprint && fingerprintsEqual(current.rememberedFingerprint, fingerprint)) {
        return current;
      }
      return { ...current, rememberedFingerprint: fingerprint };
    });
  }, []);

  const applyLessonDirectedLayer = useCallback(
    async (options?: { forceCreate?: boolean }) => {
      if (!lessonMode || !lessonSession) {
        return;
      }

      const audience = normalizeSourceEventAudience(lessonSession.audience);
      const pieceFileId = currentItem?.pieceFileId;
      if (!audience || !pieceFileId || !organizationId || !userId || !currentItem?.pieceId) {
        return;
      }

      const pick = pickDirectedAnnotationSetForLesson(
        annotationSets,
        audience,
        userId,
        lessonSession.rememberedFingerprint,
      );

      if (pick.kind === 'picked') {
        setMissingLessonLayer(false);
        setDisambiguationSetIds(null);
        const pickedSet = annotationSets.find((set) => set.id === pick.setId);
        if (pickedSet) {
          rememberDirectedLayer(pickedSet);
        }
        setDirectedSetSelectRequest({ id: pick.setId, nonce: Date.now() });
        return;
      }

      if (pick.kind === 'ambiguous') {
        setDisambiguationSetIds(pick.setIds);
        setMissingLessonLayer(false);
        return;
      }

      if (!canEditDirectedLayer) {
        setMissingLessonLayer(true);
        return;
      }

      if (!lessonSession.autoEnsureLayers && !options?.forceCreate) {
        setMissingLessonLayer(true);
        return;
      }

      const inFlightKey = pieceFileId;
      if (ensureLessonLayerInFlightRef.current === inFlightKey) {
        return;
      }
      ensureLessonLayerInFlightRef.current = inFlightKey;
      setIsEnsuringLessonLayer(true);

      const result = await offline.createAnnotationSet(
        organizationId,
        currentItem.pieceId,
        userId,
        {
          pieceFileId,
          title: defaultLessonDirectedLayerTitle(lessonAudienceLabel),
          musicianIds: audience.musicianIds,
          groupIds: audience.groupIds,
        },
        audienceLookup,
      );

      setIsEnsuringLessonLayer(false);
      ensureLessonLayerInFlightRef.current = null;

      if (!result.ok) {
        setMissingLessonLayer(true);
        return;
      }

      setAnnotationSets((current) => [...current, result.value]);
      setMissingLessonLayer(false);
      rememberDirectedLayer(result.value);
      setDirectedSetSelectRequest({ id: result.value.id, nonce: Date.now() });
    },
    [
      annotationSets,
      audienceLookup,
      canEditDirectedLayer,
      currentItem,
      lessonAudienceLabel,
      lessonMode,
      lessonSession,
      offline,
      organizationId,
      rememberDirectedLayer,
      userId,
    ],
  );

  useEffect(() => {
    if (!lessonMode || !lessonSession || isLoadingItem) {
      return;
    }

    const pieceFileId = currentItem?.pieceFileId;
    if (!pieceFileId) {
      return;
    }

    const syncKey = [
      pieceFileId,
      lessonSession.audience.musicianIds.join(','),
      lessonSession.audience.groupIds.join(','),
      lessonSession.autoEnsureLayers ? '1' : '0',
      annotationSets.map((set) => set.id).join(','),
    ].join('|');

    if (lessonSyncKeyRef.current === syncKey) {
      return;
    }
    lessonSyncKeyRef.current = syncKey;
    void applyLessonDirectedLayer();
  }, [
    annotationSets,
    applyLessonDirectedLayer,
    currentItem?.pieceFileId,
    isLoadingItem,
    lessonMode,
    lessonSession,
  ]);

  const handleActiveDirectedSetChange = useCallback(
    (setId: string | null) => {
      if (!setId || !lessonSession) {
        return;
      }
      const set = annotationSets.find((entry) => entry.id === setId);
      if (!set || set.authorUserId !== userId) {
        return;
      }
      rememberDirectedLayer(set);
    },
    [annotationSets, lessonSession, rememberDirectedLayer, userId],
  );

  const handleAnnotatingChange = useCallback(
    (isAnnotating: boolean) => {
      if (!lessonMode || !isAnnotating || !missingLessonLayer) {
        return;
      }
      void applyLessonDirectedLayer({ forceCreate: true });
    },
    [applyLessonDirectedLayer, lessonMode, missingLessonLayer],
  );

  const handleLessonDisambiguationPick = useCallback(
    (setId: string) => {
      const set = annotationSets.find((entry) => entry.id === setId);
      if (set) {
        rememberDirectedLayer(set);
      }
      setDisambiguationSetIds(null);
      setDirectedSetSelectRequest({ id: setId, nonce: Date.now() });
    },
    [annotationSets, rememberDirectedLayer],
  );

  const editingSet = editingSetId
    ? annotationSets.find((set) => set.id === editingSetId) ?? null
    : null;

  const editableAnnotationSets = useMemo(
    () => annotationSets.filter((set) => Boolean(userId && set.authorUserId === userId)),
    [annotationSets, userId],
  );

  const openDirectedSetCreate = useCallback(() => {
    setDirectedSetManageModalOpen(false);
    setDirectedSetModalMode('create');
    setEditingSetId(null);
    setDirectedSetModalOpen(true);
  }, []);

  const openDirectedSetEdit = useCallback((set: AnnotationSet) => {
    setDirectedSetManageModalOpen(false);
    setDirectedSetModalMode('edit');
    setEditingSetId(set.id);
    setDirectedSetModalOpen(true);
  }, []);

  const handleDirectedSetDelete = useCallback(
    async (setId: string) => {
      if (!organizationId || !currentItem?.pieceFileId) {
        return false;
      }

      const target = { index: itemIndex, pieceFileId: currentItem.pieceFileId };

      const result = await offline.deleteAnnotationSet(
        organizationId,
        target.pieceFileId,
        setId,
      );
      if (!result.ok) {
        return false;
      }

      setAnnotationSets((current) => current.filter((set) => set.id !== setId));
      applyAnnotationChangeForItem(target, (current) =>
        current.filter((annotation) => annotation.annotationSetId !== setId),
      );
      if (editingSetId === setId) {
        setEditingSetId(null);
        setDirectedSetModalOpen(false);
      }
      return true;
    },
    [organizationId, currentItem, itemIndex, offline, editingSetId, applyAnnotationChangeForItem],
  );

  const handleDirectedSetSubmit = useCallback(

    async (input: CreateAnnotationSetInput | UpdateAnnotationSetInput) => {

      if (!organizationId || !userId || !currentItem?.pieceId) {

        return false;

      }

      if (directedSetModalMode === 'create') {
        const result = await offline.createAnnotationSet(
          organizationId,
          currentItem.pieceId,
          userId,
          {
            ...(input as CreateAnnotationSetInput),
            pieceFileId: currentItem.pieceFileId,
          },
          audienceLookup,
        );

        if (!result.ok) {
          return false;
        }

        setAnnotationSets((current) => [...current, result.value]);
        if (lessonMode) {
          rememberDirectedLayer(result.value);
        }
        setDirectedSetSelectRequest({ id: result.value.id, nonce: Date.now() });
        setMissingLessonLayer(false);
        return true;
      }

      if (!editingSetId) {
        return false;
      }

      const result = await offline.updateAnnotationSet(organizationId, editingSetId, input);
      if (!result.ok) {
        return false;
      }

      setAnnotationSets((current) =>
        current.map((set) => (set.id === editingSetId ? result.value : set)),
      );
      return true;

    },

    [
      organizationId,
      userId,
      currentItem,
      offline,
      audienceLookup,
      directedSetModalMode,
      editingSetId,
      lessonMode,
      rememberDirectedLayer,
    ],

  );

  useEffect(() => {
    lessonSyncKeyRef.current = null;
  }, [lessonSession?.audience, lessonSession?.autoEnsureLayers]);



  useEffect(() => {

    if (!organizationId || !userId || !currentItem?.pieceId) {

      setCanManageNavigationShortcuts(false);

      return;

    }

    const resolvedOrganizationId = organizationId;
    const resolvedUserId = userId;
    const pieceId = currentItem.pieceId;

    if (isAdmin) {

      setCanManageNavigationShortcuts(true);

      return;

    }



    let cancelled = false;



    async function loadManageAccess() {

      const pieceResult = await repertoire.getPiece(resolvedOrganizationId, pieceId);

      if (cancelled || !pieceResult.ok) {

        setCanManageNavigationShortcuts(false);

        return;

      }



      const musicianResult = await ensemble.getMyMusician(resolvedOrganizationId, resolvedUserId);

      let assignments: AssignmentWithDetails[] = [];

      if (musicianResult.ok) {

        const assignmentsResult = await ensemble.listAssignmentsForMusician(

          resolvedOrganizationId,

          musicianResult.value.id,

        );

        if (assignmentsResult.ok) {

          assignments = assignmentsResult.value;

        }

      }



      const sectionPartIds = new Set<string>();

      for (const assignment of assignments) {

        if (assignment.ensembleRole !== 'section_lead' || !assignment.sectionId) {

          continue;

        }

        const cachedPartIdsMap = online

          ? null

          : await offline.getCachedSectionPartIdsByGroup(

              resolvedOrganizationId,

              resolvedUserId,

              assignment.groupId,

            );

        if (cachedPartIdsMap) {

          for (const partId of cachedPartIdsMap.get(assignment.sectionId) ?? []) {

            sectionPartIds.add(partId);

          }

        } else if (online) {

          const partIdsResult = await ensemble.listSectionPartIdsByGroup(

            resolvedOrganizationId,

            assignment.groupId,

          );

          if (partIdsResult.ok) {

            for (const partId of partIdsResult.value.get(assignment.sectionId) ?? []) {

              sectionPartIds.add(partId);

            }

          }

        }

      }



      if (!cancelled) {

        setCanManageNavigationShortcuts(

          resolveCanManageNavigationShortcuts({

            isAdmin: false,

            assignments,

            pieceGroupIds: pieceResult.value.groups.map((group) => group.id),

            filePartLinks: currentItem!.partLinks,

            sectionPartIdsBySectionLead: [...sectionPartIds],

          }),

        );

      }

    }



    void loadManageAccess();



    return () => {

      cancelled = true;

    };

  }, [organizationId, userId, currentItem, isAdmin, online, repertoire, ensemble, offline]);



  const handleNavigationShortcutCreate = useCallback(

    async (input: Omit<CreatePdfNavigationShortcutInput, 'pieceFileId'>) => {

      if (!organizationId || !userId || !currentItem?.pieceId) {

        return null;

      }



      const result = await offline.createPieceFileNavigationShortcut(

        organizationId,

        currentItem.pieceId,

        userId,

        {

          ...input,

          pieceFileId: currentItem.pieceFileId,

        },

      );



      if (!result.ok) {

        return null;

      }



      setNavigationShortcuts((current) =>

        [...current.filter((item) => item.id !== result.value.id), result.value].sort(

          (a, b) => a.sortOrder - b.sortOrder,

        ),

      );

      return result.value;

    },

    [organizationId, userId, currentItem, offline],

  );



  const handleNavigationShortcutUpdate = useCallback(

    async (shortcutId: string, input: UpdatePdfNavigationShortcutInput) => {

      if (!organizationId || !currentItem) {

        return null;

      }



      const result = await offline.updatePieceFileNavigationShortcut(

        organizationId,

        currentItem.pieceFileId,

        shortcutId,

        input,

      );



      if (!result.ok) {

        return null;

      }



      setNavigationShortcuts((current) =>

        current

          .map((item) => (item.id === shortcutId ? result.value : item))

          .sort((a, b) => a.sortOrder - b.sortOrder),

      );

      return result.value;

    },

    [organizationId, currentItem, offline],

  );



  const handleNavigationShortcutDelete = useCallback(

    async (shortcutId: string) => {

      if (!organizationId || !currentItem) {

        return;

      }



      const result = await offline.deletePieceFileNavigationShortcut(

        organizationId,

        currentItem.pieceFileId,

        shortcutId,

      );

      if (!result.ok) {

        return;

      }



      setNavigationShortcuts((current) => current.filter((item) => item.id !== shortcutId));

    },

    [organizationId, currentItem, offline],

  );



  const handleNavigationShortcutReorder = useCallback(

    async (orderedIds: string[]) => {

      if (!organizationId || !currentItem) {

        return;

      }



      const result = await offline.reorderPieceFileNavigationShortcuts(

        organizationId,

        currentItem.pieceFileId,

        orderedIds,

      );



      if (result.ok) {

        setNavigationShortcuts(result.value);

      }

    },

    [organizationId, currentItem, offline],

  );



  const readerRecordingContext = useMemo(
    () =>
      organizationId && currentItem
        ? {
            organizationId,
            pieceId: currentItem.pieceId,
            pieceFileId: currentItem.pieceFileId,
            titlePrefix: pieceDetailForInfo?.title ?? currentItem.pieceTitle,
          }
        : null,
    [currentItem, organizationId, pieceDetailForInfo?.title],
  );

  const practiceTaskUi = useReaderPracticeTaskUi({
    orgSlug,
    organizationId: org?.id ?? null,
    userId,
    pieceId: currentItem?.pieceId ?? null,
    pieceFileId: currentItem?.pieceFileId ?? null,
    initialTaskId: null,
    online,
    recordingContext: readerRecordingContext,
  });

  if (!orgSlug || !playlistId || !itemIndexParam) {

    return null;

  }



  if (showBlockingLoading) {

    return (

      <ReaderLayout title="Carregando…" backTo={backTo} subtitle={playlist?.name}>

        <ReaderLoadProgress progress={readerLoadProgress} onCancel={closeReader} />

      </ReaderLayout>

    );

  }



  if (itemFailure && playlist && currentItem && !error) {

    const nextAvailableIndex = findNextAvailableIndex(playlist, itemIndex);

    return (

      <ReaderLayout title={currentItem.fileTitle} backTo={backTo} subtitle={playlist.name}>

        <PieceFileOpenErrorPanel

          failure={itemFailure}

          backTo={backTo}

          backLabel="Voltar"

          onRetry={() => void loadItemAtIndex(itemIndex)}

          extraActions={

            nextAvailableIndex !== null ? (

              <button

                type="button"

                onClick={() => goToItem(nextAvailableIndex)}

                className="rounded-lg border border-border bg-bg px-4 py-2 text-sm font-medium text-text shadow-sm hover:bg-surface"

              >

                Próxima partitura

              </button>

            ) : null

          }

        />

      </ReaderLayout>

    );

  }

  if (error || !playlist || !currentItem) {

    return (

      <ReaderLayout title="Erro" backTo={backTo} subtitle={playlist?.name}>

        <div className="space-y-4 p-4">

          <p className="text-sm text-red-600">{error ?? 'Não foi possível abrir a partitura.'}</p>

          <BackLink

            fallbackTo={backTo}

            className="text-sm font-medium text-primary hover:underline"

          >

            Voltar

          </BackLink>

        </div>

      </ReaderLayout>

    );

  }



  if (skipUnavailable && !navState.sequential) {

    return (

      <ReaderLayout

        title={currentItem.fileTitle}

        backTo={backTo}

        subtitle={playlist.name}

      >

        <PieceFileOpenErrorPanel

          failure={{ reason: currentItem.pieceDeleted ? 'piece_deleted' : 'file_not_found' }}

          backTo={backTo}

          backLabel="Voltar"

          extraActions={

            findNextAvailableIndex(playlist, itemIndex) !== null ? (

              <button

                type="button"

                onClick={() => {

                  const nextIndex = findNextAvailableIndex(playlist, itemIndex);

                  if (nextIndex !== null) {

                    goToItem(nextIndex);

                  }

                }}

                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-90"

              >

                Próxima partitura

              </button>

            ) : null

          }

        />

      </ReaderLayout>

    );

  }



  if (!downloadUrl && !cachedCurrentItem?.pdfDocument) {

    return (

      <ReaderLayout title="Erro" backTo={backTo} subtitle={playlist.name}>

        <p className="p-4 text-sm text-red-600">Não foi possível carregar o arquivo.</p>

      </ReaderLayout>

    );

  }



  const partLabel =
    currentItem.partLinks.length > 0 && catalogParts.length > 0
      ? formatPartLinks(currentItem.partLinks, catalogParts)
      : null;

  const openItemLeft =
    pendingPlaylist !== null && findSetlistEntry(playlist, itemIndex, pendingPlaylist) < 0;

  const openPlaylistItems = () => {
    // Quem abre a lista quer vê-la atual; só espera se a partitura aberta saiu dela.
    if (pendingPlaylist && !openItemLeft) {
      showNewPlaylist(pendingPlaylist);
    }
    setPlaylistItemsOpen(true);
  };

  const handleNoticeAction = () => {
    if (isRemoved) {
      navigate(readingPlaylistsPath(orgSlug));
      return;
    }
    if (pendingPlaylist) {
      showNewPlaylist(pendingPlaylist);
      setPlaylistItemsOpen(true);
    }
  };

  const noticeMessage = isRemoved
    ? 'Este setlist foi removido'
    : openItemLeft
      ? 'Esta partitura saiu do setlist'
      : pendingPlaylist
        ? 'Setlist atualizado'
        : null;

  const noticeKey = [
    noticeMessage,
    pendingPlaylist?.name,
    ...(pendingPlaylist?.items.map((item) => item.id) ?? []),
  ].join('|');

  const previousAvailableIndex = findPreviousAvailableIndex(playlist, itemIndex);

  const nextAvailableIndex = findNextAvailableIndex(playlist, itemIndex);



  const playlistContext = {

    name: playlist.name,

    onOpenItems: openPlaylistItems,

    pieceTitle: currentItem.pieceTitle,

    partLabel,

    fileTitle: currentItem.fileTitle,

    segment: currentItem.label,

    observation,

    currentIndex: itemIndex,

    totalItems: playlist.items.length,

    onTitleClick: () => setInfoModalOpen(true),

    canGoPrevious: previousAvailableIndex !== null,

    canGoNext: nextAvailableIndex !== null,

    onPreviousItem: () => {

      if (previousAvailableIndex !== null) {

        goToItem(previousAvailableIndex);

      }

    },

    onGoNextItem: () => {

      if (nextAvailableIndex !== null) {

        goToItem(nextAvailableIndex);

      }

    },

    onContinueToPreviousItem: () => {

      void continueToPreviousItem();

    },

    onContinueToNextItem: continueToNextItem,

  };



  return (

    <ReaderLayout

      backTo={backTo}

      leadingActions={
        <div className="flex min-w-0 items-center gap-2">
          <SetlistItemsButton
            name={playlist.name}
            onClick={openPlaylistItems}
            compact={lessonMode}
          />
          {lessonMode && lessonSession ? (
            <LessonAnnotationAudienceChip
              activeAudience={lessonSession.audience}
              presets={lessonAudiencePresets}
              musicians={lessonAudienceLabelLookup.musicians}
              groups={lessonAudienceLabelLookup.groups}
              autoEnsureLayers={lessonSession.autoEnsureLayers}
              onAudienceChange={(audience) => {
                setLessonSession((current) =>
                  current ? { ...current, audience: { ...audience } } : current,
                );
              }}
              onAutoEnsureChange={(autoEnsureLayers) => {
                setLessonSession((current) =>
                  current ? { ...current, autoEnsureLayers } : current,
                );
              }}
            />
          ) : null}
          <SetlistPosition
            index={itemIndex}
            total={playlist.items.length}
            compact={lessonMode}
          />
        </div>
      }

      headerActions={
        <>
          <ConnectionIndicator />
          {org && currentItem.pieceId && (
            <OfflineDownloadButton
              organizationId={org.id}
              pieceId={currentItem.pieceId}
              fileId={currentItem.pieceFileId}
              allowRemove={false}
              compact
            />
          )}
        </>
      }

      centerContent={

        <SetlistHeading setlist={playlistContext} />

      }

    >

      <UpdateNotice
        // Em tela cheia o aviso espera: nada aparece por cima da partitura.
        message={readerFullscreen || dismissedNotice === noticeKey ? null : noticeMessage}
        actionLabel={isRemoved ? 'Voltar aos setlists' : 'Mostrar'}
        onAction={handleNoticeAction}
        onDismiss={() => setDismissedNotice(noticeKey)}
      />

      <PdfViewer

        key={currentItem.id}

        initialFullscreen={readerFullscreen}

        onFullscreenChange={setReaderFullscreen}

        lessonLock={lessonLock}

        allowDownload={!lessonGate}

        url={downloadUrl ?? ''}

        userId={userId}

        annotations={annotations}

        sectionLeadOptions={sectionLeadOptions}

        directedSetOptions={directedSetOptions}

        directedLayerAutoVisibleSetIds={directedLayerAutoVisibleSetIds}

        directedSetOptionsPreserveOrder={lessonMode}

        onActiveDirectedSetChange={lessonMode ? handleActiveDirectedSetChange : undefined}

        onAnnotatingChange={lessonMode ? handleAnnotatingChange : undefined}

        canEditDirectedLayer={canEditDirectedLayer}

        canLoadThirdPartyDirectedLayers={isAdmin}

        includeThirdPartyDirectedLayers={includeThirdPartyDirectedLayers}

        onIncludeThirdPartyDirectedLayers={
          isAdmin ? () => void handleIncludeThirdPartyDirectedLayers() : undefined
        }

        isLoadingThirdPartyDirectedLayers={isLoadingThirdPartyDirectedLayers}

        directedSetSelectRequest={directedSetSelectRequest}

        controlsBarExtra={
          <>
            {lessonMode && missingLessonLayer && lessonAudienceLabel ? (
              <LessonMissingDirectedLayerBanner
                audienceLabel={lessonAudienceLabel}
                isEnsuring={isEnsuringLessonLayer}
                onEnsure={() => void applyLessonDirectedLayer({ forceCreate: true })}
              />
            ) : null}
            {practiceTaskUi.controlsBarExtra}
          </>
        }

        onManageDirectedSet={(context) => {
          setManageHighlightedSetId(context?.activeDirectedSetId ?? null);
          setDirectedSetManageModalOpen(true);
        }}

        playlist={playlistContext}

        initialPage={openPageRef.current.page}

        entryDirection={navState.direction}

        preloadedPdf={cachedCurrentItem?.pdfDocument ?? null}

        onLoadCancel={closeReader}

        transposePartOptions={transposePartOptions}

        filePartLinks={currentItem.partLinks}

        toolbarExtraActions={practiceTaskUi.toolbarExtraActions}

        pageRequest={practiceTaskUi.pageRequest}

        onPageChange={practiceTaskUi.onPageChange}

        recordingContext={readerRecordingContext}

        recorderEmbedded={practiceTaskUi.recorderEmbedded}

        readerInfo={{
          open: infoModalOpen,
          onClose: () => setInfoModalOpen(false),
          piece: {
            title: pieceDetailForInfo?.title ?? currentItem.pieceTitle,
            composer: pieceDetailForInfo?.composer,
            category: pieceDetailForInfo?.category
              ? {
                  name: pieceDetailForInfo.category.name,
                  color: pieceDetailForInfo.category.color,
                  slug: pieceDetailForInfo.category.slug,
                }
              : currentItem.pieceCategory
                ? {
                    name: currentItem.pieceCategory.name,
                    color: currentItem.pieceCategory.color,
                    slug: currentItem.pieceCategory.slug,
                  }
                : null,
            themes: pieceDetailForInfo?.themes,
            aliases: pieceDetailForInfo?.aliases,
            description: pieceDetailForInfo?.description,
            notes: pieceDetailForInfo?.notes,
          },
          part: {
            title: currentItem.fileTitle,
            partLabel: formatPartLinks(currentItem.partLinks, audioParts),
            originalName: currentItem.fileTitle,
          },
          downloadUrl,
          downloadName: currentItem.fileTitle,
        }}

        audioPicker={{

          visible: online && accessibleAudios.length > 0,

          onOpenPicker: () => {
            // Com um único áudio não há o que escolher: carrega direto.
            if (accessibleAudios.length === 1) {
              void handleSelectAudio(accessibleAudios[0]);
            } else {
              setAudioPickerOpen(true);
            }
          },

        }}

        inlineAudioBar={

          activeAudio && audioUrl ? (

            <InlineAudioBar

              url={audioUrl}

              onClose={handleCloseAudio}

            />

          ) : null

        }

        onAnnotationCreateMany={handleAnnotationCreateMany}

        onAnnotationUpdate={handleAnnotationUpdate}

        onAnnotationDelete={handleAnnotationDelete}

        navigationShortcuts={navigationShortcuts}

        tocEntries={tocEntries}

        canManageNavigationShortcuts={canManageNavigationShortcuts}

        onNavigationShortcutCreate={handleNavigationShortcutCreate}

        onNavigationShortcutUpdate={handleNavigationShortcutUpdate}

        onNavigationShortcutDelete={handleNavigationShortcutDelete}

        onNavigationShortcutReorder={handleNavigationShortcutReorder}

      />



      {organizationId && currentItem && (
        <>
          <DirectedAnnotationSetManageModal
            open={directedSetManageModalOpen}
            sets={editableAnnotationSets}
            audienceLookup={audienceLookup}
            highlightedSetId={manageHighlightedSetId}
            onClose={() => {
              setDirectedSetManageModalOpen(false);
              setManageHighlightedSetId(null);
            }}
            onCreate={openDirectedSetCreate}
            onEdit={openDirectedSetEdit}
            onDelete={handleDirectedSetDelete}
          />
          <LessonDirectedSetPickModal
            open={Boolean(disambiguationSetIds && disambiguationSetIds.length > 0)}
            options={(disambiguationSetIds ?? []).map((setId) => {
              const option = directedSetOptions.find((entry) => entry.id === setId);
              return { id: setId, label: option?.label ?? 'Camada' };
            })}
            onClose={() => setDisambiguationSetIds(null)}
            onSelect={handleLessonDisambiguationPick}
          />
          <DirectedAnnotationSetModal
            open={directedSetModalOpen}
            mode={directedSetModalMode}
            groups={associableGroups}
            musicians={associableMusicians}
            initialSet={editingSet}
            defaultAudience={
              lessonMode && directedSetModalMode === 'create'
                ? normalizeSourceEventAudience(lessonSession?.audience ?? null)
                : null
            }
            disabled={!online && directedSetModalMode === 'create'}
            onClose={() => {
              setDirectedSetModalOpen(false);
              setEditingSetId(null);
            }}
            onSubmit={handleDirectedSetSubmit}
          />
        </>
      )}



      <ReadingPlaylistItemsModal
        open={playlistItemsOpen}
        onClose={() => setPlaylistItemsOpen(false)}
        playlistName={playlist.name}
        items={playlist.items}
        currentIndex={itemIndex}
        parts={catalogParts}
        onSelect={(index) => {
          setPlaylistItemsOpen(false);
          if (index !== itemIndex) {
            goToItem(index);
          }
        }}
      />

      <PieceAudioPickerModal

        open={audioPickerOpen}

        onClose={() => setAudioPickerOpen(false)}

        files={accessibleAudios}

        parts={audioParts}

        onSelect={(selected) => {

          void handleSelectAudio(selected);

        }}

      />

    </ReaderLayout>

  );

}

