import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { EventDetail, EventKind, EventType } from '@/domain/agenda';
import { eventHasNoAudience, extraAudienceMusicianIds, listMusicianBirthdaysInRange } from '@/domain/agenda';
import type { AssociableAudience } from '@/application/agenda';
import { isAgendaCopyOutdated } from '@/application/offline/agenda-cache-use-cases';
import { LoadFailure } from '@/ui/features/pwa/LoadFailure';
import { useAgenda, useOffline, usePractice } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { CategoryHuePicker } from '@kairos/ui/CategoryHuePicker';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { Modal } from '@kairos/ui/Modal';
import { Toast } from '@kairos/ui/Toast';
import { AgendaEventTypesListSkeleton } from '@/ui/components/skeletons/page-list-skeletons';
import { IconChevronLeft, IconPlus, IconSettings } from '@kairos/ui/icons';
import { AgendaEventTypesSection } from '@/ui/features/agenda/AgendaEventTypesSection';
import { AgendaEventsSection } from '@/ui/features/agenda/AgendaEventsSection';
import { AgendaWeekKanban } from '@/ui/features/agenda/AgendaWeekKanban';
import { buildAgendaPracticeTaskItems } from '@/ui/features/agenda/agenda-practice-tasks';
import {
  loadAgendaPracticeTasksVisibility,
  saveAgendaPracticeTasksVisibility,
} from '@/ui/features/agenda/agenda-practice-tasks-storage';
import { AgendaFiltersBar, type AgendaFilterScope } from '@/ui/features/agenda/AgendaFiltersBar';
import { AgendaRangeControls } from '@/ui/features/agenda/AgendaRangeControls';
import {
  defaultStartsAtForDay,
  fromDatetimeLocalValue,
  getWeekRange,
  shiftAnchor,
  toDatetimeLocalValue,
  toIsoRange,
} from '@/ui/features/agenda/agenda-date';
import {
  loadAgendaFilters,
  resolveAgendaFilters,
  saveAgendaFilters,
} from '@/ui/features/agenda/agenda-filters-storage';
import {
  loadAgendaBirthdaysVisibility,
  saveAgendaBirthdaysVisibility,
} from '@/ui/features/agenda/agenda-birthdays-storage';
import {
  loadAgendaViewPreference,
  saveAgendaViewPreference,
  type AgendaViewMode,
  type StoredAgendaViewPreference,
} from '@/ui/features/agenda/agenda-view-storage';
import { agendaErrorMessage, eventKindLabel } from '@/ui/features/agenda/agenda-labels';
import {
  agendaSectionQueryValue,
  eventPath,
  parseAgendaSection,
} from '@/ui/features/agenda/agenda-routes';
import { EventAudienceFields } from '@/ui/features/agenda/EventAudienceFields';
import type { RecurrenceRule } from '@/domain/agenda';
import { EventFormFields } from '@/ui/features/agenda/EventFormFields';
import {
  RecurrenceFormFields,
  createDefaultRecurrenceRule,
  createDefaultSeriesEndsAt,
} from '@/ui/features/agenda/RecurrenceFormFields';
import {
  DEFAULT_CATEGORY_HUE,
  formatCategoryHue,
  parseCategoryHue,
} from '@kairos/ui/category-color';
import {
  listPageHeightClass,
  scrollContentEndPaddingClass,
} from '@kairos/ui/ListPageLayout';
import {
  describeAgendaView,
  describeImportantAgendaChanges,
  type AgendaView,
} from '@/ui/features/agenda/agenda-updates';
import { loadAgendaTasksCopy, saveAgendaTasksCopy } from '@/ui/features/agenda/agenda-tasks-copy';
import { UpdateNotice } from '@/ui/features/pwa/UpdateNotice';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';

const EVENT_KIND_OPTIONS: EventKind[] = ['rehearsal', 'service', 'class', 'special'];

const EMPTY_VIEW: AgendaView = { events: [], birthdays: [], tasks: [] };

const AUTO_COLUMNS_EVENT_THRESHOLD = 10;
const AUTO_COLUMNS_TOAST =
  'Muitos eventos nesta semana — vista alterada para colunas.';

