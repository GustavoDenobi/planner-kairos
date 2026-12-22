import { createStudyRecordingStore } from '@/infrastructure/pwa/study-recording-store';
import { startConnectionMonitor } from '@/application/offline/connection';
import { createAgendaUseCases, invalidateWriterContextCache } from '@/application/agenda';
import { createOfflineUseCases } from '@/application/offline';
import { noteOwnAgendaChange } from '@/application/offline/agenda-cache-use-cases';
import { noteOwnTaskChange } from '@/application/offline/screen-copy-use-cases';
import { createRepertoireUseCases } from '@/application/repertoire';
import { createEnsembleUseCases } from '@/application/ensemble';
import { createIdentityUseCases } from '@/application/identity';
import { createPlatformUseCases } from '@/application/platform';
import { createPracticeUseCases } from '@/application/practice';
import { createInstrumentUseCases } from '@/application/instruments';
import { createNotificationUseCases } from '@/application/notifications';
import { createMcpConnectorUseCases } from '@/application/mcp';
import { createMcpConnectorGateway } from '@/infrastructure/supabase/mcp-connector-gateway';
import { createNotificationRepository } from '@/infrastructure/supabase/notification-repository';
import { createWebPushDevice } from '@/infrastructure/pwa/web-push-device';
import { pingServer } from '@/infrastructure/supabase/client';
import { createAuthGateway } from '@/infrastructure/supabase/auth-gateway';
import { createFileStorage } from '@/infrastructure/supabase/file-storage';
import { createPlatformAdminGateway } from '@/infrastructure/supabase/platform-admin-gateway';
import { createPlatformRepository } from '@/infrastructure/supabase/platform-repository';
import { createEventRepository } from '@/infrastructure/supabase/event-repository';
import { createEventRecurrenceRepository } from '@/infrastructure/supabase/event-recurrence-repository';
import { createEventAbsenceRepository } from '@/infrastructure/supabase/event-absence-repository';
import { createEventTypeRepository } from '@/infrastructure/supabase/event-type-repository';
import { createRepertoireReportRepository } from '@/infrastructure/supabase/repertoire-report-repository';
import { createInstrumentRepository } from '@/infrastructure/supabase/instrument-repository';
import { createGroupInviteRepository } from '@/infrastructure/supabase/group-invite-repository';
import { createAssignmentRepository } from '@/infrastructure/supabase/assignment-repository';
import { createGroupRepository } from '@/infrastructure/supabase/group-repository';
import { createMusicianClaimRepository } from '@/infrastructure/supabase/musician-claim-repository';
import { createMusicianRepository } from '@/infrastructure/supabase/musician-repository';
import { createMembershipRepository } from '@/infrastructure/supabase/membership-repository';
import { createLegalAcceptanceRepository } from '@/infrastructure/supabase/legal-acceptance-repository';
import { createOrganizationRepository } from '@/infrastructure/supabase/organization-repository';
import { createPartRepository } from '@/infrastructure/supabase/part-repository';
import { createPieceCategoryRepository } from '@/infrastructure/supabase/piece-category-repository';
import { createPieceFileAnnotationRepository } from '@/infrastructure/supabase/piece-file-annotation-repository';
import { createAnnotationSetRepository } from '@/infrastructure/supabase/annotation-set-repository';
import { createPieceFileNavigationShortcutRepository } from '@/infrastructure/supabase/piece-file-navigation-shortcut-repository';
import { createPieceFileMeasureLayoutRepository } from '@/infrastructure/supabase/piece-file-measure-layout-repository';
import { createPieceFileTocEntryRepository } from '@/infrastructure/supabase/piece-file-toc-entry-repository';
import { createPieceLessonReleaseRepository } from '@/infrastructure/supabase/piece-lesson-release-repository';
import { createPieceFileRepository } from '@/infrastructure/supabase/piece-file-repository';
import { createPieceAccessRepository } from '@/infrastructure/supabase/piece-access-repository';
import { createPieceRepository } from '@/infrastructure/supabase/piece-repository';
import { createPieceThemeRepository } from '@/infrastructure/supabase/piece-theme-repository';
import { createSectionRepository } from '@/infrastructure/supabase/section-repository';
import { createAccountDeletionGateway } from '@/infrastructure/supabase/account-deletion-gateway';
import { createTocSuggestionGateway } from '@/infrastructure/supabase/toc-suggestion-gateway';
import { createScoreAiGateway } from '@/infrastructure/supabase/score-ai-gateway';
import { createPdfLibPageSplitter } from '@/infrastructure/pdf/pdf-lib-page-splitter';
import { createPasswordRecoveryGateway } from '@/infrastructure/supabase/password-recovery-gateway';
import { createPreviewAssetGateway } from '@/infrastructure/supabase/preview-asset-gateway';
import { createProfileRepository } from '@/infrastructure/supabase/profile-repository';
import { createReadingPlaylistRepository } from '@/infrastructure/supabase/reading-playlist-repository';
import { createPracticeSubmissionRepository } from '@/infrastructure/supabase/practice-submission-repository';
import { createPracticeTaskRepository } from '@/infrastructure/supabase/practice-task-repository';
import { createOfflineStorage } from '@/infrastructure/pwa';
import { createDevicePlatform } from '@/infrastructure/device/device-platform';

