import { useEffect, useMemo, useState } from 'react';
import { LoadFailure } from '@/ui/features/pwa/LoadFailure';
import { ClampedText } from '@kairos/ui/ClampedText';
import { useMarkSubjectNotificationsRead } from '@/ui/features/notifications/useMarkSubjectNotificationsRead';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { defaultPieceFileTitle, isFileFullyLocked, isUserGroupWriterInLinkedGroups, matchPartsFromFileName, resolvePieceFileMime } from '@/domain/repertoire';
import type {
  PieceCategory,
  PieceDetail,
  PieceFilePartLink,
  PieceFileWithLinks,
  PieceTheme,
} from '@/domain/repertoire';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { computeFileSha256Hex } from '@/domain/shared';
import { useEnsemble, useOffline, useRepertoire } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { downloadFromUrl } from '@kairos/ui/download-url';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { Modal } from '@kairos/ui/Modal';
import { BackButton } from '@kairos/ui/BackButton';
import { Tabs } from '@kairos/ui/Tabs';
import { IconCalendar, IconPencil, IconTrash, IconArrowDown, IconSparkles, IconX } from '@kairos/ui/icons';
import { AddPieceToEventsModal } from '@/ui/features/repertoire/AddPieceToEventsModal';
import { useOnlineStatus } from '@/ui/features/pwa/useOnlineStatus';
import { AudienceChips } from '@/ui/features/audience';
import {
  PieceEditModal,
  type PieceAccessInput,
  type PieceInfoInput,
} from '@/ui/features/repertoire/PieceEditModal';
import { buildResolvedPieceFileAccess } from '@/ui/features/repertoire/resolve-piece-access-for-viewer';
import { isGroupWriterRole, type AssignmentWithDetails } from '@/domain/ensemble';
import type { GroupFileAccessSettings } from '@/domain/ensemble';
import type { AudienceGroupOption, AudienceMusicianOption } from '@/ui/features/audience';
import { AudioPlayerModal } from '@kairos/ui/AudioPlayerModal';
import { PieceFilesSection } from '@/ui/features/repertoire/PieceFilesSection';
import { PieceHistorySection } from '@/ui/features/repertoire/PieceHistorySection';
import { PieceLessonReleaseSection } from '@/ui/features/repertoire/PieceLessonReleaseSection';
import { usePieceLessonGate } from '@/ui/features/repertoire/usePieceLessonGate';
import { isShareCancellation, sharePdfDocument } from '@/ui/features/repertoire/pdf-delivery';
import {
  openPdfDocument,
  printPdfDocument,
  resolvePdfDocument,
  revokePdfObjectUrl,
} from '@/ui/features/repertoire/pdf-load';
import { PartSplitModal, type PartSplitProgress } from '@/ui/features/repertoire/PartSplitModal';
import type { PartSplitSegment } from '@/domain/repertoire';
import { describePieceFileOpenFailure } from '@/ui/features/repertoire/file-open-failure-labels';
import { PartLinkChecklist } from '@/ui/features/repertoire/PartLinkChecklist';
import { aiSuggestionErrorMessage } from '@/ui/features/repertoire/ai-suggestion-labels';
import {
  entriesAwaitingAi,
  type UploadAiProgress,
  PieceFileUploadEntries,
  type PartLinkSelection,
  type UploadFileEntry,
} from '@/ui/features/repertoire/PieceFileUploadEntries';
import { repertoirePath } from '@/ui/features/repertoire/repertoire-routes';
import {
  piecePdfViewerPath,
  piecePdfViewerTocEditorPath,
} from '@/ui/features/repertoire/piece-file-routes';
import { locationPath } from '@kairos/ui/return-to';
import {
  listPageHeightClass,
  pageContentClass,
} from '@kairos/ui/ListPageLayout';
import {
  formatPartLinks,
  pieceFileKindLabel,
  repertoireErrorMessage,
} from '@/ui/features/repertoire/repertoire-labels';

