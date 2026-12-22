import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { EventDetail } from '@/domain/agenda';
import {
  appendScoreFileToEventProgram,
  canWriteEvent,
  eventDisplayTitle,
  programUnitIdentityKey,
} from '@/domain/agenda';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type {
  PieceFilePartLink,
  LessonRef,
  PieceFileTocEntry,
  PieceFileWithLinks,
  PieceLessonRelease,
  PieceLessonReleaseTarget,
  PieceListItem,
  ReadingPlaylistDetail,
  ReadingPlaylistItemDetail,
  ReadingPlaylistItemReferenceKind,
  ReadingPlaylistPieceCategory,
  ReadingPlaylistSourceEventAudience,
} from '@/domain/repertoire';
import { measureRangeOf, playlistItemLabel } from '@/domain/repertoire';
import {
  filterScoreCandidatesForUser,
  lessonKey,
  programUnitFromPlaylistItem,
  releaseMatchesTarget,
} from '@/domain/repertoire';
import { LoadFailure } from '@/ui/features/pwa/LoadFailure';
import { useAgenda, useEnsemble, useOffline, useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import {
  SetlistProgramSyncHelp,
  SetlistReadingHelp,
} from '@/ui/features/repertoire/SetlistHelp';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { BackButton } from '@kairos/ui/BackButton';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { Modal } from '@kairos/ui/Modal';
import { SortableDragHandle, SortableList } from '@kairos/ui/SortableList';
import { IconPlus, IconScoreSheet, IconTrash } from '@kairos/ui/icons';
import { agendaErrorMessage } from '@/ui/features/agenda/agenda-labels';
import { eventPath } from '@/ui/features/agenda/agenda-routes';
import { formatPartLinks } from '@/ui/features/repertoire/repertoire-labels';
import { distinctTitleParts } from '@kairos/ui/title-parts';
import { readingPlaylistErrorMessage } from '@/ui/features/repertoire/reading-playlist-labels';
import {
  readingPlaylistReaderPath,
  readingPlaylistsPath,
} from '@/ui/features/repertoire/reading-playlist-routes';
import { locationPath } from '@kairos/ui/return-to';
import {
  listPageHeightClass,
  pageContentClass,
  listScrollAreaClass,
} from '@kairos/ui/ListPageLayout';
import { OfflinePlaylistDownloadButton } from '@/ui/features/pwa/OfflineDownloadButton';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import {
  SETLIST_HEADER_KEY,
  describeSetlist,
  findSetlistEntry,
  keepSetlistItemIds,
  setlistEntryKeys,
} from '@/ui/features/repertoire/setlist-view';
import {
  readPlaylistEventProgramSyncPref,
  writePlaylistEventProgramSyncPref,
} from '@/ui/features/repertoire/playlist-event-program-sync-pref';

type PlaylistItemReference = {
  referenceKind: ReadingPlaylistItemReferenceKind | null;
  startPage: number | null;
  endPage: number | null;
  startMeasure: number | null;
  endMeasure: number | null;
  pieceFileTocEntryId: string | null;
  navigationShortcutId: string | null;
};

const EMPTY_REFERENCE: PlaylistItemReference = {
  referenceKind: null,
  startPage: null,
  endPage: null,
  startMeasure: null,
  endMeasure: null,
  pieceFileTocEntryId: null,
  navigationShortcutId: null,
};

type EditableItem = PlaylistItemReference & {
  id: string;
  pieceFileId: string;
  pieceId: string;
  pieceTitle: string;
  fileTitle: string;
  label: string;
  notes: string;
  pieceCategory: ReadingPlaylistPieceCategory | null;
  partLinks: PieceFilePartLink[];
  /** Páginas da lição ou do atalho, só para exibição (não são salvas). */
  referencePages?: { start: number | null; end: number | null } | null;
};

/** Trecho de uma partitura acrescentada à playlist. */
type AddFileReference = Partial<
  PlaylistItemReference & {
    label?: string;
    referencePages?: EditableItem['referencePages'];
  }
>;

function formatPages(start: number | null, end: number | null): string | null {
  if (start == null && end == null) {
    return null;
  }
  if (start != null && end != null && end !== start) {
    return `p. ${start}–${end}`;
  }
  return `p. ${start ?? end}`;
}

/** Onde o item abre: lição, atalho ou páginas. Null quando é a partitura inteira. */
function playlistItemPosition(item: EditableItem): string | null {
  const range = measureRangeOf(item);
  const label = playlistItemLabel(item);
  const pages =
    item.referenceKind === 'page' || range
      ? formatPages(item.startPage, item.endPage)
      : item.referenceKind === 'toc' || item.referenceKind === 'shortcut'
        ? formatPages(item.referencePages?.start ?? null, item.referencePages?.end ?? null)
        : null;
  if (label && pages) {
    return `${label} · ${pages}`;
  }
  return label ?? pages;
}

type PlaylistSnapshot = {
  name: string;
  items: Array<
    PlaylistItemReference & {
      pieceFileId: string;
      label: string;
      notes: string;
    }
  >;
};

const EMPTY_SNAPSHOT: PlaylistSnapshot = { name: '', items: [] };
const AUTO_SAVE_DEBOUNCE_MS = 500;

function toSnapshot(name: string, items: EditableItem[]): PlaylistSnapshot {
  return {
    name: name.trim(),
    items: items.map((item) => ({
      pieceFileId: item.pieceFileId,
      label: item.label.trim(),
      notes: item.notes.trim(),
      referenceKind: item.referenceKind,
      startPage: item.startPage,
      endPage: item.endPage,
      startMeasure: item.startMeasure,
      endMeasure: item.endMeasure,
      pieceFileTocEntryId: item.pieceFileTocEntryId,
      navigationShortcutId: item.navigationShortcutId,
    })),
  };
}

function itemSelectionKey(item: PlaylistItemReference & { pieceFileId: string }): string {
  return programUnitIdentityKey({
    pieceFileId: item.pieceFileId,
    startPage: item.startPage,
    endPage: item.endPage,
    startMeasure: item.startMeasure,
    endMeasure: item.endMeasure,
    pieceFileTocEntryId: item.pieceFileTocEntryId,
    navigationShortcutId: item.navigationShortcutId,
  });
}

function snapshotsEqual(left: PlaylistSnapshot, right: PlaylistSnapshot): boolean {
  if (left.name !== right.name || left.items.length !== right.items.length) {
    return false;
  }
  return left.items.every(
    (item, index) =>
      item.pieceFileId === right.items[index]?.pieceFileId &&
      item.label === right.items[index]?.label &&
      item.notes === right.items[index]?.notes &&
      item.referenceKind === right.items[index]?.referenceKind &&
      item.startPage === right.items[index]?.startPage &&
      item.endPage === right.items[index]?.endPage &&
      item.startMeasure === right.items[index]?.startMeasure &&
      item.endMeasure === right.items[index]?.endMeasure &&
      item.pieceFileTocEntryId === right.items[index]?.pieceFileTocEntryId &&
      item.navigationShortcutId === right.items[index]?.navigationShortcutId,
  );
}

export function ReadingPlaylistNewPage() {
  const { orgSlug } = useParams();
  const repertoire = useRepertoire();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId } = useAuth();
  const { organizations } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);

  const [name, setName] = useState('');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [userPartIds, setUserPartIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty = useMemo(
    () => !snapshotsEqual(toSnapshot(name, items), EMPTY_SNAPSHOT),
    [name, items],
  );

  useEffect(() => {
    if (!org || !userId) {
      return;
    }

    void ensemble.listParts(org.id).then((result) => {
      if (result.ok) {
        setParts(result.value);
      }
    });

    void ensemble.getMyMusician(org.id, userId).then(async (musicianResult) => {
      if (!musicianResult.ok) {
        return;
      }
      const assignmentsResult = await ensemble.listAssignmentsForMusician(
        org.id,
        musicianResult.value.id,
      );
      if (assignmentsResult.ok) {
        setUserPartIds(
          assignmentsResult.value
            .map((assignment) => assignment.partId)
            .filter((id): id is string => Boolean(id)),
        );
      }
    });
  }, [org, userId, ensemble]);

  async function handleSave(): Promise<boolean> {
    if (!org || !userId || !orgSlug) {
      return false;
    }

    setIsSaving(true);
    setError(null);

    const result = await repertoire.createReadingPlaylist(org.id, userId, {
      name: name.trim(),
      items: items.map((item) => ({
        pieceFileId: item.pieceFileId,
        label: item.label.trim() || null,
        notes: item.notes.trim() || null,
        referenceKind: item.referenceKind,
        startPage: item.startPage,
        endPage: item.endPage,
        startMeasure: item.startMeasure,
        endMeasure: item.endMeasure,
        pieceFileTocEntryId: item.pieceFileTocEntryId,
        navigationShortcutId: item.navigationShortcutId,
      })),
    });

    setIsSaving(false);

    if (!result.ok) {
      setError(readingPlaylistErrorMessage(result.error));
      return false;
    }

    void offline.cacheReadingPlaylistForOffline(org.id, result.value.id, userId);
    return true;
  }

  function handleAddFile(
    file: PieceFileWithLinks,
    pieceTitle: string,
    pieceCategory: ReadingPlaylistPieceCategory | null,
  ) {
    setItems((current) => [
      ...current,
      {
        id: `draft-${file.id}-${Date.now()}`,
        pieceFileId: file.id,
        pieceId: file.pieceId,
        pieceTitle,
        fileTitle: file.title,
        label: '',
        notes: '',
        ...EMPTY_REFERENCE,
        pieceCategory,
        partLinks: file.partLinks,
      },
    ]);
    setPickerOpen(false);
  }

  if (!orgSlug) {
    return null;
  }

  return (
    <PlaylistEditorShell
      backTo={readingPlaylistsPath(orgSlug)}
      name={name}
      onNameChange={setName}
      items={items}
      parts={parts}
      onReorder={setItems}
      onRemove={(id) => setItems((current) => current.filter((item) => item.id !== id))}
      onAddClick={() => setPickerOpen(true)}
      onSave={handleSave}
      isSaving={isSaving}
      error={error}
      isDirty={isDirty}
      canSave={isDirty && name.trim().length > 0 && items.length > 0}
      pickerOpen={pickerOpen}
      onPickerClose={() => setPickerOpen(false)}
      onAddFile={handleAddFile}
      orgId={org?.id ?? ''}
      userPartIds={userPartIds}
      repertoire={repertoire}
    />
  );
}

