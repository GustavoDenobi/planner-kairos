import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import type { CachedGroupDetail } from '@/application/offline';
import type { GroupInviteListItem } from '@/domain/identity';
import { isGroupInviteExhausted } from '@/domain/identity';
import {
  normalizePhone,
  type AssignmentInput,
  type EnsembleRole,
  type Group,
  type GroupAssignmentListItem,
  type GroupKind,
  type Section,
  type SectionListItem,
} from '@/domain/ensemble';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { useEnsemble } from '@/ui/app/AppServicesContext';
import { useIdentity, useOffline } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { InviteLinkCopy } from '@/ui/components/InviteLinkCopy';
import { usePublicUrl } from '@/ui/utils/public-url';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { EnsembleRoleHelp, SectionHelp } from '@/ui/features/ensemble/EnsembleHelp';
import { FileAccessHelp } from '@/ui/features/repertoire/RepertoireHelp';
import { Modal } from '@kairos/ui/Modal';
import { SortableDragHandle, SortableList } from '@kairos/ui/SortableList';
import { Tabs } from '@kairos/ui/Tabs';
import { BackButton, BackLink } from '@kairos/ui/BackButton';
import { IconExternalLink, IconPencil, IconUsers, IconWhatsApp } from '@kairos/ui/icons';
import { ENSEMBLE_ROLE_OPTIONS, ensembleRoleLabel } from '@/ui/features/ensemble/ensemble-labels';
import { GROUP_KIND_OPTIONS } from '@/ui/features/ensemble/group-labels';
import { GroupHistorySection } from '@/ui/features/ensemble/GroupHistorySection';
import { GroupFileAccessSettingsForm } from '@/ui/features/repertoire/PieceAccessSettingsFields';
import {
  describeGroupDetail,
  ENSEMBLE_FIELDS_KEY,
  ENSEMBLE_HEADER_KEY,
  GROUP_FIELD_LABELS,
  GROUP_FORM_CARDS,
  toGroupForm,
  type GroupForm,
  type GroupFormCard,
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
import { pageContentClass } from '@kairos/ui/ListPageLayout';
import { PartSelect } from '@kairos/ui/PartSelect';
import { PartFilterInput } from '@kairos/ui/PartFilterInput';
import { filterPartsByName, shouldShowPartFilter } from '@kairos/ui/filter-parts';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';
function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function fromDateInputValue(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59);
}
function isInviteActive(invite: GroupInviteListItem): boolean {
  const now = new Date();
  return (
    !invite.revokedAt &&
    invite.expiresAt >= now &&
    !isGroupInviteExhausted(invite.maxUses, invite.useCount)
  );
}

function isInviteEditable(invite: GroupInviteListItem): boolean {
  return !invite.revokedAt;
}

function inviteUsageLabel(invite: GroupInviteListItem): string {
  if (invite.maxUses === 0) {
    if (invite.useCount === 0) {
      return 'Nenhum uso · ilimitado';
    }
    return `${invite.useCount} uso${invite.useCount === 1 ? '' : 's'} · ilimitado`;
  }
  return `${invite.useCount} / ${invite.maxUses} uso${invite.maxUses === 1 ? '' : 's'}`;
}

function defaultCreateInviteExpiresAt(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  return expiresAt;
}

type AssignmentFormState = {
  sectionId: string;
  partId: string;
  ensembleRole: EnsembleRole;
};

const emptyAssignmentForm = (): AssignmentFormState => ({
  sectionId: '',
  partId: '',
  ensembleRole: 'member',
});

function assignmentDetailsLabel(assignment: GroupAssignmentListItem): string {
  return [
    ensembleRoleLabel(assignment.ensembleRole),
    assignment.sectionName,
    assignment.partName,
  ]
    .filter(Boolean)
    .join(' · ');
}

function musicianWhatsAppUrl(phone: string | null): string | null {
  if (!phone) {
    return null;
  }
  const digits = normalizePhone(phone);
  if (digits.length === 0) {
    return null;
  }
  return `https://wa.me/55${digits}`;
}

const NO_SECTIONS: SectionListItem[] = [];
const NO_PART_IDS: string[] = [];
const OFFLINE_SAVE_MESSAGE =
  'Sem conexão. O que você digitou continua aqui: salve quando a conexão voltar.';
const NO_ASSIGNMENTS: GroupAssignmentListItem[] = [];

