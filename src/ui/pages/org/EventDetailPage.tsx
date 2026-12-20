import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMarkSubjectNotificationsRead } from "@/ui/features/notifications/useMarkSubjectNotificationsRead";
import { useNavigate, useParams } from "react-router-dom";
import type { AssociableAudience } from "@/application/agenda";
import { isAgendaCopyOutdated } from "@/application/offline/agenda-cache-use-cases";
import { sameContent } from "@/application/offline/view-changes";
import type {
  EventDetail,
  EventRecurrence,
  EventType,
  RecurrenceEditScope,
} from "@/domain/agenda";
import {
  canWriteEvent,
  eventDisplayTitle,
  eventHasNoAudience,
  extraAudienceMusicianIds,
  isEventCancelled,
} from "@/domain/agenda";
import { Result } from "@/domain/shared";
import { useAgenda, useOffline } from "@/ui/app/AppServicesContext";
import { useAuth } from "@/ui/app/auth/AuthProvider";
import { useOrg } from "@/ui/app/OrgProvider";
import { useLoadingBar } from "@kairos/ui/useLoadingBar";
import { BackButton } from "@kairos/ui/BackButton";
import { ConfirmModal } from "@kairos/ui/ConfirmModal";
import { Tabs } from "@kairos/ui/Tabs";
import {
  fromDatetimeLocalValue,
  formatEventTime,
} from "@/ui/features/agenda/agenda-date";
import {
  agendaErrorMessage,
  EVENT_CANCELLED_LABEL,
} from "@/ui/features/agenda/agenda-labels";
import { agendaPath, eventPath } from "@/ui/features/agenda/agenda-routes";
import { eventTypeBadgeStyle } from "@/ui/features/agenda/event-type-color";
import { EventAudienceChips } from "@/ui/features/agenda/EventAudienceChips";
import { EventAudienceFields } from "@/ui/features/agenda/EventAudienceFields";
import { EventFormFields } from "@/ui/features/agenda/EventFormFields";
import {
  CancelRecurrenceConfirmModal,
  RecurrenceScopeModal,
} from "@/ui/features/agenda/RecurrenceScopeModal";
import { EditRecurrenceSeriesModal } from "@/ui/features/agenda/EditRecurrenceSeriesModal";
import { EventProgramSection } from "@/ui/features/agenda/EventProgramSection";
import { EventAbsencesSection } from "@/ui/features/agenda/EventAbsencesSection";
import { EventPracticeTasksSection } from "@/ui/features/practice/PracticeStudentTasks";
import {
  listPageHeightClass,
  pageContentClass,
  scrollContentEndPaddingClass,
} from "@kairos/ui/ListPageLayout";
import { describeImportantAgendaChanges } from "@/ui/features/agenda/agenda-updates";
import {
  describeEventDetail,
  EVENT_HEADER_KEY,
  EVENT_NOTES_KEY,
  programEntryKeys,
  reuseUnchangedParts,
} from "@/ui/features/agenda/event-detail-view";
import {
  isEventFormDirty,
  mergeEventForm,
  newEventFormDraft,
  toEventForm,
  type EventForm,
  type EventFormDraft,
} from "@/ui/features/agenda/event-form";
import { UpdateNotice } from "@/ui/features/pwa/UpdateNotice";
import { useLocalFirst } from "@/ui/features/pwa/useLocalFirst";
import { useConnectionStatus } from "@/ui/features/pwa/useOnlineStatus";
import { useRefreshOnReturn } from "@/ui/features/pwa/useRefreshOnReturn";

function mergeOptions<T extends { id: string }>(primary: T[], extra: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of extra) {
    byId.set(item.id, item);
  }
  for (const item of primary) {
    const current = byId.get(item.id);
    byId.set(item.id, current ? { ...current, ...item } : item);
  }
  return [...byId.values()];
}

