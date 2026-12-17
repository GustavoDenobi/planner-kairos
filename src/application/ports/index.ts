export type { AuthGateway, AuthSession, AuthUser } from './auth-gateway';
export type { ProfileRepository } from './profile-repository';
export type { OrganizationRepository, OrganizationWithRole } from './organization-repository';
export type { MembershipRepository } from './membership-repository';
export type { GroupInviteRepository } from './group-invite-repository';
export type { PasswordRecoveryGateway } from './password-recovery-gateway';
export type {
  AccountDeletionError,
  AccountDeletionGateway,
  AccountDeletionResult,
} from './account-deletion-gateway';
export type { FileStorage } from './file-storage';
export type { LegalAcceptanceRepository } from './legal-acceptance-repository';
export type { GroupRepository, GroupInput } from './group-repository';
export type { MusicianRepository, MusicianName } from './musician-repository';
export type { MusicianClaimRepository } from './musician-claim-repository';
export type { PartRepository, PartWithDivisions } from './part-repository';
export type { SectionRepository } from './section-repository';
export type {
  AssignmentRepository,
  AssignmentAudienceRow,
  AssignmentGroupingRow,
} from './assignment-repository';
export type { PieceCategoryRepository } from './piece-category-repository';
export type { PieceThemeRepository } from './piece-theme-repository';
export type { PieceRepository, SearchPiecesOptions } from './piece-repository';
export type { PieceFileRepository, CreatePieceFileInput } from './piece-file-repository';
export type { AnnotationSetRepository } from './annotation-set-repository';
export type { PieceFileAnnotationRepository } from './piece-file-annotation-repository';
export type { EventTypeRepository } from './event-type-repository';
export type { EventRepository, ListEventsInRangeOptions } from './event-repository';
export type { ReadingPlaylistRepository } from './reading-playlist-repository';
export type { CachedPieceFileMeta, OfflineFileCache } from './offline-file-cache';
export type {
  LocalPdfAnnotation,
  OfflineAnnotationStore,
  SyncOutboxItem,
  AnnotationSyncStatus,
} from './offline-annotation-store';
export type { CachedPlaylistSnapshot, OfflinePlaylistCache } from './offline-playlist-cache';
export type { IdentitySnapshot, OfflineIdentityStore } from './offline-identity-store';
export type { PlatformRepository, PlatformAdminGateway } from './platform-repository';
export type {
  PracticeTaskRecordInput,
  PracticeTaskRepository,
} from './practice-task-repository';
export type {
  CreatePracticeSubmissionInput,
  PracticeSubmissionRepository,
} from './practice-submission-repository';
export type { DevicePlatform, DeviceOs } from './device-platform';
export type {
  SuggestedTocEntry,
  TocSuggestionError,
  TocSuggestionGateway,
} from './toc-suggestion-gateway';
export { AI_SUGGESTION_ERRORS } from './score-ai-gateway';
export type { AiSuggestionError, ScoreAiGateway } from './score-ai-gateway';
export type { PdfPageSplitter } from './pdf-page-splitter';
