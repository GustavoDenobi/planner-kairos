import type { AssignedPracticeTaskItem } from '@/application/practice';

const STORAGE_KEY = 'planner-kairos:agenda-tasks-copy';

function storageKey(organizationId: string, userId: string): string {
  return `${STORAGE_KEY}:${organizationId}:${userId}`;
}

/** Últimas tarefas recebidas: a agenda abre com elas, em vez de encaixá-las depois. */
export function loadAgendaTasksCopy(
  organizationId: string,
  userId: string,
): AssignedPracticeTaskItem[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey(organizationId, userId)) ?? '[]',
    );
    return Array.isArray(parsed) ? (parsed as AssignedPracticeTaskItem[]) : [];
  } catch {
    return [];
  }
}

export function saveAgendaTasksCopy(
  organizationId: string,
  userId: string,
  tasks: AssignedPracticeTaskItem[],
): void {
  try {
    localStorage.setItem(storageKey(organizationId, userId), JSON.stringify(tasks));
  } catch {
    // Sem espaço: as tarefas aparecem só com conexão.
  }
}

/** Ao sair da conta. */
export function clearAgendaTasksCopies(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(`${STORAGE_KEY}:`))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Armazenamento indisponível: não há o que apagar.
  }
}