export function EventDetailPage() {
  const { orgSlug, eventId } = useParams();
  useMarkSubjectNotificationsRead(eventId);
  const navigate = useNavigate();
  const agenda = useAgenda();
  const offline = useOffline();
  const connection = useConnectionStatus();
  const { userId, isOfflineSession } = useAuth();
  // Sem a sessão confirmada, o servidor responderia como a um visitante.
  const canAskServer = connection === "online" && !isOfflineSession;
  const { organizations } = useOrg();
  const org = organizations.find((item) => item.slug === orgSlug);

  const isAdmin = org?.accessRole === "admin" || org?.accessRole === "owner";

  const contextOf = useCallback(
    (id: string | undefined) => JSON.stringify([org?.id, userId, id]),
    [org?.id, userId],
  );
  const viewContext = contextOf(eventId);
  const {
    shown,
    hasPending,
    highlightedKeys,
    isShowing,
    getLatest,
    showLocal,
    receive,
    applyPending,
  } = useLocalFirst(describeEventDetail);
  const event = shown?.context === viewContext ? shown.value : null;
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);
  const programEditingRef = useRef(false);
  const handleProgramEditing = useCallback((editing: boolean) => {
    programEditingRef.current = editing;
  }, []);
  const [importantNotice, setImportantNotice] = useState<{
    context: string;
    message: string;
  } | null>(null);
  /** Contexto do evento que o servidor diz não existir mais. */
  const [removedContext, setRemovedContext] = useState<string | null>(null);
  const isRemoved = removedContext === viewContext;
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [audience, setAudience] = useState<AssociableAudience | null>(null);
  const [loadError, setLoadError] = useState<{
    context: string;
    message: string;
  } | null>(null);
  const error = loadError?.context === viewContext ? loadError.message : null;
  const isLoading = !event && !error;
  useLoadingBar("event-detail", isLoading);

  const [editor, setEditor] = useState<{
    event: EventDetail;
    draft: EventFormDraft;
  } | null>(null);
  if (event && editor?.event !== event) {
    // Dados novos entram só nos campos que a pessoa não alterou.
    setEditor({
      event,
      draft:
        editor?.event.id === event.id
          ? mergeEventForm(editor.draft, event).draft
          : newEventFormDraft(event),
    });
  }
  const form = editor?.draft.form ?? null;
  const formDirty = editor !== null && isEventFormDirty(editor.draft);
  const [isCheckingSave, setIsCheckingSave] = useState(false);
  /** O evento no servidor, lido logo antes de salvar. */
  const checkedEventRef = useRef<EventDetail | null>(null);
  /** Campos que outra pessoa também mudou, à espera de confirmação. */
  const [saveConflict, setSaveConflict] = useState<{
    latest: EventDetail;
    fields: string[];
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmEmptyAudience, setConfirmEmptyAudience] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [recurrenceScopeMode, setRecurrenceScopeMode] = useState<
    "save" | "delete" | "cancel" | null
  >(null);
  const [confirmCancelEvent, setConfirmCancelEvent] = useState(false);
  const [isCancellingEvent, setIsCancellingEvent] = useState(false);
  const [cancelEventError, setCancelEventError] = useState<string | null>(null);
  const [isRestoringEvent, setIsRestoringEvent] = useState(false);
  const [restoreEventError, setRestoreEventError] = useState<string | null>(
    null,
  );
  const [confirmCancelRecurrence, setConfirmCancelRecurrence] = useState(false);
  const [isCancellingRecurrence, setIsCancellingRecurrence] = useState(false);
  const [cancelRecurrenceError, setCancelRecurrenceError] = useState<
    string | null
  >(null);
  const [editSeriesOpen, setEditSeriesOpen] = useState(false);
  const [editSeriesRecurrence, setEditSeriesRecurrence] =
    useState<EventRecurrence | null>(null);
  const [editSeriesLoading, setEditSeriesLoading] = useState(false);
  const [editSeriesLoadError, setEditSeriesLoadError] = useState<string | null>(
    null,
  );
  const [editSeriesSaving, setEditSeriesSaving] = useState(false);
  const [editSeriesError, setEditSeriesError] = useState<string | null>(null);

  /** `quiet`: recarga depois de uma mudança do próprio usuário, sem aviso. */
  const loadEvent = useCallback(
    async (options: { quiet?: boolean } = {}) => {
      if (!org || !eventId || !userId) {
        return;
      }
      const generation = ++loadGenerationRef.current;
      const isCurrent = () => generation === loadGenerationRef.current;

      // 1. O que está salvo no aparelho, na hora.
      if (!isShowing(viewContext)) {
        const [detail, types, cachedAudience, meta] = await Promise.all([
          offline.getCachedEventDetail(org.id, userId, eventId),
          offline.getCachedEventTypes(org.id, userId),
          offline.getCachedAssociableAudience(org.id, userId),
          offline.getCachedAgendaMeta(org.id, userId),
        ]);
        if (!isCurrent()) {
          return;
        }
        const outdated = isAgendaCopyOutdated(meta?.cachedAt ?? null);
        if (detail && !(outdated && canAskServer)) {
          setEventTypes(types);
          if (cachedAudience) {
            setAudience(cachedAudience);
          }
          setLoadError(null);
          showLocal(viewContext, detail);
        } else {
          setLoadError(
            connection === "offline"
              ? {
                  context: viewContext,
                  message: "Evento não disponível offline.",
                }
              : null,
          );
        }
      }

      // 2. O servidor, quando ele responder.
      if (!canAskServer) {
        return;
      }
      lastServerLoadRef.current = Date.now();
      const [eventResult, typesResult, audienceResult] = await Promise.all([
        agenda.getEvent(org.id, eventId),
        agenda.listEventTypes(org.id),
        agenda.listAssociableAudience(org.id, userId),
      ]);
      if (!isCurrent()) {
        return;
      }
      if (typesResult.ok) {
        setEventTypes(typesResult.value);
      }
      if (audienceResult.ok) {
        setAudience(audienceResult.value);
      }

      if (!eventResult.ok) {
        const removed = eventResult.error === "not_found";
        if (removed) {
          void offline
            .saveEventToAgendaCopy(org.id, userId, eventId, null)
            .catch(() => {});
        }
        if (!isShowing(viewContext)) {
          setLoadError({
            context: viewContext,
            message: agendaErrorMessage(eventResult.error),
          });
        } else if (removed) {
          setRemovedContext(viewContext);
        }
        return;
      }

      const current = isShowing(viewContext) ? getLatest() : null;
      const next = current
        ? reuseUnchangedParts(current, eventResult.value)
        : eventResult.value;
      setLoadError(null);
      setRemovedContext(null);
      void offline
        .saveEventToAgendaCopy(org.id, userId, eventId, eventResult.value)
        .catch(() => {});

      const outcome = receive(viewContext, next, {
        quiet: options.quiet,
        hold:
          programEditingRef.current &&
          current !== null &&
          current.program !== next.program,
      });
      if (outcome.result === "applied" || outcome.result === "pending") {
        const important = options.quiet
          ? null
          : describeImportantAgendaChanges(
              [{ ...outcome.before, typeName: outcome.before.type.name }],
              [{ ...next, typeName: next.type.name }],
            );
        if (important) {
          setImportantNotice({ context: viewContext, message: important });
        }
      } else if (outcome.result === "same" && outcome.withdrew) {
        setImportantNotice(null);
      }
    },
    [
      agenda,
      offline,
      org,
      eventId,
      userId,
      connection,
      canAskServer,
      viewContext,
      isShowing,
      getLatest,
      showLocal,
      receive,
    ],
  );

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, loadEvent);

  /** Resultado de uma ação feita aqui: entra na hora, e respostas pedidas antes dela não valem mais. */
  function showOwnChange(saved: EventDetail) {
    loadGenerationRef.current += 1;
    setImportantNotice(null);
    receive(contextOf(saved.id), saved, { quiet: true });
    if (org && userId) {
      void offline
        .saveEventToAgendaCopy(org.id, userId, saved.id, saved)
        .catch(() => {});
    }
  }

  const saveProgram: typeof agenda.setEventProgram = async (...args) => {
    // Salvar troca a programação inteira: não pode apagar a que outra pessoa acabou de fazer.
    if (event && !sameContent(getLatest()?.program, event.program)) {
      return Result.fail("program_changed");
    }
    return agenda.setEventProgram(...args);
  };

  const highlightedProgramIds = useMemo(() => {
    const program = event?.program ?? [];
    const keys = programEntryKeys(program);
    return new Set(
      program
        .filter((_, index) => highlightedKeys.has(keys[index]))
        .map((item) => item.id),
    );
  }, [event?.program, highlightedKeys]);

  function changeForm(changes: Partial<EventForm>) {
    setEditor(
      (current) =>
        current && {
          ...current,
          draft: {
            ...current.draft,
            form: { ...current.draft.form, ...changes },
          },
        },
    );
  }

  // Com algo digitado, o formulário continua na tela mesmo se a conexão cair.
  const canWrite = Boolean(
    (connection !== "offline" || formDirty) &&
    event &&
    userId &&
    canWriteEvent({
      isPrivileged: isAdmin,
      isGroupWriter: Boolean(audience?.isGroupWriter),
      userId,
      createdBy: event.createdBy,
      eventGroupIds: event.groups.map((group) => group.id),
      writableGroupIds: audience?.writableGroupIds ?? [],
    }),
  );

  function hasEmptyAudience(values: EventForm) {
    return eventHasNoAudience(
      values.groupIds,
      extraAudienceMusicianIds(
        values.musicianIds,
        audience?.myMusicianId ?? null,
      ),
    );
  }

  async function handleSave(
    scope?: RecurrenceEditScope,
    values: EventForm | null = form,
  ) {
    if (!org || !eventId || !userId || !values) {
      return;
    }
    setConfirmEmptyAudience(false);
    setSaveError(null);
    setIsSaving(true);

    const input = {
      typeId: values.typeId,
      title: values.title.trim() || null,
      startsAt: fromDatetimeLocalValue(values.startsAt),
      endsAt: values.endsAt ? fromDatetimeLocalValue(values.endsAt) : null,
      location: (checkedEventRef.current ?? event)?.location ?? null,
      notes: values.notes.trim() || null,
      groupIds: values.groupIds,
      musicianIds: values.musicianIds,
    };

    const result =
      event?.recurrenceId && scope
        ? await agenda.updateRecurrenceOccurrence(
            org.id,
            userId,
            eventId,
            scope,
            input,
          )
        : await agenda.updateEvent(org.id, userId, eventId, input);

    setIsSaving(false);
    setRecurrenceScopeMode(null);

    if (!result.ok) {
      setSaveError(agendaErrorMessage(result.error));
      return;
    }

    const saved: EventDetail = result.value;
    setEditor({ event: saved, draft: newEventFormDraft(saved) });
    showOwnChange(saved);

    if (saved.id !== eventId) {
      navigate(eventPath(orgSlug ?? "", saved.id), { replace: true });
    }
  }

  /** Confere o evento no servidor antes de salvar por cima do que outra pessoa mudou. */
  async function requestSave() {
    if (!org || !eventId || !editor || isCheckingSave) {
      return;
    }
    setSaveError(null);
    setIsCheckingSave(true);
    const result = await agenda.getEvent(org.id, eventId);
    setIsCheckingSave(false);
    if (!result.ok) {
      if (result.error === "not_found") {
        setRemovedContext(viewContext);
      }
      setSaveError(agendaErrorMessage(result.error));
      return;
    }

    checkedEventRef.current = result.value;
    const { draft, conflicts } = mergeEventForm(editor.draft, result.value);
    setEditor({ ...editor, draft });
    if (conflicts.length > 0) {
      setSaveConflict({ latest: result.value, fields: conflicts });
      return;
    }
    continueSave(draft.form);
  }

  function continueSave(values: EventForm) {
    if (hasEmptyAudience(values)) {
      setConfirmEmptyAudience(true);
      return;
    }
    if (event?.recurrenceId) {
      setRecurrenceScopeMode("save");
      return;
    }
    void handleSave(undefined, values);
  }

  function confirmSaveConflict() {
    if (!editor || !saveConflict) {
      return;
    }
    // A pessoa viu o que mudou: o evento atual passa a ser o ponto de partida.
    setEditor({
      ...editor,
      draft: { ...editor.draft, base: toEventForm(saveConflict.latest) },
    });
    setSaveConflict(null);
    continueSave(editor.draft.form);
  }

  function handleNoticeAction() {
    if (isRemoved) {
      navigate(agendaPath(orgSlug ?? ""));
      return;
    }
    applyPending();
    setImportantNotice(null);
  }

  async function handleDelete(scope?: RecurrenceEditScope) {
    if (!org || !eventId || !userId) {
      return;
    }

    setDeleteError(null);
    setIsDeleting(true);

    const result =
      event?.recurrenceId && scope
        ? await agenda.deleteRecurrenceOccurrence(
            org.id,
            userId,
            eventId,
            scope,
          )
        : await agenda.deleteEvent(org.id, userId, eventId);

    setIsDeleting(false);
    setRecurrenceScopeMode(null);
    setConfirmDelete(false);

    if (!result.ok) {
      setDeleteError(agendaErrorMessage(result.error));
      return;
    }

    navigate(agendaPath(orgSlug ?? ""));
  }

  function requestDelete() {
    if (event?.recurrenceId) {
      setRecurrenceScopeMode("delete");
      return;
    }
    setConfirmDelete(true);
  }

  async function handleCancelEvent(scope?: RecurrenceEditScope) {
    if (!org || !eventId || !userId) {
      return;
    }

    setCancelEventError(null);
    setIsCancellingEvent(true);

    const result =
      event?.recurrenceId && scope
        ? await agenda.cancelRecurrenceOccurrence(
            org.id,
            userId,
            eventId,
            scope,
          )
        : await agenda.cancelEvent(org.id, userId, eventId);

    setIsCancellingEvent(false);
    setRecurrenceScopeMode(null);
    setConfirmCancelEvent(false);

    if (!result.ok) {
      setCancelEventError(agendaErrorMessage(result.error));
      return;
    }

    if ("value" in result && result.value) {
      showOwnChange(result.value);
    } else {
      await loadEvent({ quiet: true });
    }
  }

  function requestCancelEvent() {
    if (event?.recurrenceId) {
      setRecurrenceScopeMode("cancel");
      return;
    }
    setConfirmCancelEvent(true);
  }

  async function handleRestoreEvent() {
    if (!org || !eventId || !userId) {
      return;
    }

    setRestoreEventError(null);
    setIsRestoringEvent(true);

    const result = await agenda.restoreEvent(org.id, userId, eventId);

    setIsRestoringEvent(false);

    if (!result.ok) {
      setRestoreEventError(agendaErrorMessage(result.error));
      return;
    }

    showOwnChange(result.value);
  }

  async function handleCancelRecurrence() {
    if (!org || !userId || !event?.recurrenceId) {
      return;
    }

    setCancelRecurrenceError(null);
    setIsCancellingRecurrence(true);

    const result = await agenda.cancelRecurrence(
      org.id,
      userId,
      event.recurrenceId,
    );

    setIsCancellingRecurrence(false);
    setConfirmCancelRecurrence(false);

    if (!result.ok) {
      setCancelRecurrenceError(agendaErrorMessage(result.error));
      return;
    }

    navigate(agendaPath(orgSlug ?? ""));
  }

  async function openEditSeries() {
    if (!org || !userId || !event?.recurrenceId) {
      return;
    }

    setEditSeriesOpen(true);
    setEditSeriesLoading(true);
    setEditSeriesLoadError(null);
    setEditSeriesRecurrence(null);
    setEditSeriesError(null);

    const result = await agenda.getRecurrence(
      org.id,
      userId,
      event.recurrenceId,
    );

    setEditSeriesLoading(false);

    if (!result.ok) {
      setEditSeriesLoadError(agendaErrorMessage(result.error));
      return;
    }

    setEditSeriesRecurrence(result.value);
  }

  function closeEditSeries() {
    setEditSeriesOpen(false);
    setEditSeriesRecurrence(null);
    setEditSeriesLoadError(null);
    setEditSeriesError(null);
  }

  async function handleSaveRecurrenceSeries(input: {
    rule: import("@/domain/agenda").RecurrenceRule;
    seriesEndsAt: string;
  }): Promise<string | null> {
    if (!org || !userId || !event?.recurrenceId) {
      return "Evento não encontrado.";
    }

    setEditSeriesSaving(true);
    setEditSeriesError(null);

    const result = await agenda.updateRecurrenceSeries(
      org.id,
      userId,
      event.recurrenceId,
      input,
    );

    setEditSeriesSaving(false);

    if (!result.ok) {
      const message = agendaErrorMessage(result.error);
      setEditSeriesError(message);
      return message;
    }

    return null;
  }

  if (isLoading) {
    return (
      <div
        className={`${pageContentClass} px-4 py-6 ${listPageHeightClass}`}
      >
        <p className="text-sm text-muted">Carregando…</p>
      </div>
    );
  }

  if (!event || !editor || !form) {
    return (
      <div
        className={`${pageContentClass} px-4 py-6 ${listPageHeightClass}`}
      >
        <div className="space-y-4">
          <BackButton fallbackTo={agendaPath(orgSlug ?? "")} />
          <p className="text-sm text-muted">
            {error ?? "Evento não encontrado."}
          </p>
        </div>
      </div>
    );
  }

  const displayTitle = eventDisplayTitle(event, event.type);
  const badgeStyle = eventTypeBadgeStyle(event.type);
  const eventCancelled = isEventCancelled(event);
  const saveScheduleChanged =
    form.startsAt !== editor.draft.base.startsAt ||
    form.endsAt !== editor.draft.base.endsAt;
  const noticeMessage = isRemoved
    ? "Este evento foi removido"
    : importantNotice?.context === viewContext
      ? importantNotice.message
      : hasPending
        ? "Evento atualizado"
        : null;
  const highlightClass = (key: string) =>
    highlightedKeys.has(key) ? "update-highlight" : "";
  const needsConnection = (
    <p className="text-sm text-muted">
      {connection === "offline"
        ? "Esta parte exige conexão com a internet."
        : "Conectando…"}
    </p>
  );

  const detailsForm = (
    <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
      <EventFormFields
        types={eventTypes}
        typeId={form.typeId}
        onTypeIdChange={(typeId) => changeForm({ typeId })}
        title={form.title}
        onTitleChange={(title) => changeForm({ title })}
        startsAt={form.startsAt}
        onStartsAtChange={(startsAt) => changeForm({ startsAt })}
        endsAt={form.endsAt}
        onEndsAtChange={(endsAt) => changeForm({ endsAt })}
        notes={form.notes}
        onNotesChange={(notes) => changeForm({ notes })}
      />
      <EventAudienceFields
        groups={mergeOptions(
          audience?.groups ?? [],
          event.groups.map((group) => ({
            id: group.id,
            name: group.name,
            kind: group.kind,
          })),
        )}
        musicians={mergeOptions(
          audience?.musicians ?? [],
          event.musicians.map((musician) => ({
            id: musician.id,
            name: musician.fullName,
            partNames: [],
          })),
        )}
        selectedGroupIds={form.groupIds}
        selectedMusicianIds={form.musicianIds}
        onGroupIdsChange={(groupIds) => changeForm({ groupIds })}
        onMusicianIdsChange={(musicianIds) => changeForm({ musicianIds })}
        lockedGroupIds={
          audience && !audience.isPrivileged
            ? event.groups
                .filter(
                  (group) => !audience.writableGroupIds.includes(group.id),
                )
                .map((group) => group.id)
            : []
        }
        lockedMusicianIds={[
          ...(audience?.myMusicianId ? [audience.myMusicianId] : []),
          ...(audience && !audience.isPrivileged
            ? event.musicians
                .filter((musician) => {
                  if (musician.id === audience.myMusicianId) {
                    return false;
                  }
                  return !audience.musicians.some(
                    (item) => item.id === musician.id,
                  );
                })
                .map((musician) => musician.id)
            : []),
        ]}
      />
      {saveError && (
        <p className="text-sm text-red-600 dark:text-red-400">{saveError}</p>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void requestSave()}
          disabled={
            isSaving || isCheckingSave || !canAskServer || isRemoved
          }
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {isSaving || isCheckingSave ? "Salvando…" : "Salvar detalhes"}
        </button>
      </div>
    </section>
  );

  return (
    <div
      className={`flex min-h-0 flex-col overflow-y-auto ${scrollContentEndPaddingClass} ${pageContentClass} ${listPageHeightClass}`}
    >
      <UpdateNotice
        message={noticeMessage}
        actionLabel={
          isRemoved ? "Voltar à agenda" : hasPending ? "Mostrar" : "Entendi"
        }
        onAction={handleNoticeAction}
      />
      <section className="mb-6 space-y-2">
        <div className="flex items-start gap-2">
          <BackButton fallbackTo={agendaPath(orgSlug ?? "")} />
          <div
            className={`-ml-1 min-w-0 flex-1 pb-2 pl-2 ${highlightClass(EVENT_HEADER_KEY)}`}
          >
            <h1 className="min-w-0 truncate text-xl font-semibold text-text sm:text-2xl">
              {displayTitle}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={badgeStyle}
              >
                {event.type.name}
              </span>
              {eventCancelled && (
                <span className="rounded-full bg-bg px-2.5 py-0.5 text-xs font-medium text-muted">
                  {EVENT_CANCELLED_LABEL}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">
              {formatEventTime(event.startsAt, event.endsAt)}
              {event.recurrenceId && (
                <span
                  className="rounded-full bg-bg px-2 py-0.5 font-medium text-muted"
                  title={
                    event.isException
                      ? "Evento recorrente · exceção"
                      : "Evento recorrente"
                  }
                >
                  ↻ Recorrente
                </span>
              )}
            </p>
            {connection === "offline" && (
              <p className="mt-1 text-sm text-muted">
                Modo offline — somente leitura
              </p>
            )}
            <EventAudienceChips
              groups={event.groups}
              musicians={event.musicians}
              className="mt-1 text-sm"
            />
          </div>
        </div>
      </section>

      {canWrite ? (
        <Tabs
          // No dia do encontro, quem abre o evento está dando aula: tarefas primeiro.
          defaultTab={
            new Date(event.startsAt).toDateString() ===
            new Date().toDateString()
              ? "tarefas"
              : undefined
          }
          tabs={[
            {
              id: "detalhes",
              label: "Detalhes",
              content: (
                <>
                  {detailsForm}
                  <section className="mt-8 border-t border-border pt-6">
                    {deleteError && (
                      <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                        {deleteError}
                      </p>
                    )}
                    {cancelEventError && (
                      <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                        {cancelEventError}
                      </p>
                    )}
                    {restoreEventError && (
                      <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                        {restoreEventError}
                      </p>
                    )}
                    {cancelRecurrenceError && (
                      <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                        {cancelRecurrenceError}
                      </p>
                    )}
                    {editSeriesError && (
                      <p className="mb-3 text-sm text-red-600 dark:text-red-400">
                        {editSeriesError}
                      </p>
                    )}
                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                      {event.recurrenceId && (
                        <button
                          type="button"
                          onClick={() => void openEditSeries()}
                          disabled={
                            !canAskServer ||
                            isRemoved ||
                            editSeriesSaving ||
                            isCancellingRecurrence ||
                            isCancellingEvent ||
                            isRestoringEvent ||
                            isDeleting ||
                            isSaving
                          }
                          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 w-full sm:w-auto"
                        >
                          Editar série
                        </button>
                      )}
                      {eventCancelled ? (
                        <button
                          type="button"
                          onClick={() => void handleRestoreEvent()}
                          disabled={
                            !canAskServer ||
                            isRemoved ||
                            isRestoringEvent ||
                            isCancellingEvent ||
                            isDeleting ||
                            isSaving ||
                            isCancellingRecurrence
                          }
                          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 w-full sm:w-auto"
                        >
                          {isRestoringEvent
                            ? "Restaurando…"
                            : "Restaurar evento"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={requestCancelEvent}
                          disabled={
                            !canAskServer ||
                            isRemoved ||
                            isCancellingEvent ||
                            isRestoringEvent ||
                            isDeleting ||
                            isSaving ||
                            isCancellingRecurrence
                          }
                          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50 w-full sm:w-auto"
                        >
                          Cancelar evento
                        </button>
                      )}
                      {event.recurrenceId && (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelRecurrence(true)}
                          disabled={
                            !canAskServer ||
                            isRemoved ||
                            isCancellingRecurrence ||
                            isCancellingEvent ||
                            isRestoringEvent ||
                            isDeleting ||
                            isSaving
                          }
                          className="rounded-lg border border-red-600/40 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600/10 disabled:opacity-50 dark:text-red-400 w-full sm:w-auto"
                        >
                          Cancelar série (próximos)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={requestDelete}
                        disabled={
                          !canAskServer ||
                          isRemoved ||
                          isDeleting ||
                          isSaving ||
                          isCancellingRecurrence ||
                          isCancellingEvent ||
                          isRestoringEvent
                        }
                        className="rounded-lg border border-red-600/40 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-600/10 disabled:opacity-50 dark:text-red-400 w-full sm:w-auto"
                      >
                        Excluir evento
                      </button>
                    </div>
                  </section>
                </>
              ),
            },
            {
              id: "programacao",
              label: "Programação",
              content:
                org && eventId ? (
                  <EventProgramSection
                    orgSlug={orgSlug ?? ""}
                    organizationId={org.id}
                    eventId={eventId}
                    program={event.program}
                    canEditProgram={canAskServer && !isRemoved}
                    eventGroups={event.groups}
                    eventMusicians={event.musicians}
                    isClass={event.type.kind === 'class'}
                    hideHeading
                    recurrenceId={event.recurrenceId}
                    occurrenceIndex={event.occurrenceIndex}
                    onProgramSaved={(program) =>
                      showOwnChange({ ...(getLatest() ?? event), program })
                    }
                    onEditingChange={handleProgramEditing}
                    highlightedItemIds={highlightedProgramIds}
                    setEventProgram={saveProgram}
                    getPreviousEventProgram={agenda.getPreviousEventProgram}
                    getMusicianPreviousEventProgram={agenda.getMusicianPreviousEventProgram}
                  />
                ) : null,
            },
            {
              id: "ausencias",
              label: "Ausências",
              content:
                !canAskServer ? (
                  needsConnection
                ) : org && eventId ? (
                  <EventAbsencesSection
                    organizationId={org.id}
                    eventId={eventId}
                    groups={event.groups}
                    musicians={event.musicians}
                  />
                ) : null,
            },
            {
              id: "tarefas",
              label: "Tarefas",
              content:
                !canAskServer ? (
                  needsConnection
                ) : org && eventId && userId && orgSlug ? (
                  <EventPracticeTasksSection
                    orgSlug={orgSlug}
                    organizationId={org.id}
                    userId={userId}
                    eventId={eventId}
                    startsAt={event.startsAt}
                    groupIds={event.groups.map((group) => group.id)}
                    musicians={event.musicians.map((musician) => ({
                      id: musician.id,
                      name: musician.fullName,
                    }))}
                  />
                ) : null,
            },
          ]}
        />
      ) : (
        <div className="space-y-6">
          {event.notes && (
            <section
              className={`rounded-xl border border-border bg-surface p-4 ${highlightClass(EVENT_NOTES_KEY)}`}
            >
              <h2 className="text-base font-semibold text-text">Observações</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted">
                {event.notes}
              </p>
            </section>
          )}
          {org &&
            eventId &&
            (event.program.length > 0 || event.recurrenceId) && (
              <EventProgramSection
                orgSlug={orgSlug ?? ""}
                organizationId={org.id}
                eventId={eventId}
                program={event.program}
                canEditProgram={false}
                eventGroups={event.groups}
                eventMusicians={event.musicians}
                isClass={event.type.kind === 'class'}
                recurrenceId={event.recurrenceId}
                occurrenceIndex={event.occurrenceIndex}
                onProgramSaved={(program) =>
                  showOwnChange({ ...(getLatest() ?? event), program })
                }
                highlightedItemIds={highlightedProgramIds}
                setEventProgram={saveProgram}
                getPreviousEventProgram={agenda.getPreviousEventProgram}
                    getMusicianPreviousEventProgram={agenda.getMusicianPreviousEventProgram}
              />
            )}
        </div>
      )}

      <ConfirmModal
        open={saveConflict !== null}
        title="Outra pessoa mudou este evento"
        message={
          <>
            Você e outra pessoa alteraram:{" "}
            <strong className="text-text">
              {saveConflict?.fields.join(", ")}
            </strong>
            . Se salvar, vale o que você digitou. O que só ela mudou será
            mantido.
          </>
        }
        confirmLabel="Salvar o meu"
        cancelLabel="Voltar"
        onConfirm={confirmSaveConflict}
        onClose={() => setSaveConflict(null)}
      />

      <ConfirmModal
        open={confirmEmptyAudience}
        title="Evento sem associação"
        message="Nenhum grupo ou músico associado. Só owners e admins poderão ver este evento. Continuar?"
        confirmLabel="Salvar mesmo assim"
        onConfirm={() => {
          if (event?.recurrenceId) {
            setConfirmEmptyAudience(false);
            setRecurrenceScopeMode("save");
            return;
          }
          void handleSave();
        }}
        onClose={() => setConfirmEmptyAudience(false)}
        isConfirming={isSaving}
      />

      <RecurrenceScopeModal
        open={recurrenceScopeMode === "save"}
        mode="save"
        scheduleChanged={saveScheduleChanged}
        onClose={() => setRecurrenceScopeMode(null)}
        onConfirm={(scope) => void handleSave(scope)}
        isConfirming={isSaving}
      />

      <RecurrenceScopeModal
        open={recurrenceScopeMode === "delete"}
        mode="delete"
        onClose={() => setRecurrenceScopeMode(null)}
        onConfirm={(scope) => void handleDelete(scope)}
        isConfirming={isDeleting}
      />

      <RecurrenceScopeModal
        open={recurrenceScopeMode === "cancel"}
        mode="cancel"
        onClose={() => setRecurrenceScopeMode(null)}
        onConfirm={(scope) => void handleCancelEvent(scope)}
        isConfirming={isCancellingEvent}
      />

      <ConfirmModal
        open={confirmCancelEvent}
        title="Cancelar evento?"
        message={
          <>
            O evento <strong className="text-text">{displayTitle}</strong> será
            marcado como cancelado e continuará visível na agenda, preservando
            programação e demais informações.
          </>
        }
        confirmLabel="Cancelar evento"
        onConfirm={() => void handleCancelEvent()}
        onClose={() => {
          setConfirmCancelEvent(false);
          setCancelEventError(null);
        }}
        isConfirming={isCancellingEvent}
      />

      <CancelRecurrenceConfirmModal
        open={confirmCancelRecurrence}
        onClose={() => setConfirmCancelRecurrence(false)}
        onConfirm={() => void handleCancelRecurrence()}
        isConfirming={isCancellingRecurrence}
      />

      <EditRecurrenceSeriesModal
        open={editSeriesOpen}
        onClose={closeEditSeries}
        onSaved={() => {
          closeEditSeries();
          void loadEvent({ quiet: true });
        }}
        recurrence={editSeriesRecurrence}
        isLoading={editSeriesLoading}
        loadError={editSeriesLoadError}
        onSave={handleSaveRecurrenceSeries}
        isSaving={editSeriesSaving}
      />

      <ConfirmModal
        open={confirmDelete}
        title="Excluir evento?"
        message={
          <>
            O evento <strong className="text-text">{displayTitle}</strong> será
            removido permanentemente, incluindo a programação associada.
          </>
        }
        confirmLabel="Excluir evento"
        onConfirm={() => void handleDelete()}
        onClose={() => {
          setConfirmDelete(false);
          setDeleteError(null);
        }}
        isConfirming={isDeleting}
      />
    </div>
  );
}
