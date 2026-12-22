import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { CachedMusicianDetail } from '@/application/offline';
import type {
  AssignmentInput,
  AssignmentWithDetails,
  EnsembleRole,
  Group,
  Musician,
  Section,
} from '@/domain/ensemble';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type { MusicianName } from '@/application/ports/musician-repository';
import { organizationRulesRequireAcceptance, type AccessRole } from '@/domain/identity';
import type { UserOrganizationRulesAcceptanceInfo } from '@/application/identity/get-user-organization-rules-acceptance';
import { canMergeMusicians } from '@/domain/ensemble';
import { useEnsemble, useIdentity, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import {
  EnsembleRoleHelp,
  MergeMusicianHelp,
  SectionHelp,
} from '@/ui/features/ensemble/EnsembleHelp';
import { Modal } from '@kairos/ui/Modal';
import { MusicianLinkCopy } from '@/ui/components/MusicianLinkCopy';
import { Tabs } from '@kairos/ui/Tabs';
import { MusicianPracticeTasksSection } from '@/ui/features/practice/PracticeStudentTasks';
import { BackButton, BackLink } from '@kairos/ui/BackButton';
import { IconPencil } from '@kairos/ui/icons';
import { ENSEMBLE_ROLE_OPTIONS, ensembleRoleLabel } from '@/ui/features/ensemble/ensemble-labels';
import { MusicianHistorySection } from '@/ui/features/ensemble/MusicianHistorySection';
import { MusicianInstrumentLoansSection } from '@/ui/features/instruments/MusicianInstrumentLoansSection';
import { useOrgToday } from '@/ui/features/instruments/useOrgToday';
import {
  describeMusicianDetail,
  ENSEMBLE_FIELDS_KEY,
  ENSEMBLE_HEADER_KEY,
  MUSICIAN_FIELD_LABELS,
  toMusicianForm,
  type MusicianForm,
} from '@/ui/features/ensemble/ensemble-view';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import {
  commitFormDraft,
  isFormDirty,
  mergeFormDraft,
  newFormDraft,
  type FormDraft,
} from '@/ui/features/pwa/form-draft';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import {
  listPageHeightClass,
  pageContentClass,
  scrollContentEndPaddingClass,
} from '@kairos/ui/ListPageLayout';
import { PartSelect } from '@kairos/ui/PartSelect';

type AssignmentFormState = {
  groupId: string;
  sectionId: string;
  partId: string;
  ensembleRole: EnsembleRole;
};

const MUSICIAN_FIELDS = Object.keys(MUSICIAN_FIELD_LABELS) as (keyof MusicianForm)[];
const NO_ASSIGNMENTS: AssignmentWithDetails[] = [];
const OFFLINE_SAVE_MESSAGE =
  'Sem conexão. O que você digitou continua aqui: salve quando a conexão voltar.';

const emptyAssignmentForm = (): AssignmentFormState => ({
  groupId: '',
  sectionId: '',
  partId: '',
  ensembleRole: 'member',
});

function adminRoleErrorLabel(error: string): string {
  switch (error) {
    case 'forbidden':
      return 'Apenas administradores podem gerenciar este papel.';
    case 'cannot_manage_self':
      return 'Você não pode alterar o seu próprio papel de administrador aqui.';
    case 'no_linked_user':
      return 'Este músico não possui conta vinculada.';
    case 'membership_not_found':
      return 'Este usuário não pertence à organização.';
    case 'target_is_owner':
      return 'O proprietário da organização não pode ser alterado.';
    case 'already_admin':
      return 'Este usuário já é administrador da organização.';
    case 'not_admin':
      return 'Este usuário não é administrador da organização.';
    default:
      return 'Não foi possível alterar o papel de administrador.';
  }
}

export function MusicianDetailPage() {
  const { orgSlug, musicianId } = useParams();
  const navigate = useNavigate();
  const ensemble = useEnsemble();
  const identity = useIdentity();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const connection = useConnectionStatus();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === 'online' && !isOfflineSession;
  // As abas que só existem no servidor não somem (nem perdem o que foi digitado) se a conexão cair.
  const [hasBeenOnline, setHasBeenOnline] = useState(canAskServer);
  if (canAskServer && !hasBeenOnline) {
    setHasBeenOnline(true);
  }
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const organizationId = org?.id;
  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';

  const viewContext = JSON.stringify([organizationId, userId, musicianId]);
  const {
    shown,
    hasPending,
    highlightedKeys,
    isShowing,
    getLatest,
    showLocal,
    receive,
    applyPending,
  } = useLocalFirst<CachedMusicianDetail>(describeMusicianDetail);
  const detail = shown?.context === viewContext ? shown.value : null;
  const musician = detail?.musician ?? null;
  const assignments = detail?.assignments ?? NO_ASSIGNMENTS;
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);
  /** Contexto do músico que o servidor diz não existir mais. */
  const [removedContext, setRemovedContext] = useState<string | null>(null);
  const isRemoved = removedContext === viewContext;
  const [loadError, setLoadError] = useState<{ context: string; message: string } | null>(null);
  const loadErrorMessage = loadError?.context === viewContext ? loadError.message : null;
  const isLoading = !detail && !loadErrorMessage;
  useLoadingBar('musician-detail', isLoading);

  const [groups, setGroups] = useState<Group[]>([]);
  const [parts, setParts] = useState<PartWithDivisions[]>([]);
  const [sectionsByGroup, setSectionsByGroup] = useState<Map<string, Section[]>>(new Map());
  const [sectionPartIdsByGroup, setSectionPartIdsByGroup] = useState<
    Map<string, Map<string, string[]>>
  >(new Map());

  const [editor, setEditor] = useState<{
    musician: Musician;
    draft: FormDraft<MusicianForm>;
  } | null>(null);
  if (musician && editor?.musician !== musician) {
    // Dados novos entram só nos campos que a pessoa não alterou.
    const form = toMusicianForm(musician);
    setEditor({
      musician,
      draft:
        editor?.musician.id === musician.id
          ? mergeFormDraft(editor.draft, form).draft
          : newFormDraft(form),
    });
  }
  const formDirty = editor !== null && isFormDirty(editor.draft);
  /** Campos que outra pessoa também mudou, à espera de confirmação. */
  const [saveConflict, setSaveConflict] = useState<{
    latest: MusicianForm;
    fields: string[];
  } | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [assignmentForm, setAssignmentForm] = useState<AssignmentFormState>(emptyAssignmentForm);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [isSavingAssignment, setIsSavingAssignment] = useState(false);
  const [isRemovingAssignment, setIsRemovingAssignment] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [musicianNames, setMusicianNames] = useState<MusicianName[]>([]);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [isMerging, setIsMerging] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [targetAccessRole, setTargetAccessRole] = useState<AccessRole | null>(null);
  const [isLoadingTargetRole, setIsLoadingTargetRole] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminAction, setAdminAction] = useState<'grant' | 'revoke'>('grant');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [isUpdatingAdmin, setIsUpdatingAdmin] = useState(false);

  const [rulesAcceptance, setRulesAcceptance] = useState<UserOrganizationRulesAcceptanceInfo | null>(
    null,
  );
  const [isLoadingRulesAcceptance, setIsLoadingRulesAcceptance] = useState(false);

  const canEdit = isAdmin && connection !== 'offline';
  // Com algo digitado, o formulário continua na tela mesmo se a conexão cair.
  const canEditForm = canEdit || (isAdmin && formDirty);
  const orgToday = useOrgToday(org?.timeZone);

  /** `quiet`: recarga depois de uma mudança do próprio usuário, sem aviso. */
  const loadMusician = useCallback(
    async (options: { quiet?: boolean } = {}) => {
      if (!organizationId || !musicianId || !userId || !isAdmin) {
        return;
      }
      const generation = ++loadGenerationRef.current;
      const isCurrent = () => generation === loadGenerationRef.current;

      // 1. O que está salvo no aparelho, na hora.
      if (!isShowing(viewContext)) {
        const copy = await offline
          .getCachedMusicianDetail(organizationId, userId, musicianId)
          .catch(() => null);
        if (!isCurrent()) {
          return;
        }
        if (copy) {
          setLoadError(null);
          showLocal(viewContext, copy);
        } else {
          setLoadError(
            connection === 'offline'
              ? { context: viewContext, message: 'Músico não disponível offline.' }
              : null,
          );
        }
      }

      // 2. O servidor, quando ele responder.
      if (!canAskServer) {
        return;
      }
      lastServerLoadRef.current = Date.now();
      const [musicianResult, assignmentsResult] = await Promise.all([
        ensemble.getMusician(organizationId, musicianId),
        ensemble.listAssignmentsForMusician(organizationId, musicianId),
      ]);
      if (!isCurrent()) {
        return;
      }
      if (!musicianResult.ok && musicianResult.error === 'not_found') {
        void offline
          .saveMusicianToCopy(organizationId, userId, musicianId, null)
          .catch(() => {});
        if (isShowing(viewContext)) {
          setRemovedContext(viewContext);
        } else {
          setLoadError({ context: viewContext, message: 'Músico não encontrado.' });
        }
        return;
      }
      if (!musicianResult.ok || !assignmentsResult.ok) {
        if (!isShowing(viewContext)) {
          setLoadError({
            context: viewContext,
            message: 'Não foi possível carregar o músico. Verifique a conexão e tente novamente.',
          });
        }
        return;
      }

      const next = { musician: musicianResult.value, assignments: assignmentsResult.value };
      setLoadError(null);
      setRemovedContext(null);
      void offline.saveMusicianToCopy(organizationId, userId, musicianId, next).catch(() => {});
      const outcome = receive(viewContext, next, options);
      if (outcome.result === 'same') {
        // O que não aparece na tela (ex.: o naipe por trás do nome) os formulários usam.
        receive(viewContext, next, { quiet: true });
      }
    },
    [
      organizationId,
      musicianId,
      userId,
      isAdmin,
      ensemble,
      offline,
      connection,
      canAskServer,
      viewContext,
      isShowing,
      showLocal,
      receive,
    ],
  );

  useEffect(() => {
    void loadMusician();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadMusician]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadMusician);

  // Grupos e partes do formulário de atribuição.
  useEffect(() => {
    if (!organizationId || !userId) {
      return;
    }
    let cancelled = false;

    async function loadOptions(organizationId: string, userId: string) {
      const copy = await offline
        .getCachedMusiciansFilterData(organizationId, userId)
        .catch(() => null);
      if (cancelled) {
        return;
      }
      if (copy) {
        setGroups(copy.groups);
        setParts(copy.parts);
      }
      if (!canAskServer) {
        return;
      }
      const [groupsResult, partsResult] = await Promise.all([
        ensemble.listGroups(organizationId),
        ensemble.listParts(organizationId),
      ]);
      if (cancelled) {
        return;
      }
      if (groupsResult.ok) {
        setGroups(groupsResult.value);
      }
      if (partsResult.ok) {
        setParts(partsResult.value);
      }
    }

    void loadOptions(organizationId, userId);
    return () => {
      cancelled = true;
    };
  }, [canAskServer, ensemble, offline, organizationId, userId]);

  const musicianLoaded = musician !== null;
  useEffect(() => {
    if (!org || !musician?.userId || !isAdmin || !canAskServer) {
      setTargetAccessRole(null);
      setIsLoadingTargetRole(false);
      return;
    }

    let active = true;
    setIsLoadingTargetRole(true);

    identity.getMembershipAccessRole(org.id, musician.userId).then((result) => {
      if (!active) {
        return;
      }

      setTargetAccessRole(result.ok ? result.value : null);
      setIsLoadingTargetRole(false);
    });

    return () => {
      active = false;
    };
  }, [identity, canAskServer, org, musician?.userId, isAdmin]);

  useEffect(() => {
    if (!org || !musicianLoaded || !canAskServer) {
      setRulesAcceptance(null);
      setIsLoadingRulesAcceptance(false);
      return;
    }

    let active = true;
    setIsLoadingRulesAcceptance(true);

    void identity
      .getUserOrganizationRulesAcceptance(org.id, musician?.userId ?? null)
      .then((info) => {
        if (!active) {
          return;
        }

        setRulesAcceptance(info);
        setIsLoadingRulesAcceptance(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setRulesAcceptance(null);
        setIsLoadingRulesAcceptance(false);
      });

    return () => {
      active = false;
    };
  }, [identity, canAskServer, org, musician?.userId, musicianLoaded]);

  useEffect(() => {
    if (!organizationId || !userId || !isAdmin) {
      return;
    }
    let cancelled = false;
    const showNames = (musicians: Musician[]) => {
      if (!cancelled) {
        setMusicianNames(
          musicians
            .map((item) => ({ id: item.id, fullName: item.fullName, userId: item.userId }))
            .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR')),
        );
      }
    };

    async function loadNames(organizationId: string, userId: string) {
      const copy = await offline
        .listCachedMusicians(organizationId, userId, { limit: Number.POSITIVE_INFINITY })
        .catch(() => null);
      if (copy?.cachedAt) {
        showNames(copy.items);
      }
      if (canAskServer) {
        const result = await ensemble.listAllMusicians(organizationId);
        if (result.ok) {
          showNames(result.value);
        }
      }
    }

    void loadNames(organizationId, userId);
    return () => {
      cancelled = true;
    };
  }, [canAskServer, ensemble, isAdmin, offline, organizationId, userId]);

  async function loadSectionsForGroup(groupId: string) {
    if (!org || sectionsByGroup.has(groupId)) {
      return;
    }

    const [sectionsResult, partIdsResult] = await Promise.all([
      ensemble.listSections(org.id, groupId),
      ensemble.listSectionPartIdsByGroup(org.id, groupId),
    ]);

    // Sem resposta, valem os naipes salvos no aparelho.
    const copy =
      sectionsResult.ok && partIdsResult.ok
        ? null
        : await offline.getCachedGroupDetail(org.id, userId ?? '', groupId).catch(() => null);
    const sections = sectionsResult.ok ? sectionsResult.value : copy?.sections;
    const partIds = partIdsResult.ok
      ? partIdsResult.value
      : copy && new Map(Object.entries(copy.sectionPartIds));
    if (sections && partIds) {
      setSectionsByGroup((prev) => new Map(prev).set(groupId, sections));
      setSectionPartIdsByGroup((prev) => new Map(prev).set(groupId, partIds));
    }
  }

  if (!org || !musicianId) {
    return null;
  }

  if (!isAdmin) {
    return <div className="text-muted">Acesso restrito a administradores.</div>;
  }

  if (isLoading) {
    return <div className="text-muted">Carregando…</div>;
  }

  if (!musician || !editor) {
    return (
      <div>
        <p className="text-muted">{loadErrorMessage}</p>
        <BackLink
          fallbackTo={`/${orgSlug}/musicos`}
          className="mt-2 text-sm text-primary hover:underline"
        >
          Voltar aos músicos
        </BackLink>
      </div>
    );
  }

  function changeForm(changes: Partial<MusicianForm>) {
    setEditor(
      (current) =>
        current && {
          ...current,
          draft: { ...current.draft, form: { ...current.draft.form, ...changes } },
        },
    );
  }

  /** Confere o cadastro no servidor antes de salvar por cima do que outra pessoa mudou. */
  async function requestSave() {
    if (!editor || isSaving) {
      return;
    }
    if (connection === 'offline') {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSaving(true);
    const result = await ensemble.getMusician(org!.id, musician!.id);
    if (!result.ok) {
      setIsSaving(false);
      if (result.error === 'not_found') {
        setRemovedContext(viewContext);
        setError('Este músico foi removido.');
      } else {
        setError('Não foi possível salvar. Verifique a conexão e tente novamente.');
      }
      return;
    }

    const latest = toMusicianForm(result.value);
    const { draft, conflicts } = mergeFormDraft(editor.draft, latest);
    // O que foi digitado durante a conferência continua no formulário.
    setEditor(
      (current) =>
        current && { ...current, draft: mergeFormDraft(current.draft, latest).draft },
    );
    if (conflicts.length > 0) {
      setIsSaving(false);
      setSaveConflict({ latest, fields: conflicts.map((field) => MUSICIAN_FIELD_LABELS[field]) });
      return;
    }
    await save(draft);
  }

  function confirmSaveConflict() {
    if (!editor || !saveConflict) {
      return;
    }
    // A pessoa viu o que mudou: o cadastro atual passa a ser o ponto de partida.
    const draft = { ...editor.draft, base: saveConflict.latest };
    setEditor({ ...editor, draft });
    setSaveConflict(null);
    void save(draft);
  }

  async function save({ form: submitted }: FormDraft<MusicianForm>) {
    setError(null);
    setIsSaving(true);
    const result = await ensemble.updateMusician(org!.id, musician!.id, {
      fullName: submitted.fullName,
      birthDate: submitted.birthDate || null,
      phone: submitted.phone || null,
      email: submitted.email || null,
    });
    setIsSaving(false);

    if (!result.ok) {
      if (result.error === 'invalid_phone') {
        setError('Telefone inválido. Use o formato (XX) XXXXX-XXXX ou similar.');
      } else if (result.error === 'invalid_email') {
        setError('E-mail inválido. Confira se digitou corretamente.');
      } else {
        setError('Não foi possível salvar as alterações. Verifique os campos e tente novamente.');
      }
      return;
    }

    const saved = result.value;
    setEditor(
      (current) =>
        current && {
          musician: saved,
          draft: commitFormDraft(current.draft, MUSICIAN_FIELDS, submitted, toMusicianForm(saved)),
        },
    );
    // Respostas pedidas antes de salvar não valem mais.
    loadGenerationRef.current += 1;
    const next = { musician: saved, assignments: getLatest()?.assignments ?? assignments };
    receive(viewContext, next, { quiet: true });
    if (userId) {
      void offline.saveMusicianToCopy(org!.id, userId, saved.id, next).catch(() => {});
    }
  }

  function openNewAssignmentModal() {
    setEditingAssignmentId(null);
    setAssignmentForm(emptyAssignmentForm());
    setAssignmentError(null);
    setIsRemovingAssignment(false);
    setAssignmentModalOpen(true);
  }

  function openEditAssignmentModal(assignment: AssignmentWithDetails) {
    setEditingAssignmentId(assignment.id);
    setAssignmentForm({
      groupId: assignment.groupId,
      sectionId: assignment.sectionId ?? '',
      partId: assignment.partId ?? '',
      ensembleRole: assignment.ensembleRole,
    });
    setAssignmentError(null);
    setIsRemovingAssignment(false);
    setAssignmentModalOpen(true);
    void loadSectionsForGroup(assignment.groupId);
  }

  async function handleGroupChange(groupId: string) {
    setAssignmentForm((prev) => ({
      ...prev,
      groupId,
      sectionId: '',
    }));
    await loadSectionsForGroup(groupId);
  }

  /** A pessoa acabou de mudar algo aqui: a tela e a cópia do aparelho acompanham, sem aviso. */
  async function refreshAfterOwnChange() {
    await loadMusician({ quiet: true });
    void offline.cacheMusiciansForOffline(org!.id, userId ?? '').catch(() => {});
  }

  async function handleSaveAssignment(event: React.FormEvent) {
    event.preventDefault();
    if (!assignmentForm.groupId) {
      setAssignmentError('Selecione um grupo.');
      return;
    }

    setAssignmentError(null);
    setIsSavingAssignment(true);

    const input: AssignmentInput = {
      groupId: assignmentForm.groupId,
      sectionId: assignmentForm.sectionId || null,
      partId: assignmentForm.partId || null,
      ensembleRole: assignmentForm.ensembleRole,
    };

    const result = editingAssignmentId
      ? await ensemble.updateAssignment(org!.id, editingAssignmentId, input)
      : await ensemble.assignMusician(org!.id, musician!.id, input);

    setIsSavingAssignment(false);

    if (!result.ok) {
      if (result.error === 'duplicate_assignment') {
        setAssignmentError('Esta atribuição já existe.');
      } else if (result.error === 'section_lead_requires_section') {
        setAssignmentError('Chefe de naipe exige um naipe selecionado.');
      } else if (result.error === 'section_part_mismatch') {
        setAssignmentError('A parte selecionada não pertence ao naipe escolhido.');
      } else {
        setAssignmentError('Não foi possível salvar a atribuição.');
      }
      return;
    }

    setAssignmentModalOpen(false);
    await refreshAfterOwnChange();
  }

  async function handleRemoveAssignment() {
    if (!editingAssignmentId) {
      return;
    }

    setAssignmentError(null);
    setIsRemovingAssignment(true);

    const result = await ensemble.removeAssignment(org!.id, editingAssignmentId);

    setIsRemovingAssignment(false);

    if (!result.ok) {
      setAssignmentError('Não foi possível remover a atribuição.');
      return;
    }

    setAssignmentModalOpen(false);
    setEditingAssignmentId(null);
    await refreshAfterOwnChange();
  }

  const musicianFirstName = musician.fullName.trim().split(/\s+/)[0] ?? '';
  const isDeleteConfirmed =
    deleteConfirmName.trim().toLowerCase() === musicianFirstName.toLowerCase();

  function openDeleteModal() {
    setDeleteConfirmName('');
    setDeleteError(null);
    setDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    setDeleteModalOpen(false);
    setDeleteConfirmName('');
    setDeleteError(null);
  }

  function openAdminModal(action: 'grant' | 'revoke') {
    setAdminAction(action);
    setAdminError(null);
    setAdminModalOpen(true);
  }

  function closeAdminModal() {
    setAdminModalOpen(false);
    setAdminError(null);
  }

  async function handleAdminRoleChange() {
    if (!org || !musician?.userId || !userId) {
      return;
    }

    setAdminError(null);
    setIsUpdatingAdmin(true);

    const result =
      adminAction === 'grant'
        ? await identity.grantOrgAdmin(userId, org.accessRole, org.id, musician.userId)
        : await identity.revokeOrgAdmin(userId, org.accessRole, org.id, musician.userId);

    setIsUpdatingAdmin(false);

    if (!result.ok) {
      setAdminError(adminRoleErrorLabel(result.error));
      return;
    }

    setTargetAccessRole(adminAction === 'grant' ? 'admin' : 'member');
    closeAdminModal();
  }

  async function handleDeleteMusician() {
    if (!isDeleteConfirmed) {
      return;
    }

    setDeleteError(null);
    setIsDeleting(true);

    const result = await ensemble.deleteMusician(org!.id, musician!.id);

    setIsDeleting(false);

    if (!result.ok) {
      setDeleteError(
        result.error === 'musician_has_open_instrument_loans'
          ? 'Este músico está com instrumento da organização (ou com um empréstimo aguardando aceite). Registre a devolução ou cancele o empréstimo antes de excluir.'
          : 'Não foi possível excluir o músico.',
      );
      return;
    }

    loadGenerationRef.current += 1;
    await offline
      .saveMusicianToCopy(org!.id, userId ?? '', musician!.id, null)
      .catch(() => {});
    navigate(`/${orgSlug}/musicos`);
  }

  function openMergeModal() {
    setMergeTargetId('');
    setMergeError(null);
    setMergeModalOpen(true);
  }

  async function handleMergeMusicians() {
    if (!musician || !mergeTargetId) {
      setMergeError('Selecione o músico que permanecerá.');
      return;
    }

    const target = musicianNames.find((item) => item.id === mergeTargetId);
    if (!target) {
      setMergeError('Músico de destino não encontrado.');
      return;
    }

    const validationError = canMergeMusicians({
      sourceId: musician.id,
      targetId: mergeTargetId,
      sourceUserId: musician.userId,
      targetUserId: target.userId,
    });

    if (validationError === 'same_musician') {
      setMergeError('Selecione um músico diferente.');
      return;
    }

    if (validationError === 'both_have_accounts') {
      setMergeError('Não é possível mesclar dois cadastros que já possuem conta vinculada.');
      return;
    }

    setMergeError(null);
    setIsMerging(true);

    const result = await ensemble.mergeMusicians(org!.id, musician.id, mergeTargetId);

    setIsMerging(false);

    if (!result.ok) {
      if (result.error === 'both_have_accounts') {
        setMergeError('Não é possível mesclar dois cadastros que já possuem conta vinculada.');
      } else {
        setMergeError('Não foi possível mesclar os cadastros.');
      }
      return;
    }

    setMergeModalOpen(false);
    loadGenerationRef.current += 1;
    await offline
      .saveMusicianToCopy(org!.id, userId ?? '', musician.id, null)
      .catch(() => {});
    navigate(`/${orgSlug}/musicos/${mergeTargetId}`);
  }

  const sectionsForSelectedGroup = assignmentForm.groupId
    ? sectionsByGroup.get(assignmentForm.groupId) ?? []
    : [];

  const sectionPartIdsForAssignment =
    assignmentForm.sectionId && assignmentForm.groupId
      ? sectionPartIdsByGroup.get(assignmentForm.groupId)?.get(assignmentForm.sectionId) ?? []
      : null;

  const partsForAssignment =
    sectionPartIdsForAssignment !== null
      ? parts.filter((part) => sectionPartIdsForAssignment.includes(part.id))
      : parts;

  const canManageAdminRole =
    isAdmin &&
    Boolean(musician.userId) &&
    Boolean(userId) &&
    musician.userId !== userId &&
    targetAccessRole !== 'owner';
  const isTargetOwner = targetAccessRole === 'owner';
  const isTargetAdmin = targetAccessRole === 'admin';
  const showAccessRoleSection = isAdmin && Boolean(musician.userId);
  const showRulesAcceptanceSection = organizationRulesRequireAcceptance(org.rules);
  const { form } = editor.draft;
  const noticeMessage = isRemoved
    ? 'Este músico foi removido'
    : hasPending
      ? 'Cadastro atualizado'
      : null;
  const highlightClass = (key: string) => (highlightedKeys.has(key) ? 'update-highlight' : '');
  const needsConnection = (
    <p className="text-sm text-muted">
      {connection === 'offline' ? 'Esta parte exige conexão com a internet.' : 'Conectando…'}
    </p>
  );

  return (
    <div
      className={`flex min-h-0 flex-col overflow-hidden ${pageContentClass} ${listPageHeightClass}`}
    >
      <UpdateNotice
        message={noticeMessage}
        actionLabel={isRemoved ? 'Voltar aos músicos' : 'Mostrar'}
        onAction={isRemoved ? () => navigate(`/${orgSlug}/musicos`) : applyPending}
      />
      <div className="flex shrink-0 items-center gap-2">
        <BackButton fallbackTo={`/${orgSlug}/musicos`} />
        <div className={`-ml-1 rounded-xl px-1 ${highlightClass(ENSEMBLE_HEADER_KEY)}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-text">{musician.fullName}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                musician.userId
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted/20 text-muted'
              }`}
            >
              {musician.userId ? 'Conta vinculada' : 'Sem conta'}
            </span>
          </div>
          {connection === 'offline' && (
            <p className="mt-1 text-sm text-muted">Modo offline — somente leitura</p>
          )}
        </div>
      </div>

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <Tabs
          className="flex min-h-0 flex-1 flex-col"
          panelClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
          tabs={[
            {
              id: 'geral',
              label: 'Geral',
              content: (
                <div
                  className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
                >
                <>
                  <div
                    className={`flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 ${highlightClass(ENSEMBLE_FIELDS_KEY)}`}
                  >
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Nome completo</span>
                      <input
                        type="text"
                        value={form.fullName}
                        onChange={(e) => changeForm({ fullName: e.target.value })}
                        disabled={!canEditForm}
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Data de nascimento</span>
                      <input
                        type="date"
                        value={form.birthDate}
                        onChange={(e) => changeForm({ birthDate: e.target.value })}
                        disabled={!canEditForm}
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Telefone</span>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) => changeForm({ phone: e.target.value })}
                        disabled={!canEditForm}
                        placeholder="(00) 00000-0000"
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">E-mail</span>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) => changeForm({ email: e.target.value })}
                        disabled={!canEditForm}
                        placeholder="nome@exemplo.com"
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    {canEditForm && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void requestSave()}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {isSaving ? 'Salvando…' : 'Salvar'}
                      </button>
                    )}
                  </div>
                  {!musician.userId && canEdit && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                      <div>
                        <h2 className="text-sm font-semibold text-text">Link para cadastro</h2>
                        <p className="mt-1 text-sm text-muted">
                          Envie este link para o músico criar conta e vincular este cadastro.
                        </p>
                      </div>
                      <MusicianLinkCopy musicianId={musician.id} />
                    </div>
                  )}
                  {showRulesAcceptanceSection && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                      <div>
                        <h2 className="text-sm font-semibold text-text">Regulamento da organização</h2>
                        <p className="mt-1 text-sm text-muted">
                          {connection === 'offline'
                            ? 'O status do aceite exige conexão com a internet.'
                            : isLoadingRulesAcceptance || !canAskServer
                              ? 'Carregando status do aceite…'
                              : rulesAcceptance?.status === 'no_account'
                                ? 'O aceite será exigido quando o músico criar conta e vincular este cadastro.'
                                : rulesAcceptance?.status === 'pending'
                                  ? 'Este músico ainda não aceitou o regulamento da organização.'
                                  : rulesAcceptance?.status === 'accepted'
                                    ? `Aceito em ${rulesAcceptance.acceptedAt.toLocaleString('pt-BR')} · versão v${rulesAcceptance.documentVersion}`
                                    : 'Não foi possível carregar o status do aceite.'}
                        </p>
                      </div>
                      {rulesAcceptance?.status === 'accepted' && (
                        <p
                          className={`text-sm font-medium ${
                            rulesAcceptance.isCurrentVersion ? 'text-green-700' : 'text-amber-700'
                          }`}
                        >
                          {rulesAcceptance.isCurrentVersion ? 'Versão atual' : 'Versão desatualizada'}
                        </p>
                      )}
                    </div>
                  )}
                  {canEdit && musicianNames.length > 1 && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
                        Mesclar músico
                        <MergeMusicianHelp />
                      </h2>
                      <button
                        type="button"
                        onClick={openMergeModal}
                        className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg md:w-auto"
                      >
                        Mesclar com outro músico
                      </button>
                    </div>
                  )}
                  {showAccessRoleSection && connection !== 'offline' && (
                    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                      <div>
                        <h2 className="text-sm font-semibold text-text">
                          {isTargetOwner ? 'Proprietário da organização' : 'Administrador da organização'}
                        </h2>
                        <p className="mt-1 text-sm text-muted">
                          {isLoadingTargetRole || !canAskServer
                            ? 'Carregando permissões…'
                            : isTargetOwner
                              ? 'Este usuário é o proprietário da organização. Esse papel não pode ser alterado.'
                              : isTargetAdmin
                                ? 'Este usuário é administrador e pode gerenciar a organização.'
                                : 'Administradores podem gerenciar músicos, repertório, agenda e demais configurações.'}
                        </p>
                      </div>
                      {canManageAdminRole && !isLoadingTargetRole && canAskServer && (
                        <button
                          type="button"
                          onClick={() => openAdminModal(isTargetAdmin ? 'revoke' : 'grant')}
                          className={
                            isTargetAdmin
                              ? 'rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg'
                              : 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90'
                          }
                        >
                          {isTargetAdmin ? 'Remover como administrador' : 'Tornar administrador'}
                        </button>
                      )}
                    </div>
                  )}
                  {canEdit && (
                    <div className="mt-8 flex w-full md:justify-end">
                      <button
                        type="button"
                        onClick={openDeleteModal}
                        className="w-full rounded-lg border border-red-600/40 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600/10 md:w-auto"
                      >
                        Excluir músico
                      </button>
                    </div>
                  )}
                </>
                </div>
              ),
            },
            {
              id: 'atribuicoes',
              label: 'Atribuições',
              content: (
                <div
                  className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
                >
                <>
                  <ul className="flex flex-col gap-2">
                    {assignments.map((assignment) => (
                      <li
                        key={assignment.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm ${highlightClass(assignment.id)}`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-text">{assignment.groupName}</p>
                          <p className="mt-0.5 text-muted">
                            {ensembleRoleLabel(assignment.ensembleRole)}
                            {assignment.sectionName ? ` · ${assignment.sectionName}` : ''}
                            {assignment.partName ? ` · ${assignment.partName}` : ''}
                          </p>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditAssignmentModal(assignment)}
                            className="flex shrink-0 items-center justify-center rounded-lg border border-border p-2 text-muted transition-colors hover:bg-bg hover:text-text"
                            aria-label={`Editar atribuição em ${assignment.groupName}`}
                          >
                            <IconPencil className="h-5 w-5" />
                          </button>
                        )}
                      </li>
                    ))}
                    {assignments.length === 0 && (
                      <p className="text-sm text-muted">Nenhuma atribuição cadastrada.</p>
                    )}
                  </ul>
                  {canEdit && (
                    <div className="mt-4 flex justify-center">
                      <button
                        type="button"
                        onClick={openNewAssignmentModal}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                      >
                        + Atribuição
                      </button>
                    </div>
                  )}
                </>
                </div>
              ),
            },
            {
              id: 'tarefas',
              label: 'Tarefas',
              content:
                userId && orgSlug ? (
                  <div
                    className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
                  >
                    {hasBeenOnline ? (
                      <MusicianPracticeTasksSection
                        orgSlug={orgSlug}
                        organizationId={org.id}
                        userId={userId}
                        musicianId={musician.id}
                        musicianName={musician.fullName}
                      />
                    ) : (
                      needsConnection
                    )}
                  </div>
                ) : null,
            },
            ...(isAdmin && orgSlug
              ? [
                  {
                    id: 'instrumentos',
                    label: 'Instrumentos',
                    content: (
                      <div
                        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`}
                      >
                        {hasBeenOnline ? (
                          <MusicianInstrumentLoansSection
                            orgSlug={orgSlug}
                            organizationId={org.id}
                            musician={{
                              id: musician.id,
                              fullName: musician.fullName,
                              partNames: assignments
                                .map((assignment) => assignment.partName)
                                .filter((name): name is string => Boolean(name)),
                            }}
                            today={orgToday}
                            canEdit={canEdit}
                          />
                        ) : (
                          needsConnection
                        )}
                      </div>
                    ),
                  },
                ]
              : []),
            {
              id: 'historico',
              label: 'Histórico',
              content: hasBeenOnline ? (
                <MusicianHistorySection
                  organizationId={org.id}
                  orgSlug={orgSlug!}
                  musicianId={musician.id}
                  isOfflineReadOnly={connection === 'offline'}
                />
              ) : (
                needsConnection
              ),
            },
          ]}
        />
      </div>

      <ConfirmModal
        open={saveConflict !== null}
        title="Outra pessoa mudou este músico"
        message={
          <>
            Você e outra pessoa alteraram:{' '}
            <strong className="text-text">{saveConflict?.fields.join(', ')}</strong>. Se salvar, vale
            o que você digitou. O que só ela mudou será mantido.
          </>
        }
        confirmLabel="Salvar o meu"
        cancelLabel="Voltar"
        onConfirm={confirmSaveConflict}
        onClose={() => setSaveConflict(null)}
      />

      <Modal
        open={assignmentModalOpen}
        onClose={() => setAssignmentModalOpen(false)}
        title={editingAssignmentId ? 'Editar atribuição' : 'Nova atribuição'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSaveAssignment}>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Grupo</span>
            <select
              required
              value={assignmentForm.groupId}
              onChange={(e) => handleGroupChange(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            >
              <option value="">Selecione…</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Naipe (opcional)
              <SectionHelp />
            </span>
            <select
              value={assignmentForm.sectionId}
              onChange={(e) => {
                const sectionId = e.target.value;
                const partIds =
                  sectionId && assignmentForm.groupId
                    ? sectionPartIdsByGroup.get(assignmentForm.groupId)?.get(sectionId) ?? []
                    : null;
                const partId =
                  partIds && assignmentForm.partId && partIds.includes(assignmentForm.partId)
                    ? assignmentForm.partId
                    : '';

                setAssignmentForm((prev) => ({ ...prev, sectionId, partId }));
              }}
              disabled={!assignmentForm.groupId}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text disabled:opacity-50"
            >
              <option value="">Nenhum</option>
              {sectionsForSelectedGroup.map((section) => (
                <option key={section.id} value={section.id}>{section.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Parte (opcional)</span>
            <PartSelect
              panel="inline"
              value={assignmentForm.partId}
              onChange={(partId) => setAssignmentForm((prev) => ({ ...prev, partId }))}
              options={partsForAssignment}
              emptyLabel="Nenhuma"
              disabled={assignmentForm.sectionId !== '' && partsForAssignment.length === 0}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text disabled:opacity-50"
            />
            {assignmentForm.sectionId && partsForAssignment.length === 0 && (
              <p className="text-xs text-muted">
                Este naipe não tem partes configuradas. Edite o naipe no grupo para adicionar partes.
              </p>
            )}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Papel
              <EnsembleRoleHelp />
            </span>
            <select
              value={assignmentForm.ensembleRole}
              onChange={(e) =>
                setAssignmentForm((prev) => ({
                  ...prev,
                  ensembleRole: e.target.value as EnsembleRole,
                }))
              }
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            >
              {ENSEMBLE_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {assignmentError && <p className="text-sm text-red-600">{assignmentError}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isSavingAssignment || isRemovingAssignment}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isSavingAssignment ? 'Salvando…' : 'Salvar'}
            </button>
            {editingAssignmentId && (
              <button
                type="button"
                disabled={isSavingAssignment || isRemovingAssignment}
                onClick={handleRemoveAssignment}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-red-600 hover:bg-bg disabled:opacity-50"
              >
                {isRemovingAssignment ? 'Removendo…' : 'Remover'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={adminModalOpen}
        onClose={closeAdminModal}
        title={adminAction === 'grant' ? 'Tornar administrador' : 'Remover como administrador'}
      >
        <p className="text-sm text-muted">
          {adminAction === 'grant' ? (
            <>
              <strong className="text-text">{musician.fullName}</strong> passará a ser administrador
              da organização e poderá gerenciar músicos, repertório, agenda e demais configurações.
            </>
          ) : (
            <>
              <strong className="text-text">{musician.fullName}</strong> deixará de ser administrador
              e voltará a ser membro comum da organização.
            </>
          )}
        </p>
        {adminError && <p className="mt-2 text-sm text-red-600">{adminError}</p>}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={isUpdatingAdmin}
            onClick={closeAdminModal}
            className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isUpdatingAdmin}
            onClick={handleAdminRoleChange}
            className={
              adminAction === 'grant'
                ? 'w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 sm:w-auto'
                : 'w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 sm:w-auto'
            }
          >
            {isUpdatingAdmin
              ? 'Salvando…'
              : adminAction === 'grant'
                ? 'Confirmar'
                : 'Remover administrador'}
          </button>
        </div>
      </Modal>

      <Modal
        open={mergeModalOpen}
        onClose={() => {
          if (!isMerging) {
            setMergeModalOpen(false);
          }
        }}
        title="Mesclar músico"
      >
        <p className="text-sm text-muted">
          O cadastro de <strong className="text-text">{musician.fullName}</strong> será unido ao
          músico selecionado abaixo e removido em seguida.
        </p>
        {musician.userId && (
          <p className="mt-2 text-sm text-amber-700">
            Este cadastro possui conta vinculada. A conta será transferida para o destino, se
            aplicável.
          </p>
        )}
        <label className="mt-4 flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Manter cadastro de</span>
          <select
            value={mergeTargetId}
            onChange={(e) => setMergeTargetId(e.target.value)}
            className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
          >
            <option value="">Selecione…</option>
            {musicianNames
              .filter((item) => item.id !== musician.id)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.fullName}
                  {item.userId ? ' (com conta)' : ' (sem conta)'}
                </option>
              ))}
          </select>
        </label>
        {mergeError && <p className="mt-2 text-sm text-red-600">{mergeError}</p>}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={isMerging}
            onClick={() => setMergeModalOpen(false)}
            className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isMerging || !mergeTargetId}
            onClick={handleMergeMusicians}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 sm:w-auto"
          >
            {isMerging ? 'Mesclando…' : 'Confirmar mesclagem'}
          </button>
        </div>
      </Modal>

      <Modal open={deleteModalOpen} onClose={closeDeleteModal} title="Excluir músico">
        <p className="text-sm text-muted">
          Esta ação é permanente. Todas as atribuições de{' '}
          <strong className="text-text">{musician.fullName}</strong> serão removidas.
        </p>
        <label className="mt-4 flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">
            Digite <strong>{musicianFirstName}</strong> para confirmar
          </span>
          <input
            type="text"
            value={deleteConfirmName}
            onChange={(e) => setDeleteConfirmName(e.target.value)}
            autoComplete="off"
            className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
          />
        </label>
        {deleteError && <p className="mt-2 text-sm text-red-600">{deleteError}</p>}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={isDeleting}
            onClick={closeDeleteModal}
            className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isDeleting || !isDeleteConfirmed}
            onClick={handleDeleteMusician}
            className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 sm:w-auto"
          >
            {isDeleting ? 'Excluindo…' : 'Excluir músico'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
