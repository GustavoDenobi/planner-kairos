export type { PieceCategory, PieceCategoryInput } from './piece-category';
export type { PieceTheme, PieceThemeInput } from './piece-theme';
export type {
  Piece,
  PiecePartLink,
  PieceAccessInput,
  PieceAudienceGroup,
  PieceAudienceMusician,
  PieceDetail,
  PieceFileAccessScope,
  PieceFileAccessSettingsInput,
  PieceInput,
  PieceListItem,
} from './piece';
export type { PieceListSort } from './piece-list-sort';
export {
  DEFAULT_PIECE_LIST_SORT,
  sortPieceListItems,
} from './piece-list-sort';
export type {
  PieceFile,
  PieceFileKind,
  PieceFilePartLink,
  PieceFileWithLinks,
} from './piece-file';
export type {
  GradualReleaseSettings,
  LessonGate,
  LessonRef,
  LessonReleaseSummary,
  LessonUnit,
  PieceLessonRelease,
  PieceLessonReleaseTarget,
} from './lesson-release';
export {
  DEFAULT_GRADUAL_RELEASE_SETTINGS,
  buildLessonGate,
  buildLessonSequence,
  fileLessonProgress,
  isFileFullyLocked,
  isLessonReleased,
  lessonKey,
  lockedPagesForFile,
  lockedTocEntryIds,
  releaseMatchesTarget,
  summarizeLessonReleases,
} from './lesson-release';
export type { PieceFileOrganization } from './piece-file-organization';
export {
  PIECE_FILE_ORGANIZATIONS,
  inferPieceFileOrganization,
  isPieceFileOrganization,
} from './piece-file-organization';
export {
  pieceFileOrganizationDescription,
  pieceFileOrganizationLabel,
} from './piece-file-organization-labels';
export type {
  CreatePdfNavigationShortcutInput,
  PdfNavigationShortcut,
  ReorderPdfNavigationShortcutsInput,
  UpdatePdfNavigationShortcutInput,
} from './piece-file-navigation-shortcut';
export type {
  CreatePieceFileTocEntryInput,
  PieceFileTocEntry,
  ReorderPieceFileTocEntriesInput,
  UpdatePieceFileTocEntryInput,
} from './piece-file-toc-entry';
export {
  NAVIGATION_SHORTCUT_COLORS,
  navigationShortcutColorForIndex,
  pickNavigationShortcutColor,
  resolveNavigationShortcutColor,
} from '@kairos/reader/format';
export type {
  AnnotationGeometry,
  AnnotationLayer,
  AnnotationType,
  HighlightGeometry,
  NormalizedPoint,
  NoteGeometry,
  StrokeGeometry,
  TextGeometry,
} from '@kairos/reader/format';
export type {
  CreatePdfAnnotationInput,
  PdfAnnotation,
  UpdatePdfAnnotationInput,
} from './piece-file-annotation';
export {
  NOTE_ANNOTATION_COLOR,
  NOTE_BODY_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  TEXT_ANNOTATION_MAX_LENGTH,
} from '@kairos/reader/format';
export type { TextFontFamily } from '@kairos/reader/format';
export {
  DEFAULT_TEXT_FONT_FAMILY,
  TEXT_FONT_FAMILIES,
  TEXT_FONT_FAMILY_LABELS,
  isTextFontFamily,
  nextTextFontFamily,
  normalizeTextFontFamily,
} from '@kairos/reader/format';
export type { MusicalSymbol, MusicalSymbolCategory } from '@kairos/reader/format';
export {
  MUSICAL_SYMBOLS,
  MUSICAL_SYMBOL_CATEGORIES,
  MUSICAL_SYMBOL_CATEGORY_LABELS,
  findMusicalSymbol,
  isSmuflPrivateUseCharacter,
  musicalSymbolsForCategory,
  musicalSymbolRowsForCategory,
} from '@kairos/reader/format';
export {
  ANNOTATION_COLORS,
  COVER_ANNOTATION_COLOR,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLORS_INVERTED,
  resolveHighlightColor,
} from '@kairos/reader/format';
export type { AnnotationAppearance, AnnotationToolPreset, StrokeWidthRange } from '@kairos/reader/format';
export {
  ANNOTATION_PRESET_PREFIX,
  COVER_STROKE_WIDTH,
  HIGHLIGHT_COLOR_PRESETS,
  HIGHLIGHT_STROKE_WIDTH,
  LASER_DEFAULT_PRESET_ID,
  LASER_FADE_MS,
  LASER_FADE_OUT_MS,
  LASER_STROKE_WIDTH,
  PEN_COLOR_PRESETS,
  PEN_STROKE_WIDTH,
  TEXT_FONT_SIZE,
  clampStrokeWidth,
  findPreset,
  formatPresetColor,
  invertRgbHex,
  parsePresetColor,
  resolveAnnotationAppearance,
  resolveCoverColor,
  resolvePresetAppearance,
  resolvePresetStroke,
  resolvePresetVisualStroke,
} from '@kairos/reader/format';
export type {
  AnnotationSet,
  AnnotationSetGroup,
  AnnotationSetMusician,
  CreateAnnotationSetInput,
  UpdateAnnotationSetInput,
} from './annotation-set';
export {
  annotationSetHasAudience,
  formatAnnotationSetLabel,
  resolveAnnotationSetAudience,
} from './annotation-set';
export type { AnnotationSetAudienceLookup } from './annotation-set';
export type {
  ReadingPlaylist,
  ReadingPlaylistDetail,
  ReadingPlaylistItem,
  ReadingPlaylistItemDetail,
  ReadingPlaylistItemReferenceKind,
  ReadingPlaylistPieceCategory,
  ReadingPlaylistSourceEventAudience,
  CreateReadingPlaylistInput,
  CreateReadingPlaylistItemInput,
  UpdateReadingPlaylistInput,
  PlaylistItemOpenPageSource,
  PlaylistItemPageLookup,
} from './reading-playlist';
export {
  normalizeSourceEventAudience,
  playlistItemObservation,
  playlistReferenceFromProgramUnit,
  programUnitFromPlaylistItem,
  resolvePlaylistItemLastPage,
  resolvePlaylistItemOpenPage,
  snapshotSourceEventAudienceFromEvent,
  splitPlaylistItemNotes,
} from './reading-playlist';
export type { DefaultVisibleLayers } from './directed-layer-visibility';
export {
  annotationSetMatchesSourceEventAudience,
  buildDefaultVisibleLayers,
  isAnnotationLayerVisible,
  matchDirectedAnnotationSetIds,
} from './directed-layer-visibility';
export type {
  AnnotationSetAudienceFingerprint,
  PickDirectedAnnotationSetResult,
  SourceEventAudienceLabelLookup,
} from './lesson-directed-layer';
export {
  annotationSetAudienceFingerprint,
  annotationSetMatchesLessonSession,
  defaultLessonDirectedLayerTitle,
  fingerprintsEqual,
  formatSourceEventAudienceLabel,
  pickDirectedAnnotationSetForLesson,
} from './lesson-directed-layer';
export {
  defaultPieceFileTitle,
  filterScoreCandidatesForUser,
  isGeneralPieceFile,
  isGeneralScoreFile,
  partitionPieceFilesForViewer,
  isPieceFileScore,
  mimeToPieceFileKind,
  resolvePieceFileMime,
  normalizePieceAliases,
  pieceFileMatchesUserParts,
  pieceMatchesUserParts,
  pieceRestrictsByPart,
  resolveDefaultScoreFile,
  slugifyName,
  validateCreatePdfNavigationShortcutInput,
  validateUpdatePdfNavigationShortcutInput,
  validateCreatePieceFileTocEntryInput,
  validateUpdatePieceFileTocEntryInput,
  validateAnnotationGeometry,
  validateAnnotationLayer,
  validateCreateAnnotationSetInput,
  validateCreatePdfAnnotationInput,
  validateDirectedAnnotationAudience,
  validateUpdateAnnotationSetInput,
  validateCreateReadingPlaylistInput,
  validatePieceCategoryInput,
  validatePieceFileMime,
  validatePieceFilePartLinks,
  validatePieceFileTitle,
  validatePieceInput,
  validatePieceThemeInput,
  validateUpdateReadingPlaylistInput,
  eventSourcedPlaylistExpiresAt,
  isEventSourcedPlaylistExpired,
  EVENT_SOURCED_PLAYLIST_TTL_MS,
} from './rules';
export {
  buildAccessPathsForUser,
  canSeePiece,
  filterAccessibleAudioFiles,
  filterPieceFilesForAccess,
  filterPieceFilesForKindAccess,
  isUserConductorInLinkedGroups,
  isUserGroupWriterInLinkedGroups,
  mergeResolvedAccess,
  musiciansWithoutPieceAccess,
  musiciansWithoutPieceFileAccess,
  pieceHasNoAudience,
  resolvePieceAudioAccess,
  resolvePieceFileAccess,
  resolveRulesForPath,
} from './file-access';
export type {
  MusicianFileAccessAssignment,
  MusicianFileAccessSubject,
  PieceAccessContext,
  PieceAccessPath,
  ResolvedPieceFileAccess,
} from './file-access';
export {
  REPERTOIRE_UNLINKED_FILTER,
  isRepertoireUnlinkedFilter,
  resolveRepertoireSearchFilters,
} from './repertoire-filters';
export {
  countPiecesByCategory,
  countPiecesByGroup,
  filterMembershipsByGroupScope,
  resolveRepertoireCategoryChoices,
  resolveRepertoireGroupChoices,
} from './repertoire-picker-counts';
export type {
  RepertoireCategoryChoices,
  RepertoireGroupChoices,
  RepertoireGroupCounts,
  RepertoirePieceMembership,
} from './repertoire-picker-counts';
export {
  DEFAULT_FORGOTTEN_PIECE_THRESHOLD_MONTHS,
  DEFAULT_REPERTOIRE_REPORT_PERIOD,
  FORGOTTEN_PIECE_THRESHOLDS_MONTHS,
  REPERTOIRE_REPORT_PERIODS,
  calendarMonthsSince,
  countPerformancesByCategory,
  isRepertoireReportPeriod,
  listForgottenPieces,
  listNeverPerformedPieces,
  PERFORMANCE_RANKING_SORTS,
  rankMostPerformedPieces,
  resolveRepertoireReportRange,
  summarizeProgramStatus,
  summarizeRepertoireReport,
} from './repertoire-report';
export type {
  PerformanceRankingSort,
  RepertoireProgramStatusTotals,
  RepertoireReport,
  RepertoireReportFilters,
  RepertoireReportMonth,
  RepertoireReportPeriod,
  RepertoireReportPieceRow,
  RepertoireReportSummary,
} from './repertoire-report';
export {
  PIECE_FILE_ACCESS_DENIAL_REASONS,
  failureFromAccessExplanation,
  isPieceFileAccessDenial,
  isPieceFileAccessExplanationReason,
} from './file-open-failure';
export type {
  PieceFileAccessDenialReason,
  PieceFileAccessExplanation,
  PieceFileAccessExplanationReason,
  PieceFileOpenFailure,
  PieceFileOpenFailureReason,
  PieceFileTechnicalFailureReason,
} from './file-open-failure';
export {
  PART_SPLIT_LABEL_MAX_LENGTH,
  normalizePartSplitSegments,
  partSplitFileName,
  partSplitPageIndexes,
  partSplitUncoveredPages,
  validatePartSplitSegments,
} from './part-split';
export type { PartSplitError, PartSplitSegment } from './part-split';
export {
  applyPieceDetailsChanges,
  buildPieceDetailsChanges,
  composeSuggestedDescription,
} from './piece-details-suggestion';
export type {
  PieceDetailsChange,
  PieceDetailsField,
  PieceDetailsValues,
  SuggestedPieceDetails,
} from './piece-details-suggestion';
export { matchPartsFromFileName, partNameTokens } from './part-name-matching';
export type { MatchablePart, PartNameMatch } from './part-name-matching';
export type {
  ExcerptBlockReason,
  ExcerptBlockedMusician,
  ScoreExcerpt,
} from './excerpt-lessons';
export {
  excerptFileLessons,
  lockedExcerptLessons,
  musiciansBlockedFromExcerpts,
} from './excerpt-lessons';