function toEditableItem(item: ReadingPlaylistItemDetail): EditableItem {
  return {
    id: item.id,
    pieceFileId: item.pieceFileId,
    pieceId: item.pieceId,
    pieceTitle: item.pieceTitle,
    fileTitle: item.fileTitle,
    label: item.label ?? '',
    notes: item.notes ?? '',
    referenceKind: item.referenceKind ?? null,
    startPage: item.startPage ?? null,
    endPage: item.endPage ?? null,
    startMeasure: item.startMeasure ?? null,
    endMeasure: item.endMeasure ?? null,
    pieceFileTocEntryId: item.pieceFileTocEntryId ?? null,
    navigationShortcutId: item.navigationShortcutId ?? null,
    pieceCategory: item.pieceCategory,
    partLinks: item.partLinks,
    referencePages:
      item.referenceKind === 'toc'
        ? { start: item.pieceFileTocEntryTargetPage, end: item.pieceFileTocEntryEndPage }
        : item.referenceKind === 'shortcut'
          ? { start: item.navigationShortcutTargetPage, end: null }
          : null,
  };
}

/** O setlist em edição e a versão do servidor de que ele partiu. */
type SetlistEditor = {
  source: ReadingPlaylistDetail;
  name: string;
  items: EditableItem[];
  baseline: PlaylistSnapshot;
};

/** Um nome ainda não salvo sobrevive à chegada de uma versão nova. */
function toSetlistEditor(
  source: ReadingPlaylistDetail,
  previous: SetlistEditor | null,
): SetlistEditor {
  const items = source.items.map(toEditableItem);
  const keepName =
    previous?.source.id === source.id && previous.name.trim() !== previous.baseline.name;
  return {
    source,
    name: keepName ? previous.name : source.name,
    items,
    baseline: toSnapshot(source.name, items),
  };
}

function isEditorDirty(editor: SetlistEditor): boolean {
  return !snapshotsEqual(toSnapshot(editor.name, editor.items), editor.baseline);
}

function sameItems(left: PlaylistSnapshot, right: PlaylistSnapshot): boolean {
  return snapshotsEqual({ name: '', items: left.items }, { name: '', items: right.items });
}

