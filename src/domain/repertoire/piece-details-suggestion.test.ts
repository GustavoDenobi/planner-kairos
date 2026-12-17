import { describe, expect, it } from 'vitest';
import {
  applyPieceDetailsChanges,
  buildPieceDetailsChanges,
  composeSuggestedDescription,
  type PieceDetailsValues,
  type SuggestedPieceDetails,
} from './piece-details-suggestion';

const empty: SuggestedPieceDetails = {
  title: null,
  composer: null,
  arranger: null,
  aliases: [],
  instrumentation: null,
  key: null,
  tempo: null,
  duration: null,
  categoryId: null,
  themeIds: [],
};

const current: PieceDetailsValues = {
  title: 'Noite feliz',
  composer: '',
  aliases: [],
  categoryId: 'cat-geral',
  description: '',
  themeIds: [],
};

describe('composeSuggestedDescription', () => {
  it('joins only the fields that were read', () => {
    expect(
      composeSuggestedDescription({ ...empty, arranger: 'J. Silva', key: 'Dó maior' }),
    ).toBe('Arranjo: J. Silva\nTonalidade: Dó maior');
    expect(composeSuggestedDescription(empty)).toBe('');
  });
});

describe('buildPieceDetailsChanges', () => {
  it('pre-selects fields that are empty today and skips equal values', () => {
    const changes = buildPieceDetailsChanges(current, {
      ...empty,
      title: 'NOITE FELIZ',
      composer: 'Franz Gruber',
      instrumentation: 'Orquestra de cordas',
    });
    expect(changes.map((change) => [change.field, change.selected])).toEqual([
      ['composer', true],
      ['description', true],
    ]);
  });

  it('does not pre-select overwriting what someone already filled', () => {
    const changes = buildPieceDetailsChanges(
      { ...current, composer: 'Gruber' },
      { ...empty, composer: 'Franz Xaver Gruber', categoryId: 'cat-natal' },
    );
    expect(changes).toEqual([
      { field: 'composer', current: 'Gruber', suggested: 'Franz Xaver Gruber', selected: false },
      { field: 'categoryId', current: 'cat-geral', suggested: 'cat-natal', selected: false },
    ]);
  });

  it('adds new aliases and themes to the existing ones', () => {
    const changes = buildPieceDetailsChanges(
      { ...current, aliases: ['Stille Nacht'], themeIds: ['t1'] },
      { ...empty, aliases: ['stille nacht', 'Silent Night', 'Noite feliz'], themeIds: ['t1', 't2'] },
    );
    expect(changes).toEqual([
      {
        field: 'aliases',
        current: ['Stille Nacht'],
        suggested: ['Stille Nacht', 'Silent Night'],
        selected: true,
      },
      { field: 'themeIds', current: ['t1'], suggested: ['t1', 't2'], selected: false },
    ]);
  });
});

describe('applyPieceDetailsChanges', () => {
  it('applies only the selected changes', () => {
    const changes = buildPieceDetailsChanges(current, {
      ...empty,
      composer: 'Franz Gruber',
      categoryId: 'cat-natal',
    });
    expect(applyPieceDetailsChanges(current, changes)).toEqual({ ...current, composer: 'Franz Gruber' });
  });
});
