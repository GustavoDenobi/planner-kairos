import type { FileStorage } from '@/application/ports/file-storage';
import type {
  AnnotationReadingOptions,
  OfflineAnnotationStore,
} from '@/application/ports/offline-annotation-store';
import type { OfflineNavigationShortcutStore } from '@/application/ports/offline-navigation-shortcut-store';
import type { OfflineTocEntryStore } from '@/application/ports/offline-toc-entry-store';
import type { OfflineFileCache } from '@/application/ports/offline-file-cache';
import type { OfflineIdentityStore } from '@/application/ports/offline-identity-store';
import type { OfflinePlaylistCache } from '@/application/ports/offline-playlist-cache';
import type { OfflineAgendaCache } from '@/application/ports/offline-agenda-cache';
import type { OfflineMusicianCache } from '@/application/ports/offline-musician-cache';
import type { OfflineOrgImageCache } from '@/application/ports/offline-org-image-cache';
import type { OfflineScreenCache } from '@/application/ports/offline-screen-cache';
import type { PracticeTaskList } from '@/application/practice';
import type { EventRepository } from '@/application/ports/event-repository';
import type { EventTypeRepository } from '@/application/ports/event-type-repository';
import type { AssignmentRepository } from '@/application/ports/assignment-repository';
import type { GroupRepository } from '@/application/ports/group-repository';
import type { PartRepository } from '@/application/ports/part-repository';
import type { SectionRepository } from '@/application/ports/section-repository';
import type { MembershipRepository } from '@/application/ports/membership-repository';
import type { MusicianRepository } from '@/application/ports/musician-repository';
import type { OrganizationRepository } from '@/application/ports/organization-repository';
import type { PieceFileAnnotationRepository } from '@/application/ports/piece-file-annotation-repository';
import type { AnnotationSetRepository } from '@/application/ports/annotation-set-repository';
import type { PieceFileNavigationShortcutRepository } from '@/application/ports/piece-file-navigation-shortcut-repository';
import type { PieceFileTocEntryRepository } from '@/application/ports/piece-file-toc-entry-repository';
import type { PieceFileRepository } from '@/application/ports/piece-file-repository';
import type { PieceRepository } from '@/application/ports/piece-repository';
import type { ReadingPlaylistRepository } from '@/application/ports/reading-playlist-repository';
import type {
  CreatePdfAnnotationInput,
  CreateAnnotationSetInput,
  CreatePdfNavigationShortcutInput,
  CreatePieceFileTocEntryInput,
  UpdateAnnotationSetInput,
  UpdatePdfAnnotationInput,
  UpdatePdfNavigationShortcutInput,
  UpdatePieceFileTocEntryInput,
} from '@/domain/repertoire';
import type { AnnotationViewerContext } from '@/application/ports/offline-annotation-store';
import {
  createAnnotationSetWithOffline,
  deleteAnnotationSetWithOffline,
  listAnnotationSetsForReading,
  updateAnnotationSetWithOffline,
} from './annotation-set-offline-use-cases';
import {
  createNavigationShortcutWithOffline,
  deleteNavigationShortcutWithOffline,
  listNavigationShortcutsForReading,
  reorderNavigationShortcutsWithOffline,
  syncPendingNavigationShortcutChanges,
  updateNavigationShortcutWithOffline,
} from './navigation-shortcut-offline-use-cases';
import {
  createTocEntryWithOffline,
  deleteTocEntryWithOffline,
  listTocEntriesForReading,
  reorderTocEntriesWithOffline,
  syncPendingTocEntryChanges,
  updateTocEntryWithOffline,
} from './toc-entry-offline-use-cases';
import {
  createAnnotationsWithOffline,
  createAnnotationWithOffline,
  deleteAnnotationWithOffline,
  listAnnotationsForReading,
  updateAnnotationWithOffline,
} from './annotation-offline-use-cases';
import {
  cachePieceFileForOffline,
  estimatePlaylistCacheSize,
  getFileOfflineStatus,
  removeCachedPieceFile,
  resolvePieceFileForReading,
  type ResolvePieceFileForReadingOptions,
} from './file-cache-use-cases';
import {
  cacheReadingPlaylistForOffline,
  cacheUserReadingPlaylistsForOffline,
  getCachedReadingPlaylist,
  listReadingPlaylistsFromCopy,
  removeCachedPlaylist,
  saveReadingPlaylistToCopy,
  syncPendingOfflineChanges,
} from './playlist-cache-use-cases';
import {
  clearIdentitySnapshot,
  findOrganizationBySlug,
  getIdentitySnapshot,
  saveIdentitySnapshot,
  sessionFromIdentitySnapshot,
  sessionFromOfflineSnapshot,
} from './identity-snapshot-use-cases';
import {
  cacheAgendaForOffline,
  getCachedAgendaMeta,
  getCachedAssociableAudience,
  getCachedEventDetail,
  getCachedEventTypes,
  listCachedEventsInRange,
  saveEventListToAgendaCopy,
  saveEventToAgendaCopy,
} from './agenda-cache-use-cases';
import {
  cacheMusiciansForOffline,
  getCachedGroupDetail,
  getCachedMusicianDetail,
  saveGroupsToCopy,
  saveGroupToCopy,
  saveMusiciansToCopy,
  saveMusicianToCopy,
  getCachedGroup,
  getCachedMusician,
  getCachedMusiciansFilterData,
  getCachedMusiciansMeta,
  getCachedSectionPartIdsByGroup,
  listCachedAssignmentsForGroup,
  listCachedAssignmentsForMusician,
  listCachedGroups,
  listCachedMusicians,
  listCachedSectionsForGroup,
} from './musician-cache-use-cases';
import {
  clearOrgImageMemoryCache,
  getCachedOrgImageObjectUrl,
  prefetchOrgImages,
  removeOrgImageFromCache,
  resolveOrgImageObjectUrl,
} from './org-image-cache-use-cases';
import {
  getNoticesCopy,
  getPracticeTasksCopy,
  saveNoticesCopy,
  savePracticeTasksCopy,
  type NoticesCopy,
} from './screen-copy-use-cases';
import type { CachePlaylistProgress } from './types';