export function PieceDetailPage() {
  const { orgSlug, pieceId } = useParams();
  useMarkSubjectNotificationsRead(pieceId);
  const navigate = useNavigate();
  const location = useLocation();
  const repertoire = useRepertoire();
  const offline = useOffline();
  const ensemble = useEnsemble();
  const { userId } = useAuth();
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);

  const [piece, setPiece] = useState<PieceDetail | null>(null);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [categories, setCategories] = useState<PieceCategory[]>([]);
  const [themes, setThemes] = useState<PieceTheme[]>([]);
  const [userPartIds, setUserPartIds] = useState<string[]>([]);
  const [assignments, setAssignments] = useState<AssignmentWithDetails[]>([]);
  const [userMusicianId, setUserMusicianId] = useState<string | null>(null);
  const [allowFileDownload, setAllowFileDownload] = useState(true);

  const [audienceGroups, setAudienceGroups] = useState<AudienceGroupOption[]>([]);
  const [audienceMusicians, setAudienceMusicians] = useState<AudienceMusicianOption[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  useLoadingBar('piece-detail', isLoading);
  const [fichaExpanded, setFichaExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isPreparingUpload, setIsPreparingUpload] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadEntries, setUploadEntries] = useState<UploadFileEntry[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [uploadAiProgress, setUploadAiProgress] = useState<UploadAiProgress | null>(null);
  const [uploadAiMessage, setUploadAiMessage] = useState<string | null>(null);

  const [editingFile, setEditingFile] = useState<PieceFileWithLinks | null>(null);
  const [editFileTitle, setEditFileTitle] = useState('');
  const [editFilePartLinks, setEditFilePartLinks] = useState<PartLinkSelection[]>([]);
  const [editFileError, setEditFileError] = useState<string | null>(null);
  const [isSavingFile, setIsSavingFile] = useState(false);
  const [isRemovingFile, setIsRemovingFile] = useState(false);
  const [splittingFile, setSplittingFile] = useState<PieceFileWithLinks | null>(null);
  /** PDF recém-enviado que talvez traga várias partes ou sirva para completar a ficha. */
  const [aiHintFileId, setAiHintFileId] = useState<string | null>(null);


  const [playingAudioFile, setPlayingAudioFile] = useState<PieceFileWithLinks | null>(null);
  const [printingFileId, setPrintingFileId] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';
  const online = useOnlineStatus();
  const [addToEventsOpen, setAddToEventsOpen] = useState(false);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const canAddToEvents =
    online &&
    Boolean(userId) &&
    (isAdmin || assignments.some((assignment) => isGroupWriterRole(assignment.ensembleRole)));
  const isGroupWriter = useMemo(() => {
    if (!piece) {
      return false;
    }
    return isUserGroupWriterInLinkedGroups(
      piece.groups.map((group) => group.id),
      assignments,
    );
  }, [assignments, piece]);

  const lessonGateState = usePieceLessonGate({
    organizationId: org?.id ?? null,
    pieceId: pieceId ?? null,
    piece,
    isAdmin,
    userId: userId ?? null,
    online,
  });
  const lessonGate = lessonGateState.gate;
  /** Liberação gradual com "esconder não liberadas": some com as partituras ainda bloqueadas. */
  const visibleFiles = useMemo(() => {
    const files = piece?.files ?? [];
    if (!lessonGate || !piece?.gradualRelease.hideLocked) {
      return files;
    }
    return files.filter(
      (file) => !(file.kind === 'score' && isFileFullyLocked(lessonGate, file.id)),
    );
  }, [piece, lessonGate]);
  const canManageLessonReleases =
    (isAdmin || isGroupWriter) && Boolean(piece?.gradualRelease.enabled);

  const hasCollapsibleContent = useMemo(() => {
    if (!piece) {
      return false;
    }
    return Boolean(
      piece.composer ||
        piece.themes.length > 0 ||
        piece.description ||
        piece.notes ||
        piece.aliases.length > 0 ||
        piece.groups.length > 0 ||
        piece.musicians.length > 0 ||
        piece.partLinks.length > 0,
    );
  }, [piece]);

  useEffect(() => {
    if (editingFile) {
      setEditFileTitle(editingFile.title);
      setEditFilePartLinks(
        editingFile.partLinks.map((link) => ({
          partId: link.partId,
          partDivisionId: link.partDivisionId,
        })),
      );
      setEditFileError(null);
    }
  }, [editingFile]);

  async function loadMemberParts() {
    if (!org || !userId) {
      setUserPartIds([]);
      setAssignments([]);
      setUserMusicianId(null);
      setAllowFileDownload(true);
      return;
    }

    const musicianResult = await ensemble.getMyMusician(org.id, userId);
    if (!musicianResult.ok) {
      setUserPartIds([]);
      setAssignments([]);
      setUserMusicianId(null);
      setAllowFileDownload(true);
      return;
    }

    setUserMusicianId(musicianResult.value.id);

    const assignmentsResult = await ensemble.listAssignmentsForMusician(
      org.id,
      musicianResult.value.id,
    );

    const nextAssignments = assignmentsResult.ok ? assignmentsResult.value : [];
    setAssignments(nextAssignments);

    if (isAdmin) {
      setUserPartIds([]);
      setAllowFileDownload(true);
      return;
    }

    const partIds: string[] = [];
    const seen = new Set<string>();

    for (const assignment of nextAssignments) {
      if (!assignment.partId || seen.has(assignment.partId)) {
        continue;
      }
      seen.add(assignment.partId);
      partIds.push(assignment.partId);
    }

    setUserPartIds(partIds);
  }

  async function refreshResolvedAccess(currentPiece: PieceDetail) {
    if (isAdmin || !org) {
      setAllowFileDownload(true);
      return;
    }

    const linkedGroupIds = currentPiece.groups.map((group) => group.id);
    if (linkedGroupIds.length === 0) {
      const resolved = buildResolvedPieceFileAccess({
        isAdmin: false,
        piece: currentPiece,
        userMusicianId,
        assignments,
        groupSettingsById: new Map(),
      });
      setAllowFileDownload(resolved?.allowDownload ?? false);
      return;
    }

    const groupSettingsById = new Map<string, GroupFileAccessSettings>();
    await Promise.all(
      linkedGroupIds.map(async (groupId) => {
        const result = await ensemble.getGroup(org.id, groupId);
        if (result.ok) {
          groupSettingsById.set(groupId, {
            fileAccessScope: result.value.fileAccessScope,
            allowFileDownload: result.value.allowFileDownload,
            audioAccessScope: result.value.audioAccessScope,
            audioAllowDownload: result.value.audioAllowDownload,
            allowPieceAccessOverride: result.value.allowPieceAccessOverride,
          });
        }
      }),
    );

    const resolved = buildResolvedPieceFileAccess({
      isAdmin: false,
      piece: currentPiece,
      userMusicianId,
      assignments,
      groupSettingsById,
    });
    setAllowFileDownload(resolved?.allowDownload ?? false);
  }

  async function loadAudienceOptions() {
    if (!org || !isAdmin) {
      return;
    }

    const [groupsResult, musiciansResult] = await Promise.all([
      ensemble.listGroups(org.id),
      ensemble.listMusicians(org.id),
    ]);

    if (groupsResult.ok) {
      setAudienceGroups(
        groupsResult.value.map((group) => ({
          id: group.id,
          name: group.name,
          kind: group.kind,
        })),
      );
    }

    if (musiciansResult.ok) {
      setAudienceMusicians(
        musiciansResult.value.items.map((musician) => ({
          id: musician.id,
          name: musician.fullName,
          partNames: [],
        })),
      );
    }
  }

  const [pieceFailed, setPieceFailed] = useState(false);

  async function loadPiece() {
    if (!org || !pieceId) {
      return;
    }

    setIsLoading(true);
    const [pieceResult, categoriesResult, themesResult, partsResult] = await Promise.all([
      repertoire.getPiece(org.id, pieceId),
      repertoire.listPieceCategories(org.id),
      repertoire.listPieceThemes(org.id),
      ensemble.listParts(org.id),
    ]);

    if (pieceResult.ok) {
      setPiece(pieceResult.value);
      await refreshResolvedAccess(pieceResult.value);
    } else if (pieceResult.error === 'not_found') {
      setPiece(null);
    } else {
      // Sem resposta: a obra já aberta continua na tela.
      setPiece((current) => (current?.id === pieceId ? current : null));
    }
    setPieceFailed(!pieceResult.ok && pieceResult.error !== 'not_found');

    if (categoriesResult.ok) {
      setCategories(categoriesResult.value);
    }
    if (themesResult.ok) {
      setThemes(themesResult.value);
    }
    if (partsResult.ok) {
      setParts(partsResult.value);
    }

    setIsLoading(false);
  }

  useEffect(() => {
    loadPiece();
    loadMemberParts();
    loadAudienceOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id, pieceId, userId, isAdmin]);

  useEffect(() => {
    if (piece && !isAdmin) {
      void refreshResolvedAccess(piece);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece, assignments, userMusicianId, isAdmin]);

  if (!org || !pieceId) {
    return null;
  }

  if (isLoading) {
    return <p className="text-sm text-muted">Carregando…</p>;
  }

  if (!piece) {
    return (
      <div className="space-y-4">
        <BackButton fallbackTo={repertoirePath(orgSlug!, 'pieces')} />
        {pieceFailed ? (
          <LoadFailure what="a obra" onRetry={() => void loadPiece()} />
        ) : (
          <p className="text-sm text-muted">Obra não encontrada.</p>
        )}
      </div>
    );
  }

  const aiHintFile = aiHintFileId
    ? (piece?.files.find((file) => file.id === aiHintFileId) ?? null)
    : null;

  function openEditModal() {
    setEditOpen(true);
  }

  async function handleSaveInfo(input: PieceInfoInput): Promise<string | null> {
    if (!org || !piece) {
      return null;
    }
    const result = await repertoire.updatePiece(org.id, piece.id, input);
    if (!result.ok) {
      return repertoireErrorMessage(result.error);
    }
    setPiece(result.value);
    return null;
  }

  async function handleSaveAccess(input: PieceAccessInput): Promise<string | null> {
    if (!org || !piece) {
      return null;
    }
    const { gradualReleaseEnabled, gradualReleaseHideLocked, ...accessInput } = input;
    const result = await repertoire.updatePieceAccess(org.id, piece.id, accessInput);
    if (!result.ok) {
      return repertoireErrorMessage(result.error);
    }
    let updated = result.value;
    if (
      gradualReleaseEnabled !== piece.gradualRelease.enabled ||
      gradualReleaseHideLocked !== piece.gradualRelease.hideLocked
    ) {
      const releaseResult = await repertoire.updatePieceGradualRelease(org.id, piece.id, {
        enabled: gradualReleaseEnabled,
        hideLocked: gradualReleaseHideLocked,
      });
      if (!releaseResult.ok) {
        setPiece(updated);
        return repertoireErrorMessage(releaseResult.error);
      }
      updated = { ...updated, gradualRelease: releaseResult.value };
    }
    setPiece(updated);
    await refreshResolvedAccess(updated);
    return null;
  }

  function partLinkKey(link: PartLinkSelection): string {
    return `${link.partId}:${link.partDivisionId ?? 'all'}`;
  }

  function partLinksEqual(
    current: PartLinkSelection[],
    original: PieceFilePartLink[],
  ): boolean {
    if (current.length !== original.length) {
      return false;
    }
    const originalKeys = new Set(
      original.map((link) => partLinkKey({ partId: link.partId, partDivisionId: link.partDivisionId })),
    );
    return current.every((link) => originalKeys.has(partLinkKey(link)));
  }

  async function handleAddFiles(files: File[]) {
    if (!piece) {
      return;
    }
    setUploadError(null);
    setIsPreparingUpload(true);

    try {
      const existingTitleByHash = new Map<string, string>();
      for (const existing of piece.files) {
        if (existing.contentHash && !existingTitleByHash.has(existing.contentHash)) {
          existingTitleByHash.set(existing.contentHash, existing.title);
        }
      }

      const accepted: UploadFileEntry[] = [];

      for (const file of files) {
        if (!resolvePieceFileMime(file)) {
          setUploadError(`${file.name}: Formato não suportado. Use PDF ou áudio (MP3/WAV).`);
          continue;
        }

        const contentHash = await computeFileSha256Hex(file);
        // Reconhece a parte pelo nome ("Clarinete Sib 2.pdf"); o administrador confere antes de enviar.
        const detectedLinks = matchPartsFromFileName(file.name, parts, [piece.title, ...piece.aliases]);
        accepted.push({
          id: crypto.randomUUID(),
          file,
          title: defaultPieceFileTitle(file.name),
          partLinks: detectedLinks,
          partLinksSource: detectedLinks.length > 0 ? 'file_name' : null,
          contentHash,
          duplicateOfTitle: existingTitleByHash.get(contentHash) ?? null,
        });
      }

      setUploadAiMessage(null);
      setUploadEntries(accepted);
      setUploadOpen(accepted.length > 0);
    } finally {
      setIsPreparingUpload(false);
    }
  }

  function updateUploadEntry(
    id: string,
    patch: Partial<Pick<UploadFileEntry, 'title' | 'partLinks' | 'partLinksSource' | 'aiChecked'>>,
  ) {
    setUploadEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    );
  }

  function removeUploadEntry(id: string) {
    setUploadEntries((prev) => {
      const next = prev.filter((entry) => entry.id !== id);
      if (next.length === 0) {
        setUploadOpen(false);
      }
      return next;
    });
  }

  /** Pede à IA, um a um, a parte dos PDFs que o nome do arquivo não resolveu. */
  async function identifyUploadPartsWithAi() {
    if (!org) {
      return;
    }
    const pending = entriesAwaitingAi(uploadEntries);
    if (pending.length === 0) {
      return;
    }
    setUploadAiMessage(null);
    let found = 0;
    let failed = 0;
    let stopError: string | null = null;
    for (const [index, entry] of pending.entries()) {
      setUploadAiProgress({ done: index, total: pending.length });
      const result = await repertoire.suggestPartForUploadFile(org.id, entry.file, entry.contentHash);
      if (!result.ok) {
        // Cota, limite por hora ou IA fora do ar valem para os próximos também: para aqui.
        if (['quota_exceeded', 'rate_limited', 'ai_disabled', 'ai_busy', 'not_configured', 'forbidden', 'not_authenticated'].includes(result.error)) {
          stopError = aiSuggestionErrorMessage(result.error);
          break;
        }
        failed += 1;
        updateUploadEntry(entry.id, { aiChecked: true });
        continue;
      }
      if (result.value) {
        found += 1;
        const suggested = result.value;
        // Não sobrescreve uma parte que o administrador marcou enquanto a IA lia.
        setUploadEntries((prev) =>
          prev.map((item) =>
            item.id !== entry.id
              ? item
              : item.partLinks.length > 0
                ? { ...item, aiChecked: true }
                : { ...item, partLinks: [suggested], partLinksSource: 'ai', aiChecked: true },
          ),
        );
      } else {
        updateUploadEntry(entry.id, { aiChecked: true });
      }
    }
    setUploadAiProgress(null);
    const summary =
      found === pending.length
        ? 'A IA identificou a parte de todos. Confira antes de enviar.'
        : `A IA identificou ${found} de ${pending.length}.` +
          (failed > 0 ? ` ${failed === 1 ? '1 não pôde ser lido' : `${failed} não puderam ser lidos`}.` : '') +
          ' Os demais ficam para você marcar.';
    setUploadAiMessage(stopError ? (found > 0 ? `${summary} ${stopError}` : stopError) : summary);
  }

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault();
    if (!org || !piece) {
      return;
    }
    if (uploadEntries.length === 0) {
      setUploadError('Selecione um arquivo.');
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    setUploadProgress({ current: 0, total: uploadEntries.length });

    for (let index = 0; index < uploadEntries.length; index++) {
      const entry = uploadEntries[index];
      setUploadProgress({ current: index + 1, total: uploadEntries.length });

      const partLinks: PieceFilePartLink[] = entry.partLinks.map((link) => ({
        partId: link.partId,
        partDivisionId: link.partDivisionId,
      }));

      const result = await repertoire.attachPieceFile(org.id, {
        pieceId: piece.id,
        file: entry.file,
        title: entry.title,
        partLinks: partLinks,
        contentHash: entry.contentHash,
      });

      if (!result.ok) {
        setUploadError(`${entry.file.name}: ${repertoireErrorMessage(result.error)}`);
        setIsUploading(false);
        setUploadProgress(null);
        return;
      }
      if (
        uploadEntries.length === 1 &&
        result.value.mimeType === 'application/pdf' &&
        result.value.partLinks.length === 0
      ) {
        setAiHintFileId(result.value.id);
      }
    }

    setIsUploading(false);
    setUploadProgress(null);
    setUploadOpen(false);
    setUploadEntries([]);
    await loadPiece();
  }

  async function handleSaveFile() {
    if (!editingFile || !org || !piece) {
      return;
    }

    setEditFileError(null);
    setIsSavingFile(true);

    const partLinks: PieceFilePartLink[] = editFilePartLinks.map((link) => ({
      partId: link.partId,
      partDivisionId: link.partDivisionId,
    }));

    const result = await repertoire.updatePieceFile(org.id, piece.id, editingFile.id, {
      title: editFileTitle,
      partLinks,
    });

    setIsSavingFile(false);

    if (!result.ok) {
      setEditFileError(repertoireErrorMessage(result.error));
      return;
    }

    setEditingFile(result.value);
    await loadPiece();
  }

  async function handleOpen(file: PieceFileWithLinks) {
    if (!org || !piece || !orgSlug) {
      return;
    }

    if (file.kind === 'score') {
      navigate(piecePdfViewerPath(orgSlug, piece.id, file.id), {
        state: { returnTo: locationPath(location) },
      });
      return;
    }

    setPlayingAudioFile(file);
    setAudioUrl(null);
    setAudioError(null);
    setAudioLoading(true);

    const result = await repertoire.getPieceFileDownloadUrl(org.id, piece.id, file.id);
    setAudioLoading(false);

    if (!result.ok) {
      setAudioError(repertoireErrorMessage(result.error));
      return;
    }

    setAudioUrl(result.value);
  }

  function handleCloseAudio() {
    setPlayingAudioFile(null);
    setAudioUrl(null);
    setAudioError(null);
    setAudioLoading(false);
  }

  async function handlePdfOutput(file: PieceFileWithLinks, action: 'share' | 'print') {
    if (
      !org ||
      !piece ||
      file.kind !== 'score' ||
      printingFileId ||
      !allowFileDownload ||
      lessonGate
    ) {
      return;
    }

    setPrintingFileId(file.id);
    setError(null);

    const pdfLoad = await resolvePdfDocument(offline, org.id, piece.id, file.id);

    if (pdfLoad.aborted) {
      setPrintingFileId(null);
      return;
    }

    if (pdfLoad.failure || !pdfLoad.pdfDocument) {
      const copy = describePieceFileOpenFailure(pdfLoad.failure ?? { reason: 'unknown' });
      setError(`${copy.title}. ${copy.nextStep}`);
      setPrintingFileId(null);
      return;
    }

    try {
      if (action === 'share') {
        await sharePdfDocument(pdfLoad.pdfDocument, file.originalName ?? file.title);
      } else {
        await printPdfDocument(pdfLoad.pdfDocument);
      }
    } catch (error) {
      if (!isShareCancellation(error)) {
        setError(
          action === 'share'
            ? 'Não foi possível compartilhar a partitura.'
            : 'Não foi possível imprimir a partitura.',
        );
      }
    } finally {
      revokePdfObjectUrl(pdfLoad.downloadUrl);
      void pdfLoad.pdfDocument.loadingTask.destroy();
      setPrintingFileId(null);
    }
  }

  async function handleDownload(fileId: string, filename?: string) {
    if (!org || !piece) {
      return;
    }
    const result = await repertoire.getPieceFileDownloadUrl(org.id, piece.id, fileId);
    if (!result.ok) {
      setError(repertoireErrorMessage(result.error));
      return;
    }
    try {
      await downloadFromUrl(result.value, filename);
    } catch {
      setError('Não foi possível baixar o arquivo.');
    }
  }

  async function handleRemoveFile() {
    if (!editingFile || !org || !piece) {
      return;
    }

    setIsRemovingFile(true);
    const result = await repertoire.removePieceFile(org.id, piece.id, editingFile.id);
    setIsRemovingFile(false);

    if (!result.ok) {
      setError(repertoireErrorMessage(result.error));
      return;
    }

    setEditingFile(null);
    await loadPiece();
  }

  async function loadPdfForSplit(file: PieceFileWithLinks) {
    if (!org || !piece) {
      throw new Error('not_ready');
    }
    const url = await repertoire.getPieceFileDownloadUrl(org.id, piece.id, file.id);
    if (!url.ok) {
      throw new Error(url.error);
    }
    return openPdfDocument({ url: url.value }).promise;
  }

  async function handleSplitFile(
    file: PieceFileWithLinks,
    input: { segments: PartSplitSegment[]; pageCount: number; removeSource: boolean },
    onProgress: (progress: PartSplitProgress) => void,
  ): Promise<string | null> {
    if (!org || !piece) {
      return null;
    }
    const result = await repertoire.splitPieceFileIntoParts(
      org.id,
      { pieceId: piece.id, sourceFileId: file.id, ...input },
      onProgress,
    );
    if (!result.ok) {
      const partial = /^partial_failure:(\d+):(.*)$/.exec(result.error);
      if (partial) {
        await loadPiece();
        const created = Number(partial[1]);
        return `${created} ${created === 1 ? 'arquivo foi criado' : 'arquivos foram criados'} antes de um erro: ${repertoireErrorMessage(partial[2])} O PDF completo não foi arquivado; confira a lista de arquivos antes de tentar de novo.`;
      }
      if (result.error === 'split_failed') {
        return 'Não foi possível recortar o PDF. Verifique a conexão e tente de novo.';
      }
      return repertoireErrorMessage(result.error);
    }
    setAiHintFileId(null);
    await loadPiece();
    return null;
  }

  async function handleSoftDelete(): Promise<string | null> {
    if (!org || !piece) {
      return null;
    }
    const result = await repertoire.softDeletePiece(org.id, piece.id);
    if (!result.ok) {
      return repertoireErrorMessage(result.error);
    }
    navigate(repertoirePath(orgSlug!, 'pieces'));
    return null;
  }

  return (
    <>
    <div
      className={`flex min-h-0 flex-col overflow-hidden ${pageContentClass} ${listPageHeightClass}`}
    >
        <div className="flex shrink-0 flex-wrap items-center gap-2 pb-2">
          <BackButton fallbackTo={repertoirePath(orgSlug!, 'pieces')} />
          <h1 className="min-w-0 flex-1 text-xl font-semibold text-text sm:text-2xl ml-1">
            {piece.title}
          </h1>
          <CategoryBadge
            label={piece.category.name}
            color={piece.category.color}
            slug={piece.category.slug}
            className="shrink-0"
          />
        </div>
        {(isAdmin || canAddToEvents) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 pb-2">
            {isAdmin && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text shadow-sm hover:bg-bg"
              >
                <IconPencil className="h-4 w-4" />
                Editar
              </button>
            )}
            {canAddToEvents && (
              <button
                type="button"
                onClick={() => setAddToEventsOpen(true)}
                title="Adicionar à programação de eventos"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white"
              >
                <IconCalendar className="h-4 w-4" />
                Adicionar a eventos
              </button>
            )}
          </div>
        )}
      {/* Título e botões ficam sempre à vista; a ficha rola por dentro sem passar de ~metade da altura. */}
      <div className="min-h-0 max-h-[45%] shrink space-y-4 overflow-y-auto overscroll-contain">
      <section className="space-y-2">
        {hasCollapsibleContent && (
          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:transition-none ${
              fichaExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            }`}
          >
            <div
              className={
                'overflow-hidden'
              }
            >
              <div className="space-y-2">
                {piece.composer && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Compositor</h2>
                    <p className="mt-1 text-muted">{piece.composer}</p>
                  </div>
                )}

                {piece.themes.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {piece.themes.map((theme) => (
                      <span
                        key={theme.id}
                        className="rounded-full border border-border px-2 py-0.5 text-xs text-muted"
                      >
                        {theme.name}
                      </span>
                    ))}
                  </div>
                )}

                {piece.aliases.length > 0 && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Apelidos</h2>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {piece.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="rounded-full border border-border px-2 py-0.5 text-xs text-muted"
                        >
                          {alias}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {piece.description && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Descrição</h2>
                    <ClampedText text={piece.description} className="mt-1 text-sm text-muted" />
                  </div>
                )}

                {piece.notes && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Notas</h2>
                    <ClampedText text={piece.notes} className="mt-1 text-sm text-muted" />
                  </div>
                )}

                {(piece.groups.length > 0 || piece.musicians.length > 0) && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Visível para</h2>
                    <AudienceChips
                      groups={piece.groups}
                      musicians={piece.musicians}
                      className="mt-1"
                    />
                  </div>
                )}

                {piece.partLinks.length > 0 && (
                  <div>
                    <h2 className="text-sm font-medium text-text">Partes desta obra</h2>
                    <p className="mt-1 text-sm text-muted">
                      {formatPartLinks(piece.partLinks, parts)}
                    </p>
                  </div>
                )}

              </div>
            </div>
          </div>
        )}

        {hasCollapsibleContent && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setFichaExpanded((prev) => !prev)}
              aria-expanded={fichaExpanded}
              className="text-sm font-medium text-primary hover:underline"
            >
              {fichaExpanded ? 'Ver menos' : 'Ver mais detalhes'}
            </button>
          </div>
        )}
      </section>

      <hr className="border-border" />

      {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {uploadError && !uploadOpen && (
          <p className="mb-2 shrink-0 text-sm text-red-600">{uploadError}</p>
        )}

        <Tabs
          className="flex min-h-0 flex-1 flex-col"
          panelClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
        tabs={[
          {
            id: 'arquivos',
            label: 'Arquivos',
            content: (
              <>
              {isAdmin && aiHintFile && (
                <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg bg-primary/10 px-3 py-2.5">
                  <p className="min-w-0 flex-1 text-sm text-text">
                    <span className="font-medium">{aiHintFile.title}</span> foi enviado. Quer usar a
                    IA com ele?
                  </p>
                  {parts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSplittingFile(aiHintFile);
                        setAiHintFileId(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
                    >
                      <IconSparkles className="h-4 w-4" />
                      Separar em partes
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditOpen(true);
                      setAiHintFileId(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
                  >
                    <IconSparkles className="h-4 w-4" />
                    Preencher a ficha
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiHintFileId(null)}
                    aria-label="Dispensar sugestão"
                    className="rounded-lg p-2 text-muted hover:bg-bg hover:text-text"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                </div>
              )}
              <PieceFilesSection
                hideHeading
                files={visibleFiles}
                parts={parts}
                fileOrganization={piece.fileOrganization}
                isAdmin={isAdmin}
                userPartIds={userPartIds}
                isGroupWriter={isGroupWriter}
                piecePartLinks={piece.partLinks}
                allowDownload={allowFileDownload && !lessonGate}
                lessonGate={lessonGate}
                onOpen={handleOpen}
                onShare={(file) => void handlePdfOutput(file, 'share')}
                onPrint={(file) => void handlePdfOutput(file, 'print')}
                printingFileId={printingFileId}
                onEdit={setEditingFile}
                onAddFiles={handleAddFiles}
                onReorderScoreFiles={
                  isAdmin
                    ? async (orderedFileIds) => {
                        if (!org) {
                          return false;
                        }
                        const result = await repertoire.reorderPieceScoreFiles(
                          org.id,
                          piece.id,
                          orderedFileIds,
                        );
                        if (!result.ok) {
                          setError(repertoireErrorMessage(result.error));
                          return false;
                        }
                        setPiece((current) =>
                          current ? { ...current, files: result.value } : current,
                        );
                        return true;
                      }
                    : undefined
                }
                isAddingFiles={isPreparingUpload}
              />
              </>
            ),
          },
          ...(canManageLessonReleases
            ? [
                {
                  id: 'liberacoes',
                  label: 'Liberações',
                  content: (
                    <PieceLessonReleaseSection
                      organizationId={org.id}
                      piece={piece}
                      online={online}
                      canEditLessons={isAdmin}
                      onAddScores={handleAddFiles}
                      isAddingScores={isPreparingUpload}
                      onOpenScore={(fileId) => {
                        const file = piece.files.find((item) => item.id === fileId);
                        if (file) {
                          void handleOpen(file);
                        }
                      }}
                      onEditToc={(fileId) =>
                        navigate(piecePdfViewerTocEditorPath(orgSlug!, piece.id, fileId), {
                          state: { returnTo: locationPath(location) },
                        })
                      }
                    />
                  ),
                },
              ]
            : []),
          {
            id: 'historico',
            label: 'Histórico',
            content: (
              <PieceHistorySection
                key={historyReloadKey}
                organizationId={org.id}
                orgSlug={orgSlug!}
                pieceId={piece.id}
              />
            ),
          },
        ]}
        />
      </div>
    </div>

      {canAddToEvents && userId && (
        <AddPieceToEventsModal
          open={addToEventsOpen}
          onClose={() => {
            setAddToEventsOpen(false);
            setHistoryReloadKey((key) => key + 1);
          }}
          organizationId={org.id}
          orgSlug={orgSlug!}
          userId={userId}
          isAdmin={isAdmin}
          piece={piece}
        />
      )}

      {isAdmin && (
        <PieceEditModal
          open={editOpen}
          piece={piece}
          categories={categories}
          themes={themes}
          parts={parts}
          groups={audienceGroups}
          musicians={audienceMusicians}
          onClose={() => setEditOpen(false)}
          onSaveInfo={handleSaveInfo}
          onSaveAccess={handleSaveAccess}
          onArchive={handleSoftDelete}
          onSuggestDetails={(fileId) => repertoire.suggestPieceDetails(fileId)}
        />
      )}

      <Modal
        open={uploadOpen}
        onClose={() => !isUploading && !uploadAiProgress && setUploadOpen(false)}
        title={
          uploadEntries.length > 1
            ? `Adicionar ${uploadEntries.length} arquivos`
            : 'Adicionar arquivo'
        }
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <PieceFileUploadEntries
            entries={uploadEntries}
            parts={parts}
            disabled={isUploading}
            onEntryChange={updateUploadEntry}
            onRemoveEntry={removeUploadEntry}
            onIdentifyWithAi={parts.length > 0 ? () => void identifyUploadPartsWithAi() : undefined}
            aiProgress={uploadAiProgress}
            aiMessage={uploadAiMessage}
          />
          {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              disabled={isUploading}
              className="rounded-lg border border-border px-3 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isUploading || uploadAiProgress !== null || uploadEntries.length === 0}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {isUploading && uploadProgress
                ? `Enviando ${uploadProgress.current} de ${uploadProgress.total}…`
                : uploadEntries.length > 1
                  ? `Enviar ${uploadEntries.length} arquivos`
                  : 'Enviar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={editingFile !== null}
        onClose={() => !isRemovingFile && !isSavingFile && setEditingFile(null)}
        title="Editar arquivo"
      >
        {editingFile && (
          <div className="space-y-4">
            {isAdmin ? (
              <label className="block space-y-1">
                <span className="text-sm font-medium text-text">Título</span>
                <input
                  type="text"
                  value={editFileTitle}
                  onChange={(event) => setEditFileTitle(event.target.value)}
                  disabled={isSavingFile || isRemovingFile}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm"
                />
              </label>
            ) : (
              <p className="font-medium text-text">{editingFile.title}</p>
            )}
            <div className="space-y-1 text-sm text-muted">
              <p>{pieceFileKindLabel(editingFile.kind)}</p>
              {editingFile.partLinks.length > 0 && !isAdmin && (
                <p>{formatPartLinks(editingFile.partLinks, parts)}</p>
              )}
              <p className="text-xs">{editingFile.originalName}</p>
            </div>
            {isAdmin && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-text">
                  Partes (instrumentos ou vozes)
                </legend>
                <PartLinkChecklist
                  parts={parts}
                  links={editFilePartLinks}
                  onChange={setEditFilePartLinks}
                  disabled={isSavingFile || isRemovingFile}
                />
              </fieldset>
            )}
            {isAdmin && editingFile.kind === 'score' && editingFile.mimeType === 'application/pdf' && (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-primary/10 px-3 py-2.5">
                <p className="text-sm text-text">Este PDF traz várias partes, uma após a outra?</p>
                <button
                  type="button"
                  onClick={() => {
                    setSplittingFile(editingFile);
                    setEditingFile(null);
                  }}
                  disabled={isSavingFile || isRemovingFile}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  <IconSparkles className="h-4 w-4" />
                  Separar em partes
                </button>
              </div>
            )}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void handleDownload(editingFile.id, editingFile.originalName)}
                className="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1"
              >
                <IconArrowDown className="h-4 w-4" />
                Baixar arquivo
              </button>
            </div>
            {editFileError && <p className="text-sm text-red-600">{editFileError}</p>}
            {isAdmin && (
              <div className="flex justify-between gap-2 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  disabled={isRemovingFile || isSavingFile}
                  className="inline-flex items-center gap-1 text-sm text-red-600 hover:underline disabled:opacity-60"
                >
                  <IconTrash className="h-4 w-4" />
                  {isRemovingFile ? 'Arquivando…' : 'Arquivar'}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingFile(null)}
                    disabled={isRemovingFile || isSavingFile}
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveFile}
                    disabled={
                      isRemovingFile ||
                      isSavingFile ||
                      (editFileTitle.trim() === editingFile.title &&
                        partLinksEqual(editFilePartLinks, editingFile.partLinks))
                    }
                    className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {isSavingFile ? 'Salvando…' : 'Salvar'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {isAdmin && (
        <PartSplitModal
          open={splittingFile !== null}
          file={splittingFile}
          parts={parts}
          onClose={() => setSplittingFile(null)}
          loadPdf={loadPdfForSplit}
          onSuggest={(file) => repertoire.suggestPieceFilePartSplit(file.id)}
          onSplit={handleSplitFile}
        />
      )}

      <AudioPlayerModal
        open={playingAudioFile !== null}
        onClose={handleCloseAudio}
        title={playingAudioFile?.title ?? 'Áudio'}
        url={audioUrl}
        downloadName={playingAudioFile?.originalName}
        isLoading={audioLoading}
        error={audioError}
      />
    </>
  );
}
