import { describe, expect, it } from 'vitest';
import {
  normalizeTunerReferenceA4Hz,
} from './tuner-reference-a4';

describe('tuner reference A4', () => {
  it('normalizes unknown values to 440', () => {
    expect(normalizeTunerReferenceA4Hz(441)).toBe(440);
    expect(normalizeTunerReferenceA4Hz(432)).toBe(432);
  });
});
