import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { AnnotationGeometry, ScoreAnnotation } from "../format";
import { isDraftAnnotationId } from "../geometry";

/** Alteração de uma anotação já existente. */
export type ScoreAnnotationUpdate = {
  geometry?: AnnotationGeometry;
  color?: string;
};

/** Onde as anotações são gravadas (servidor, IndexedDB, Drive…). */
export type AnnotationStore<T extends ScoreAnnotation, C> = {
  /** Cria em lote; devolve as gravadas na mesma ordem (ou null se falhou). */
  createMany: (inputs: C[]) => Promise<T[] | null>;
  update: (id: string, input: ScoreAnnotationUpdate) => Promise<T | null>;
  delete: (id: string) => Promise<void>;
};

export type AnnotationSaveStatus =
  | "idle"
  | "pending"
  | "saving"
  | "saved"
  | "error";

export type AnnotationSaveProgress = {
  completed: number;
  total: number;
};

export type AnnotationUndoEntry<T> =
  | { kind: "create"; annotationId: string }
  | { kind: "delete"; annotation: T; wasDraft: boolean }
  | { kind: "update"; before: T; after: T };

export type UseAnnotationSessionOptions<T extends ScoreAnnotation, C> = {
  /** Anotações já gravadas. */
  annotations: T[];
  /** Sem permissão de gravar (ex.: sem usuário), rascunhos não são criados. */
  canPersist: boolean;
  store: AnnotationStore<T, C>;
  /** Monta a anotação local de um rascunho (id com prefixo "draft-"). */
  createDraft: (input: C) => T;
  /** Converte o rascunho no que o `store.createMany` recebe. */
  toCreateInput: (draft: T) => C;
  /** Espera depois da última alteração antes de salvar sozinho. */
  autoSaveDelayMs?: number;
  /** Quanto tempo o estado "salvo" fica visível. */
  savedIndicatorMs?: number;
};

export const DEFAULT_AUTO_SAVE_DELAY_MS = 5000;
const DEFAULT_SAVED_INDICATOR_MS = 2000;

function hasPendingChanges(
  drafts: readonly unknown[],
  deletionIds: readonly unknown[],
  updates: object,
): boolean {
  return (
    drafts.length > 0 ||
    deletionIds.length > 0 ||
    Object.keys(updates).length > 0
  );
}

/**
 * Edição de anotações com gravação em segundo plano: rascunhos, exclusões e
 * alterações ficam pendentes e são salvos depois de uma pausa, ao trocar de
 * página, ao sair da página do navegador ou ao terminar a sessão. Mantém a
 * pilha de desfazer da sessão, inclusive para o que já foi salvo.
 */
