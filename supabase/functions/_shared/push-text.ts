// Texto do push. Aparece na tela bloqueada: sem nome de aluno (plano de proteção de menores).
// O texto completo, com nomes, fica só dentro do app (src/domain/notifications).

export type PushNotificationRow = {
  id: string;
  kind:
    | 'practice_submitted'
    | 'musician_joined'
    | 'practice_assigned'
    | 'practice_due_soon'
    | 'practice_reviewed'
    | 'lesson_released'
    | 'event_scheduled'
    | 'event_cancelled';
  subject_type: string;
  subject_id: string;
  actor_musician_ids: string[];
  event_count: number;
  group_key: string;
  payload: Record<string, unknown>;
};

export type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
  notificationId: string;
};

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

function count(value: number, singular: string, plural: string): string {
  return value === 1 ? singular : `${value} ${plural}`;
}

export function buildPushMessage(row: PushNotificationRow, orgName: string, orgSlug: string): PushMessage {
  const people = Math.max(1, row.actor_musician_ids.length);
  let body: string;
  let path = 'avisos';

  if (row.kind === 'practice_assigned') {
    body = `Nova tarefa: ${text(row.payload.task_title, 'tarefa de prática')}`;
    path = `tarefas/${row.subject_id}`;
  } else if (row.kind === 'practice_due_soon') {
    body = `O prazo de ${text(row.payload.task_title, 'uma tarefa')} está chegando`;
    path = `tarefas/${row.subject_id}`;
  } else if (row.kind === 'practice_reviewed') {
    const title = text(row.payload.task_title, 'uma tarefa');
    body = row.payload.review_status === 'redo_requested'
      ? `O professor pediu um novo envio em ${title}`
      : `Sua entrega em ${title} foi avaliada`;
    path = `tarefas/${row.subject_id}`;
  } else if (row.kind === 'lesson_released') {
    const piece = text(row.payload.piece_title, 'uma peça');
    body = row.event_count > 1
      ? `${row.event_count} novas lições liberadas em ${piece}`
      : `Nova lição liberada em ${piece}`;
    path = `repertorio/${row.subject_id}`;
  } else if (row.kind === 'event_scheduled') {
    const title = text(row.payload.event_title, 'evento');
    body = row.payload.recurring === true ? `Novo evento recorrente: ${title}` : `Novo evento: ${title}`;
    path = `eventos/${row.subject_id}`;
  } else if (row.kind === 'event_cancelled') {
    const title = text(row.payload.event_title, 'evento');
    body = row.event_count > 1
      ? `${row.event_count} datas de ${title} canceladas`
      : `Evento cancelado: ${title}`;
    path = row.event_count > 1 ? 'agenda' : `eventos/${row.subject_id}`;
  } else if (row.kind === 'practice_submitted') {
    const title = text(row.payload.task_title, 'uma tarefa');
    body = people === 1
      ? `Nova entrega em ${title}`
      : `${people} alunos entregaram ${title}`;
    path = `tarefas/${row.subject_id}`;
  } else if (row.payload.via === 'claim') {
    body = people === 1 ? 'Um aluno ativou a conta' : `${count(people, 'aluno', 'alunos')} ativaram a conta`;
  } else {
    const group = text(row.payload.group_name, 'um grupo');
    body = people === 1 ? `Novo aluno em ${group}` : `${people} novos alunos em ${group}`;
  }

  return {
    title: orgName,
    body,
    url: `/${orgSlug}/${path}`,
    tag: row.group_key,
    notificationId: row.id,
  };
}