export type OfflineStoragePorts = {
  fileCache: OfflineFileCache;
  annotationStore: OfflineAnnotationStore;
  navigationShortcutStore: OfflineNavigationShortcutStore;
  tocEntryStore: OfflineTocEntryStore;
  playlistCache: OfflinePlaylistCache;
  identityStore: OfflineIdentityStore;
  agendaCache: OfflineAgendaCache;
  musicianCache: OfflineMusicianCache;
  orgImageCache: OfflineOrgImageCache;
  screenCache: OfflineScreenCache;
};

export type OfflineUseCaseDeps = {
  pieceRepo: PieceRepository;
  fileRepo: PieceFileRepository;
  fileStorage: FileStorage;
  annotationRepo: PieceFileAnnotationRepository;
  annotationSetRepo: AnnotationSetRepository;
  navigationShortcutRepo: PieceFileNavigationShortcutRepository;
  tocEntryRepo: PieceFileTocEntryRepository;
  playlistRepo: ReadingPlaylistRepository;
  offlineStorage: OfflineStoragePorts;
  eventRepo: EventRepository;
  eventTypeRepo: EventTypeRepository;
  membershipRepo: MembershipRepository;
  musicianRepo: MusicianRepository;
  assignmentRepo: AssignmentRepository;
  groupRepo: GroupRepository;
  orgRepo: OrganizationRepository;
  partRepo: PartRepository;
  sectionRepo: SectionRepository;
};

