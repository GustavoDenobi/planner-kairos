import { describe, expect, it } from 'vitest';
import {
  describeTransposition,
  formatSemitones,
  clampPartTransposeSemitones,
  formatTransposeKeyWithSemitones,
  formatTransposeSemitonesLabel,
  transposeKeyPitchClass,
} from './transpose-semitones';

describe('transpose semitones helpers', () => {
  it('clamps values to the allowed range', () => {
    expect(clampPartTransposeSemitones(40)).toBe(24);
    expect(clampPartTransposeSemitones(-30)).toBe(-24);
  });

  it('formats labels with sign', () => {
    expect(formatTransposeSemitonesLabel(9)).toBe('+9st');
    expect(formatTransposeSemitonesLabel(-2)).toBe('-2st');
    expect(formatTransposeSemitonesLabel(0)).toBe('0st');
  });

  it('maps semitones to transposition key pitch class', () => {
    expect(transposeKeyPitchClass(3)).toBe('E♭');
    expect(transposeKeyPitchClass(0)).toBe('C');
    expect(transposeKeyPitchClass(1)).toBe('C♯');
    expect(transposeKeyPitchClass(6)).toBe('F♯');
    expect(transposeKeyPitchClass(8)).toBe('G♯');
  });

  it('explica a transposição com o Dó de exemplo', () => {
    expect(formatSemitones(2)).toBe('+2 semitons');
    expect(formatSemitones(-1)).toBe('−1 semitom');
    expect(describeTransposition(0)).toBe('Mostra a nota que soa');
    expect(describeTransposition(2)).toBe('Soa Dó, aparece Ré');
    expect(describeTransposition(-3)).toBe('Soa Dó, aparece Lá');
    expect(describeTransposition(12)).toBe('Mostra 1 oitava acima');
  });

  it('formats key with semitones for display', () => {
    expect(formatTransposeKeyWithSemitones(3)).toBe('E♭ (+3st)');
  });
});