export function GroupDetailPage() {
  const { orgSlug, groupId } = useParams();
  const ensemble = useEnsemble();
  const identity = useIdentity();
  const publicUrl = usePublicUrl();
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
  const navigate = useNavigate();
  const { organizations } = useOrg();
  const org = organizations.find((o) => o.slug === orgSlug);
  const organizationId = org?.id;
  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';

  const viewContext = JSON.stringify([organizationId, userId, groupId]);
  const {
    shown,
    hasPending,
    highlightedKeys,
    isShowing,
    getLatest,
    showLocal,
    receive,
    applyPending,
  } = useLocalFirst<CachedGroupDetail>(describeGroupDetail);
  const detail = shown?.context === viewContext ? shown.value : null;
  const group = detail?.group ?? null;
  const sections = detail?.sections ?? NO_SECTIONS;
  const assignments = detail?.assignments ?? NO_ASSIGNMENTS;
  const assignmentSectionPartIds = useMemo(
    () => new Map(Object.entries(detail?.sectionPartIds ?? {})),
    [detail?.sectionPartIds],
  );
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);
  /** Contexto do grupo que o servidor diz não existir mais. */
  const [removedContext, setRemovedContext] = useState<string | null>(null);
  const isRemoved = removedContext === viewContext;
  const [loadError, setLoadError] = useState<{ context: string; message: string } | null>(null);
  const loadErrorMessage = loadError?.context === viewContext ? loadError.message : null;
  const isLoading = !detail && !loadErrorMessage;
  useLoadingBar('group-detail', isLoading);

  const [editor, setEditor] = useState<{ group: Group; draft: FormDraft<GroupForm> } | null>(null);
  if (group && editor?.group !== group) {
    // Dados novos entram só nos campos que a pessoa não alterou.
    const form = toGroupForm(group);
    setEditor({
      group,
      draft:
        editor?.group.id === group.id
          ? mergeFormDraft(editor.draft, form).draft
          : newFormDraft(form),
    });
  }
  const [savingCard, setSavingCard] = useState<GroupFormCard | null>(null);
  /** Campos que outra pessoa também mudou, à espera de confirmação. */
  const [saveConflict, setSaveConflict] = useState<{
    card: GroupFormCard;
    latest: GroupForm;
    fields: string[];
  } | null>(null);
  /** `null` enquanto o servidor não respondeu: convites não ficam no aparelho. */
  const [loadedInvites, setLoadedInvites] = useState<{
    context: string;
    invites: GroupInviteListItem[] | 'error';
  } | null>(null);
  const invites = loadedInvites?.context === viewContext ? loadedInvites.invites : null;
  const [isArchiving, setIsArchiving] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [createInviteModalOpen, setCreateInviteModalOpen] = useState(false);
  const [createInviteExpiresAt, setCreateInviteExpiresAt] = useState(() =>
    toDateInputValue(defaultCreateInviteExpiresAt()),
  );
  const [createInviteMaxUses, setCreateInviteMaxUses] = useState('0');
  const [expandedInviteIds, setExpandedInviteIds] = useState<Record<string, boolean>>({});
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [updatingInviteId, setUpdatingInviteId] = useState<string | null>(null);
  const [orgParts, setOrgParts] = useState<PartWithDivisions[]>([]);
  const [sectionPartIds, setSectionPartIds] = useState<string[]>([]);
  const [sectionPartQuery, setSectionPartQuery] = useState('');
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState('');
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [isSavingSection, setIsSavingSection] = useState(false);
  const [isDeletingSection, setIsDeletingSection] = useState(false);
  const [isReorderingSections, setIsReorderingSections] = useState(false);
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<GroupAssignmentListItem | null>(null);
  const [assignmentForm, setAssignmentForm] = useState<AssignmentFormState>(emptyAssignmentForm);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [isSavingAssignment, setIsSavingAssignment] = useState(false);
  const [isRemovingAssignment, setIsRemovingAssignment] = useState(false);
  const [addMusicianModalOpen, setAddMusicianModalOpen] = useState(false);
  const [addMusicianFullName, setAddMusicianFullName] = useState('');
  const [addMusicianPhone, setAddMusicianPhone] = useState('');
  const [addMusicianEmail, setAddMusicianEmail] = useState('');
  const [addMusicianBirthDate, setAddMusicianBirthDate] = useState('');
  const [addMusicianForm, setAddMusicianForm] = useState<AssignmentFormState>(emptyAssignmentForm);
  const [addMusicianError, setAddMusicianError] = useState<string | null>(null);
  const [isAddingMusician, setIsAddingMusician] = useState(false);
  const [fileAccessError, setFileAccessError] = useState<string | null>(null);
  const canEdit = isAdmin && connection !== 'offline';
  // Com algo digitado, o formulário continua na tela mesmo se a conexão cair.
  const canEditCard = (card: GroupFormCard) =>
    canEdit ||
    (isAdmin && editor !== null && isFormDirty(editor.draft, GROUP_FORM_CARDS[card]));
  const isArchived = group?.archivedAt !== null && group?.archivedAt !== undefined;

  /** `quiet`: recarga depois de uma mudança do próprio usuário, sem aviso. */
  const loadGroup = useCallback(
    async (options: { quiet?: boolean } = {}) => {
      if (!organizationId || !groupId || !userId || !isAdmin) {
        return;
      }
      const generation = ++loadGenerationRef.current;
      const isCurrent = () => generation === loadGenerationRef.current;

      // 1. O que está salvo no aparelho, na hora.
      if (!isShowing(viewContext)) {
        const copy = await offline
          .getCachedGroupDetail(organizationId, userId, groupId)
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
              ? { context: viewContext, message: 'Grupo não disponível offline.' }
              : null,
          );
        }
      }

      // 2. O servidor, quando ele responder.
      if (!canAskServer) {
        return;
      }
      lastServerLoadRef.current = Date.now();
      const [groupResult, sectionsResult, partIdsResult, assignmentsResult] = await Promise.all([
        ensemble.getGroup(organizationId, groupId),
        ensemble.listSections(organizationId, groupId),
        ensemble.listSectionPartIdsByGroup(organizationId, groupId),
        ensemble.listAssignmentsForGroup(organizationId, groupId),
      ]);
      if (!isCurrent()) {
        return;
      }
      if (!groupResult.ok && groupResult.error === 'not_found') {
        void offline.saveGroupToCopy(organizationId, userId, groupId, null).catch(() => {});
        if (isShowing(viewContext)) {
          setRemovedContext(viewContext);
        } else {
          setLoadError({ context: viewContext, message: 'Grupo não encontrado.' });
        }
        return;
      }
      if (!groupResult.ok || !sectionsResult.ok || !partIdsResult.ok || !assignmentsResult.ok) {
        if (!isShowing(viewContext)) {
          setLoadError({
            context: viewContext,
            message: 'Não foi possível carregar o grupo. Verifique a conexão e tente novamente.',
          });
        }
        return;
      }

      const next: CachedGroupDetail = {
        group: groupResult.value,
        sections: sectionsResult.value,
        sectionPartIds: Object.fromEntries(partIdsResult.value),
        assignments: assignmentsResult.value,
      };
      setLoadError(null);
      setRemovedContext(null);
      void offline.saveGroupToCopy(organizationId, userId, groupId, next).catch(() => {});
      const outcome = receive(viewContext, next, options);
      if (outcome.result === 'same') {
        // As partes de cada naipe não aparecem na tela, mas os formulários usam.
        receive(viewContext, next, { quiet: true });
      }
    },
    [
      organizationId,
      groupId,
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
    void loadGroup();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [loadGroup]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadGroup);

  const loadInvites = useCallback(async () => {
    if (!organizationId || !groupId || !isAdmin || !canAskServer) {
      return;
    }
    const result = await identity.listGroupInvites(organizationId).catch(() => null);
    setLoadedInvites((current) =>
      result?.ok
        ? {
            context: viewContext,
            invites: result.value.filter((invite) => invite.groupId === groupId),
          }
        : current?.context === viewContext && current.invites !== 'error'
          ? current
          : { context: viewContext, invites: 'error' },
    );
  }, [organizationId, groupId, isAdmin, canAskServer, identity, viewContext]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  useEffect(() => {
    if (!organizationId || !userId) {
      return;
    }
    let cancelled = false;

    async function loadParts(organizationId: string, userId: string) {
      const copy = await offline
        .getCachedMusiciansFilterData(organizationId, userId)
        .catch(() => null);
      if (cancelled) {
        return;
      }
      if (copy) {
        setOrgParts(copy.parts);
      }
      if (canAskServer) {
        const result = await ensemble.listParts(organizationId);
        if (result.ok && !cancelled) {
          setOrgParts(result.value);
        }
      }
    }

    void loadParts(organizationId, userId);
    return () => {
      cancelled = true;
    };
  }, [canAskServer, ensemble, offline, organizationId, userId]);

  /** Mudança feita aqui: entra na hora, e respostas pedidas antes dela não valem mais. */
  function showOwnChange(changes: Partial<CachedGroupDetail>): Promise<void> {
    const latest = getLatest() ?? detail;
    if (!latest || !organizationId || !userId) {
      return Promise.resolve();
    }
    loadGenerationRef.current += 1;
    const next = { ...latest, ...changes };
    receive(viewContext, next, { quiet: true });
    return offline
      .saveGroupToCopy(organizationId, userId, next.group.id, next)
      .catch(() => {});
  }

  /** A pessoa acabou de mudar algo aqui: a tela e a cópia do aparelho acompanham, sem aviso. */
  async function refreshAfterOwnChange() {
    await loadGroup({ quiet: true });
    void offline.cacheMusiciansForOffline(org!.id, userId ?? '').catch(() => {});
  }

  function openAddMusicianModal() {
    setAddMusicianFullName('');
    setAddMusicianPhone('');
    setAddMusicianEmail('');
    setAddMusicianBirthDate('');
    setAddMusicianForm(emptyAssignmentForm());
    setAddMusicianError(null);
    setAddMusicianModalOpen(true);
  }

  async function handleAddMusicianToGroup(event: React.FormEvent) {
    event.preventDefault();
    if (!group) {
      return;
    }

    setAddMusicianError(null);
    setIsAddingMusician(true);

    const createResult = await ensemble.createMusician(org!.id, {
      fullName: addMusicianFullName,
      phone: addMusicianPhone || null,
      email: addMusicianEmail || null,
      birthDate: addMusicianBirthDate || null,
    });

    if (!createResult.ok) {
      setIsAddingMusician(false);
      if (createResult.error === 'invalid_name') {
        setAddMusicianError('Informe o nome do músico.');
      } else if (createResult.error === 'invalid_phone') {
        setAddMusicianError('Telefone inválido.');
      } else if (createResult.error === 'invalid_email') {
        setAddMusicianError('E-mail inválido.');
      } else {
        setAddMusicianError('Não foi possível cadastrar o músico.');
      }
      return;
    }

    const assignResult = await ensemble.assignMusician(org!.id, createResult.value.id, {
      groupId: group.id,
      sectionId: addMusicianForm.sectionId || null,
      partId: addMusicianForm.partId || null,
      ensembleRole: addMusicianForm.ensembleRole,
    });

    setIsAddingMusician(false);

    if (!assignResult.ok) {
      if (assignResult.error === 'duplicate_assignment') {
        setAddMusicianError('Esta atribuição já existe.');
      } else if (assignResult.error === 'section_lead_requires_section') {
        setAddMusicianError('Chefe de naipe exige um naipe selecionado.');
      } else if (assignResult.error === 'section_part_mismatch') {
        setAddMusicianError('A parte selecionada não pertence ao naipe escolhido.');
      } else {
        setAddMusicianError('Músico cadastrado, mas não foi possível atribuí-lo ao grupo.');
      }
      return;
    }

    setAddMusicianModalOpen(false);
    await refreshAfterOwnChange();
  }

  const visibleSectionParts = filterPartsByName(orgParts, sectionPartQuery);

  function resetSectionForm() {
    setEditingSectionId(null);
    setSectionName('');
    setSectionPartIds([]);
    setSectionPartQuery('');
    setSectionError(null);
  }

  function openCreateSectionModal() {
    resetSectionForm();
    setSectionModalOpen(true);
  }

  async function openEditSectionModal(section: Section) {
    setEditingSectionId(section.id);
    setSectionName(section.name);
    setSectionPartQuery('');
    setSectionError(null);
    const known = assignmentSectionPartIds.get(section.id) ?? NO_PART_IDS;
    setSectionPartIds(known);
    setSectionModalOpen(true);

    const result = await ensemble.listSectionPartIds(org!.id, section.id);
    if (result.ok) {
      // Só se a pessoa ainda não marcou nada nem abriu outro naipe.
      setSectionPartIds((current) => (current === known ? result.value : current));
    }
  }

  function toggleSectionPart(partId: string) {
    setSectionPartIds((prev) =>
      prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId],
    );
  }

  function closeSectionModal() {
    if (isSavingSection || isDeletingSection) {
      return;
    }
    setSectionModalOpen(false);
    setSectionError(null);
  }

  async function handleSubmitSection(event: React.FormEvent) {
    event.preventDefault();
    setSectionError(null);
    setIsSavingSection(true);

    const input = { name: sectionName, partIds: sectionPartIds };

    const result = editingSectionId
      ? await ensemble.updateSection(org!.id, editingSectionId, input)
      : await ensemble.registerSection(org!.id, group!.id, input);

    setIsSavingSection(false);

    if (!result.ok) {
      setSectionError(
        editingSectionId
          ? 'Não foi possível salvar o naipe.'
          : 'Não foi possível adicionar o naipe.',
      );
      return;
    }

    setSectionModalOpen(false);
    resetSectionForm();
    await refreshAfterOwnChange();
  }

  async function handleDeleteSection() {
    if (!editingSectionId) {
      return;
    }

    setSectionError(null);
    setIsDeletingSection(true);

    const result = await ensemble.removeSection(org!.id, editingSectionId);

    setIsDeletingSection(false);

    if (!result.ok) {
      setSectionError('Não foi possível remover o naipe.');
      return;
    }

    setSectionModalOpen(false);
    resetSectionForm();
    await refreshAfterOwnChange();
  }
  async function handleReorderSections(reordered: SectionListItem[]) {
    const previous = sections;
    void showOwnChange({ sections: reordered });
    setSectionError(null);
    setIsReorderingSections(true);

    const result = await ensemble.reorderSections(
      org!.id,
      groupId!,
      reordered.map((section) => section.id),
    );

    setIsReorderingSections(false);

    if (!result.ok) {
      void showOwnChange({ sections: previous });
      setSectionError('Não foi possível reordenar os naipes.');
    }
  }

  function openEditAssignmentModal(assignment: GroupAssignmentListItem) {
    setEditingAssignment(assignment);
    setAssignmentForm({
      sectionId: assignment.sectionId ?? '',
      partId: assignment.partId ?? '',
      ensembleRole: assignment.ensembleRole,
    });
    setAssignmentError(null);
    setIsRemovingAssignment(false);
    setAssignmentModalOpen(true);
  }

  function closeAssignmentModal() {
    if (isSavingAssignment || isRemovingAssignment) {
      return;
    }
    setAssignmentModalOpen(false);
    setEditingAssignment(null);
    setAssignmentError(null);
  }

  async function handleSaveAssignment(event: React.FormEvent) {
    event.preventDefault();
    if (!editingAssignment) {
      return;
    }

    setAssignmentError(null);
    setIsSavingAssignment(true);

    const input: AssignmentInput = {
      groupId: group!.id,
      sectionId: assignmentForm.sectionId || null,
      partId: assignmentForm.partId || null,
      ensembleRole: assignmentForm.ensembleRole,
    };

    const result = await ensemble.updateAssignment(org!.id, editingAssignment.id, input);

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
    setEditingAssignment(null);
    await refreshAfterOwnChange();
  }

  async function handleRemoveAssignment() {
    if (!editingAssignment) {
      return;
    }

    setAssignmentError(null);
    setIsRemovingAssignment(true);

    const result = await ensemble.removeAssignment(org!.id, editingAssignment.id);

    setIsRemovingAssignment(false);

    if (!result.ok) {
      setAssignmentError('Não foi possível remover a atribuição.');
      return;
    }

    setAssignmentModalOpen(false);
    setEditingAssignment(null);
    await refreshAfterOwnChange();
  }

  if (!org || !groupId) {
    return null;
  }
  if (!isAdmin) {
    return <div className="text-muted">Acesso restrito a administradores.</div>;
  }
  if (isLoading) {
    return <div className="text-muted">Carregando…</div>;
  }
  if (!group || !editor) {
    return (
      <div>
        <p className="text-muted">{loadErrorMessage}</p>
        <BackLink
          fallbackTo={`/${orgSlug}/grupos`}
          className="mt-2 text-sm text-primary hover:underline"
        >
          Voltar aos grupos
        </BackLink>
      </div>
    );
  }
  function changeForm(changes: Partial<GroupForm>) {
    setEditor(
      (current) =>
        current && {
          ...current,
          draft: { ...current.draft, form: { ...current.draft.form, ...changes } },
        },
    );
  }

  function showSaveError(card: GroupFormCard, message: string) {
    (card === 'details' ? setError : setFileAccessError)(message);
  }

  /** Confere o grupo no servidor antes de salvar por cima do que outra pessoa mudou. */
  async function requestSave(card: GroupFormCard) {
    if (!editor || savingCard) {
      return;
    }
    setError(null);
    setFileAccessError(null);
    if (connection === 'offline') {
      showSaveError(card, OFFLINE_SAVE_MESSAGE);
      return;
    }
    setSavingCard(card);
    const result = await ensemble.getGroup(org!.id, group!.id);
    if (!result.ok) {
      setSavingCard(null);
      if (result.error === 'not_found') {
        setRemovedContext(viewContext);
        showSaveError(card, 'Este grupo foi removido.');
      } else {
        showSaveError(card, 'Não foi possível salvar. Verifique a conexão e tente novamente.');
      }
      return;
    }

    const latest = toGroupForm(result.value);
    const merged = mergeFormDraft(editor.draft, latest);
    // O que foi digitado durante a conferência continua no formulário.
    setEditor(
      (current) =>
        current && { ...current, draft: mergeFormDraft(current.draft, latest).draft },
    );
    const cardFields: readonly (keyof GroupForm)[] = GROUP_FORM_CARDS[card];
    const conflicts = merged.conflicts.filter((field) => cardFields.includes(field));
    if (conflicts.length > 0) {
      setSavingCard(null);
      setSaveConflict({ card, latest, fields: conflicts.map((field) => GROUP_FIELD_LABELS[field]) });
      return;
    }
    await saveCard(card, merged.draft.form);
  }

  function confirmSaveConflict() {
    if (!editor || !saveConflict) {
      return;
    }
    const { card } = saveConflict;
    setSaveConflict(null);
    void saveCard(card, editor.draft.form);
  }

  async function saveCard(card: GroupFormCard, submitted: GroupForm) {
    setSavingCard(card);
    const result =
      card === 'details'
        ? await ensemble.updateGroup(org!.id, group!.id, {
            name: submitted.name,
            kind: submitted.kind,
            notes: submitted.notes || null,
          })
        : await ensemble.updateGroupFileAccessSettings(org!.id, group!.id, {
            fileAccessScope: submitted.fileAccessScope,
            allowFileDownload: submitted.allowFileDownload,
            audioAccessScope: submitted.audioAccessScope,
            audioAllowDownload: submitted.audioAllowDownload,
            allowPieceAccessOverride: submitted.allowPieceAccessOverride,
          });
    setSavingCard(null);
    if (!result.ok) {
      showSaveError(
        card,
        card === 'details'
          ? 'Não foi possível salvar as alterações. Verifique os campos e tente novamente.'
          : 'Não foi possível salvar as configurações de acesso.',
      );
      return;
    }
    const saved = result.value;
    // O outro cartão continua com o que ainda não foi salvo nele.
    setEditor(
      (current) =>
        current && {
          ...current,
          draft: commitFormDraft(
            current.draft,
            GROUP_FORM_CARDS[card],
            submitted,
            toGroupForm(saved),
          ),
        },
    );
    void showOwnChange({ group: saved });
  }

  function openArchiveModal() {
    setArchiveError(null);
    setArchiveOpen(true);
  }
  function closeArchiveModal() {
    if (isArchiving) {
      return;
    }
    setArchiveOpen(false);
    setArchiveError(null);
  }
  async function handleArchive() {
    setArchiveError(null);
    setIsArchiving(true);
    const result = await ensemble.archiveGroup(org!.id, group!.id);
    setIsArchiving(false);
    if (!result.ok) {
      setArchiveError('Não foi possível arquivar o grupo.');
      return;
    }
    setArchiveOpen(false);
    await showOwnChange({ group: result.value });
    navigate(`/${orgSlug}/grupos`);
  }
  async function handleRestore() {
    setArchiveError(null);
    setIsRestoring(true);
    const result = await ensemble.restoreGroup(org!.id, group!.id);
    setIsRestoring(false);
    if (!result.ok) {
      setArchiveError('Não foi possível restaurar o grupo.');
      return;
    }
    void showOwnChange({ group: result.value });
    setArchiveError(null);
  }
  function inviteErrorMessage(code: string) {
    const normalized = code.toLowerCase();
    if (normalized.includes('forbidden')) {
      return 'Sem permissão para gerar convites nesta organização.';
    }
    if (normalized.includes('group_not_found')) {
      return 'Grupo não encontrado.';
    }
    if (normalized.includes('group_archived')) {
      return 'Não é possível gerar convites para um grupo arquivado.';
    }
    if (normalized.includes('not_authenticated')) {
      return 'Faça login novamente para gerar convites.';
    }
    if (normalized.includes('invalid_expires_at')) {
      return 'A data de expiração deve ser no futuro.';
    }
    if (normalized.includes('invite_not_editable')) {
      return 'Este convite não pode ser editado.';
    }
    if (normalized.includes('invalid_max_uses')) {
      return 'O limite de usos deve ser zero ou maior.';
    }
    if (normalized.includes('max_uses_below_use_count')) {
      return 'O limite não pode ser menor que a quantidade já utilizada.';
    }
    if (normalized.includes('gen_random_bytes') || normalized.includes('digest')) {
      return 'Erro no servidor ao gerar o token do convite. Aplique as migrations do Supabase (db reset ou db push).';
    }
    return `Não foi possível gerar o convite. (${code})`;
  }
  function resetCreateInviteForm() {
    setCreateInviteExpiresAt(toDateInputValue(defaultCreateInviteExpiresAt()));
    setCreateInviteMaxUses('0');
    setInviteError(null);
  }

  function openCreateInviteModal() {
    resetCreateInviteForm();
    setCreateInviteModalOpen(true);
  }

  function closeCreateInviteModal() {
    if (isCreatingInvite) {
      return;
    }
    setCreateInviteModalOpen(false);
    setInviteError(null);
  }

  async function handleCreateInvite(event: React.FormEvent) {
    event.preventDefault();
    setInviteError(null);
    setIsCreatingInvite(true);

    const maxUses = createInviteMaxUses.trim() === '' ? 0 : Number(createInviteMaxUses);
    if (!Number.isInteger(maxUses) || maxUses < 0) {
      setIsCreatingInvite(false);
      setInviteError('Informe um limite de usos válido (0 = ilimitado).');
      return;
    }

    const result = await identity.createGroupInvite(
      group!.id,
      fromDateInputValue(createInviteExpiresAt),
      maxUses,
    );
    setIsCreatingInvite(false);
    if (!result.ok) {
      console.error('createGroupInvite failed:', result.error);
      setInviteError(inviteErrorMessage(result.error));
      return;
    }
    setCreateInviteModalOpen(false);
    resetCreateInviteForm();
    await loadInvites();
  }
  async function handleRevoke(inviteId: string) {
    const result = await identity.revokeGroupInvite(inviteId);
    if (!result.ok) {
      setInviteError('Não foi possível revogar o convite.');
      return;
    }
    await loadInvites();
  }
  async function handleExpiresChange(inviteId: string, value: string) {
    if (!value) {
      return;
    }
    setInviteError(null);
    setUpdatingInviteId(inviteId);
    const result = await identity.updateGroupInviteExpires(inviteId, fromDateInputValue(value));
    setUpdatingInviteId(null);
    if (!result.ok) {
      setInviteError(inviteErrorMessage(result.error));
      return;
    }
    await loadInvites();
  }
  async function handleMaxUsesChange(
    inviteId: string,
    value: string,
    currentUseCount: number,
    currentMaxUses: number,
  ) {
    if (value.trim() === '') {
      return;
    }

    const maxUses = Number(value);
    if (!Number.isInteger(maxUses) || maxUses < 0) {
      setInviteError('Informe um limite de usos válido (0 = ilimitado).');
      return;
    }

    if (maxUses === currentMaxUses) {
      return;
    }

    if (maxUses > 0 && maxUses < currentUseCount) {
      setInviteError('O limite não pode ser menor que a quantidade já utilizada.');
      return;
    }

    setInviteError(null);
    setUpdatingInviteId(inviteId);
    const result = await identity.updateGroupInviteMaxUses(inviteId, maxUses);
    setUpdatingInviteId(null);
    if (!result.ok) {
      setInviteError(inviteErrorMessage(result.error));
      return;
    }
    await loadInvites();
  }

  function toggleInviteMusicians(inviteId: string) {
    setExpandedInviteIds((current) => ({
      ...current,
      [inviteId]: !current[inviteId],
    }));
  }

  function statusLabel(invite: GroupInviteListItem) {
    if (invite.revokedAt) return 'Link desativado';
    if (invite.expiresAt < new Date()) return 'Expirado';
    if (isGroupInviteExhausted(invite.maxUses, invite.useCount)) return 'Esgotado';
    return 'Ativo';
  }

  const assignmentPartIds = assignmentForm.sectionId
    ? assignmentSectionPartIds.get(assignmentForm.sectionId) ?? []
    : null;
  const partsForAssignment =
    assignmentPartIds !== null
      ? orgParts.filter((part) => assignmentPartIds.includes(part.id))
      : orgParts;

  const addMusicianPartIds = addMusicianForm.sectionId
    ? assignmentSectionPartIds.get(addMusicianForm.sectionId) ?? []
    : null;
  const partsForAddMusician =
    addMusicianPartIds !== null
      ? orgParts.filter((part) => addMusicianPartIds.includes(part.id))
      : orgParts;

  const { form } = editor.draft;
  const noticeMessage = isRemoved
    ? 'Este grupo foi removido'
    : hasPending
      ? 'Grupo atualizado'
      : null;
  const highlightClass = (key: string) => (highlightedKeys.has(key) ? 'update-highlight' : '');
  const needsConnection = (
    <p className="text-sm text-muted">
      {connection === 'offline' ? 'Esta parte exige conexão com a internet.' : 'Conectando…'}
    </p>
  );

  return (
    <div className={pageContentClass}>
      <UpdateNotice
        message={noticeMessage}
        actionLabel={isRemoved ? 'Voltar aos grupos' : 'Mostrar'}
        onAction={isRemoved ? () => navigate(`/${orgSlug}/grupos`) : applyPending}
      />
      <div className="flex items-center gap-2">
        <BackButton fallbackTo={`/${orgSlug}/grupos`} />
        <div className={`-ml-1 rounded-xl px-1 ${highlightClass(ENSEMBLE_HEADER_KEY)}`}>
          <h1 className={`text-2xl font-semibold ${isArchived ? 'text-muted' : 'text-text'}`}>
            {group.name}
          </h1>
          {connection === 'offline' && (
            <p className="mt-1 text-sm text-muted">Modo offline — somente leitura</p>
          )}
        </div>
      </div>
      {isArchived && group.archivedAt && (
        <p className="mt-3 text-sm text-muted">
          Arquivado em {group.archivedAt.toLocaleDateString('pt-BR')}. Este grupo não está disponível para novos músicos.
        </p>
      )}
      <div className="mt-6">
        <Tabs
          tabs={[
            {
              id: 'geral',
              label: 'Geral',
              content: (
                <>
                  <div
                    className={`flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 ${highlightClass(ENSEMBLE_FIELDS_KEY)}`}
                  >
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Nome</span>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => changeForm({ name: e.target.value })}
                        disabled={!canEditCard('details')}
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Tipo</span>
                      <select
                        value={form.kind}
                        onChange={(e) => changeForm({ kind: e.target.value as GroupKind })}
                        disabled={!canEditCard('details')}
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      >
                        {GROUP_KIND_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Observações</span>
                      <textarea
                        value={form.notes}
                        onChange={(e) => changeForm({ notes: e.target.value })}
                        disabled={!canEditCard('details')}
                        rows={3}
                        className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-60"
                      />
                    </label>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    {canEditCard('details') && (
                      <button
                        type="button"
                        disabled={savingCard !== null}
                        onClick={() => void requestSave('details')}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {savingCard === 'details' ? 'Salvando…' : 'Salvar'}
                      </button>
                    )}
                  </div>
                  <div className="mt-6 flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
                    <h2 className="flex items-center gap-1.5 text-base font-semibold text-text">
                      Acesso a arquivos de repertório
                      <FileAccessHelp label="Acesso a arquivos de repertório" />
                    </h2>
                    <GroupFileAccessSettingsForm
                      fileAccessScope={form.fileAccessScope}
                      allowFileDownload={form.allowFileDownload}
                      audioAccessScope={form.audioAccessScope}
                      audioAllowDownload={form.audioAllowDownload}
                      allowPieceAccessOverride={form.allowPieceAccessOverride}
                      onFileAccessScopeChange={(value) => changeForm({ fileAccessScope: value })}
                      onAllowFileDownloadChange={(value) =>
                        changeForm({ allowFileDownload: value })
                      }
                      onAudioAccessScopeChange={(value) => changeForm({ audioAccessScope: value })}
                      onAudioAllowDownloadChange={(value) =>
                        changeForm({ audioAllowDownload: value })
                      }
                      onAllowPieceAccessOverrideChange={(value) =>
                        changeForm({ allowPieceAccessOverride: value })
                      }
                      disabled={!canEditCard('access')}
                    />
                    {fileAccessError && <p className="text-sm text-red-600">{fileAccessError}</p>}
                    {canEditCard('access') && (
                      <button
                        type="button"
                        disabled={savingCard !== null}
                        onClick={() => void requestSave('access')}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {savingCard === 'access' ? 'Salvando…' : 'Salvar acesso'}
                      </button>
                    )}
                  </div>
                  {canEdit && (
                  <div className="mt-8 flex w-full md:justify-end">
                    {isArchived ? (
                      <button
                        type="button"
                        disabled={isRestoring}
                        onClick={handleRestore}
                        className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 md:w-auto"
                      >
                        {isRestoring ? 'Restaurando…' : 'Restaurar grupo'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={openArchiveModal}
                        className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted hover:bg-bg hover:text-text md:w-auto"
                      >
                        Arquivar grupo
                      </button>
                    )}
                  </div>
                  )}
                  {archiveError && !archiveOpen && (
                    <p className="mt-2 text-right text-sm text-red-600">{archiveError}</p>
                  )}
                </>
              ),
            },
            {
              id: 'integrantes',
              label: 'Integrantes',
              content: (
                <>
                  {canEdit && !isArchived && (
                    <div className="mb-4 flex justify-end">
                      <button
                        type="button"
                        onClick={openAddMusicianModal}
                        className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                      >
                        + Adicionar músico ao grupo
                      </button>
                    </div>
                  )}
                  {assignments.length === 0 ? (
                    <p className="text-sm text-muted">Nenhum integrante neste grupo.</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {assignments.map((assignment) => {
                        const whatsappUrl = musicianWhatsAppUrl(assignment.musicianPhone);

                        return (
                        <li
                          key={assignment.id}
                          className={`flex items-center gap-2 rounded-lg border border-border bg-surface py-3 pr-4 pl-4 text-sm ${highlightClass(assignment.id)}`}
                        >
                          <Link
                            to={`/${orgSlug}/musicos/${assignment.musicianId}`}
                            className="min-w-0 flex-1 rounded-lg"
                          >
                            <p className="font-medium text-text hover:underline">
                              {assignment.musicianName}
                            </p>
                            <p className="mt-0.5 text-muted">
                              {assignmentDetailsLabel(assignment)}
                            </p>
                          </Link>
                          {whatsappUrl && (
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Abrir WhatsApp de ${assignment.musicianName}`}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#25D366] text-white transition-opacity hover:opacity-90"
                            >
                              <IconWhatsApp className="h-4 w-4" />
                            </a>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditAssignmentModal(assignment)}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-bg hover:text-text"
                              aria-label={`Editar atribuição de ${assignment.musicianName}`}
                            >
                              <IconPencil className="h-4 w-4" />
                            </button>
                          )}
                        </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              ),
            },
            {
              id: 'naipes',
              label: 'Naipes',
              content: (
                <>
                  {canEdit && (
                    <div className="mb-4 flex justify-end">
                      <button
                        type="button"
                        onClick={openCreateSectionModal}
                        className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                      >
                        + Naipe
                      </button>
                    </div>
                  )}
                  {sections.length === 0 ? (
                    <p className="text-sm text-muted">Nenhum naipe cadastrado.</p>
                  ) : canEdit ? (
                    <SortableList
                      items={sections}
                      onReorder={handleReorderSections}
                      disabled={isReorderingSections}
                      ariaLabel="Naipes"
                      className="flex flex-col gap-2"
                      renderItem={(section, handle) => (
                        <div
                          onClick={rowClick(() => openEditSectionModal(section))}
                          className={`flex items-center gap-1 rounded-lg border border-border bg-surface py-3 pr-4 pl-1.5 text-sm ${clickableRowClass} ${highlightClass(section.id)}`}
                        >
                          <SortableDragHandle {...handle} label={`Reordenar ${section.name}`} />
                          <span className="min-w-0 flex-1 font-medium text-text">{section.name}</span>
                          <span className="flex shrink-0 items-center gap-1 text-sm text-muted mr-2">
                            <IconUsers className="h-4 w-4" />
                            {section.memberCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditSectionModal(section)}
                            className="flex shrink-0 items-center justify-center rounded-lg border border-border p-2 text-muted transition-colors hover:bg-bg hover:text-text"
                            aria-label={`Editar ${section.name}`}
                          >
                            <IconPencil className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {sections.map((section) => (
                        <li
                          key={section.id}
                          className={`flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm ${highlightClass(section.id)}`}
                        >
                          <span className="min-w-0 flex-1 font-medium text-text">{section.name}</span>
                          <span className="flex shrink-0 items-center gap-1 text-sm text-muted">
                            <IconUsers className="h-4 w-4" />
                            {section.memberCount}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {sectionError && !sectionModalOpen && (
                    <p className="mt-2 text-sm text-red-600">{sectionError}</p>
                  )}
                </>
              ),
            },
            {
              id: 'convites',
              label: 'Convites',
              content: !hasBeenOnline ? (
                needsConnection
              ) : (
                <>
                  {!isArchived && (
                    <div className="mb-4 flex justify-end">
                      <button
                        type="button"
                        onClick={openCreateInviteModal}
                        className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                      >
                        + Link
                      </button>
                    </div>
                  )}
                  {inviteError && !createInviteModalOpen && (
                    <p className="mb-4 text-sm text-red-600">{inviteError}</p>
                  )}
                  <ul className="flex flex-col gap-2">
                    {(Array.isArray(invites) ? invites : []).map((invite) => {
                      const active = isInviteActive(invite);
                      const editable = isInviteEditable(invite);
                      const revoked = Boolean(invite.revokedAt);
                      const musiciansExpanded = Boolean(expandedInviteIds[invite.id]);
                      return (
                        <li
                          key={invite.id}
                          className={`flex flex-col gap-3 rounded-lg border border-border px-4 py-3 text-sm ${
                            revoked ? 'bg-bg text-muted' : 'bg-surface'
                          }`}
                        >
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <p className={`font-medium ${revoked ? 'text-muted' : 'text-text'}`}>
                              {statusLabel(invite)}
                            </p>
                            <p className="text-muted">{inviteUsageLabel(invite)}</p>
                          </div>
                          {invite.token && !revoked && <InviteLinkCopy token={invite.token} />}
                          {invite.token && revoked && (
                            <input
                              type="text"
                              readOnly
                              value={publicUrl(`/convite/${invite.token}`)}
                              className="min-w-0 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-muted"
                            />
                          )}
                          {editable ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex flex-col gap-2">
                                <span className="text-muted">Expira em</span>
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                  <input
                                    type="date"
                                    value={toDateInputValue(invite.expiresAt)}
                                    disabled={updatingInviteId === invite.id}
                                    onChange={(e) => handleExpiresChange(invite.id, e.target.value)}
                                    className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-50 sm:w-auto"
                                  />
                                  {active && (
                                    <button
                                      type="button"
                                      onClick={() => handleRevoke(invite.id)}
                                      className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-bg"
                                    >
                                      Desativar
                                    </button>
                                  )}
                                </div>
                              </div>
                              <label className="flex flex-col gap-1">
                                <span className="text-muted">Limite de usos (0 = ilimitado)</span>
                                <input
                                  type="number"
                                  min={invite.useCount}
                                  step={1}
                                  defaultValue={invite.maxUses}
                                  key={`${invite.id}-${invite.maxUses}`}
                                  disabled={updatingInviteId === invite.id}
                                  onBlur={(e) =>
                                    handleMaxUsesChange(
                                      invite.id,
                                      e.target.value,
                                      invite.useCount,
                                      invite.maxUses,
                                    )
                                  }
                                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary disabled:opacity-50 sm:max-w-[12rem]"
                                />
                              </label>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 text-muted">
                              <p>Expira em {invite.expiresAt.toLocaleDateString('pt-BR')}</p>
                              <p>Limite: {invite.maxUses === 0 ? 'ilimitado' : invite.maxUses}</p>
                            </div>
                          )}
                          {invite.useCount > 0 && (
                            <div className="flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => toggleInviteMusicians(invite.id)}
                                aria-expanded={musiciansExpanded}
                                className="self-start text-sm font-medium text-primary hover:underline"
                              >
                                {musiciansExpanded
                                  ? 'Ocultar inscritos'
                                  : `Ver ${invite.useCount} inscrito${invite.useCount === 1 ? '' : 's'}`}
                              </button>
                              {musiciansExpanded && (
                                <ul className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-3">
                                  {invite.redeemedMusicians.map((musician) => (
                                    <li
                                      key={musician.id}
                                      className="flex items-start justify-between gap-3 border-b border-border pb-2 last:border-b-0 last:pb-0"
                                    >
                                      <div className="min-w-0 flex flex-col gap-0.5">
                                        <span className="font-medium text-text">{musician.fullName}</span>
                                        {musician.email && (
                                          <span className="text-muted">{musician.email}</span>
                                        )}
                                        <span className="text-xs text-muted">
                                          {musician.createdAt.toLocaleDateString('pt-BR')}
                                        </span>
                                      </div>
                                      <Link
                                        to={`/${orgSlug}/musicos/${musician.id}`}
                                        aria-label={`Abrir ${musician.fullName}`}
                                        className="inline-flex shrink-0 items-center justify-center rounded-lg border border-border p-2 text-muted transition-colors hover:bg-surface hover:text-text"
                                      >
                                        <IconExternalLink className="h-4 w-4" />
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                    {(!Array.isArray(invites) || invites.length === 0) && (
                      <p className="text-sm text-muted">
                        {invites === null
                          ? 'Carregando convites…'
                          : invites === 'error'
                            ? 'Não foi possível carregar os convites. Verifique a conexão.'
                            : 'Nenhum convite para este grupo.'}
                      </p>
                    )}
                  </ul>
                </>
              ),
            },
            {
              id: 'historico',
              label: 'Histórico',
              content: hasBeenOnline ? (
                <GroupHistorySection
                  organizationId={org.id}
                  orgSlug={orgSlug!}
                  assignments={assignments}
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
        title="Outra pessoa mudou este grupo"
        message={
          <>
            Você e outra pessoa alteraram:{' '}
            <strong className="text-text">{saveConflict?.fields.join(', ')}</strong>. Se salvar, vale
            o que você escolheu. O que só ela mudou será mantido.
          </>
        }
        confirmLabel="Salvar o meu"
        cancelLabel="Voltar"
        onConfirm={confirmSaveConflict}
        onClose={() => setSaveConflict(null)}
      />
      <Modal
        open={sectionModalOpen}
        onClose={closeSectionModal}
        title={editingSectionId ? 'Editar naipe' : 'Novo naipe'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSubmitSection}>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nome do naipe</span>
            <input
              type="text"
              required
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
            />
          </label>
          {orgParts.length > 0 && (
            <fieldset className="flex flex-col gap-2 text-sm">
              <legend className="flex items-center gap-1.5 font-medium text-text">
                Partes do naipe
                <SectionHelp label="Partes do naipe" />
              </legend>
              {shouldShowPartFilter(orgParts.length) && (
                <div className="flex items-center gap-2">
                  <PartFilterInput value={sectionPartQuery} onChange={setSectionPartQuery} />
                  {sectionPartIds.length > 0 && (
                    <span className="shrink-0 text-xs text-muted">
                      {sectionPartIds.length === 1
                        ? '1 marcada'
                        : `${sectionPartIds.length} marcadas`}
                    </span>
                  )}
                </div>
              )}
              <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-bg p-3">
                {visibleSectionParts.length === 0 && (
                  <li className="text-muted">Nenhuma parte encontrada.</li>
                )}
                {visibleSectionParts.map((part) => (
                  <li key={part.id}>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sectionPartIds.includes(part.id)}
                        onChange={() => toggleSectionPart(part.id)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span className="text-text">{part.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          {sectionError && <p className="text-sm text-red-600">{sectionError}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isSavingSection || isDeletingSection}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isSavingSection
                ? 'Salvando…'
                : editingSectionId
                  ? 'Salvar'
                  : 'Adicionar naipe'}
            </button>
            {editingSectionId && (
              <button
                type="button"
                disabled={isSavingSection || isDeletingSection}
                onClick={handleDeleteSection}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-red-600 hover:bg-bg disabled:opacity-50"
              >
                {isDeletingSection ? 'Excluindo…' : 'Excluir'}
              </button>
            )}
          </div>
        </form>
      </Modal>
      <Modal
        open={assignmentModalOpen}
        onClose={closeAssignmentModal}
        title="Editar atribuição"
      >
        <form className="flex flex-col gap-4" onSubmit={handleSaveAssignment}>
          {editingAssignment && (
            <p className="text-sm text-muted">
              <span className="font-medium text-text">{editingAssignment.musicianName}</span>
              {' · '}
              {group.name}
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Naipe (opcional)
              <SectionHelp />
            </span>
            <select
              value={assignmentForm.sectionId}
              onChange={(e) => {
                const sectionId = e.target.value;
                const partIds = sectionId
                  ? assignmentSectionPartIds.get(sectionId) ?? []
                  : null;
                const partId =
                  partIds && assignmentForm.partId && partIds.includes(assignmentForm.partId)
                    ? assignmentForm.partId
                    : '';

                setAssignmentForm((prev) => ({ ...prev, sectionId, partId }));
              }}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            >
              <option value="">Nenhum</option>
              {sections.map((section) => (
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
            <button
              type="button"
              disabled={isSavingAssignment || isRemovingAssignment}
              onClick={handleRemoveAssignment}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-red-600 hover:bg-bg disabled:opacity-50"
            >
              {isRemovingAssignment ? 'Removendo…' : 'Remover'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal
        open={addMusicianModalOpen}
        onClose={() => {
          if (!isAddingMusician) {
            setAddMusicianModalOpen(false);
          }
        }}
        title="Adicionar músico ao grupo"
      >
        <form className="flex flex-col gap-4" onSubmit={handleAddMusicianToGroup}>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nome completo</span>
            <input
              type="text"
              value={addMusicianFullName}
              onChange={(e) => setAddMusicianFullName(e.target.value)}
              required
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Telefone (opcional)</span>
            <input
              type="tel"
              value={addMusicianPhone}
              onChange={(e) => setAddMusicianPhone(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">E-mail (opcional)</span>
            <input
              type="email"
              value={addMusicianEmail}
              onChange={(e) => setAddMusicianEmail(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Data de nascimento (opcional)</span>
            <input
              type="date"
              value={addMusicianBirthDate}
              onChange={(e) => setAddMusicianBirthDate(e.target.value)}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Naipe (opcional)
              <SectionHelp />
            </span>
            <select
              value={addMusicianForm.sectionId}
              onChange={(e) => {
                const sectionId = e.target.value;
                const partIds = sectionId
                  ? assignmentSectionPartIds.get(sectionId) ?? []
                  : null;
                const partId =
                  partIds && addMusicianForm.partId && partIds.includes(addMusicianForm.partId)
                    ? addMusicianForm.partId
                    : '';

                setAddMusicianForm((prev) => ({ ...prev, sectionId, partId }));
              }}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            >
              <option value="">Nenhum</option>
              {sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Parte (opcional)</span>
            <PartSelect
              panel="inline"
              value={addMusicianForm.partId}
              onChange={(partId) => setAddMusicianForm((prev) => ({ ...prev, partId }))}
              options={partsForAddMusician}
              emptyLabel="Nenhuma"
              disabled={addMusicianForm.sectionId !== '' && partsForAddMusician.length === 0}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text disabled:opacity-50"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Papel
              <EnsembleRoleHelp />
            </span>
            <select
              value={addMusicianForm.ensembleRole}
              onChange={(e) =>
                setAddMusicianForm((prev) => ({
                  ...prev,
                  ensembleRole: e.target.value as EnsembleRole,
                }))
              }
              className="rounded-lg border border-border bg-bg px-3 py-2 text-text"
            >
              {ENSEMBLE_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {addMusicianError && <p className="text-sm text-red-600">{addMusicianError}</p>}
          <button
            type="submit"
            disabled={isAddingMusician}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isAddingMusician ? 'Cadastrando…' : 'Cadastrar e adicionar'}
          </button>
        </form>
      </Modal>
      <Modal
        open={createInviteModalOpen}
        onClose={closeCreateInviteModal}
        title="Novo convite"
      >
        <form className="flex flex-col gap-4" onSubmit={handleCreateInvite}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Expira em</span>
              <input
                type="date"
                required
                value={createInviteExpiresAt}
                onChange={(e) => setCreateInviteExpiresAt(e.target.value)}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-text">Limite de usos (0 = ilimitado)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={createInviteMaxUses}
                onChange={(e) => setCreateInviteMaxUses(e.target.value)}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
              />
            </label>
          </div>
          {inviteError && <p className="text-sm text-red-600">{inviteError}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isCreatingInvite}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isCreatingInvite ? 'Gerando…' : 'Gerar link'}
            </button>
            <button
              type="button"
              disabled={isCreatingInvite}
              onClick={closeCreateInviteModal}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </form>
      </Modal>
      <Modal open={archiveOpen} onClose={closeArchiveModal} title="Arquivar grupo">
        <p className="text-sm text-muted">
          O grupo &nbsp;<strong className="text-text">{group.name}</strong>&nbsp; sairá da listagem padrão e não
          aceitará novos músicos via convite. Os dados e músicos atuais serão mantidos. Você poderá
          restaurá-lo depois.
        </p>
        {archiveError && <p className="mt-2 text-sm text-red-600">{archiveError}</p>}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={isArchiving}
            onClick={closeArchiveModal}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isArchiving}
            onClick={handleArchive}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isArchiving ? 'Arquivando…' : 'Arquivar grupo'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
