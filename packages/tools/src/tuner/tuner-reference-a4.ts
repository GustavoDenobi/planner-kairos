export const TUNER_REFERENCE_A4_OPTIONS = [432, 440, 442] as const;

export type TunerReferenceA4Hz = (typeof TUNER_REFERENCE_A4_OPTIONS)[number];

export const DEFAULT_TUNER_REFERENCE_A4_HZ: TunerReferenceA4Hz = 440;

export function normalizeTunerReferenceA4Hz(value: unknown): TunerReferenceA4Hz {
  if (value === 432 || value === 442) {
    return value;
  }
  return DEFAULT_TUNER_REFERENCE_A4_HZ;
}