export function useAnnotationSession<T extends ScoreAnnotation, C>({
  annotations,
  canPersist,
  store,
  createDraft,
  toCreateInput,
  autoSaveDelayMs = DEFAULT_AUTO_SAVE_DELAY_MS,
  savedIndicatorMs = DEFAULT_SAVED_INDICATOR_MS,
}: UseAnnotationSessionOptions<T, C>) {
  const [saveStatus, setSaveStatus] = useState<AnnotationSaveStatus>("idle");
  const [draftAnnotations, setDraftAnnotations] = useState<T[]>([]);
  const [pendingDeletionIds, setPendingDeletionIds] = useState<string[]>([]);
  const [pendingUpdates, setPendingUpdates] = useState<
    Record<string, ScoreAnnotationUpdate>
  >({});
  const [undoStack, setUndoStack] = useState<AnnotationUndoEntry<T>[]>([]);

  const autoSaveTimeoutRef = useRef<number | null>(null);
  const savedIndicatorTimeoutRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const saveQueuedRef = useRef(false);
  const inFlightSaveDraftIdsRef = useRef<Set<string>>(new Set());
  const undoneDuringSaveDraftIdsRef = useRef<Set<string>>(new Set());
  const draftAnnotationsRef = useRef(draftAnnotations);
  draftAnnotationsRef.current = draftAnnotations;
  const pendingDeletionIdsRef = useRef(pendingDeletionIds);
  pendingDeletionIdsRef.current = pendingDeletionIds;
  const pendingUpdatesRef = useRef(pendingUpdates);
  pendingUpdatesRef.current = pendingUpdates;
  const persistRef = useRef<
    (onProgress?: (progress: AnnotationSaveProgress) => void) => Promise<boolean>
  >(async () => true);
  const saveDoneRef = useRef<Promise<boolean> | null>(null);
  const finishingRef = useRef(false);
  const editorFlushersRef = useRef(new Set<() => void>());
  const flushRef = useRef<() => void>(() => {});

  const storeRef = useRef(store);
  storeRef.current = store;
  const createDraftRef = useRef(createDraft);
  createDraftRef.current = createDraft;
  const toCreateInputRef = useRef(toCreateInput);
  toCreateInputRef.current = toCreateInput;

  /**
   * Editores abertos (texto, nota) registram como gravar o que está sendo
   * digitado; isso roda antes de salvar.
   */
  const registerEditorFlush = useCallback((flush: () => void) => {
    editorFlushersRef.current.add(flush);
    return () => {
      editorFlushersRef.current.delete(flush);
    };
  }, []);

  const runEditorFlushers = () => {
    const flushers = [...editorFlushersRef.current];
    if (flushers.length > 0) {
      flushSync(() => {
        for (const flush of flushers) {
          flush();
        }
      });
    }
  };

  const clearAutoSaveTimeout = () => {
    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  };

  const hasUnsavedChanges = hasPendingChanges(
    draftAnnotations,
    pendingDeletionIds,
    pendingUpdates,
  );

  /** Gravadas com as alterações pendentes aplicadas, mais os rascunhos. */
  const displayAnnotations = useMemo(() => {
    const deleted = new Set(pendingDeletionIds);
    return [
      ...annotations
        .filter((annotation) => !deleted.has(annotation.id))
        .map((annotation) => {
          const update = pendingUpdates[annotation.id];
          if (!update) {
            return annotation;
          }
          return {
            ...annotation,
            geometry: update.geometry ?? annotation.geometry,
            color: update.color ?? annotation.color,
          };
        }),
      ...draftAnnotations,
    ];
  }, [annotations, draftAnnotations, pendingDeletionIds, pendingUpdates]);

  const persist = useCallback(
    async (
      onProgress?: (progress: AnnotationSaveProgress) => void,
    ): Promise<boolean> => {
      if (!canPersist) {
        return false;
      }

      if (isSavingRef.current) {
        saveQueuedRef.current = true;
        return false;
      }

      const deletionsToProcess = [...pendingDeletionIdsRef.current];
      const draftsToProcess = [...draftAnnotationsRef.current];
      const updatesToProcess = { ...pendingUpdatesRef.current };

      if (
        !hasPendingChanges(draftsToProcess, deletionsToProcess, updatesToProcess)
      ) {
        return true;
      }

      let resolveSaveDone: (saved: boolean) => void = () => {};
      const saveDone = new Promise<boolean>((resolve) => {
        resolveSaveDone = resolve;
      });
      saveDoneRef.current = saveDone;
      isSavingRef.current = true;
      setSaveStatus("saving");

      const updateIdsToProcess = Object.keys(updatesToProcess);
      const progressTotal =
        deletionsToProcess.length +
        (draftsToProcess.length > 0 ? 1 : 0) +
        updateIdsToProcess.length;
      let progressCompleted = 0;
      const reportProgress = () => {
        onProgress?.({ completed: progressCompleted, total: progressTotal });
      };
      reportProgress();

      const draftIdsToSave = new Set(draftsToProcess.map((draft) => draft.id));
      inFlightSaveDraftIdsRef.current = draftIdsToSave;
      const deletionIdsToSave = new Set(deletionsToProcess);
      const idMapping = new Map<string, string>();
      let allSucceeded = true;
      const currentStore = storeRef.current;

      try {
        for (const annotationId of deletionsToProcess) {
          await currentStore.delete(annotationId);
          progressCompleted += 1;
          reportProgress();
        }

        if (draftsToProcess.length > 0) {
          const created = await currentStore.createMany(
            draftsToProcess.map((draft) => toCreateInputRef.current(draft)),
          );
          progressCompleted += 1;
          reportProgress();
          if (!created || created.length !== draftsToProcess.length) {
            allSucceeded = false;
          } else {
            draftsToProcess.forEach((draft, index) => {
              const saved = created[index];
              if (saved) {
                idMapping.set(draft.id, saved.id);
              }
            });
          }
        }

        for (const annotationId of updateIdsToProcess) {
          const updated = await currentStore.update(
            annotationId,
            updatesToProcess[annotationId]!,
          );
          if (!updated) {
            allSucceeded = false;
            break;
          }
          progressCompleted += 1;
          reportProgress();
        }

        if (allSucceeded) {
          // O que foi desfeito enquanto salvava: apaga o que acabou de ser criado.
          const undoneDuringSave = undoneDuringSaveDraftIdsRef.current;
          const deletionIdsFromUndoneSave = new Set<string>();
          for (const draftId of undoneDuringSave) {
            const savedId = idMapping.get(draftId);
            if (savedId) {
              deletionIdsFromUndoneSave.add(savedId);
            }
          }
          undoneDuringSaveDraftIdsRef.current = new Set();

          draftAnnotationsRef.current = draftAnnotationsRef.current.filter(
            (draft) => !draftIdsToSave.has(draft.id),
          );
          pendingDeletionIdsRef.current = pendingDeletionIdsRef.current.filter(
            (annotationId) => !deletionIdsToSave.has(annotationId),
          );
          for (const annotationId of deletionIdsFromUndoneSave) {
            if (!pendingDeletionIdsRef.current.includes(annotationId)) {
              pendingDeletionIdsRef.current = [
                ...pendingDeletionIdsRef.current,
                annotationId,
              ];
            }
          }
          const nextPendingUpdates = { ...pendingUpdatesRef.current };
          for (const annotationId of updateIdsToProcess) {
            delete nextPendingUpdates[annotationId];
          }
          pendingUpdatesRef.current = nextPendingUpdates;

          setPendingDeletionIds((current) => {
            const next = current.filter(
              (annotationId) => !deletionIdsToSave.has(annotationId),
            );
            for (const annotationId of deletionIdsFromUndoneSave) {
              if (!next.includes(annotationId)) {
                next.push(annotationId);
              }
            }
            return next;
          });
          setDraftAnnotations((current) =>
            current.filter((draft) => !draftIdsToSave.has(draft.id)),
          );
          setPendingUpdates((current) => {
            const next = { ...current };
            for (const annotationId of updateIdsToProcess) {
              delete next[annotationId];
            }
            return next;
          });

          if (idMapping.size > 0) {
            setUndoStack((stack) =>
              stack.map((entry): AnnotationUndoEntry<T> => {
                if (entry.kind === "create") {
                  const mappedId = idMapping.get(entry.annotationId);
                  return mappedId
                    ? { kind: "create", annotationId: mappedId }
                    : entry;
                }

                if (entry.kind === "delete" && entry.wasDraft) {
                  const mappedId = idMapping.get(entry.annotation.id);
                  if (mappedId) {
                    return {
                      kind: "delete",
                      wasDraft: false,
                      annotation: { ...entry.annotation, id: mappedId },
                    };
                  }
                }

                return entry;
              }),
            );
          }

          if (savedIndicatorTimeoutRef.current !== null) {
            window.clearTimeout(savedIndicatorTimeoutRef.current);
          }
          setSaveStatus("saved");
          savedIndicatorTimeoutRef.current = window.setTimeout(() => {
            savedIndicatorTimeoutRef.current = null;
            setSaveStatus("idle");
          }, savedIndicatorMs);
        } else {
          undoneDuringSaveDraftIdsRef.current = new Set();
          setSaveStatus("error");
        }
      } catch {
        allSucceeded = false;
        undoneDuringSaveDraftIdsRef.current = new Set();
        setSaveStatus("error");
      }

      inFlightSaveDraftIdsRef.current = new Set();
      isSavingRef.current = false;

      const shouldRetry =
        saveQueuedRef.current ||
        pendingDeletionIdsRef.current.some(
          (id) => !deletionIdsToSave.has(id),
        ) ||
        draftAnnotationsRef.current.some(
          (draft) => !draftIdsToSave.has(draft.id),
        ) ||
        Object.keys(pendingUpdatesRef.current).some(
          (annotationId) => !(annotationId in updatesToProcess),
        );
      saveQueuedRef.current = false;

      resolveSaveDone(allSucceeded);

      if (shouldRetry) {
        void persistRef.current();
      }

      if (saveDoneRef.current === saveDone) {
        saveDoneRef.current = null;
      }

      return allSucceeded;
    },
    [canPersist, savedIndicatorMs],
  );
  persistRef.current = persist;

  // Salvamento automático depois de uma pausa.
  useEffect(() => {
    if (!canPersist) {
      return;
    }

    if (!hasUnsavedChanges) {
      setSaveStatus((current) => (current === "pending" ? "idle" : current));
      return;
    }

    setSaveStatus((current) => (current === "saving" ? current : "pending"));

    autoSaveTimeoutRef.current = window.setTimeout(() => {
      autoSaveTimeoutRef.current = null;
      void persistRef.current();
    }, autoSaveDelayMs);

    return () => {
      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
    };
  }, [
    draftAnnotations,
    pendingDeletionIds,
    pendingUpdates,
    hasUnsavedChanges,
    canPersist,
    persist,
    autoSaveDelayMs,
  ]);

  /** Salva já o que estiver pendente (troca de página, saída do leitor). */
  const flush = useCallback(() => {
    runEditorFlushers();
    clearAutoSaveTimeout();

    if (
      hasPendingChanges(
        draftAnnotationsRef.current,
        pendingDeletionIdsRef.current,
        pendingUpdatesRef.current,
      )
    ) {
      void persistRef.current();
    }
  }, []);
  flushRef.current = flush;

  // Sair da página do navegador ou desmontar o leitor também salva.
  useEffect(() => {
    const flushPending = () => {
      flushRef.current();
    };

    window.addEventListener("pagehide", flushPending);
    return () => {
      window.removeEventListener("pagehide", flushPending);
      if (autoSaveTimeoutRef.current !== null) {
        window.clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
      if (savedIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(savedIndicatorTimeoutRef.current);
      }
      flushPending();
    };
  }, []);

  /** Começa uma sessão de edição limpa. */
  const start = useCallback(() => {
    setDraftAnnotations([]);
    setPendingDeletionIds([]);
    setSaveStatus("idle");
    setUndoStack([]);
  }, []);

  /**
   * Termina a sessão: grava tudo o que estiver pendente (esperando o
   * salvamento em andamento) e limpa o estado. Devolve false se não conseguiu
   * salvar; nesse caso a sessão continua aberta.
   */
  const finish = useCallback(
    async (
      onProgress?: (progress: AnnotationSaveProgress | null) => void,
    ): Promise<boolean> => {
      if (finishingRef.current) {
        return false;
      }
      finishingRef.current = true;

      try {
        runEditorFlushers();
        clearAutoSaveTimeout();

        const pending = () =>
          hasPendingChanges(
            draftAnnotationsRef.current,
            pendingDeletionIdsRef.current,
            pendingUpdatesRef.current,
          );

        if (pending() || isSavingRef.current) {
          onProgress?.({ completed: 0, total: 0 });
          let saved = true;
          while (pending() || isSavingRef.current) {
            if (isSavingRef.current && saveDoneRef.current) {
              saved = await saveDoneRef.current;
              if (!saved) {
                break;
              }
              continue;
            }

            if (!pending()) {
              saved = true;
              break;
            }

            saved = await persistRef.current((progress) => {
              onProgress?.(progress);
            });
            if (!saved) {
              break;
            }
          }

          if (!saved) {
            onProgress?.(null);
            return false;
          }
        }

        if (savedIndicatorTimeoutRef.current !== null) {
          window.clearTimeout(savedIndicatorTimeoutRef.current);
          savedIndicatorTimeoutRef.current = null;
        }
        isSavingRef.current = false;
        saveQueuedRef.current = false;
        setSaveStatus("idle");
        setUndoStack([]);
        setDraftAnnotations([]);
        setPendingDeletionIds([]);
        setPendingUpdates({});
        onProgress?.(null);
        return true;
      } finally {
        finishingRef.current = false;
      }
    },
    [],
  );

  /** Cria um rascunho; devolve o id ou undefined se não pode gravar. */
  const addDraft = useCallback(
    (input: C): string | undefined => {
      if (!canPersist) {
        return undefined;
      }
      const draft = createDraftRef.current(input);
      setDraftAnnotations((current) => {
        const next = [...current, draft];
        draftAnnotationsRef.current = next;
        return next;
      });
      setUndoStack((current) => [
        ...current,
        { kind: "create", annotationId: draft.id },
      ]);
      return draft.id;
    },
    [canPersist],
  );

  /**
   * Aplica uma alteração localmente (rascunho ou pendente para salvar).
   * Não entra na pilha de desfazer: use `recordUpdate` ao fim do gesto.
   */
  const applyUpdate = useCallback(
    (annotationId: string, input: ScoreAnnotationUpdate): T | null => {
      const draft = draftAnnotationsRef.current.find(
        (item) => item.id === annotationId,
      );
      if (draft) {
        const updated: T = {
          ...draft,
          geometry: input.geometry ?? draft.geometry,
          color: input.color ?? draft.color,
          updatedAt: new Date().toISOString(),
        };
        setDraftAnnotations((current) =>
          current.map((item) => (item.id === annotationId ? updated : item)),
        );
        return updated;
      }

      const saved = annotations.find((item) => item.id === annotationId);
      if (!saved) {
        return null;
      }

      const pending = pendingUpdatesRef.current[annotationId];
      const mergedBase: T = {
        ...saved,
        geometry: pending?.geometry ?? saved.geometry,
        color: pending?.color ?? saved.color,
      };
      const updated: T = {
        ...mergedBase,
        geometry: input.geometry ?? mergedBase.geometry,
        color: input.color ?? mergedBase.color,
        updatedAt: new Date().toISOString(),
      };

      setPendingUpdates((current) => ({
        ...current,
        [annotationId]: {
          geometry: updated.geometry,
          color: updated.color,
        },
      }));
      return updated;
    },
    [annotations],
  );

  /** Registra uma alteração concluída na pilha de desfazer. */
  const recordUpdate = useCallback((before: T, after: T) => {
    setUndoStack((current) => [...current, { kind: "update", before, after }]);
  }, []);

  /** Apaga (rascunho some na hora; gravada fica pendente para salvar). */
  const erase = useCallback(
    (annotationId: string) => {
      setPendingUpdates((current) => {
        if (!(annotationId in current)) {
          return current;
        }
        const next = { ...current };
        delete next[annotationId];
        return next;
      });

      const draft = draftAnnotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (draft) {
        setDraftAnnotations((current) =>
          current.filter((annotation) => annotation.id !== annotationId),
        );
        setUndoStack((current) => [
          ...current,
          { kind: "delete", annotation: draft, wasDraft: true },
        ]);
        return;
      }

      const saved = annotations.find(
        (annotation) => annotation.id === annotationId,
      );
      if (!saved) {
        return;
      }

      setPendingDeletionIds((current) =>
        current.includes(annotationId) ? current : [...current, annotationId],
      );
      setUndoStack((current) => [
        ...current,
        { kind: "delete", annotation: saved, wasDraft: false },
      ]);
    },
    [draftAnnotations, annotations],
  );

  /** Desfaz a última criação, exclusão ou alteração da sessão. */
  const undo = useCallback(() => {
    setUndoStack((current) => {
      if (current.length === 0) {
        return current;
      }

      const entry = current[current.length - 1]!;

      if (entry.kind === "create") {
        const { annotationId } = entry;

        if (inFlightSaveDraftIdsRef.current.has(annotationId)) {
          undoneDuringSaveDraftIdsRef.current.add(annotationId);
        }

        const isDraft = draftAnnotationsRef.current.some(
          (draft) => draft.id === annotationId,
        );
        if (isDraft) {
          setDraftAnnotations((drafts) =>
            drafts.filter((draft) => draft.id !== annotationId),
          );
        } else {
          setPendingDeletionIds((pending) =>
            pending.includes(annotationId)
              ? pending
              : [...pending, annotationId],
          );
        }
      } else if (entry.kind === "delete") {
        const { annotation, wasDraft } = entry;
        if (wasDraft) {
          setDraftAnnotations((drafts) =>
            drafts.some((draft) => draft.id === annotation.id)
              ? drafts
              : [...drafts, annotation],
          );
        } else {
          setPendingDeletionIds((pending) =>
            pending.filter((id) => id !== annotation.id),
          );
        }
      } else {
        const { before } = entry;
        if (isDraftAnnotationId(before.id)) {
          setDraftAnnotations((drafts) =>
            drafts.map((draft) => (draft.id === before.id ? before : draft)),
          );
        } else {
          const server = annotations.find(
            (annotation) => annotation.id === before.id,
          );
          const matchesServer =
            server &&
            JSON.stringify(server.geometry) ===
              JSON.stringify(before.geometry) &&
            server.color === before.color;
          setPendingUpdates((pendingCurrent) => {
            const next = { ...pendingCurrent };
            if (matchesServer) {
              delete next[before.id];
            } else {
              next[before.id] = {
                geometry: before.geometry,
                color: before.color,
              };
            }
            return next;
          });
        }
      }

      return current.slice(0, -1);
    });
  }, [annotations]);

  return {
    displayAnnotations,
    draftAnnotations,
    hasUnsavedChanges,
    saveStatus,
    canUndo: undoStack.length > 0,
    start,
    finish,
    flush,
    persist,
    addDraft,
    applyUpdate,
    recordUpdate,
    erase,
    undo,
    registerEditorFlush,
  };
}

export type AnnotationSession<T extends ScoreAnnotation, C> = ReturnType<
  typeof useAnnotationSession<T, C>
>;
