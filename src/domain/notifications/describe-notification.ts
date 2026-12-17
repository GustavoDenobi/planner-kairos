import type { Notification } from './notification';

export type NotificationTextPart = { text: string; strong?: boolean };

export type NotificationDescription = {
  parts: NotificationTextPart[];
  /** Linha secundária opcional (ex.: entregas atrasadas). */
  detail: string | null;
};

/** "qua., 12 de dez., 18:00" no fuso do aparelho. */
export function formatNotificationDate(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

/** "Ana" / "Ana e mais 1 aluno" / "Ana e mais 3 alunos". */
function actorParts(notification: Notification): {
  parts: NotificationTextPart[];
  many: boolean;
} {
  const name = notification.payload.musicianFirstName ?? 'Um aluno';
  const others = Math.max(0, notification.actorMusicianIds.length - 1);
  if (others === 0) {
    return { parts: [{ text: name, strong: true }], many: false };
  }
  return {
    parts: [
      { text: name, strong: true },
      { text: ` e mais ${others} ${plural(others, 'aluno', 'alunos')}` },
    ],
    many: true,
  };
}

function describePracticeSubmitted(notification: Notification): NotificationDescription {
  const { parts: actor, many } = actorParts(notification);
  const title = notification.payload.taskTitle ?? 'uma tarefa';
  const parts: NotificationTextPart[] = [
    ...actor,
    { text: many ? ' entregaram ' : ' entregou ' },
    { text: title, strong: true },
  ];

  const sameStudentRepeats = !many && notification.eventCount > 1;
  if (sameStudentRepeats) {
    parts.push({ text: ` (${notification.eventCount} envios)` });
  }

  const late = notification.payload.lateCount;
  let detail: string | null = null;
  if (late > 0) {
    detail =
      notification.eventCount === 1
        ? 'Entregue depois do prazo'
        : `${late} ${plural(late, 'entrega atrasada', 'entregas atrasadas')}`;
  }

  return { parts, detail };
}

function describeMusicianJoined(notification: Notification): NotificationDescription {
  const { parts: actor, many } = actorParts(notification);

  if (notification.payload.via === 'claim') {
    return {
      parts: [...actor, { text: many ? ' ativaram a conta no Kairós' : ' ativou a conta no Kairós' }],
      detail: null,
    };
  }

  const group = notification.payload.groupName ?? 'um grupo';
  return {
    parts: [
      ...actor,
      { text: many ? ' entraram em ' : ' entrou em ' },
      { text: group, strong: true },
    ],
    detail: 'Pelo link de convite',
  };
}

function dueDetail(notification: Notification): string | null {
  const due = formatNotificationDate(notification.payload.dueAt);
  return due ? `Prazo: ${due}` : null;
}

function describePracticeAssigned(notification: Notification): NotificationDescription {
  const title = notification.payload.taskTitle ?? 'uma tarefa';
  return {
    parts: [{ text: 'Nova tarefa: ' }, { text: title, strong: true }],
    detail: notification.payload.daily ? 'Tarefa diária' : dueDetail(notification),
  };
}

function describePracticeDueSoon(notification: Notification): NotificationDescription {
  const title = notification.payload.taskTitle ?? 'Uma tarefa';
  return {
    parts: [{ text: title, strong: true }, { text: ' vence em breve' }],
    detail: dueDetail(notification),
  };
}

function describePracticeReviewed(notification: Notification): NotificationDescription {
  const title = notification.payload.taskTitle ?? 'uma tarefa';
  const { reviewStatus, hasFeedback } = notification.payload;
  if (reviewStatus === 'redo_requested') {
    return {
      parts: [{ text: 'O professor pediu um novo envio em ' }, { text: title, strong: true }],
      detail: hasFeedback ? 'Com comentário do professor' : null,
    };
  }
  return {
    parts: [{ text: 'Sua entrega em ' }, { text: title, strong: true }, { text: ' foi avaliada' }],
    detail: hasFeedback ? 'Com comentário do professor' : null,
  };
}

function describeLessonReleased(notification: Notification): NotificationDescription {
  const piece = notification.payload.pieceTitle ?? 'uma peça';
  const count = notification.eventCount;
  if (count > 1) {
    return {
      parts: [{ text: `${count} novas lições liberadas em ` }, { text: piece, strong: true }],
      detail: null,
    };
  }
  return {
    parts: [{ text: 'Nova lição liberada em ' }, { text: piece, strong: true }],
    detail: notification.payload.lessonLabel,
  };
}

function describeEventScheduled(notification: Notification): NotificationDescription {
  const title = notification.payload.eventTitle ?? 'Evento';
  const when = formatNotificationDate(notification.payload.startsAt);
  if (notification.payload.recurring) {
    return {
      parts: [{ text: 'Novo evento recorrente: ' }, { text: title, strong: true }],
      detail: when ? `A partir de ${when}` : null,
    };
  }
  return {
    parts: [{ text: 'Novo evento: ' }, { text: title, strong: true }],
    detail: when,
  };
}

function describeEventCancelled(notification: Notification): NotificationDescription {
  const title = notification.payload.eventTitle ?? 'Evento';
  const count = notification.eventCount;
  if (count > 1) {
    return {
      parts: [{ text: `${count} datas de ` }, { text: title, strong: true }, { text: ' canceladas' }],
      detail: null,
    };
  }
  return {
    parts: [{ text: 'Evento cancelado: ' }, { text: title, strong: true }],
    detail: formatNotificationDate(notification.payload.startsAt),
  };
}

export function describeNotification(notification: Notification): NotificationDescription {
  switch (notification.kind) {
    case 'practice_submitted':
      return describePracticeSubmitted(notification);
    case 'musician_joined':
      return describeMusicianJoined(notification);
    case 'practice_assigned':
      return describePracticeAssigned(notification);
    case 'practice_due_soon':
      return describePracticeDueSoon(notification);
    case 'practice_reviewed':
      return describePracticeReviewed(notification);
    case 'lesson_released':
      return describeLessonReleased(notification);
    case 'event_scheduled':
      return describeEventScheduled(notification);
    case 'event_cancelled':
      return describeEventCancelled(notification);
  }
}

/** Texto corrido, para aria-label e testes. */
export function notificationPlainText(notification: Notification): string {
  return describeNotification(notification)
    .parts.map((part) => part.text)
    .join('');
}