export function ReadingPlaylistEditPage() {
  const { orgSlug, playlistId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const repertoire = useRepertoire();
  const agenda = useAgenda();
  const ensemble = useEnsemble();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const { organizations } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);
  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === 'online' && !isOfflineSession;

  const viewContext = JSON.stringify([org?.id, userId, playlistId]);
  const {
    shown,
    hasPending,
    highlightedKeys,
    isShowing,
    getLatest,
    showLocal,
    receive,
    applyPending,
  } = useLocalFirst(describeSetlist);
  const setlist = shown?.context === viewContext ? shown.value : null;
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const [editorState, setEditorState] = useState<SetlistEditor | null>(null);
  if (setlist && editorState?.source !== setlist) {
    setEditorState(toSetlistEditor(setlist, editorState));
  }
  const editor = setlist ? editorState : null;
  /** O mais recente, para salvar na ordem em que as mudanças foram feitas. */
  const editorRef = useRef<SetlistEditor | null>(null);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);
  const replaceEditor = useCallback((next: SetlistEditor) => {
    editorRef.current = next;
    setEditorState(next);
  }, []);
  const changeEditor = useCallback(
    (changes: Partial<Pick<SetlistEditor, 'name' | 'items' | 'baseline'>>) => {
      if (editorRef.current) {
        replaceEditor({ ...editorRef.current, ...changes });
      }
    },
    [replaceEditor],
  );

  /** Contexto do setlist que o servidor diz não existir mais. */
  const [removedContext, setRemovedContext] = useState<string | null>(null);
  const isRemoved = removedContext === viewContext;
  const readOnly = !canAskServer || isRemoved;

  const [sourceEventDetail, setSourceEventDetail] = useState<EventDetail | null>(null);
  const [sourceEventCanWrite, setSourceEventCanWrite] = useState(false);
  const sourceEventId = setlist?.sourceEventId ?? null;
  // A audiência fica gravada na criação a partir do evento.
  const sourceEventAudience = setlist?.sourceEventAudience ?? null;
  const sourceEventTitle =
    sourceEventDetail && sourceEventDetail.id === sourceEventId
      ? eventDisplayTitle(sourceEventDetail, { name: sourceEventDetail.type.name })
      : null;
  const [syncAddToEventProgram, setSyncAddToEventProgram] = useState(() =>
    readPlaylistEventProgramSyncPref(),
  );
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [userPartIds, setUserPartIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);
  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const [error, setError] = useState<string | null>(null);
  useLoadingBar('reading-playlist-edit', !setlist && !error);

  const loadPlaylist = useCallback(async () => {
    if (!org || !userId || !playlistId) {
      return;
    }
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    // 1. O que está salvo no aparelho, na hora.
    if (!isShowing(viewContext)) {
      const cached = await offline.getCachedReadingPlaylist(playlistId).catch(() => null);
      if (!isCurrent()) {
        return;
      }
      if (cached && cached.organizationId === org.id && cached.ownerUserId === userId) {
        setError(null);
        showLocal(viewContext, cached);
      } else {
        setError(
          connection === 'offline' ? 'Setlist não disponível offline.' : null,
        );
      }
    }

    // 2. O servidor, quando ele responder.
    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const result = await repertoire.getReadingPlaylist(org.id, playlistId, userId);
    if (!isCurrent()) {
      return;
    }
    if (!result.ok) {
      if (!isShowing(viewContext)) {
        setError(readingPlaylistErrorMessage(result.error));
      } else if (result.error === 'not_found') {
        setRemovedContext(viewContext);
      }
      return;
    }

    const current = isShowing(viewContext) ? getLatest() : null;
    setRemovedContext(null);
    void offline.saveReadingPlaylistToCopy(result.value).catch(() => {});
    receive(viewContext, current ? keepSetlistItemIds(current, result.value) : result.value, {
      hold:
        isSavingRef.current ||
        (editorRef.current !== null && isEditorDirty(editorRef.current)),
    });
  }, [
    org,
    userId,
    playlistId,
    repertoire,
    offline,
    connection,
    canAskServer,
    viewContext,
    isShowing,
    getLatest,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    void loadPlaylist();
  }, [loadPlaylist]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadPlaylist);

  useEffect(() => {
    if (!org || !userId || !sourceEventId) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const cached = await offline
        .getCachedEventDetail(org.id, userId, sourceEventId)
        .catch(() => null);
      if (cancelled) {
        return;
      }
      setSourceEventCanWrite(false);
      if (cached) {
        setSourceEventDetail((current) => (current?.id === cached.id ? current : cached));
      }
      if (!canAskServer) {
        return;
      }
      const [eventResult, audienceResult] = await Promise.all([
        agenda.getEvent(org.id, sourceEventId),
        agenda.listAssociableAudience(org.id, userId),
      ]);
      if (cancelled || !eventResult.ok) {
        return;
      }
      const detail = eventResult.value;
      const audience = audienceResult.ok ? audienceResult.value : null;
      setSourceEventDetail(detail);
      setSourceEventCanWrite(
        canWriteEvent({
          isPrivileged: isAdmin,
          isGroupWriter: Boolean(audience?.isGroupWriter),
          userId,
          createdBy: detail.createdBy,
          eventGroupIds: detail.groups.map((group) => group.id),
          writableGroupIds: audience?.writableGroupIds ?? [],
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [org, userId, sourceEventId, agenda, offline, canAskServer, isAdmin]);

  useEffect(() => {
    if (!org || !userId || !canAskServer) {
      return;
    }

    void ensemble.listParts(org.id).then((result) => {
      if (result.ok) {
        setParts(result.value);
      }
    });

    void ensemble.getMyMusician(org.id, userId).then(async (musicianResult) => {
      if (!musicianResult.ok) {
        return;
      }
      const assignmentsResult = await ensemble.listAssignmentsForMusician(
        org.id,
        musicianResult.value.id,
      );
      if (assignmentsResult.ok) {
        setUserPartIds(
          assignmentsResult.value
            .map((assignment) => assignment.partId)
            .filter((id): id is string => Boolean(id)),
        );
      }
    });
  }, [org, userId, ensemble, canAskServer]);

  const isDirty = editor !== null && isEditorDirty(editor);

  const saveNow = useCallback(async (): Promise<boolean> => {
    const current = editorRef.current;
    if (!org || !userId || !playlistId || !current) {
      return false;
    }
    const { source, baseline, items } = current;
    const snapshot = toSnapshot(current.name, items);
    if (snapshotsEqual(snapshot, baseline)) {
      return true;
    }
    if (!canAskServer) {
      setError(readingPlaylistErrorMessage('save_failed'));
      return false;
    }
    if (snapshot.name.length === 0) {
      return false;
    }
    const nameChanged = snapshot.name !== baseline.name;
    const itemsChanged = !sameItems(snapshot, baseline);
    if (itemsChanged && items.length === 0) {
      setError(readingPlaylistErrorMessage('empty_playlist'));
      return false;
    }

    // Resposta pedida antes daqui traria o setlist de antes da mudança.
    loadGenerationRef.current += 1;
    setError(null);

    if (itemsChanged) {
      // Salvar troca a lista inteira: confere antes se outro aparelho já a mudou.
      const latest = await repertoire.getReadingPlaylist(org.id, playlistId, userId);
      if (!latest.ok) {
        if (latest.error === 'not_found') {
          setRemovedContext(viewContext);
        }
        setError(readingPlaylistErrorMessage(latest.error));
        return false;
      }
      if (!sameItems(toSnapshot('', latest.value.items.map(toEditableItem)), baseline)) {
        const next = keepSetlistItemIds(source, latest.value);
        replaceEditor(toSetlistEditor(next, editorRef.current));
        receive(viewContext, next, { quiet: true });
        void offline.saveReadingPlaylistToCopy(latest.value).catch(() => {});
        setError(
          'O setlist mudou em outro aparelho e foi atualizado aqui. Confira e refaça sua última alteração.',
        );
        return false;
      }
    }

    let saved: ReadingPlaylistDetail | null = null;
    if (nameChanged) {
      const result = await repertoire.updateReadingPlaylist(org.id, playlistId, userId, {
        name: snapshot.name,
      });
      if (!result.ok) {
        setError(readingPlaylistErrorMessage(result.error));
        return false;
      }
      saved = result.value;
      changeEditor({ baseline: { ...baseline, name: snapshot.name } });
    }
    if (itemsChanged) {
      const result = await repertoire.replaceReadingPlaylistItems(
        org.id,
        playlistId,
        userId,
        snapshot.items.map((item) => ({
          ...item,
          label: item.label || null,
          notes: item.notes || null,
        })),
      );
      if (!result.ok) {
        setError(readingPlaylistErrorMessage(result.error));
        return false;
      }
      saved = result.value;
    }
    if (!saved) {
      return true;
    }

    loadGenerationRef.current += 1;
    const next = keepSetlistItemIds(source, {
      ...saved,
      sourceEventKind: source.sourceEventKind,
    });
    if (sameItems(toSnapshot('', next.items.map(toEditableItem)), snapshot)) {
      // Já está na tela, com o que mais a pessoa tiver mudado enquanto salvava.
      if (editorRef.current) {
        replaceEditor({ ...editorRef.current, source: next, baseline: snapshot });
      }
      receive(viewContext, next, { quiet: true });
    } else {
      // Só o nome foi salvo, e a lista já era outra no servidor.
      receive(viewContext, next);
    }
    await offline.saveReadingPlaylistToCopy(next).catch(() => {});
    void offline.cacheReadingPlaylistForOffline(org.id, playlistId, userId);
    return true;
  }, [
    org,
    userId,
    playlistId,
    canAskServer,
    viewContext,
    repertoire,
    offline,
    receive,
    changeEditor,
    replaceEditor,
  ]);

  /** Um salvamento por vez: dois ao mesmo tempo duplicariam itens. */
  const persistChanges = useCallback((): Promise<boolean> => {
    const run = saveQueueRef.current.then(async () => {
      if (!editorRef.current || !isEditorDirty(editorRef.current)) {
        return true;
      }
      isSavingRef.current = true;
      setIsSaving(true);
      try {
        return await saveNow();
      } catch {
        setError(readingPlaylistErrorMessage('save_failed'));
        return false;
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    });
    saveQueueRef.current = run;
    return run;
  }, [saveNow]);

  const editedName = editor?.name.trim();
  const savedName = editor?.baseline.name;
  useEffect(() => {
    if (readOnly || editedName === savedName) {
      return;
    }
    const timeout = window.setTimeout(() => void persistChanges(), AUTO_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [editedName, savedName, readOnly, persistChanges]);

  const highlightedItemIds = useMemo(() => {
    const source = setlist?.items ?? [];
    const keys = setlistEntryKeys(source);
    return new Set(
      source.filter((_, index) => highlightedKeys.has(keys[index])).map((item) => item.id),
    );
  }, [setlist?.items, highlightedKeys]);

  function handleNoticeAction() {
    if (isRemoved) {
      navigate(readingPlaylistsPath(orgSlug ?? ''));
      return;
    }
    applyPending();
  }

  function handleOpenReader(itemIndex: number) {
    if (!orgSlug || !playlistId) {
      return;
    }
    // O leitor abre a versão mais recente: a posição pode ter mudado.
    const latest = getLatest();
    const target =
      hasPending && setlist && latest ? findSetlistEntry(setlist, itemIndex, latest) : itemIndex;
    if (target < 0) {
      applyPending();
      return;
    }
    navigate(readingPlaylistReaderPath(orgSlug, playlistId, target), {
      state: { returnTo: locationPath(location) },
    });
  }

  async function handleDelete(): Promise<boolean> {
    if (!org || !userId || !playlistId || !orgSlug) {
      return false;
    }

    setIsSaving(true);
    const result = await repertoire.deleteReadingPlaylist(org.id, playlistId, userId);
    setIsSaving(false);

    if (!result.ok) {
      setError(readingPlaylistErrorMessage(result.error));
      return false;
    }

    // Antes de voltar: a lista abre pela cópia e mostraria o excluído.
    await offline.removeCachedPlaylist(playlistId).catch(() => {});
    navigate(readingPlaylistsPath(orgSlug));
    return true;
  }

  function handleReorder(nextItems: EditableItem[]) {
    changeEditor({ items: nextItems });
    void persistChanges();
  }

  function handleRemove(id: string) {
    changeEditor({
      items: (editorRef.current?.items ?? []).filter((item) => item.id !== id),
    });
    void persistChanges();
  }

  async function handleAddFile(
    file: PieceFileWithLinks,
    pieceTitle: string,
    pieceCategory: ReadingPlaylistPieceCategory | null,
    options?: {
      syncToEventProgram?: boolean;
      reference?: AddFileReference;
    },
  ) {
    const reference: AddFileReference = options?.reference ?? EMPTY_REFERENCE;
    const startPage = reference.startPage ?? null;
    const endPage = reference.endPage ?? null;
    const newItem: EditableItem = {
      id: `draft-${file.id}-${Date.now()}`,
      pieceFileId: file.id,
      pieceId: file.pieceId,
      pieceTitle,
      fileTitle: file.title,
      label:
        ('label' in reference ? reference.label?.trim() : undefined) ?? '',
      notes: '',
      referenceKind:
        reference.referenceKind
        ?? (startPage != null || endPage != null ? 'page' : null),
      startPage,
      endPage,
      startMeasure: reference.startMeasure ?? null,
      endMeasure: reference.endMeasure ?? null,
      pieceFileTocEntryId: reference.pieceFileTocEntryId ?? null,
      navigationShortcutId: reference.navigationShortcutId ?? null,
      pieceCategory,
      partLinks: file.partLinks,
      referencePages: reference.referencePages ?? null,
    };
    setPickerOpen(false);
    changeEditor({ items: [...(editorRef.current?.items ?? []), newItem] });

    const saved = await persistChanges();
    if (!saved) {
      return;
    }

    const shouldSync =
      options?.syncToEventProgram &&
      sourceEventId &&
      sourceEventCanWrite &&
      sourceEventDetail &&
      org;

    if (!shouldSync) {
      return;
    }

    const unit = programUnitFromPlaylistItem(file.id, {
      label: newItem.label,
      startPage: newItem.startPage,
      endPage: newItem.endPage,
      startMeasure: newItem.startMeasure,
      endMeasure: newItem.endMeasure,
      pieceFileTocEntryId: newItem.pieceFileTocEntryId,
      navigationShortcutId: newItem.navigationShortcutId,
    });

    const programItems = appendScoreFileToEventProgram(
      sourceEventDetail.program,
      file.pieceId,
      unit,
    );

    const programResult = await agenda.setEventProgram(org.id, sourceEventId, programItems);
    if (!programResult.ok) {
      setError(
        `Partitura adicionada ao setlist, mas não foi possível atualizar a programação do evento: ${agendaErrorMessage(programResult.error)}`,
      );
      return;
    }

    setSourceEventDetail(programResult.value);
  }

  const releaseAudience = buildReleaseAudience(sourceEventAudience, sourceEventDetail);

  if (!orgSlug || !playlistId) {
    return null;
  }

  if (!editor) {
    return (
      <div className={`${pageContentClass} ${listPageHeightClass} space-y-4`}>
        <BackButton fallbackTo={readingPlaylistsPath(orgSlug)} />
        {error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : (
          <p className="text-sm text-muted">Carregando…</p>
        )}
      </div>
    );
  }

  const { name, items } = editor;

  return (
    <PlaylistEditorShell
      backTo={readingPlaylistsPath(orgSlug)}
      orgSlug={orgSlug}
      name={name}
      onNameChange={(nextName) => changeEditor({ name: nextName })}
      items={items}
      parts={parts}
      onReorder={handleReorder}
      onRemove={handleRemove}
      onAddClick={() => setPickerOpen(true)}
      onSave={persistChanges}
      onDelete={handleDelete}
      onOpenReader={
        items.length > 0
          ? handleOpenReader
          : undefined
      }
      playlistId={playlistId}
      userId={userId ?? ''}
      autoSave
      isSaving={isSaving}
      error={error}
      readOnly={readOnly}
      offline={connection === 'offline'}
      highlightedItemIds={highlightedItemIds}
      nameHighlighted={highlightedKeys.has(SETLIST_HEADER_KEY)}
      notice={
        <UpdateNotice
          message={isRemoved ? 'Este setlist foi removido' : hasPending ? 'Setlist atualizado' : null}
          actionLabel={isRemoved ? 'Voltar aos setlists' : 'Mostrar'}
          onAction={handleNoticeAction}
        />
      }
      isDirty={isDirty}
      canSave={isDirty && name.trim().length > 0 && items.length > 0}
      sourceEventId={sourceEventId}
      sourceEventTitle={sourceEventTitle}
      eventProgramSync={
        sourceEventId && sourceEventTitle && sourceEventCanWrite && !readOnly
          ? {
              eventTitle: sourceEventTitle,
              checked: syncAddToEventProgram,
              onCheckedChange: (checked) => {
                setSyncAddToEventProgram(checked);
                writePlaylistEventProgramSyncPref(checked);
              },
            }
          : undefined
      }
      pickerOpen={pickerOpen}
      onPickerClose={() => setPickerOpen(false)}
      onAddFile={handleAddFile}
      orgId={org?.id ?? ''}
      userPartIds={userPartIds}
      repertoire={repertoire}
      releaseAudience={releaseAudience}
    />
  );
}

/** Para quem a playlist é: o público do evento de origem, com nomes para o aviso. */
type ReleaseAudienceTarget = { target: PieceLessonReleaseTarget; name: string };

function buildReleaseAudience(
  audience: ReadingPlaylistSourceEventAudience | null,
  event: EventDetail | null,
): ReleaseAudienceTarget[] {
  if (!audience) {
    return [];
  }
  return [
    ...audience.musicianIds.map((musicianId) => ({
      target: { kind: 'musician' as const, musicianId },
      name:
        event?.musicians.find((musician) => musician.id === musicianId)?.fullName ?? 'aluno',
    })),
    ...audience.groupIds.map((groupId) => ({
      target: { kind: 'group' as const, groupId },
      name: event?.groups.find((group) => group.id === groupId)?.name ?? 'grupo',
    })),
  ];
}

type PlaylistEditorShellProps = {
  backTo: string;
  orgSlug?: string;
  name: string;
  onNameChange: (name: string) => void;
  items: EditableItem[];
  parts: PartWithDivisions[];
  onReorder: (items: EditableItem[]) => void;
  onRemove: (id: string) => void;
  onAddClick: () => void;
  onSave: () => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
  onOpenReader?: (itemIndex: number) => void;
  playlistId?: string;
  userId?: string;
  autoSave?: boolean;
  /** Sem servidor para salvar: dá para ver e abrir o leitor, não para mudar. */
  readOnly?: boolean;
  offline?: boolean;
  highlightedItemIds?: ReadonlySet<string>;
  nameHighlighted?: boolean;
  notice?: ReactNode;
  isSaving: boolean;
  error: string | null;
  isDirty: boolean;
  canSave: boolean;
  sourceEventId?: string | null;
  sourceEventTitle?: string | null;
  eventProgramSync?: {
    eventTitle: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
  };
  pickerOpen: boolean;
  onPickerClose: () => void;
  onAddFile: (
    file: PieceFileWithLinks,
    pieceTitle: string,
    pieceCategory: ReadingPlaylistPieceCategory | null,
    options?: {
      syncToEventProgram?: boolean;
      reference?: AddFileReference;
    },
  ) => void | Promise<void>;
  orgId: string;
  userPartIds: string[];
  repertoire: ReturnType<typeof useRepertoire>;
  releaseAudience?: ReleaseAudienceTarget[];
};

function PlaylistEditorShell({
  backTo,
  orgSlug,
  name,
  onNameChange,
  items,
  parts,
  onReorder,
  onRemove,
  onAddClick,
  onSave,
  onDelete,
  onOpenReader,
  playlistId,
  userId,
  autoSave = false,
  readOnly = false,
  offline = false,
  highlightedItemIds,
  nameHighlighted = false,
  notice,
  isSaving,
  error,
  isDirty,
  canSave,
  sourceEventId,
  sourceEventTitle,
  eventProgramSync,
  pickerOpen,
  onPickerClose,
  onAddFile,
  orgId,
  userPartIds,
  repertoire,
  releaseAudience,
}: PlaylistEditorShellProps) {
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const heading = name.trim() || 'este setlist';
  const bypassBlockRef = useRef(false);
  const isDirtyRef = useRef(isDirty);
  /** O salvamento automático falhou ao sair: a pessoa decide se sai assim mesmo. */
  const [leaveSaveFailed, setLeaveSaveFailed] = useState(false);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !bypassBlockRef.current &&
      isDirty &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    isDirtyRef.current = isDirty;
    if (isDirty) {
      bypassBlockRef.current = false;
    }
  }, [isDirty]);

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      setLeaveSaveFailed(false);
      return;
    }
    if (!autoSave || leaveSaveFailed) {
      return;
    }

    void (async () => {
      const saved = await onSave();
      if (saved) {
        allowLeave();
        blocker.proceed();
        return;
      }

      // Espera a tela receber o resultado: se nada ficou por salvar, é só ficar aqui.
      await new Promise((resolve) => window.setTimeout(resolve));
      if (isDirtyRef.current) {
        setLeaveSaveFailed(true);
      } else {
        blocker.reset();
      }
    })();
  }, [autoSave, blocker.state, onSave, leaveSaveFailed]);

  useEffect(() => {
    if (autoSave || !isDirty) {
      return;
    }

    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, autoSave]);

  function allowLeave() {
    bypassBlockRef.current = true;
  }

  async function handleSaveClick() {
    const saved = await onSave();
    if (!saved) {
      return;
    }
    allowLeave();
    navigate(backTo);
  }

  async function handleSaveAndLeave() {
    const saved = await onSave();
    if (!saved) {
      return;
    }
    allowLeave();
    if (blocker.state === 'blocked') {
      blocker.proceed();
    }
  }

  function handleDiscardAndLeave() {
    allowLeave();
    if (blocker.state === 'blocked') {
      blocker.proceed();
    }
  }

  async function handleConfirmDelete() {
    if (!onDelete) {
      return;
    }
    allowLeave();
    const removed = await onDelete();
    if (!removed) {
      bypassBlockRef.current = false;
    }
  }

  const leaveOpen = blocker.state === 'blocked' && (!autoSave || leaveSaveFailed);

  return (
    <div className={`flex flex-col ${pageContentClass} ${listPageHeightClass}`}>
      {notice}
      <div className={listScrollAreaClass}>
        <section className="mb-6 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <BackButton fallbackTo={backTo} />
            <div
              className={`min-w-0 flex-1 ml-1 ${nameHighlighted ? 'update-highlight' : ''}`}
            >
              <input
                type="text"
                value={name}
                readOnly={readOnly}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Insira um nome"
                aria-label="Nome do setlist"
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xl font-semibold text-text outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 sm:text-2xl"
              />
            </div>
            {playlistId && userId && orgId && items.length > 0 && (
              <OfflinePlaylistDownloadButton
                organizationId={orgId}
                playlistId={playlistId}
                userId={userId}
                pieceFileIds={items.map((item) => item.pieceFileId)}
              />
            )}
          </div>
          {sourceEventId && orgSlug && (
            <p className="text-sm text-muted">
              Setlist do evento:{' '}
              {sourceEventTitle ? (
                <Link
                  to={eventPath(orgSlug, sourceEventId)}
                  className="font-medium text-primary hover:underline"
                >
                  {sourceEventTitle}
                </Link>
              ) : (
                <Link
                  to={eventPath(orgSlug, sourceEventId)}
                  className="font-medium text-primary hover:underline"
                >
                  Ver evento
                </Link>
              )}
            </p>
          )}
        </section>

        <div className="space-y-6">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {offline && (
            <p className="text-sm text-muted">Sem conexão. Para editar, conecte-se à internet.</p>
          )}
          {autoSave && isSaving && (
            <p className="text-sm text-muted">Salvando alterações…</p>
          )}

          <section className="space-y-3">
            {onOpenReader && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenReader(0)}
                  aria-label="Abrir leitor"
                  role="default"
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                >
                  <IconScoreSheet className="h-5 w-5 text-white" />
                  &nbsp;Abrir no leitor
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-1.5 text-base font-semibold text-text">
                Partituras
                <SetlistReadingHelp />
              </h2>
            </div>

            {items.length === 0 ? (
              <p className="text-center text-sm text-muted">Nenhuma partitura no setlist.</p>
            ) : (
              <SortableList
                items={items}
                onReorder={onReorder}
                disabled={readOnly}
                ariaLabel="Ordem das partituras"
                className="space-y-2"
                renderItem={(item, handle) => {
                  const itemIndex = items.findIndex((entry) => entry.id === item.id);
                  const position = playlistItemPosition(item);
                  const notes = item.notes.trim();
                  // Arquivo e parte só aparecem quando acrescentam algo ao título da obra.
                  const pieceKey = item.pieceTitle.trim().toLocaleLowerCase('pt-BR');
                  const details = distinctTitleParts([
                    formatPartLinks(item.partLinks, parts),
                    item.fileTitle,
                  ]).filter((part) => part.toLocaleLowerCase('pt-BR') !== pieceKey);

                  return (
                    <div
                      className={`flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2 ${
                        highlightedItemIds?.has(item.id) ? 'update-highlight' : ''
                      }`}
                    >
                      <SortableDragHandle {...handle} label="Reordenar" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-text">{item.pieceTitle}</p>
                            <p className="text-sm text-text">
                              {position ?? <span className="text-muted">Partitura inteira</span>}
                            </p>
                            {notes && <p className="text-sm text-muted">{notes}</p>}
                            {details.length > 0 && (
                              <p className="mt-0.5 text-xs text-muted">{details.join(' · ')}</p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            {item.pieceCategory && (
                              <CategoryBadge
                                label={item.pieceCategory.name}
                                color={item.pieceCategory.color}
                                slug={item.pieceCategory.slug}
                              />
                            )}
                            <div className="flex items-center gap-1">
                              {onOpenReader && itemIndex >= 0 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenReader(itemIndex)}
                                  aria-label="Abrir leitor"
                                  className="inline-flex items-center justify-center rounded-lg border border-border p-2 text-primary hover:bg-bg"
                                >
                                  <IconScoreSheet className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemove(item.id)}
                                disabled={readOnly}
                                className="rounded-lg border border-border p-2 text-muted hover:text-red-600 disabled:opacity-50"
                                aria-label="Remover"
                              >
                                <IconTrash className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
            )}

            <div className="flex justify-center">
              <button
                type="button"
                onClick={onAddClick}
                disabled={readOnly}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                <IconPlus className="h-4 w-4" />
                Partitura
              </button>
            </div>
          </section>

          {!autoSave && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveClick()}
                disabled={!canSave || isSaving}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {isSaving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          )}
        </div>
      </div>

      {onDelete && (
        <div className="shrink-0 border-t border-border pt-4 md:flex md:justify-end">
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            disabled={isSaving || readOnly}
            className="w-full rounded-lg border border-red-600/40 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600/10 disabled:opacity-50 md:w-auto"
          >
            Excluir setlist
          </button>
        </div>
      )}

      {onDelete && (
        <Modal
          open={deleteOpen}
          onClose={() => !isSaving && setDeleteOpen(false)}
          title="Excluir setlist?"
        >
          <p className="text-sm text-muted">
            O setlist &nbsp;<strong className="text-text">{heading}</strong>&nbsp; será
            removido permanentemente.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setDeleteOpen(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleConfirmDelete()}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isSaving ? 'Excluindo…' : 'Excluir setlist'}
            </button>
          </div>
        </Modal>
      )}

      <Modal
        open={leaveOpen}
        onClose={() => {
          if (!isSaving && blocker.state === 'blocked') {
            blocker.reset();
          }
        }}
        title="Sair sem salvar?"
      >
        <p className="text-sm text-muted">
          Há alterações que ainda não foram salvas.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => blocker.state === 'blocked' && blocker.reset()}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
          >
            Continuar editando
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleDiscardAndLeave}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted hover:bg-bg hover:text-text disabled:opacity-50"
          >
            Sair sem salvar
          </button>
          <button
            type="button"
            disabled={!canSave || isSaving}
            onClick={() => void handleSaveAndLeave()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isSaving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </Modal>

      <AddScoreFileModal
        open={pickerOpen}
        onClose={onPickerClose}
        orgId={orgId}
        userPartIds={userPartIds}
        parts={parts}
        repertoire={repertoire}
        excludedSelectionKeys={items.map((item) => itemSelectionKey(item))}
        eventProgramSync={eventProgramSync}
        releaseAudience={releaseAudience ?? []}
        onSelect={onAddFile}
      />
    </div>
  );
}

type AddScoreFileModalProps = {
  open: boolean;
  onClose: () => void;
  orgId: string;
  userPartIds: string[];
  parts: PartWithDivisions[];
  repertoire: ReturnType<typeof useRepertoire>;
  excludedSelectionKeys: string[];
  eventProgramSync?: {
    eventTitle: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
  };
  onSelect: (
    file: PieceFileWithLinks,
    pieceTitle: string,
    pieceCategory: ReadingPlaylistPieceCategory | null,
    options?: {
      syncToEventProgram?: boolean;
      reference?: AddFileReference;
    },
  ) => void | Promise<void>;
  releaseAudience: ReleaseAudienceTarget[];
};

type ReleaseInfo = {
  canManage: boolean;
  releases: PieceLessonRelease[];
};

type PendingLesson = { file: PieceFileWithLinks; entry: PieceFileTocEntry | null };

function joinNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

function AddScoreFileModal({
  open,
  onClose,
  orgId,
  userPartIds,
  parts,
  repertoire,
  excludedSelectionKeys,
  eventProgramSync,
  onSelect,
  releaseAudience,
}: AddScoreFileModalProps) {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [pieceTitle, setPieceTitle] = useState('');
  const [pieceCategory, setPieceCategory] = useState<ReadingPlaylistPieceCategory | null>(
    null,
  );
  const [scoreFiles, setScoreFiles] = useState<PieceFileWithLinks[]>([]);
  const [tocEntriesByFileId, setTocEntriesByFileId] = useState<
    Map<string, PieceFileTocEntry[]>
  >(new Map());
  const [isLoadingPiece, setIsLoadingPiece] = useState(false);
  // Só preenchido quando a obra usa liberação gradual e a playlist é de um evento.
  const [releaseInfo, setReleaseInfo] = useState<ReleaseInfo | null>(null);
  const [pendingLesson, setPendingLesson] = useState<PendingLesson | null>(null);
  const [isReleasing, setIsReleasing] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<PieceListItem[]>([]);

  const excluded = useMemo(() => new Set(excludedSelectionKeys), [excludedSelectionKeys]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedPieceId(null);
      setScoreFiles([]);
      setTocEntriesByFileId(new Map());
      setReleaseInfo(null);
      setPendingLesson(null);
      setReleaseError(null);
      setSearchResults([]);
      setPieceTitle('');
      setPieceCategory(null);
      return;
    }

    const timeout = window.setTimeout(async () => {
      setIsSearching(true);
      const result = await repertoire.searchPieces(orgId, { query: query || undefined });
      setSearchResults(result.ok ? result.value : []);
      setSearchFailed(!result.ok);
      setIsSearching(false);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [open, query, orgId, repertoire, searchAttempt]);

  async function handleSelectPiece(pieceId: string, title: string) {
    setSelectedPieceId(pieceId);
    setPieceTitle(title);
    setIsLoadingPiece(true);
    setReleaseInfo(null);
    setPendingLesson(null);
    setReleaseError(null);
    const [result, tocResult] = await Promise.all([
      repertoire.getPiece(orgId, pieceId),
      repertoire.listPieceTocEntries(orgId, pieceId),
    ]);
    if (result.ok) {
      // O banco só devolve arquivos que o usuário pode abrir (RLS). Filtrar pela
      // parte de quem edita escondia tudo do maestro numa playlist de aluno;
      // as da própria parte só vêm primeiro.
      const ownCandidates = filterScoreCandidatesForUser(
        result.value.files,
        userPartIds,
        result.value.partLinks,
      );
      const ownIds = new Set(ownCandidates.map((file) => file.id));
      setScoreFiles([
        ...ownCandidates,
        ...result.value.files.filter(
          (file) => file.kind === 'score' && !ownIds.has(file.id),
        ),
      ]);
      const byFile = new Map<string, PieceFileTocEntry[]>();
      for (const entry of tocResult.ok ? tocResult.value : []) {
        const list = byFile.get(entry.pieceFileId) ?? [];
        list.push(entry);
        byFile.set(entry.pieceFileId, list);
      }
      for (const list of byFile.values()) {
        list.sort((left, right) => left.sortOrder - right.sortOrder);
      }
      setTocEntriesByFileId(byFile);
      if (result.value.gradualRelease.enabled && releaseAudience.length > 0) {
        const [stateResult, releasesResult] = await Promise.all([
          repertoire.getMyLessonReleaseState(orgId, pieceId),
          repertoire.listPieceLessonReleases(orgId, pieceId),
        ]);
        if (stateResult.ok && releasesResult.ok) {
          setReleaseInfo({
            canManage: stateResult.value.canManage,
            releases: releasesResult.value,
          });
        }
      }
      setPieceCategory({
        name: result.value.category.name,
        slug: result.value.category.slug,
        color: result.value.category.color,
      });
    } else {
      setScoreFiles([]);
      setTocEntriesByFileId(new Map());
      setPieceCategory(null);
    }
    setIsLoadingPiece(false);
  }

  function isAlreadyAdded(pieceFileId: string, pieceFileTocEntryId: string | null) {
    return excluded.has(
      programUnitIdentityKey({
        pieceFileId,
        startPage: null,
        endPage: null,
        pieceFileTocEntryId,
        navigationShortcutId: null,
      }),
    );
  }

  const availableFiles = scoreFiles.filter(
    (file) =>
      !isAlreadyAdded(file.id, null) ||
      (tocEntriesByFileId.get(file.id) ?? []).some((entry) => !isAlreadyAdded(file.id, entry.id)),
  );

  const audienceGroupIds = new Set(
    releaseAudience.flatMap((item) => (item.target.kind === 'group' ? [item.target.groupId] : [])),
  );

  /** Alunos/grupos do evento que ainda não têm a lição. */
  function unreleasedTargets(lesson: LessonRef): ReleaseAudienceTarget[] {
    if (!releaseInfo) {
      return [];
    }
    const key = lessonKey(lesson);
    const releases = releaseInfo.releases.filter((release) => lessonKey(release) === key);
    return releaseAudience.filter(
      (item) =>
        !releases.some(
          (release) =>
            releaseMatchesTarget(release, item.target) ||
            // Liberada para um grupo do evento: os alunos dele também têm.
            (item.target.kind === 'musician' &&
              release.groupId !== null &&
              audienceGroupIds.has(release.groupId)),
        ),
    );
  }

  function addWholeFile(file: PieceFileWithLinks) {
    void onSelect(file, pieceTitle, pieceCategory, {
      syncToEventProgram: eventProgramSync?.checked ?? false,
    });
  }

  function addLesson(file: PieceFileWithLinks, entry: PieceFileTocEntry | null) {
    if (!entry) {
      addWholeFile(file);
      return;
    }
    void onSelect(file, pieceTitle, pieceCategory, {
      syncToEventProgram: eventProgramSync?.checked ?? false,
      reference: {
        referenceKind: 'toc',
        pieceFileTocEntryId: entry.id,
        label: entry.label,
        referencePages: { start: entry.targetPageNumber, end: entry.endPageNumber },
      },
    });
  }

  function pickLesson(file: PieceFileWithLinks, entry: PieceFileTocEntry | null) {
    setReleaseError(null);
    const lesson = { pieceFileId: file.id, tocEntryId: entry?.id ?? null };
    if (unreleasedTargets(lesson).length > 0) {
      setPendingLesson((current) =>
        current && current.file.id === file.id && current.entry?.id === entry?.id
          ? null
          : { file, entry },
      );
      return;
    }
    addLesson(file, entry);
  }

  async function releaseAndAdd(pending: PendingLesson) {
    if (!selectedPieceId) {
      return;
    }
    const lesson = { pieceFileId: pending.file.id, tocEntryId: pending.entry?.id ?? null };
    setIsReleasing(true);
    setReleaseError(null);
    for (const item of unreleasedTargets(lesson)) {
      const result = await repertoire.releasePieceLessons(orgId, selectedPieceId, item.target, [
        lesson,
      ]);
      if (!result.ok) {
        setIsReleasing(false);
        setReleaseError(`Não foi possível liberar para ${item.name}.`);
        return;
      }
    }
    setIsReleasing(false);
    setPendingLesson(null);
    addLesson(pending.file, pending.entry);
  }

  function renderLessonStatus(lesson: LessonRef) {
    if (!releaseInfo) {
      return null;
    }
    const missing = unreleasedTargets(lesson).length;
    if (missing === 0) {
      return (
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
          Liberada
        </span>
      );
    }
    return (
      <span className="shrink-0 rounded-full bg-bg px-2 py-0.5 text-xs font-medium text-muted">
        {missing < releaseAudience.length ? 'Liberada em parte' : 'Não liberada'}
      </span>
    );
  }

  function renderReleaseBanner(file: PieceFileWithLinks, entry: PieceFileTocEntry | null) {
    if (
      !pendingLesson ||
      pendingLesson.file.id !== file.id ||
      (pendingLesson.entry?.id ?? null) !== (entry?.id ?? null)
    ) {
      return null;
    }
    const missing = unreleasedTargets({ pieceFileId: file.id, tocEntryId: entry?.id ?? null });
    const names = joinNames(missing.map((item) => item.name));
    return (
      <div className="space-y-2 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
        <p>
          Esta lição ainda não foi liberada para <span className="font-medium">{names}</span>.
          {releaseInfo?.canManage ? '' : ' Só quem gerencia a obra pode liberar.'}
        </p>
        {releaseError ? <p className="text-red-700 dark:text-red-300">{releaseError}</p> : null}
        <div className="flex flex-wrap gap-2">
          {releaseInfo?.canManage ? (
            <button
              type="button"
              disabled={isReleasing}
              onClick={() => void releaseAndAdd(pendingLesson)}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isReleasing ? 'Liberando…' : 'Liberar e adicionar'}
            </button>
          ) : null}
          <button
            type="button"
            disabled={isReleasing}
            onClick={() => {
              setPendingLesson(null);
              addLesson(file, entry);
            }}
            className="rounded-md bg-surface px-3 py-1.5 text-xs font-medium text-text hover:bg-bg disabled:opacity-50"
          >
            Adicionar sem liberar
          </button>
        </div>
      </div>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Adicionar partitura">
      <div className="space-y-3">
        {!selectedPieceId ? (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar obra"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
              autoFocus
            />
            {isSearching ? (
              <p className="text-sm text-muted">Buscando…</p>
            ) : searchFailed ? (
              <LoadFailure
                what="as obras"
                onRetry={() => setSearchAttempt((attempt) => attempt + 1)}
              />
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma obra encontrada.</p>
            ) : (
              <ul className="max-h-64 space-y-1 overflow-y-auto">
                {searchResults.map((piece) => (
                  <li key={piece.id}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPiece(piece.id, piece.title)}
                      className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-bg"
                    >
                      <span className="font-medium text-text">{piece.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-text">
              Obra: <span className="font-medium">{pieceTitle}</span>
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedPieceId(null);
                setScoreFiles([]);
                setTocEntriesByFileId(new Map());
                setReleaseInfo(null);
                setPendingLesson(null);
                setPieceCategory(null);
              }}
              className="text-sm text-primary hover:underline"
            >
              Escolher outra obra
            </button>
            {isLoadingPiece ? (
              <p className="text-sm text-muted">Carregando…</p>
            ) : availableFiles.length === 0 ? (
              <p className="text-sm text-muted">Sem partituras disponíveis para adicionar.</p>
            ) : (
              <>
                {eventProgramSync ? (
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={eventProgramSync.checked}
                      onChange={(event) =>
                        eventProgramSync.onCheckedChange(event.target.checked)
                      }
                    />
                    <span>
                      Também adicionar à programação de{' '}
                      <span className="font-medium">{eventProgramSync.eventTitle}</span>{' '}
                      <SetlistProgramSyncHelp />
                    </span>
                  </label>
                ) : null}
                <ul className="max-h-[60vh] space-y-3 overflow-y-auto">
                  {availableFiles.map((file) => {
                    const lessons = tocEntriesByFileId.get(file.id) ?? [];
                    const partLabel = formatPartLinks(file.partLinks, parts);
                    if (lessons.length === 0) {
                      return (
                        <li
                          key={file.id}
                          className="overflow-hidden rounded-lg border border-border bg-surface"
                        >
                          <button
                            type="button"
                            onClick={() => pickLesson(file, null)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-bg"
                          >
                            <span className="min-w-0">
                              <span className="font-medium text-text">{file.title}</span>
                              <span className="ml-2 text-muted">{partLabel}</span>
                            </span>
                            {renderLessonStatus({ pieceFileId: file.id, tocEntryId: null })}
                          </button>
                          {renderReleaseBanner(file, null)}
                        </li>
                      );
                    }
                    return (
                      <li
                        key={file.id}
                        className="overflow-hidden rounded-lg border border-border bg-surface"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-border bg-bg px-3 py-2">
                          <span className="min-w-0 text-sm">
                            <span className="font-medium text-text">{file.title}</span>
                            <span className="ml-2 text-muted">{partLabel}</span>
                          </span>
                          {!isAlreadyAdded(file.id, null) ? (
                            <button
                              type="button"
                              onClick={() => addWholeFile(file)}
                              className="shrink-0 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20"
                            >
                              Partitura inteira
                            </button>
                          ) : null}
                        </div>
                        <ul className="divide-y divide-border">
                          {lessons
                            .filter((entry) => !isAlreadyAdded(file.id, entry.id))
                            .map((entry) => (
                              <li key={entry.id}>
                                <button
                                  type="button"
                                  onClick={() => pickLesson(file, entry)}
                                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-bg"
                                >
                                  <span className="min-w-0 text-text">{entry.label}</span>
                                  <span className="flex shrink-0 items-center gap-2">
                                    {renderLessonStatus({
                                      pieceFileId: file.id,
                                      tocEntryId: entry.id,
                                    })}
                                    <span className="text-xs text-muted">
                                      p. {entry.targetPageNumber}
                                    </span>
                                  </span>
                                </button>
                                {renderReleaseBanner(file, entry)}
                              </li>
                            ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
