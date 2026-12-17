import { describe, expect, it } from 'vitest';
import {
  describeNotification,
  formatNotificationDate,
  groupNotificationsByPeriod,
  notificationLink,
  notificationPlainText,
  type Notification,
} from './index';

function make(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 'n1',
    organizationId: 'org',
    kind: 'practice_submitted',
    subjectType: 'practice_task',
    subjectId: 'task-1',
    actorMusicianIds: ['m1'],
    eventCount: 1,
    payload: {
      taskTitle: 'Escalas, semana 3',
      musicianFirstName: 'Ana',
      lateCount: 0,
      groupName: null,
      via: null,
      dueAt: null,
      daily: false,
      reviewStatus: null,
      hasFeedback: false,
      pieceTitle: null,
      lessonLabel: null,
      eventTitle: null,
      startsAt: null,
      recurring: false,
    },
    createdAt: '2026-12-04T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
    readAt: null,
    ...overrides,
  };
}

describe('describeNotification', () => {
  it('uma entrega', () => {
    expect(notificationPlainText(make())).toBe('Ana entregou Escalas, semana 3');
    expect(describeNotification(make()).detail).toBeNull();
  });

  it('várias alunas na mesma tarefa', () => {
    const notification = make({ actorMusicianIds: ['m1', 'm2', 'm3'], eventCount: 3 });
    expect(notificationPlainText(notification)).toBe(
      'Ana e mais 2 alunos entregaram Escalas, semana 3',
    );
  });

  it('mais 1 aluno no singular', () => {
    const notification = make({ actorMusicianIds: ['m1', 'm2'], eventCount: 2 });
    expect(notificationPlainText(notification)).toBe(
      'Ana e mais 1 aluno entregaram Escalas, semana 3',
    );
  });

  it('mesma aluna enviando de novo', () => {
    const notification = make({ eventCount: 2 });
    expect(notificationPlainText(notification)).toBe('Ana entregou Escalas, semana 3 (2 envios)');
  });

  it('entregas atrasadas', () => {
    expect(describeNotification(make({ payload: { ...make().payload, lateCount: 1 } })).detail).toBe(
      'Entregue depois do prazo',
    );
    const merged = make({
      actorMusicianIds: ['m1', 'm2', 'm3'],
      eventCount: 3,
      payload: { ...make().payload, lateCount: 2 },
    });
    expect(describeNotification(merged).detail).toBe('2 entregas atrasadas');
  });

  it('aluno entrou pelo convite', () => {
    const notification = make({
      kind: 'musician_joined',
      subjectType: 'group',
      subjectId: 'g1',
      payload: { ...make().payload, taskTitle: null, musicianFirstName: 'Caio', lateCount: 0, groupName: 'Coral', via: 'invite' },
    });
    expect(notificationPlainText(notification)).toBe('Caio entrou em Coral');
  });

  it('alunos ativaram a conta', () => {
    const notification = make({
      kind: 'musician_joined',
      subjectType: 'musician',
      subjectId: 'm1',
      actorMusicianIds: ['m1', 'm2'],
      payload: { ...make().payload, taskTitle: null, musicianFirstName: 'Caio', lateCount: 0, groupName: null, via: 'claim' },
    });
    expect(notificationPlainText(notification)).toBe('Caio e mais 1 aluno ativaram a conta no Kairós');
  });

  it('sem primeiro nome', () => {
    const notification = make({ payload: { ...make().payload, musicianFirstName: null } });
    expect(notificationPlainText(notification)).toBe('Um aluno entregou Escalas, semana 3');
  });
});

describe('notificationLink', () => {
  it('tarefa abre para todos', () => {
    expect(notificationLink(make(), { isAdmin: false })).toBe('tarefas/task-1');
  });

  it('grupo e músico só para admin', () => {
    const group = make({ kind: 'musician_joined', subjectType: 'group', subjectId: 'g1' });
    expect(notificationLink(group, { isAdmin: false })).toBeNull();
    expect(notificationLink(group, { isAdmin: true })).toBe('grupos/g1');

    const one = make({ kind: 'musician_joined', subjectType: 'musician', subjectId: 'm1' });
    expect(notificationLink(one, { isAdmin: true })).toBe('musicos/m1');
    const many = make({
      kind: 'musician_joined',
      subjectType: 'musician',
      subjectId: 'm1',
      actorMusicianIds: ['m1', 'm2'],
    });
    expect(notificationLink(many, { isAdmin: true })).toBe('musicos');
    expect(notificationLink(many, { isAdmin: false })).toBeNull();
  });
});