type EventTypeModalState = {
  id: string | null;
  name: string;
  kind: EventKind;
  hue: number;
};

function defaultStartsAtLocal(): string {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);
  return toDatetimeLocalValue(now.toISOString());
}

export function AgendaPage() {
  const { orgSlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const agenda = useAgenda();
  const practice = usePractice();
  const offline = useOffline();
  const connection = useConnectionStatus();
  const online = connection === 'online';
  const { userId, isOfflineSession } = useAuth();
  // Sem a sessão confirmada, o servidor responderia como a um visitante: lista vazia.
  const canAskServer = online && !isOfflineSession;
  const { organizations } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);

  const isAdmin = org?.accessRole === 'admin' || org?.accessRole === 'owner';
  const adminSection = isAdmin ? parseAgendaSection(searchParams.get('secao')) : null;
  const showEventTypesView = adminSection === 'event-types';
  const pageTitle = showEventTypesView ? 'Tipos de evento' : 'Agenda';

  const [anchor, setAnchor] = useState(() => new Date());
  const [filtersReady, setFiltersReady] = useState(false);
  const [viewReady, setViewReady] = useState(false);
  const [viewMode, setViewMode] = useState<AgendaViewMode>('list');
  const [storedViewPreference, setStoredViewPreference] =
    useState<StoredAgendaViewPreference>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [scope, setScope] = useState<AgendaFilterScope>('mine');
  const [filterKind, setFilterKind] = useState<EventKind | ''>('');
  const [filterTypeId, setFilterTypeId] = useState('');
  const [filterGroupId, setFilterGroupId] = useState('');
  const [showBirthdays, setShowBirthdays] = useState(true);
  const [birthdaysReady, setBirthdaysReady] = useState(false);

  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [showTasks, setShowTasks] = useState(true);
  const [showTasksReady, setShowTasksReady] = useState(false);
  const [audience, setAudience] = useState<AssociableAudience | null>(null);
  const [isLoadingTypes, setIsLoadingTypes] = useState(true);
  /** Horário, local ou cancelamento que mudou: fica até a pessoa confirmar que viu. */
  const [importantNotice, setImportantNotice] = useState<{
    context: string;
    message: string;
  } | null>(null);
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [offlineRangeError, setOfflineRangeError] = useState(false);
  const [failedContext, setFailedContext] = useState<string | null>(null);
  const [typesFailed, setTypesFailed] = useState(false);
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const weekRange = useMemo(() => getWeekRange(anchor), [anchor]);
  const describeView = useCallback(
    (view: AgendaView) => describeAgendaView(view, weekRange, showTasks),
    [weekRange, showTasks],
  );
  const { shown, hasPending, highlightedKeys, isShowing, showLocal, receive, applyPending } =
    useLocalFirst(describeView);
  /** O que está sendo visto: muda a semana ou um filtro, muda o contexto. */
  const viewContext = JSON.stringify([
    org?.id,
    userId,
    weekRange.from.getTime(),
    isAdmin && scope,
    filterKind,
    filterTypeId,
    filterGroupId,
    isAdmin && showBirthdays,
  ]);
  const currentView = shown?.context === viewContext ? shown.value : null;
  const { events, birthdays, tasks: assignedTasks } = currentView ?? EMPTY_VIEW;
  const loadFailed = !currentView && failedContext === viewContext;
  const isLoading = showEventTypesView ? isLoadingTypes : !currentView && !offlineRangeError && !loadFailed;
  const currentNotice =
    importantNotice?.context === viewContext
      ? importantNotice.message
      : currentView && hasPending
        ? 'Agenda atualizada'
        : null;
  useLoadingBar('agenda', isLoading);

  const isOfflineReadOnly = !online;
  const canCreateEvents = !isOfflineReadOnly && (isAdmin || Boolean(audience?.canCreateEvents));

  const [createOpen, setCreateOpen] = useState(false);
  const [confirmEmptyAudience, setConfirmEmptyAudience] = useState(false);
  const [typeId, setTypeId] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState(defaultStartsAtLocal);
  const [endsAt, setEndsAt] = useState('');
  const [notes, setNotes] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [musicianIds, setMusicianIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>(() =>
    createDefaultRecurrenceRule(defaultStartsAtLocal()),
  );
  const [seriesEndsAt, setSeriesEndsAt] = useState(createDefaultSeriesEndsAt);

  const [typeModal, setTypeModal] = useState<EventTypeModalState | null>(null);
  const [typeModalError, setTypeModalError] = useState<string | null>(null);
  const [isSavingType, setIsSavingType] = useState(false);

  function openEventTypesSection() {
    setSearchParams({ secao: agendaSectionQueryValue('event-types') });
  }

  function closeEventTypesSection() {
    setSearchParams({});
  }

  const loadEventTypes = useCallback(async () => {
    if (!org) {
      return;
    }
    const typesResult = await agenda.listEventTypes(org.id);
    if (typesResult.ok) {
      setEventTypes(typesResult.value);
    }
    setTypesFailed(!typesResult.ok);
  }, [agenda, org]);

  useEffect(() => {
    if (!userId) {
      setFiltersReady(true);
      setBirthdaysReady(true);
      setViewReady(true);
      return;
    }
    const storedFilters = loadAgendaFilters(userId);
    if (storedFilters) {
      setScope(storedFilters.scope);
      setFilterKind(storedFilters.kind);
      setFilterTypeId(storedFilters.typeId);
      setFilterGroupId(storedFilters.groupId);
    }
    setShowBirthdays(loadAgendaBirthdaysVisibility(userId));
    const viewPreference = loadAgendaViewPreference(userId);
    setStoredViewPreference(viewPreference);
    setViewMode(viewPreference ?? 'list');
    setFiltersReady(true);
    setBirthdaysReady(true);
    setViewReady(true);
  }, [userId]);

  useEffect(() => {
    if (!viewReady || isLoading || showEventTypesView) {
      return;
    }
    if (
      events.length > AUTO_COLUMNS_EVENT_THRESHOLD &&
      storedViewPreference === null &&
      viewMode === 'list'
    ) {
      setViewMode('columns');
      setToastMessage(AUTO_COLUMNS_TOAST);
    }
  }, [
    viewReady,
    isLoading,
    showEventTypesView,
    events.length,
    storedViewPreference,
    viewMode,
  ]);

  useEffect(() => {
    if (!userId || !filtersReady) {
      return;
    }
    saveAgendaFilters(userId, {
      scope,
      kind: filterKind,
      typeId: filterTypeId,
      groupId: filterGroupId,
    });
  }, [userId, filtersReady, scope, filterKind, filterTypeId, filterGroupId]);

  useEffect(() => {
    if (!userId || !birthdaysReady) {
      return;
    }
    saveAgendaBirthdaysVisibility(userId, showBirthdays);
  }, [userId, birthdaysReady, showBirthdays]);

  const readCachedBirthdays = useCallback(
    async (range: { from: string; to: string }, groupId: string) => {
      if (!org || !userId || !isAdmin || !showBirthdays) {
        return [];
      }
      const cached = await offline.listCachedMusicians(org.id, userId, {
        groupId: groupId || undefined,
        limit: 10000,
        offset: 0,
      });
      const sources = await Promise.all(
        cached.items
          .filter((musician) => musician.birthDate)
          .map(async (musician) => ({
            id: musician.id,
            fullName: musician.fullName,
            birthDate: musician.birthDate as string,
            assignments: (
              await offline.listCachedAssignmentsForMusician(org.id, userId, musician.id)
            ).map((assignment) => ({
              groupId: assignment.groupId,
              groupName: assignment.groupName,
              ensembleRole: assignment.ensembleRole,
              sectionName: assignment.sectionName,
              partName: assignment.partName,
            })),
          })),
      );
      return listMusicianBirthdaysInRange(sources, range.from, range.to, {
        groupId: groupId || null,
      });
    },
    [offline, org, userId, isAdmin, showBirthdays],
  );

  /** `quiet`: recarga depois de uma mudança do próprio usuário, sem aviso. */
  const loadData = useCallback(async (options: { quiet?: boolean } = {}) => {
    if (!org || !userId) {
      return;
    }

    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    if (showEventTypesView) {
      if (canAskServer) {
        setIsLoadingTypes(true);
        await loadEventTypes();
        if (!isCurrent()) {
          return;
        }
      }
      setIsLoadingTypes(false);
      return;
    }

    const range = toIsoRange(weekRange.from, weekRange.to);
    const requested = { typeId: filterTypeId, groupId: filterGroupId, kind: filterKind };
    const eventOptions = {
      ...range,
      mineOnly: isAdmin && scope === 'mine',
      kind: filterKind || null,
    };
    const keepsFilters = (resolved: { typeId: string; groupId: string }) =>
      resolved.typeId === filterTypeId && resolved.groupId === filterGroupId;
    const dropMissingFilters = (resolved: { typeId: string; groupId: string }) => {
      setFilterTypeId(resolved.typeId);
      setFilterGroupId(resolved.groupId);
    };

    // 1. O que está salvo no aparelho, na hora.
    let copyOutdated = false;
    if (!isShowing(viewContext)) {
      const [cachedTypes, cachedAudience, cached] = await Promise.all([
        offline.getCachedEventTypes(org.id, userId),
        offline.getCachedAssociableAudience(org.id, userId),
        offline.listCachedEventsInRange(org.id, userId, {
          ...eventOptions,
          typeId: filterTypeId || null,
          groupId: filterGroupId || null,
        }),
      ]);
      if (!isCurrent()) {
        return;
      }
      const resolved = resolveAgendaFilters(requested, {
        types: cachedAudience ? cachedTypes : null,
        groups: cachedAudience ? cachedAudience.filterGroups : null,
      });
      if (connection === 'offline' && !keepsFilters(resolved)) {
        // O filtro gravado não existe na cópia: muda o contexto e carrega de novo.
        dropMissingFilters(resolved);
        return;
      }

      copyOutdated = isAgendaCopyOutdated(cached.cachedAt);
      const canShowCopy =
        cached.withinCachedRange && keepsFilters(resolved) && !(copyOutdated && canAskServer);
      if (canShowCopy) {
        const cachedBirthdays = await readCachedBirthdays(range, filterGroupId);
        if (!isCurrent()) {
          return;
        }
        setEventTypes(cachedTypes);
        if (cachedAudience) {
          setAudience(cachedAudience);
        }
        showLocal(viewContext, {
          events: cached.events,
          birthdays: cachedBirthdays,
          tasks: loadAgendaTasksCopy(org.id, userId),
        });
      }
      setOfflineCachedAt(cached.cachedAt);
      setOfflineRangeError(!canShowCopy && connection === 'offline');
    }

    // 2. O servidor, quando ele responder.
    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();

    const [typesResult, audienceResult] = await Promise.all([
      agenda.listEventTypes(org.id),
      agenda.listAssociableAudience(org.id, userId),
    ]);
    if (!isCurrent()) {
      return;
    }
    const resolved = resolveAgendaFilters(requested, {
      types: typesResult.ok ? typesResult.value : null,
      groups: audienceResult.ok ? audienceResult.value.filterGroups : null,
    });

    const showsBirthdays = isAdmin && showBirthdays;
    const [eventsResult, birthdaysResult, tasksResult] = await Promise.all([
      agenda.listEventsInRange(org.id, userId, {
        ...eventOptions,
        typeId: resolved.typeId || null,
        groupId: resolved.groupId || null,
      }),
      showsBirthdays
        ? agenda.listMusicianBirthdaysInRange(org.id, userId, {
            ...range,
            groupId: resolved.groupId || null,
          })
        : null,
      practice.listAssignedTasks(org.id, userId),
    ]);
    if (!isCurrent()) {
      return;
    }
    if (!eventsResult.ok) {
      // Sem resposta confiável: fica o que já está na tela.
      setFailedContext(viewContext);
      return;
    }

    if (typesResult.ok) {
      setEventTypes(typesResult.value);
    }
    if (audienceResult.ok) {
      setAudience(audienceResult.value);
    }
    if (!keepsFilters(resolved)) {
      dropMissingFilters(resolved);
      return;
    }
    if (tasksResult.ok) {
      saveAgendaTasksCopy(org.id, userId, tasksResult.value);
    }

    const nextBirthdays = birthdaysResult?.ok
      ? birthdaysResult.value
      : await readCachedBirthdays(range, filterGroupId);
    if (!isCurrent()) {
      return;
    }

    const outcome = receive(
      viewContext,
      {
        events: eventsResult.value,
        birthdays: nextBirthdays,
        tasks: tasksResult.ok ? tasksResult.value : loadAgendaTasksCopy(org.id, userId),
      },
      options,
    );
    setOfflineRangeError(false);
    setFailedContext(null);

    if (outcome.result === 'applied' || outcome.result === 'pending') {
      const important = options.quiet
        ? null
        : describeImportantAgendaChanges(outcome.before.events, eventsResult.value);
      if (important) {
        setImportantNotice({ context: viewContext, message: important });
      }
    } else if (outcome.result === 'same' && outcome.withdrew) {
      setImportantNotice(null);
    }
    if (outcome.result !== 'pending') {
      setOfflineCachedAt(new Date().toISOString());
    }
    // A cópia estava diferente: refaz inteira, com os detalhes dos eventos.
    if (copyOutdated || outcome.result === 'applied' || outcome.result === 'pending') {
      void offline
        .saveEventListToAgendaCopy(org.id, userId, eventsResult.value)
        .catch(() => {})
        .then(() => offline.cacheAgendaForOffline(org.id, userId));
    }
  }, [
    agenda,
    practice,
    offline,
    org,
    userId,
    connection,
    canAskServer,
    weekRange,
    viewContext,
    showEventTypesView,
    loadEventTypes,
    isAdmin,
    scope,
    filterTypeId,
    filterKind,
    filterGroupId,
    showBirthdays,
    readCachedBirthdays,
    isShowing,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    if (!userId) {
      return;
    }
    setShowTasks(loadAgendaPracticeTasksVisibility(userId));
    setShowTasksReady(true);
  }, [userId]);

  useEffect(() => {
    if (userId && showTasksReady) {
      saveAgendaPracticeTasksVisibility(userId, showTasks);
    }
  }, [userId, showTasksReady, showTasks]);

  const taskItems = useMemo(
    () => (showTasks ? buildAgendaPracticeTaskItems(assignedTasks, weekRange) : []),
    [showTasks, assignedTasks, weekRange],
  );

  useEffect(() => {
    if (eventTypes.length > 0 && !typeId) {
      const sundayType = eventTypes.find((type) =>
        type.name.toLowerCase().includes('domingo'),
      );
      setTypeId(sundayType?.id ?? eventTypes[0].id);
    }
  }, [eventTypes, typeId]);

  useEffect(() => {
    if (!org || !filtersReady || !birthdaysReady) {
      return;
    }
    void loadData();
  }, [org, filtersReady, birthdaysReady, loadData]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadData);

  function handleNoticeAction() {
    applyPending();
    setImportantNotice(null);
  }

  function openCreateTypeModal() {
    setTypeModal({
      id: null,
      name: '',
      kind: 'service',
      hue: DEFAULT_CATEGORY_HUE,
    });
    setTypeModalError(null);
  }

  function openEditTypeModal(eventType: EventType) {
    setTypeModal({
      id: eventType.id,
      name: eventType.name,
      kind: eventType.kind,
      hue: parseCategoryHue(eventType.color, eventType.kind),
    });
    setTypeModalError(null);
  }

  async function handleSaveEventType(event: React.FormEvent) {
    event.preventDefault();
    if (!org || !typeModal) {
      return;
    }

    setTypeModalError(null);
    setIsSavingType(true);

    const input = {
      name: typeModal.name,
      kind: typeModal.kind,
      color: formatCategoryHue(typeModal.hue),
      sortOrder: typeModal.id
        ? eventTypes.find((item) => item.id === typeModal.id)?.sortOrder
        : (eventTypes[eventTypes.length - 1]?.sortOrder ?? 0) + 1,
    };

    const result = typeModal.id
      ? await agenda.updateEventType(org.id, typeModal.id, input)
      : await agenda.createEventType(org.id, input);

    setIsSavingType(false);

    if (!result.ok) {
      setTypeModalError(agendaErrorMessage(result.error));
      return;
    }

    setTypeModal(null);
    await loadEventTypes();
    if (!showEventTypesView) {
      void loadData({ quiet: true });
    }
  }

  async function handleDeleteEventType() {
    if (!org || !typeModal?.id) {
      return;
    }

    setTypeModalError(null);
    setIsSavingType(true);

    const result = await agenda.deleteEventType(org.id, typeModal.id);

    setIsSavingType(false);

    if (!result.ok) {
      setTypeModalError(agendaErrorMessage(result.error));
      return;
    }

    if (filterTypeId === typeModal.id) {
      setFilterTypeId('');
    }
    setTypeModal(null);
    await loadEventTypes();
    if (!showEventTypesView) {
      void loadData({ quiet: true });
    }
  }

  function resetCreateForm(startsAtLocal: string = defaultStartsAtLocal()) {
    setTitle('');
    setStartsAt(startsAtLocal);
    setEndsAt('');
    setNotes('');
    setGroupIds([]);
    setMusicianIds(audience?.myMusicianId ? [audience.myMusicianId] : []);
    setRepeatEnabled(false);
    setRecurrenceRule(createDefaultRecurrenceRule(startsAtLocal));
    setSeriesEndsAt(createDefaultSeriesEndsAt());
    setFormError(null);
  }

  function openCreateForDay(day: Date) {
    resetCreateForm(defaultStartsAtForDay(day));
    setCreateOpen(true);
  }

  function handleViewModeChange(mode: AgendaViewMode) {
    setViewMode(mode);
    setStoredViewPreference(mode);
    if (userId) {
      saveAgendaViewPreference(userId, mode);
    }
  }

  function hasEmptyAudience() {
    return eventHasNoAudience(
      groupIds,
      extraAudienceMusicianIds(musicianIds, audience?.myMusicianId ?? null),
    );
  }

  async function handleCreateEvent() {
    if (!org || !userId) {
      return;
    }
    setConfirmEmptyAudience(false);
    setFormError(null);
    setIsSubmitting(true);

    const eventInput = {
      typeId,
      title: title.trim() || null,
      startsAt: fromDatetimeLocalValue(startsAt),
      endsAt: endsAt ? fromDatetimeLocalValue(endsAt) : null,
      notes: notes.trim() || null,
      groupIds,
      musicianIds,
    };

    const result = repeatEnabled
      ? await agenda.scheduleRecurrence(org.id, userId, {
          ...eventInput,
          rule: recurrenceRule,
          seriesEndsAt,
        })
      : await agenda.scheduleEvent(org.id, userId, eventInput);

    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(agendaErrorMessage(result.error));
      return;
    }

    const createdEventId = repeatEnabled
      ? (result.value as { event: { id: string } }).event.id
      : (result.value as EventDetail).id;

    setCreateOpen(false);
    navigate(eventPath(org.slug, createdEventId));
  }

  function requestCreateEvent() {
    if (hasEmptyAudience()) {
      setConfirmEmptyAudience(true);
      return;
    }
    void handleCreateEvent();
  }

  return (
    <>
      <div className={`flex min-w-0 flex-col overflow-hidden w-full ${listPageHeightClass}`}>
        <div className="min-w-0 w-full max-w-full shrink-0 space-y-4 overflow-x-hidden pb-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {showEventTypesView && (
                <button
                  type="button"
                  onClick={closeEventTypesSection}
                  className="flex shrink-0 items-center justify-center rounded-lg border border-border p-1 text-muted transition-colors hover:bg-surface hover:text-text"
                  aria-label="Voltar à agenda"
                >
                  <IconChevronLeft className="h-6 w-6" />
                </button>
              )}
              <h1 className="text-2xl font-semibold text-text">{pageTitle}</h1>
            </div>
            {(isAdmin || canCreateEvents) && !showEventTypesView && !isOfflineReadOnly && (
              <div className="flex shrink-0 items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openEventTypesSection}
                    className="inline-flex items-center justify-center rounded-lg border border-border bg-surface p-2 text-muted transition-colors hover:bg-bg hover:text-text"
                    aria-label="Configurar tipos de evento"
                  >
                    <IconSettings className="h-4 w-4" />
                  </button>
                )}
                {canCreateEvents && (
                  <button
                    type="button"
                    onClick={() => {
                      resetCreateForm();
                      setCreateOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white"
                  >
                    <IconPlus className="h-4 w-4" />
                    Evento
                  </button>
                )}
              </div>
            )}
            {isAdmin && showEventTypesView && !isOfflineReadOnly && (
              <button
                type="button"
                onClick={openCreateTypeModal}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white"
              >
                <IconPlus className="h-4 w-4" />
                Tipo
              </button>
            )}
          </div>

          {!showEventTypesView && connection === 'offline' && (
            <p className="text-sm text-muted">
              Modo offline — somente leitura
              {offlineCachedAt
                ? ` · dados de ${new Intl.DateTimeFormat('pt-BR', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(offlineCachedAt))}`
                : ''}
            </p>
          )}

          {!showEventTypesView && (
            <>
              <AgendaFiltersBar
                showScopeToggle={isAdmin}
                scope={scope}
                onScopeChange={setScope}
                kind={filterKind}
                onKindChange={setFilterKind}
                typeId={filterTypeId}
                onTypeIdChange={setFilterTypeId}
                groupId={filterGroupId}
                onGroupIdChange={setFilterGroupId}
                types={eventTypes}
                groups={audience?.filterGroups ?? []}
                showBirthdaysToggle={isAdmin}
                showBirthdays={showBirthdays}
                onShowBirthdaysChange={setShowBirthdays}
                showTasksToggle={assignedTasks.length > 0}
                showTasks={showTasks}
                onShowTasksChange={setShowTasks}
                rangeControls={
                  <AgendaRangeControls
                    anchor={anchor}
                    onPrevious={() => setAnchor((current) => shiftAnchor('week', current, -1))}
                    onNext={() => setAnchor((current) => shiftAnchor('week', current, 1))}
                  />
                }
                viewMode={viewMode}
                onViewModeChange={handleViewModeChange}
              />
            </>
          )}
          <hr className="border-border" />
        </div>

        <div
          className={`min-h-0 min-w-0 flex-1 ${
            viewMode === 'columns'
              ? 'relative flex min-h-0 flex-col overflow-hidden'
              : `overflow-x-hidden overflow-y-auto overscroll-contain ${scrollContentEndPaddingClass}`
          }`}
        >
          {showEventTypesView && isOfflineReadOnly ? (
            <p className="text-sm text-muted">
              Gerir tipos de evento exige conexão com a internet.
            </p>
          ) : showEventTypesView ? (
            isLoading ? (
              <AgendaEventTypesListSkeleton />
            ) : typesFailed && eventTypes.length === 0 ? (
              <LoadFailure what="os tipos de evento" onRetry={() => void loadData()} />
            ) : (
              <AgendaEventTypesSection
                types={eventTypes}
                onCreate={openCreateTypeModal}
                onEdit={openEditTypeModal}
              />
            )
          ) : offlineRangeError ? (
            <p className="text-sm text-muted">
              Esta semana está fora do intervalo disponível offline (semana atual até 90 dias à
              frente).
            </p>
          ) : loadFailed ? (
            <LoadFailure what="a agenda" onRetry={() => void loadData()} />
          ) : viewMode === 'columns' ? (
            <AgendaWeekKanban
              orgSlug={orgSlug ?? ''}
              anchor={anchor}
              events={events}
              birthdays={birthdays}
              tasks={taskItems}
              isLoading={isLoading}
              highlightedKeys={highlightedKeys}
              canCreateEvents={canCreateEvents}
              onAddEvent={openCreateForDay}
            />
          ) : (
            <AgendaEventsSection
              orgSlug={orgSlug ?? ''}
              events={events}
              birthdays={birthdays}
              tasks={taskItems}
              isLoading={isLoading}
              highlightedKeys={highlightedKeys}
            />
          )}
        </div>
      </div>

      <UpdateNotice
        message={showEventTypesView ? null : currentNotice}
        actionLabel={hasPending ? 'Mostrar' : 'Entendi'}
        onAction={handleNoticeAction}
      />

      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Novo evento" size="lg">
        <div className="max-h-[min(80vh,40rem)] space-y-4 overflow-y-auto pr-1">
          <EventFormFields
            types={eventTypes}
            typeId={typeId}
            onTypeIdChange={setTypeId}
            title={title}
            onTitleChange={setTitle}
            startsAt={startsAt}
            onStartsAtChange={setStartsAt}
            endsAt={endsAt}
            onEndsAtChange={setEndsAt}
            notes={notes}
            onNotesChange={setNotes}
          />
          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={repeatEnabled}
              onChange={(event) => {
                const enabled = event.target.checked;
                setRepeatEnabled(enabled);
                if (enabled) {
                  setRecurrenceRule(createDefaultRecurrenceRule(startsAt));
                }
              }}
            />
            Repetir evento
          </label>
          {repeatEnabled && (
            <RecurrenceFormFields
              startsAtLocal={startsAt}
              rule={recurrenceRule}
              onRuleChange={setRecurrenceRule}
              seriesEndsAt={seriesEndsAt}
              onSeriesEndsAtChange={setSeriesEndsAt}
            />
          )}
          <EventAudienceFields
            groups={audience?.groups ?? []}
            musicians={audience?.musicians ?? []}
            selectedGroupIds={groupIds}
            selectedMusicianIds={musicianIds}
            onGroupIdsChange={setGroupIds}
            onMusicianIdsChange={setMusicianIds}
            lockedMusicianIds={audience?.myMusicianId ? [audience.myMusicianId] : []}
          />
          {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm text-text"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={requestCreateEvent}
              disabled={isSubmitting}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {isSubmitting ? 'Criando…' : 'Criar e editar'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmEmptyAudience}
        title="Evento sem associação"
        message="Nenhum grupo ou músico associado. Só owners e admins poderão ver este evento. Continuar?"
        confirmLabel="Criar mesmo assim"
        onConfirm={() => void handleCreateEvent()}
        onClose={() => setConfirmEmptyAudience(false)}
        isConfirming={isSubmitting}
      />

      <Modal
        open={typeModal !== null}
        onClose={() => setTypeModal(null)}
        title={typeModal?.id ? 'Editar tipo' : 'Novo tipo de evento'}
      >
        {typeModal && (
          <form onSubmit={(event) => void handleSaveEventType(event)} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm text-muted">Nome</span>
              <input
                type="text"
                value={typeModal.name}
                onChange={(event) =>
                  setTypeModal((current) =>
                    current ? { ...current, name: event.target.value } : current,
                  )
                }
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                required
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-muted">Categoria</span>
              <select
                value={typeModal.kind}
                onChange={(event) =>
                  setTypeModal((current) =>
                    current ? { ...current, kind: event.target.value as EventKind } : current,
                  )
                }
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
              >
                {EVENT_KIND_OPTIONS.map((kind) => (
                  <option key={kind} value={kind}>
                    {eventKindLabel(kind)}
                  </option>
                ))}
              </select>
            </label>

            <CategoryHuePicker
              hue={typeModal.hue}
              onChange={(hue) =>
                setTypeModal((current) => (current ? { ...current, hue } : current))
              }
            />

            {typeModalError && (
              <p className="text-sm text-red-600 dark:text-red-400">{typeModalError}</p>
            )}

            <div className="flex flex-wrap justify-between gap-2">
              {typeModal.id ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteEventType()}
                  disabled={isSavingType}
                  className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 dark:border-red-800 dark:text-red-400"
                >
                  Excluir
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTypeModal(null)}
                  className="rounded-lg border border-border px-4 py-2 text-sm text-text"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingType}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {isSavingType ? 'Salvando…' : 'Salvar'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
