import { useCallback, useEffect, useState } from 'react';
import { clampPartTransposeSemitones } from './transpose-semitones';
import { useToolPreferences } from '../preferences';
import type { TransposePartOption, TunerSettingsValue } from './TunerSettings';
import {
  DEFAULT_TUNER_REFERENCE_A4_HZ,
  type TunerReferenceA4Hz,
} from './tuner-reference-a4';

type UseTunerTransposeControlsOptions = {
  userId: string | null;
  partOptions: TransposePartOption[];
};

/** Ajustes do afinador, guardados nas preferências do usuário. */
export function useTunerTransposeControls({
  userId,
  partOptions,
}: UseTunerTransposeControlsOptions): TunerSettingsValue {
  const toolPreferences = useToolPreferences();
  const [tunerTransposeSemitones, setTunerTransposeSemitones] = useState(0);
  const [tunerTransposePartId, setTunerTransposePartId] = useState<string | null>(null);
  const [tunerReferenceA4Hz, setTunerReferenceA4Hz] = useState<TunerReferenceA4Hz>(
    DEFAULT_TUNER_REFERENCE_A4_HZ,
  );

  useEffect(() => {
    if (!userId) {
      setTunerTransposeSemitones(0);
      setTunerTransposePartId(null);
      setTunerReferenceA4Hz(DEFAULT_TUNER_REFERENCE_A4_HZ);
      return;
    }
    const preferences = toolPreferences.loadTuner(userId);
    setTunerTransposeSemitones(preferences.tunerTransposeSemitones);
    setTunerTransposePartId(preferences.tunerTransposePartId);
    setTunerReferenceA4Hz(preferences.tunerReferenceA4Hz);
  }, [toolPreferences, userId]);

  useEffect(() => {
    if (!userId || !tunerTransposePartId || partOptions.length === 0) {
      return;
    }
    if (partOptions.some((option) => option.id === tunerTransposePartId)) {
      return;
    }
    setTunerTransposePartId(null);
    toolPreferences.saveTuner(userId, { tunerTransposePartId: null });
  }, [partOptions, toolPreferences, tunerTransposePartId, userId]);

  const handleTransposeSemitonesChange = useCallback(
    (nextSemitones: number) => {
      const clamped = clampPartTransposeSemitones(nextSemitones);
      setTunerTransposeSemitones(clamped);
      if (userId) {
        toolPreferences.saveTuner(userId, { tunerTransposeSemitones: clamped });
      }
    },
    [toolPreferences, userId],
  );

  const handleTransposePartPresetChange = useCallback(
    (partId: string | null) => {
      setTunerTransposePartId(partId);
      if (partId === null) {
        setTunerTransposeSemitones(0);
        if (userId) {
          toolPreferences.saveTuner(userId, {
            tunerTransposePartId: null,
            tunerTransposeSemitones: 0,
          });
        }
        return;
      }

      const part = partOptions.find((option) => option.id === partId);
      const semitones = clampPartTransposeSemitones(part?.defaultTransposeSemitones ?? 0);
      setTunerTransposeSemitones(semitones);
      if (userId) {
        toolPreferences.saveTuner(userId, {
          tunerTransposePartId: partId,
          tunerTransposeSemitones: semitones,
        });
      }
    },
    [partOptions, toolPreferences, userId],
  );

  const handleTunerReferenceA4Change = useCallback(
    (next: TunerReferenceA4Hz) => {
      setTunerReferenceA4Hz(next);
      if (userId) {
        toolPreferences.saveTuner(userId, { tunerReferenceA4Hz: next });
      }
    },
    [toolPreferences, userId],
  );

  return {
    referenceA4Hz: tunerReferenceA4Hz,
    semitones: tunerTransposeSemitones,
    partId: tunerTransposePartId,
    partOptions,
    changeReferenceA4: handleTunerReferenceA4Change,
    changeSemitones: handleTransposeSemitonesChange,
    changePart: handleTransposePartPresetChange,
  };
}
