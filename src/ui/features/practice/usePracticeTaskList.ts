import { useCallback, useEffect, useRef, useState } from 'react';
import type { PracticeTaskList } from '@/application/practice';
import { isTasksCopyOutdated } from '@/application/offline/screen-copy-use-cases';
import type { ViewEntry } from '@/application/offline/view-changes';
import { useOffline, usePractice } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useLocalFirst } from '@/ui/features/pwa/useLocalFirst';
import { useConnectionStatus } from '@/ui/features/pwa/useOnlineStatus';
import { useRefreshOnReturn } from '@/ui/features/pwa/useRefreshOnReturn';

/** Tarefas do usuário: a cópia do aparelho na hora, depois a resposta do servidor. */
export function usePracticeTaskList(
  organizationId: string | null,
  describe: (list: PracticeTaskList) => ViewEntry[],
) {
  const practice = usePractice();
  const offline = useOffline();
  const { userId, isOfflineSession } = useAuth();
  const connection = useConnectionStatus();
  const canAskServer = connection === 'online' && !isOfflineSession;
  const { shown, hasPending, highlightedKeys, isShowing, showLocal, receive, applyPending } =
    useLocalFirst(describe);
  const context = JSON.stringify([organizationId, userId]);
  const [problem, setProblem] = useState<{ context: string; error: string } | null>(null);
  const loadGenerationRef = useRef(0);
  const lastServerLoadRef = useRef(0);

  const load = useCallback(async () => {
    if (!organizationId || !userId) {
      return;
    }
    const generation = ++loadGenerationRef.current;
    const isCurrent = () => generation === loadGenerationRef.current;

    if (!isShowing(context)) {
      const copy = await offline.getPracticeTasksCopy(organizationId, userId);
      if (!isCurrent()) {
        return;
      }
      if (copy && !(canAskServer && isTasksCopyOutdated(copy.cachedAt))) {
        showLocal(context, copy.list);
      }
      setProblem(!copy && connection === 'offline' ? { context, error: 'no_copy' } : null);
    }

    if (!canAskServer) {
      return;
    }
    lastServerLoadRef.current = Date.now();
    const result = await practice.listTasks(organizationId, userId);
    if (!isCurrent()) {
      return;
    }
    if (!result.ok) {
      // Com a lista na tela, a falha não tira nada dela.
      setProblem({ context, error: result.error });
      return;
    }
    setProblem(null);
    void offline.savePracticeTasksCopy(organizationId, userId, result.value);
    if (receive(context, result.value).result === 'same') {
      // O que mudou não aparece aqui: entra sem aviso.
      receive(context, result.value, { quiet: true });
    }
  }, [
    organizationId,
    userId,
    practice,
    offline,
    connection,
    canAskServer,
    context,
    isShowing,
    showLocal,
    receive,
  ]);

  useEffect(() => {
    void load();
    return () => {
      loadGenerationRef.current += 1;
    };
  }, [load]);

  useRefreshOnReturn(canAskServer, lastServerLoadRef, load);

  const list = shown?.context === context ? shown.value : null;
  return {
    list,
    /** Só quando não há nada para mostrar: `no_copy` (sem conexão) ou o erro do servidor. */
    error: !list && problem?.context === context ? problem.error : null,
    hasPending: list !== null && hasPending,
    highlightedKeys,
    applyPending,
  };
}
