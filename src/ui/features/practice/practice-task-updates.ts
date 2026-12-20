import type {
  AssignedPracticeTaskItem,
  ManagedPracticeTaskItem,
  PracticeTaskList,
} from '@/application/practice';
import type { ViewEntry } from '@/application/offline/view-changes';
import { formatPracticeTaskSchedule } from '@/ui/features/practice/practice-labels';

export type PracticeTaskEntry =
  | { kind: 'assigned'; item: AssignedPracticeTaskItem }
  | { kind: 'managed'; item: ManagedPracticeTaskItem };

export const practiceTaskEntryKey = (kind: PracticeTaskEntry['kind'], taskId: string) =>
  `${kind}:${taskId}`;

/** Tarefas que ainda pedem atenção: as minhas por entregar e as que passei abertas. */
export function pendingPracticeTasks(list: PracticeTaskList, now: Date): PracticeTaskEntry[] {
  const assigned: PracticeTaskEntry[] = list.assigned
    .filter((item) => ['pending', 'late', 'redo_requested'].includes(item.progress.status))
    .map((item) => ({ kind: 'assigned', item }));
  const managed: PracticeTaskEntry[] = list.managed
    .filter(
      (item) =>
        item.task.closedAt === null &&
        (item.counts.submitted > 0 || new Date(item.task.dueAt) >= now),
    )
    .map((item) => ({ kind: 'managed', item }));
  return [...assigned, ...managed].sort(
    (a, b) => new Date(a.item.task.dueAt).getTime() - new Date(b.item.task.dueAt).getTime(),
  );
}

/** Só o que aparece em cada linha. */
export function describePracticeTaskEntries(
  entries: PracticeTaskEntry[],
  slotOf: (entry: PracticeTaskEntry) => string = (entry) => entry.kind,
): ViewEntry[] {
  return entries.map((entry) => {
    const { task } = entry.item;
    return {
      key: practiceTaskEntryKey(entry.kind, task.id),
      slot: slotOf(entry),
      content: [
        task.title,
        formatPracticeTaskSchedule(task),
        task.closedAt !== null,
        entry.kind === 'assigned'
          ? entry.item.progress.status
          : [
              entry.item.counts,
              task.groups.map((group) => group.name),
              task.musicians.map((musician) => musician.name),
            ],
      ],
    };
  });
}

/** A lista inteira, na ordem da página de tarefas. */
export function describePracticeTaskList(list: PracticeTaskList): ViewEntry[] {
  return describePracticeTaskEntries([
    ...list.assigned.map((item): PracticeTaskEntry => ({ kind: 'assigned', item })),
    ...list.managed.map((item): PracticeTaskEntry => ({ kind: 'managed', item })),
  ]);
}
