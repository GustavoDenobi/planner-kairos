import { describe, expect, it } from 'vitest';
import { commitFormDraft, isFormDirty, mergeFormDraft, newFormDraft } from './form-draft';

const base = { name: 'Coral', notes: '', download: true };

describe('form-draft', () => {
  it('traz o que mudou no servidor sem tocar no que a pessoa digitou', () => {
    const draft = { base, form: { ...base, name: 'Coro' } };
    const { draft: merged, conflicts } = mergeFormDraft(draft, { ...base, notes: 'Novo', download: false });

    expect(merged.form).toEqual({ name: 'Coro', notes: 'Novo', download: false });
    expect(conflicts).toEqual([]);
    expect(isFormDirty(merged)).toBe(true);
    expect(isFormDirty(merged, ['notes'])).toBe(false);
  });

  it('aponta o campo que os dois mudaram de jeitos diferentes', () => {
    const draft = { base, form: { ...base, name: 'Coro', download: false } };
    const { draft: merged, conflicts } = mergeFormDraft(draft, {
      ...base,
      name: 'Canto',
      download: false,
    });

    expect(conflicts).toEqual(['name']);
    expect(merged.form.name).toBe('Coro');
  });

  it('depois de salvar, fica o valor gravado e o outro cartão continua pendente', () => {
    const submitted = { name: ' Coro ', notes: '', download: false };
    const saved = { ...base, name: 'Coro' };
    const next = commitFormDraft({ base, form: submitted }, ['name', 'notes'], submitted, saved);

    expect(next.form).toEqual({ name: 'Coro', notes: '', download: false });
    expect(isFormDirty(next, ['name', 'notes'])).toBe(false);
    expect(isFormDirty(next, ['download'])).toBe(true);
  });

  it('não apaga o que foi digitado enquanto salvava', () => {
    const submitted = { ...base, name: 'Coro' };
    const next = commitFormDraft(
      { base, form: { ...submitted, name: 'Coro jovem' } },
      ['name'],
      submitted,
      submitted,
    );

    expect(next.form.name).toBe('Coro jovem');
    expect(isFormDirty(next)).toBe(true);
    expect(isFormDirty(newFormDraft(base))).toBe(false);
  });
});