// Depois de uma escrita que muda papéis, músicos ou assignments, o contexto de
// escrita guardado em memória (loadWriterContext) deixa de valer.
function invalidatingWriterContext<T extends object, K extends keyof T>(repo: T, methods: K[]): T {
  return afterWrites(repo, methods, invalidateWriterContextCache);
}

// Depois de mudar a agenda neste aparelho, a cópia offline anterior não é mais mostrada.
function notingAgendaChanges<T extends object, K extends keyof T>(repo: T, methods: K[]): T {
  return afterWrites(repo, methods, noteOwnAgendaChange);
}

function afterWrites<T extends object, K extends keyof T>(
  repo: T,
  methods: K[],
  afterWrite: () => void,
): T {
  const wrapped = { ...repo };
  for (const method of methods) {
    const original = repo[method];
    if (typeof original !== 'function') {
      continue;
    }
    wrapped[method] = (async (...args: unknown[]) => {
      try {
        return await original.apply(repo, args);
      } finally {
        afterWrite();
      }
    }) as T[K];
  }
  return wrapped;
}

export function createAppServices() {
  startConnectionMonitor(pingServer);
  const auth = createAuthGateway();
  const profileRepo = createProfileRepository();
  const orgRepo = createOrganizationRepository();
  const membershipRepo = invalidatingWriterContext(createMembershipRepository(), [
    'grantAdmin',
    'revokeAdmin',
  ]);
  const legalRepo = createLegalAcceptanceRepository();
  const inviteRepo = invalidatingWriterContext(createGroupInviteRepository(), ['redeem']);
  const musicianClaimRepo = invalidatingWriterContext(createMusicianClaimRepository(), ['claim']);
  const recoveryGateway = createPasswordRecoveryGateway();
  const fileStorage = createFileStorage();
  const groupRepo = invalidatingWriterContext(createGroupRepository(), ['delete']);
  const musicianRepo = invalidatingWriterContext(createMusicianRepository(), [
    'create',
    'update',
    'merge',
    'delete',
  ]);
  const partRepo = createPartRepository();
  const sectionRepo = createSectionRepository();
  const assignmentRepo = invalidatingWriterContext(createAssignmentRepository(), [
    'create',
    'update',
    'remove',
  ]);
  const categoryRepo = createPieceCategoryRepository();
  const themeRepo = createPieceThemeRepository();
  const pieceRepo = createPieceRepository();
  const pieceAccessRepo = createPieceAccessRepository();
  const pieceFileRepo = createPieceFileRepository();
  const lessonReleaseRepo = createPieceLessonReleaseRepository();
  const annotationRepo = createPieceFileAnnotationRepository();
  const annotationSetRepo = createAnnotationSetRepository();
  const navigationShortcutRepo = createPieceFileNavigationShortcutRepository();
  const tocEntryRepo = createPieceFileTocEntryRepository();
  const playlistRepo = createReadingPlaylistRepository();
  const eventTypeRepo = notingAgendaChanges(createEventTypeRepository(), [
    'create',
    'update',
    'delete',
  ]);
  const eventRepo = notingAgendaChanges(createEventRepository(), [
    'create',
    'update',
    'replaceProgram',
    'appendPieceToEventPrograms',
    'delete',
    'setCancelledAt',
    'bulkCancelFutureOccurrences',
    'bulkCancelOccurrencesFromInstant',
    'markAsException',
    'bulkUpdateFutureOccurrences',
    'replaceAudienceForFutureOccurrences',
  ]);
  const eventRecurrenceRepo = notingAgendaChanges(createEventRecurrenceRepository(), [
    'createWithOccurrences',
    'cancel',
    'updateTemplate',
    'replaceAudience',
    'deleteOccurrencesFromIndex',
    'deleteOccurrencesAfterDate',
    'truncateSeriesEnd',
    'deleteNonExceptionOccurrencesFromInstant',
    'insertOccurrences',
  ]);
  const eventAbsenceRepo = notingAgendaChanges(createEventAbsenceRepository(), [
    'markAbsent',
    'unmarkAbsent',
  ]);

  const identity = createIdentityUseCases({
    auth,
    profileRepo,
    orgRepo,
    membershipRepo,
    inviteRepo,
    musicianClaimRepo,
    recoveryGateway,
    fileStorage,
    legalRepo,
    previewAssetGateway: createPreviewAssetGateway(),
    accountDeletionGateway: createAccountDeletionGateway(),
  });

  const ensemble = createEnsembleUseCases({
    groupRepo,
    musicianRepo,
    partRepo,
    sectionRepo,
    assignmentRepo,
  });

  const repertoire = createRepertoireUseCases({
    categoryRepo,
    themeRepo,
    pieceRepo,
    accessRepo: pieceAccessRepo,
    fileRepo: pieceFileRepo,
    annotationRepo,
    annotationSetRepo,
    navigationShortcutRepo,
    tocEntryRepo,
    tocSuggestionGateway: createTocSuggestionGateway(),
    scoreAiGateway: createScoreAiGateway(),
    pdfSplitter: createPdfLibPageSplitter(),
    lessonReleaseRepo,
    playlistRepo,
    reportRepo: createRepertoireReportRepository(),
    partRepo,
    fileStorage,
    membershipRepo,
    musicianRepo,
    assignmentRepo,
    orgRepo,
  });

  const agenda = createAgendaUseCases({
    eventTypeRepo,
    eventRepo,
    eventRecurrenceRepo,
    eventAbsenceRepo,
    pieceRepo,
    tocRepo: tocEntryRepo,
    membershipRepo,
    musicianRepo,
    assignmentRepo,
    groupRepo,
    orgRepo,
  });

  const offlineStorage = createOfflineStorage();
  const platformRepo = createPlatformRepository();
  const platformAdminGateway = createPlatformAdminGateway();

  const offline = createOfflineUseCases({
    pieceRepo,
    fileRepo: pieceFileRepo,
    fileStorage,
    annotationRepo,
    annotationSetRepo,
    navigationShortcutRepo,
    tocEntryRepo,
    measureLayoutRepo: createPieceFileMeasureLayoutRepository(),
    playlistRepo,
    offlineStorage,
    eventRepo,
    eventTypeRepo,
    membershipRepo,
    musicianRepo,
    assignmentRepo,
    groupRepo,
    orgRepo,
    partRepo,
    sectionRepo,
  });

  const platform = createPlatformUseCases({
    platformRepo,
    platformAdminGateway,
  });

  const practice = createPracticeUseCases({
    taskRepo: afterWrites(
      createPracticeTaskRepository(),
      ['create', 'update', 'setAudience', 'setClosed', 'delete'],
      noteOwnTaskChange,
    ),
    submissionRepo: afterWrites(
      createPracticeSubmissionRepository(),
      ['create', 'review', 'delete'],
      noteOwnTaskChange,
    ),
    assignmentRepo,
    groupRepo,
    lessonReleaseRepo,
    membershipRepo,
    musicianRepo,
    orgRepo,
    pieceRepo,
    pieceFileRepo,
    tocRepo: tocEntryRepo,
    fileStorage,
  });

  const instruments = createInstrumentUseCases({
    instrumentRepo: createInstrumentRepository(),
    musicianRepo,
  });

  const notifications = createNotificationUseCases({
    notificationRepo: createNotificationRepository(),
    pushDevice: createWebPushDevice(),
  });

  const mcpConnector = createMcpConnectorUseCases({ gateway: createMcpConnectorGateway() });

  const device = createDevicePlatform();

  return {
    identity,
    ensemble,
    repertoire,
    agenda,
    offline,
    platform,
    practice,
    instruments,
    notifications,
    mcpConnector,
    device,
    studyRecordings: createStudyRecordingStore(),
  };
}