export function createOfflineUseCases(deps: OfflineUseCaseDeps) {
  const fileCache = deps.offlineStorage.fileCache;
  const annotationStore = deps.offlineStorage.annotationStore;
  const navigationShortcutStore = deps.offlineStorage.navigationShortcutStore;
  const tocEntryStore = deps.offlineStorage.tocEntryStore;
  const playlistCache = deps.offlineStorage.playlistCache;
  const identityStore = deps.offlineStorage.identityStore;
  const agendaCache = deps.offlineStorage.agendaCache;
  const musicianCache = deps.offlineStorage.musicianCache;
  const orgImageCache = deps.offlineStorage.orgImageCache;
  const screenCache = deps.offlineStorage.screenCache;
  const getOrgImageSignedUrl = (storageKey: string) => deps.fileStorage.getSignedUrl(storageKey);

  return {
    cachePieceFileForOffline: (organizationId: string, pieceId: string, fileId: string) =>
      cachePieceFileForOffline(
        deps.pieceRepo,
        deps.fileRepo,
        deps.fileStorage,
        fileCache,
        organizationId,
        pieceId,
        fileId,
      ),

    cacheReadingPlaylistForOffline: (
      organizationId: string,
      playlistId: string,
      userId: string,
      onProgress?: (progress: CachePlaylistProgress) => void,
    ) =>
      cacheReadingPlaylistForOffline(
        deps.pieceRepo,
        deps.fileRepo,
        deps.fileStorage,
        fileCache,
        deps.playlistRepo,
        playlistCache,
        deps.annotationRepo,
        annotationStore,
        deps.annotationSetRepo,
        deps.      navigationShortcutRepo,
      navigationShortcutStore,
      deps.tocEntryRepo,
      tocEntryStore,
      organizationId,
      playlistId,
      userId,
      onProgress,
    ),

    cacheUserReadingPlaylistsForOffline: (
      organizationId: string,
      userId: string,
      onProgress?: (progress: CachePlaylistProgress) => void,
    ) =>
      cacheUserReadingPlaylistsForOffline(
        deps.pieceRepo,
        deps.fileRepo,
        deps.fileStorage,
        fileCache,
        deps.playlistRepo,
        playlistCache,
        deps.annotationRepo,
        annotationStore,
        deps.annotationSetRepo,
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        userId,
        onProgress,
      ),

    resolvePieceFileForReading: (
      organizationId: string,
      pieceId: string,
      fileId: string,
      options?: ResolvePieceFileForReadingOptions,
    ) =>
      resolvePieceFileForReading(
        deps.pieceRepo,
        deps.fileRepo,
        deps.fileStorage,
        fileCache,
        organizationId,
        pieceId,
        fileId,
        options,
      ),

    listAnnotationsForReading: (
      organizationId: string,
      pieceFileId: string,
      viewer?: AnnotationViewerContext,
      options?: AnnotationReadingOptions,
    ) =>
      listAnnotationsForReading(
        deps.annotationRepo,
        annotationStore,
        organizationId,
        pieceFileId,
        viewer,
        options,
      ),

    listAnnotationSetsForReading: (
      organizationId: string,
      pieceFileId: string,
      viewer?: AnnotationViewerContext,
      options?: AnnotationReadingOptions,
    ) =>
      listAnnotationSetsForReading(
        deps.annotationSetRepo,
        annotationStore,
        organizationId,
        pieceFileId,
        viewer,
        options,
      ),

    createAnnotationSet: (
      organizationId: string,
      pieceId: string,
      authorUserId: string,
      input: CreateAnnotationSetInput,
      audienceLookup?: import('@/domain/repertoire').AnnotationSetAudienceLookup,
    ) =>
      createAnnotationSetWithOffline(
        deps.annotationSetRepo,
        annotationStore,
        organizationId,
        pieceId,
        authorUserId,
        input,
        audienceLookup,
      ),

    updateAnnotationSet: (
      organizationId: string,
      setId: string,
      input: UpdateAnnotationSetInput,
    ) =>
      updateAnnotationSetWithOffline(
        deps.annotationSetRepo,
        annotationStore,
        organizationId,
        setId,
        input,
      ),

    deleteAnnotationSet: (
      organizationId: string,
      pieceFileId: string,
      setId: string,
    ) =>
      deleteAnnotationSetWithOffline(
        deps.annotationSetRepo,
        annotationStore,
        organizationId,
        pieceFileId,
        setId,
      ),

    createPieceFileAnnotation: (
      organizationId: string,
      pieceId: string,
      authorUserId: string,
      input: CreatePdfAnnotationInput,
    ) =>
      createAnnotationWithOffline(
        deps.annotationRepo,
        annotationStore,
        organizationId,
        pieceId,
        authorUserId,
        input,
      ),

    createPieceFileAnnotations: (
      organizationId: string,
      pieceId: string,
      authorUserId: string,
      inputs: CreatePdfAnnotationInput[],
    ) =>
      createAnnotationsWithOffline(
        deps.annotationRepo,
        annotationStore,
        organizationId,
        pieceId,
        authorUserId,
        inputs,
      ),

    deletePieceFileAnnotation: (
      organizationId: string,
      pieceFileId: string,
      annotationId: string,
    ) =>
      deleteAnnotationWithOffline(
        deps.annotationRepo,
        annotationStore,
        organizationId,
        pieceFileId,
        annotationId,
      ),

    updatePieceFileAnnotation: (
      organizationId: string,
      pieceFileId: string,
      annotationId: string,
      input: UpdatePdfAnnotationInput,
    ) =>
      updateAnnotationWithOffline(
        deps.annotationRepo,
        annotationStore,
        organizationId,
        pieceFileId,
        annotationId,
        input,
      ),

    listNavigationShortcutsForReading: (organizationId: string, pieceFileId: string) =>
      listNavigationShortcutsForReading(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        organizationId,
        pieceFileId,
      ),

    createPieceFileNavigationShortcut: (
      organizationId: string,
      pieceId: string,
      authorUserId: string,
      input: CreatePdfNavigationShortcutInput,
    ) =>
      createNavigationShortcutWithOffline(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        organizationId,
        pieceId,
        authorUserId,
        input,
      ),

    updatePieceFileNavigationShortcut: (
      organizationId: string,
      pieceFileId: string,
      shortcutId: string,
      input: UpdatePdfNavigationShortcutInput,
    ) =>
      updateNavigationShortcutWithOffline(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        organizationId,
        pieceFileId,
        shortcutId,
        input,
      ),

    deletePieceFileNavigationShortcut: (
      organizationId: string,
      pieceFileId: string,
      shortcutId: string,
    ) =>
      deleteNavigationShortcutWithOffline(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        organizationId,
        pieceFileId,
        shortcutId,
      ),

    reorderPieceFileNavigationShortcuts: (
      organizationId: string,
      pieceFileId: string,
      orderedIds: string[],
    ) =>
      reorderNavigationShortcutsWithOffline(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
        organizationId,
        pieceFileId,
        orderedIds,
      ),

    listTocEntriesForReading: (organizationId: string, pieceFileId: string) =>
      listTocEntriesForReading(
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        pieceFileId,
      ),

    createPieceFileTocEntry: (
      organizationId: string,
      pieceId: string,
      input: CreatePieceFileTocEntryInput,
    ) =>
      createTocEntryWithOffline(
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        pieceId,
        input,
      ),

    updatePieceFileTocEntry: (
      organizationId: string,
      pieceFileId: string,
      entryId: string,
      input: UpdatePieceFileTocEntryInput,
    ) =>
      updateTocEntryWithOffline(
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        pieceFileId,
        entryId,
        input,
      ),

    deletePieceFileTocEntry: (
      organizationId: string,
      pieceFileId: string,
      entryId: string,
    ) =>
      deleteTocEntryWithOffline(
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        pieceFileId,
        entryId,
      ),

    reorderPieceFileTocEntries: (
      organizationId: string,
      pieceFileId: string,
      orderedIds: string[],
    ) =>
      reorderTocEntriesWithOffline(
        deps.tocEntryRepo,
        tocEntryStore,
        organizationId,
        pieceFileId,
        orderedIds,
      ),

    getOfflineStatus: (
      organizationId: string,
      pieceId: string,
      fileId: string,
    ) =>
      getFileOfflineStatus(
        deps.fileRepo,
        fileCache,
        annotationStore,
        organizationId,
        pieceId,
        fileId,
      ),

    removeCachedPieceFile: (fileId: string) => removeCachedPieceFile(fileCache, fileId),

    removeCachedPlaylist: (playlistId: string) =>
      removeCachedPlaylist(playlistCache, fileCache, playlistId),

    getCachedReadingPlaylist: (playlistId: string) =>
      getCachedReadingPlaylist(playlistCache, playlistId),

    listReadingPlaylistsFromCopy: (organizationId: string, userId: string) =>
      listReadingPlaylistsFromCopy(playlistCache, organizationId, userId),

    saveReadingPlaylistToCopy: (
      playlist: import('@/domain/repertoire').ReadingPlaylistDetail,
    ) => saveReadingPlaylistToCopy(playlistCache, playlist),

    getIdentitySnapshot: () => getIdentitySnapshot(identityStore),

    saveIdentitySnapshot: (
      session: import('@/application/ports/auth-gateway').AuthSession,
      organizations: import('@/application/ports/organization-repository').OrganizationWithRole[],
      currentOrgSlug: string | null,
    ) => saveIdentitySnapshot(identityStore, session, organizations, currentOrgSlug),

    sessionFromIdentitySnapshot: sessionFromIdentitySnapshot,

    sessionFromOfflineSnapshot: sessionFromOfflineSnapshot,

    findOrganizationBySlug: findOrganizationBySlug,

    estimatePlaylistCacheSize: (organizationId: string, pieceFileIds: string[]) =>
      estimatePlaylistCacheSize(deps.fileRepo, organizationId, pieceFileIds),

    syncPendingOfflineChanges: async (currentUserId?: string | null) => {
      const annotationResult = await syncPendingOfflineChanges(
        deps.annotationRepo,
        annotationStore,
        deps.annotationSetRepo,
        currentUserId,
      );
      const shortcutResult = await syncPendingNavigationShortcutChanges(
        deps.navigationShortcutRepo,
        navigationShortcutStore,
      );
      const tocResult = await syncPendingTocEntryChanges(
        deps.tocEntryRepo,
        tocEntryStore,
      );
      return {
        synced: annotationResult.synced + shortcutResult.synced + tocResult.synced,
        failed: annotationResult.failed + shortcutResult.failed + tocResult.failed,
      };
    },

    cacheAgendaForOffline: (organizationId: string, userId: string) =>
      cacheAgendaForOffline(
        deps.eventRepo,
        deps.eventTypeRepo,
        deps.membershipRepo,
        deps.musicianRepo,
        deps.assignmentRepo,
        deps.groupRepo,
        deps.orgRepo,
        agendaCache,
        organizationId,
        userId,
      ),

    listCachedEventsInRange: (
      organizationId: string,
      userId: string,
      options: import('./agenda-cache-use-cases').CachedEventsInRangeOptions,
    ) => listCachedEventsInRange(agendaCache, organizationId, userId, options),

    getCachedEventDetail: (organizationId: string, userId: string, eventId: string) =>
      getCachedEventDetail(agendaCache, organizationId, userId, eventId),

    saveEventToAgendaCopy: (
      organizationId: string,
      userId: string,
      eventId: string,
      detail: import('@/domain/agenda').EventDetail | null,
    ) => saveEventToAgendaCopy(agendaCache, organizationId, userId, eventId, detail),

    saveEventListToAgendaCopy: (
      organizationId: string,
      userId: string,
      events: import('@/domain/agenda').EventListItem[],
    ) => saveEventListToAgendaCopy(agendaCache, organizationId, userId, events),

    getCachedEventTypes: (organizationId: string, userId: string) =>
      getCachedEventTypes(agendaCache, organizationId, userId),

    getCachedAssociableAudience: (organizationId: string, userId: string) =>
      getCachedAssociableAudience(agendaCache, organizationId, userId),

    getCachedAgendaMeta: (organizationId: string, userId: string) =>
      getCachedAgendaMeta(agendaCache, organizationId, userId),

    getPracticeTasksCopy: (organizationId: string, userId: string) =>
      getPracticeTasksCopy(screenCache, organizationId, userId),

    savePracticeTasksCopy: (organizationId: string, userId: string, list: PracticeTaskList) =>
      savePracticeTasksCopy(screenCache, organizationId, userId, list),

    getNoticesCopy: (organizationId: string, userId: string) =>
      getNoticesCopy(screenCache, organizationId, userId),

    saveNoticesCopy: (organizationId: string, userId: string, copy: NoticesCopy) =>
      saveNoticesCopy(screenCache, organizationId, userId, copy),

    cacheMusiciansForOffline: (organizationId: string, userId: string) =>
      cacheMusiciansForOffline(
        deps.musicianRepo,
        deps.groupRepo,
        deps.partRepo,
        deps.sectionRepo,
        musicianCache,
        organizationId,
        userId,
      ),

    saveMusiciansToCopy: (
      organizationId: string,
      userId: string,
      musicians: import('@/domain/ensemble').MusicianListItem[],
    ) => saveMusiciansToCopy(musicianCache, organizationId, userId, musicians),

    saveMusicianToCopy: (
      organizationId: string,
      userId: string,
      musicianId: string,
      detail: import('./musician-cache-use-cases').CachedMusicianDetail | null,
    ) => saveMusicianToCopy(musicianCache, organizationId, userId, musicianId, detail),

    saveGroupsToCopy: (
      organizationId: string,
      userId: string,
      groups: import('@/domain/ensemble').GroupListItem[],
    ) => saveGroupsToCopy(musicianCache, organizationId, userId, groups),

    saveGroupToCopy: (
      organizationId: string,
      userId: string,
      groupId: string,
      detail: import('./musician-cache-use-cases').CachedGroupDetail | null,
    ) => saveGroupToCopy(musicianCache, organizationId, userId, groupId, detail),

    getCachedMusicianDetail: (organizationId: string, userId: string, musicianId: string) =>
      getCachedMusicianDetail(musicianCache, organizationId, userId, musicianId),

    getCachedGroupDetail: (organizationId: string, userId: string, groupId: string) =>
      getCachedGroupDetail(musicianCache, organizationId, userId, groupId),

    listCachedMusicians: (
      organizationId: string,
      userId: string,
      options?: import('@/application/ports/musician-repository').ListMusiciansOptions,
    ) => listCachedMusicians(musicianCache, organizationId, userId, options),

    getCachedMusician: (organizationId: string, userId: string, musicianId: string) =>
      getCachedMusician(musicianCache, organizationId, userId, musicianId),

    listCachedAssignmentsForMusician: (
      organizationId: string,
      userId: string,
      musicianId: string,
    ) => listCachedAssignmentsForMusician(musicianCache, organizationId, userId, musicianId),

    getCachedMusiciansFilterData: (organizationId: string, userId: string) =>
      getCachedMusiciansFilterData(musicianCache, organizationId, userId),

    getCachedMusiciansMeta: (organizationId: string, userId: string) =>
      getCachedMusiciansMeta(musicianCache, organizationId, userId),

    listCachedGroups: (
      organizationId: string,
      userId: string,
      options?: import('./musician-cache-use-cases').ListCachedGroupsOptions,
    ) => listCachedGroups(musicianCache, organizationId, userId, options),

    getCachedGroup: (organizationId: string, userId: string, groupId: string) =>
      getCachedGroup(musicianCache, organizationId, userId, groupId),

    listCachedAssignmentsForGroup: (
      organizationId: string,
      userId: string,
      groupId: string,
    ) => listCachedAssignmentsForGroup(musicianCache, organizationId, userId, groupId),

    listCachedSectionsForGroup: (organizationId: string, userId: string, groupId: string) =>
      listCachedSectionsForGroup(musicianCache, organizationId, userId, groupId),

    getCachedSectionPartIdsByGroup: (organizationId: string, userId: string, groupId: string) =>
      getCachedSectionPartIdsByGroup(musicianCache, organizationId, userId, groupId),

    getCachedOrgImageObjectUrl: (storageKey: string) => getCachedOrgImageObjectUrl(storageKey),

    resolveOrgImageUrl: (storageKey: string) =>
      resolveOrgImageObjectUrl(orgImageCache, storageKey, getOrgImageSignedUrl),

    prefetchOrgImages: (storageKeys: Array<string | null | undefined>) =>
      prefetchOrgImages(orgImageCache, storageKeys, getOrgImageSignedUrl),

    removeOrgImageFromCache: (storageKey: string) =>
      removeOrgImageFromCache(orgImageCache, storageKey),

    /** Alterações feitas sem conexão que ainda não chegaram ao servidor. */
    countPendingChanges: async () => {
      const queues = await Promise.all([
        annotationStore.listOutbox(),
        navigationShortcutStore.listOutbox(),
        tocEntryStore.listOutbox(),
      ]);
      return queues.reduce((total, queue) => total + queue.length, 0);
    },

    clearAllOfflineData: async () => {
      clearOrgImageMemoryCache();
      await fileCache.clearAll();
      await annotationStore.clearAll();
      await navigationShortcutStore.clearAll();
      await tocEntryStore.clearAll();
      await playlistCache.clearAll();
      await agendaCache.clearAll();
      await musicianCache.clearAll();
      await orgImageCache.clearAll();
      await screenCache.clearAll();
      await clearIdentitySnapshot(identityStore);
    },
  };
}

export type OfflineUseCases = ReturnType<typeof createOfflineUseCases>;

export type { NoticesCopy } from './screen-copy-use-cases';
export type { CachePlaylistProgress, OfflineStatus, ResolvedPieceFile } from './types';
export type { OfflineFileStatus } from './types';
export type { CachedEventsInRangeOptions, CachedEventsInRangeResult } from './agenda-cache-use-cases';
export type {
  CachedGroupDetail,
  CachedGroupsListResult,
  CachedMusicianDetail,
  CachedMusiciansListResult,
} from './musician-cache-use-cases';
