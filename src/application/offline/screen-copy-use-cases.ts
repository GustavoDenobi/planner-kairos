import type {
  OfflineScreenCache,
  OfflineScreenName,
} from '@/application/ports/offline-screen-cache';
import type { PracticeTaskList } from '@/application/practice';
import type { Notification } from '@/domain/notifications';
import { resolvePracticeTaskStudentProgress } from '@/domain/practice';

/** O que o sino, o Início e a página de avisos precisam para abrir sem internet. */
export type NoticesCopy = {
  enabled: boolean;
  unreadByOrg: Record<string, number>;
  recent: { items: Notification[]; hasMore: boolean } | null;
};

export type PracticeTasksCopy = {
  list: PracticeTaskList;
  cachedAt: string;
};

let ownTaskChangeAt = 0;

/** Chamado a cada escrita em tarefas feita neste aparelho (ver `composition/root.ts`). */
export function noteOwnTaskChange(): void {
  ownTaskChangeAt = Date.now();
}

/** A cópia é anterior a uma mudança feita aqui: mostrá-la pareceria desfazer a mudança. */
export function isTasksCopyOutdated(cachedAt: string): boolean {
  return new Date(cachedAt).getTime() <= ownTaskChangeAt;
}

async function readScreen<T>(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
  name: OfflineScreenName,
): Promise<{ value: T; cachedAt: string } | null> {
  try {
    const screen = await cache.get(organizationId, userId, name);
    return screen ? { value: JSON.parse(screen.json) as T, cachedAt: screen.cachedAt } : null;
  } catch {
    // Cópia ilegível vale como nenhuma cópia.
    return null;
  }
}

async function saveScreen(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
  name: OfflineScreenName,
  value: unknown,
): Promise<void> {
  try {
    await cache.put(organizationId, userId, name, {
      json: JSON.stringify(value),
      cachedAt: new Date().toISOString(),
    });
  } catch {
    // Sem espaço: a tela funciona igual, só não abre sem internet.
  }
}

export async function getPracticeTasksCopy(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
  now: Date = new Date(),
): Promise<PracticeTasksCopy | null> {
  const copy = await readScreen<PracticeTaskList>(cache, organizationId, userId, 'tasks');
  if (!copy) {
    return null;
  }
  return {
    cachedAt: copy.cachedAt,
    list: {
      ...copy.value,
      // O prazo pode ter vencido depois que a cópia foi feita. Nas diárias, o andamento
      // depende de todos os envios, que não ficam na cópia.
      assigned: copy.value.assigned.map((item) =>
        item.task.cadence === 'daily'
          ? item
          : {
              ...item,
              progress: resolvePracticeTaskStudentProgress({
                task: item.task,
                submissions: item.progress.latestSubmission
                  ? [item.progress.latestSubmission]
                  : [],
                now,
              }),
            },
      ),
    },
  };
}

export function savePracticeTasksCopy(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
  list: PracticeTaskList,
): Promise<void> {
  return saveScreen(cache, organizationId, userId, 'tasks', list);
}

export async function getNoticesCopy(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
): Promise<NoticesCopy | null> {
  return (await readScreen<NoticesCopy>(cache, organizationId, userId, 'notices'))?.value ?? null;
}

export function saveNoticesCopy(
  cache: OfflineScreenCache,
  organizationId: string,
  userId: string,
  copy: NoticesCopy,
): Promise<void> {
  return saveScreen(cache, organizationId, userId, 'notices', copy);
}
