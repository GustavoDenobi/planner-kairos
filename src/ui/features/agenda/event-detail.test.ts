import { describe, expect, it } from 'vitest';
import { compareViews } from '@/application/offline/view-changes';
import type { EventDetail, ProgramItemDetail } from '@/domain/agenda';
import { describeEventDetail, reuseUnchangedParts } from './event-detail-view';
import { isEventFormDirty, mergeEventForm, newEventFormDraft } from './event-form';

function item(id: string, pieceId: string, overrides: Partial<ProgramItemDetail> = {}) {
  return {
    id,
    organizationId: 'o1',
    eventId: 'e1',
    pieceId,
    sortOrder: 0,
    notes: null,
    status: 'planned',
    pieceTitle: pieceId,
    pieceDeleted: false,
    pieceCategory: null,
    fileOrganization: 'single',
    units: [],
    ...overrides,
  } satisfies ProgramItemDetail;
}

function event(overrides: Partial<EventDetail> = {}): EventDetail {
  return {
    id: 'e1',
    organizationId: 'o1',
    typeId: 't1',
    title: 'Ensaio geral',
    startsAt: new Date(2026, 11, 21, 19).toISOString(),
    endsAt: null,
    location: null,
    notes: 'Trazer estante',
    createdBy: 'u1',
    recurrenceId: null,
    occurrenceIndex: null,
    originalStartsAt: null,
    isException: false,
    cancelledAt: null,
    type: {
      id: 't1',
      organizationId: 'o1',
      name: 'Ensaio',
      kind: 'rehearsal',
      sortOrder: 1,
      color: null,
    },
    program: [item('i1', 'p1'), item('i2', 'p2')],
    groups: [],
    musicians: [],
    ...overrides,
  };
}

const change = (next: Partial<EventDetail>) =>
  compareViews(describeEventDetail(event()), describeEventDetail(event(next)));

describe('describeEventDetail', () => {
  it('programação recriada com outros ids é a mesma', () => {
    expect(change({ program: [item('x1', 'p1'), item('x2', 'p2')] }).kind).toBe('same');
  });

  it('horário, observação e status trocam no lugar', () => {
    expect(change({ startsAt: new Date(2026, 11, 21, 20).toISOString() })).toEqual({
      kind: 'inPlace',
      changedKeys: ['header'],
    });
    expect(change({ notes: 'Trazer lápis' }).changedKeys).toEqual(['notes']);
    expect(
      change({ program: [item('i1', 'p1'), item('i2', 'p2', { status: 'performed' })] }),
    ).toEqual({ kind: 'inPlace', changedKeys: ['program:p2:1'] });
  });

  it('obra que entra, sai ou muda de ordem altera a disposição', () => {
    expect(change({ program: [item('i1', 'p1')] }).kind).toBe('layout');
    expect(change({ program: [item('i2', 'p2'), item('i1', 'p1')] }).kind).toBe('layout');
    expect(
      change({ program: [item('i1', 'p1'), item('i2', 'p2'), item('i3', 'p1')] }).changedKeys,
    ).toEqual(['program:p1:2']);
  });

  it('reaproveita as partes iguais', () => {
    const current = event();
    const next = reuseUnchangedParts(current, event({ title: 'Outro' }));
    expect(next.title).toBe('Outro');
    expect(next.program).toBe(current.program);
  });
});

describe('mergeEventForm', () => {
  const draft = newEventFormDraft(event());
  const typed = { ...draft, form: { ...draft.form, notes: 'Meu texto' } };

  it('traz o que mudou e preserva o que foi digitado', () => {
    const { draft: merged, conflicts } = mergeEventForm(typed, event({ title: 'Novo título' }));
    expect(merged.form).toMatchObject({ title: 'Novo título', notes: 'Meu texto' });
    expect(conflicts).toEqual([]);
    expect(isEventFormDirty(merged)).toBe(true);
  });

  it('aponta o campo que as duas pessoas mudaram, e continua apontando', () => {
    const latest = event({ notes: 'Texto da outra pessoa' });
    const first = mergeEventForm(typed, latest);
    expect(first.conflicts).toEqual(['Observações']);
    expect(first.draft.form.notes).toBe('Meu texto');
    expect(mergeEventForm(first.draft, latest).conflicts).toEqual(['Observações']);
  });

  it('a mesma alteração dos dois lados não é conflito', () => {
    const { draft: merged, conflicts } = mergeEventForm(typed, event({ notes: 'Meu texto' }));
    expect(conflicts).toEqual([]);
    expect(isEventFormDirty(merged)).toBe(false);
  });
});
