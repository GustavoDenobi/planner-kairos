/**
 * Avisos internos. Equipe (professores, regentes e admins): entregas e entradas de alunos.
 * Alunos (quem participa): tarefas, prazos, retornos, lições e eventos.
 */

export type NotificationKind =
  | 'practice_submitted'
  | 'musician_joined'
  | 'practice_assigned'
  | 'practice_due_soon'
  | 'practice_reviewed'
  | 'lesson_released'
  | 'event_scheduled'
  | 'event_cancelled';

export type NotificationSubjectType = 'practice_task' | 'musician' | 'group' | 'event' | 'piece';

export type PracticeReviewStatus = 'reviewed' | 'redo_requested';

/** Dados copiados no aviso: só textos não sensíveis, nunca contato ou nascimento. */
export type NotificationPayload = {
  taskTitle: string | null;
  musicianFirstName: string | null;
  /** Entregas atrasadas fundidas neste aviso. */
  lateCount: number;
  groupName: string | null;
  via: 'invite' | 'claim' | null;
  /** Prazo da tarefa (ISO). */
  dueAt: string | null;
  /** Tarefa diária (sem prazo único). */
  daily: boolean;
  reviewStatus: PracticeReviewStatus | null;
  hasFeedback: boolean;
  pieceTitle: string | null;
  lessonLabel: string | null;
  eventTitle: string | null;
  /** Início do evento (ISO). */
  startsAt: string | null;
  /** Evento de uma série recorrente. */
  recurring: boolean;
};

export type Notification = {
  id: string;
  organizationId: string;
  kind: NotificationKind;
  subjectType: NotificationSubjectType;
  subjectId: string;
  /** Músicos distintos que causaram o aviso; o mais recente por último. */
  actorMusicianIds: string[];
  /** Quantos eventos foram fundidos (pode ser maior que o número de músicos). */
  eventCount: number;
  payload: NotificationPayload;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
};

export function isUnread(notification: Notification): boolean {
  return notification.readAt === null;
}
