import { describe, expect, it } from 'vitest';
import { compareViews, type ViewEntry } from './view-changes';

const entry = (key: string, content: unknown = key, slot = 'seg'): ViewEntry => ({ key, slot, content });

describe('compareViews', () => {
  it('ignora a ordem das chaves do objeto', () => {
    expect(compareViews([entry('a', { x: 1, y: 2 })], [entry('a', { y: 2, x: 1 })])).toEqual({
      kind: 'same',
      changedKeys: [],
    });
  });

  it('texto alterado não mexe no lugar dos itens', () => {
    expect(compareViews([entry('a'), entry('b')], [entry('a'), entry('b', 'novo')])).toEqual({
      kind: 'inPlace',
      changedKeys: ['b'],
    });
  });

  it.each([
    ['entrou', [entry('a')], [entry('a'), entry('b')], ['b']],
    ['saiu', [entry('a'), entry('b')], [entry('a')], []],
    ['trocou de ordem', [entry('a'), entry('b')], [entry('b'), entry('a')], []],
    ['mudou de dia', [entry('a')], [entry('a', 'a', 'ter')], ['a']],
  ])('item que %s muda a disposição', (_name, current, next, changedKeys) => {
    expect(compareViews(current, next)).toEqual({ kind: 'layout', changedKeys });
  });
});