describe('groupNotificationsByPeriod', () => {
  it('separa hoje, últimos 7 dias e anteriores', () => {
    const now = new Date(2026, 11, 4, 15, 0);
    const today = make({ id: 'a', updatedAt: new Date(2026, 11, 4, 9, 0).toISOString() });
    const week = make({ id: 'b', updatedAt: new Date(2026, 11, 1, 9, 0).toISOString() });
    const older = make({ id: 'c', updatedAt: new Date(2026, 10, 20, 9, 0).toISOString() });

    const sections = groupNotificationsByPeriod([today, week, older], now);
    expect(sections.map((s) => [s.label, s.items.map((i) => i.id)])).toEqual([
      ['Hoje', ['a']],
      ['Últimos 7 dias', ['b']],
      ['Anteriores', ['c']],
    ]);
  });

  it('omite seções vazias', () => {
    const now = new Date(2026, 11, 4, 15, 0);
    expect(groupNotificationsByPeriod([], now)).toEqual([]);
  });
});

describe('avisos para alunos', () => {
  const base = make().payload;

  it('nova tarefa com prazo', () => {
    const dueAt = '2026-12-11T13:00:00.000Z';
    const n = make({ kind: 'practice_assigned', actorMusicianIds: [], payload: { ...base, dueAt } });
    expect(notificationPlainText(n)).toBe('Nova tarefa: Escalas, semana 3');
    expect(describeNotification(n).detail).toBe(`Prazo: ${formatNotificationDate(dueAt)}`);
    expect(notificationLink(n, { isAdmin: false })).toBe('tarefas/task-1');
  });

  it('nova tarefa diária', () => {
    const n = make({ kind: 'practice_assigned', payload: { ...base, daily: true } });
    expect(describeNotification(n).detail).toBe('Tarefa diária');
  });

  it('prazo se aproximando', () => {
    const n = make({ kind: 'practice_due_soon', payload: { ...base, dueAt: '2026-12-11T13:00:00.000Z' } });
    expect(notificationPlainText(n)).toBe('Escalas, semana 3 vence em breve');
  });

  it('retorno do professor', () => {
    const reviewed = make({ kind: 'practice_reviewed', payload: { ...base, reviewStatus: 'reviewed' } });
    expect(notificationPlainText(reviewed)).toBe('Sua entrega em Escalas, semana 3 foi avaliada');
    expect(describeNotification(reviewed).detail).toBeNull();

    const redo = make({
      kind: 'practice_reviewed',
      payload: { ...base, reviewStatus: 'redo_requested', hasFeedback: true },
    });
    expect(notificationPlainText(redo)).toBe('O professor pediu um novo envio em Escalas, semana 3');
    expect(describeNotification(redo).detail).toBe('Com comentário do professor');
  });

  it('lição liberada, uma e várias', () => {
    const payload = { ...base, pieceTitle: 'Ode à alegria', lessonLabel: 'Lição 2' };
    const one = make({ kind: 'lesson_released', subjectType: 'piece', subjectId: 'p1', payload });
    expect(notificationPlainText(one)).toBe('Nova lição liberada em Ode à alegria');
    expect(describeNotification(one).detail).toBe('Lição 2');
    expect(notificationLink(one, { isAdmin: false })).toBe('repertorio/p1');

    const many = make({ kind: 'lesson_released', subjectType: 'piece', eventCount: 3, payload });
    expect(notificationPlainText(many)).toBe('3 novas lições liberadas em Ode à alegria');
  });

  it('novo evento e evento recorrente', () => {
    const startsAt = '2026-12-12T22:00:00.000Z';
    const payload = { ...base, eventTitle: 'Ensaio geral', startsAt };
    const single = make({ kind: 'event_scheduled', subjectType: 'event', subjectId: 'e1', payload });
    expect(notificationPlainText(single)).toBe('Novo evento: Ensaio geral');
    expect(describeNotification(single).detail).toBe(formatNotificationDate(startsAt));
    expect(notificationLink(single, { isAdmin: false })).toBe('eventos/e1');

    const series = make({
      kind: 'event_scheduled',
      subjectType: 'event',
      payload: { ...payload, recurring: true },
    });
    expect(notificationPlainText(series)).toBe('Novo evento recorrente: Ensaio geral');
    expect(describeNotification(series).detail).toBe(`A partir de ${formatNotificationDate(startsAt)}`);
  });

  it('evento cancelado, um e vários da série', () => {
    const payload = { ...base, eventTitle: 'Ensaio geral', startsAt: '2026-12-12T22:00:00.000Z' };
    const one = make({ kind: 'event_cancelled', subjectType: 'event', subjectId: 'e1', payload });
    expect(notificationPlainText(one)).toBe('Evento cancelado: Ensaio geral');
    expect(notificationLink(one, { isAdmin: false })).toBe('eventos/e1');

    const many = make({ kind: 'event_cancelled', subjectType: 'event', eventCount: 4, payload });
    expect(notificationPlainText(many)).toBe('4 datas de Ensaio geral canceladas');
    expect(notificationLink(many, { isAdmin: false })).toBe('agenda');
  });
});
