import { useCallback, useEffect, useMemo, useState } from "react";
import {
  clampPartTransposeSemitones,
  formatTransposeKeyWithSemitones,
  transposeKeyPitchClass,
} from "@/domain/ensemble";
import type { PieceFilePartLink } from "@/domain/repertoire";
import {
  loadTunerTransposePreferences,
  saveTunerTransposePreferences,
} from "@/ui/features/repertoire/pdf-reader-preference-storage";
import type { PdfViewerTransposePartOption } from "@/ui/features/repertoire/PdfViewerTranspositionModal";
import { inferDefaultTunerTransposeFromFilePartLinks } from "@/ui/features/repertoire/transpose-part-options";
import {
  DEFAULT_TUNER_REFERENCE_A4_HZ,
  type TunerReferenceA4Hz,
} from "@/ui/features/repertoire/tuner-reference-a4";

/** Transposição e afinação de referência do afinador do leitor. */
export function useReaderTransposition({
  fileKey,
  userId,
  transposePartOptions,
  filePartLinks,
}: {
  /** Muda quando o arquivo muda: deduz de novo a transposição pela parte. */
  fileKey: string;
  userId: string | null;
  transposePartOptions: PdfViewerTransposePartOption[];
  filePartLinks: PieceFilePartLink[];
}) {
  const [tunerTransposeSemitones, setTunerTransposeSemitones] = useState(0);
  const [tunerTransposePartId, setTunerTransposePartId] = useState<
    string | null
  >(null);
  const [tunerReferenceA4Hz, setTunerReferenceA4Hz] =
    useState<TunerReferenceA4Hz>(DEFAULT_TUNER_REFERENCE_A4_HZ);

  useEffect(() => {
    if (!userId) {
      setTunerTransposeSemitones(0);
      setTunerTransposePartId(null);
      setTunerReferenceA4Hz(DEFAULT_TUNER_REFERENCE_A4_HZ);
      return;
    }
    const preferences = loadTunerTransposePreferences(userId);
    setTunerTransposeSemitones(preferences.tunerTransposeSemitones);
    setTunerTransposePartId(preferences.tunerTransposePartId);
    setTunerReferenceA4Hz(preferences.tunerReferenceA4Hz);
  }, [userId]);

  useEffect(() => {
    if (!userId || !tunerTransposePartId || transposePartOptions.length === 0) {
      return;
    }
    if (
      transposePartOptions.some((option) => option.id === tunerTransposePartId)
    ) {
      return;
    }
    setTunerTransposePartId(null);
    saveTunerTransposePreferences(userId, { tunerTransposePartId: null });
  }, [transposePartOptions, tunerTransposePartId, userId]);

  useEffect(() => {
    const inferred = inferDefaultTunerTransposeFromFilePartLinks(
      filePartLinks,
      transposePartOptions,
    );
    if (inferred) {
      const semitones = clampPartTransposeSemitones(inferred.semitones);
      setTunerTransposePartId(inferred.partId);
      setTunerTransposeSemitones(semitones);
      return;
    }
    setTunerTransposePartId(null);
    setTunerTransposeSemitones(0);
  }, [filePartLinks, transposePartOptions, fileKey]);

  const handleTransposeSemitonesChange = useCallback(
    (nextSemitones: number) => {
      const clamped = clampPartTransposeSemitones(nextSemitones);
      setTunerTransposeSemitones(clamped);
      if (userId) {
        saveTunerTransposePreferences(userId, {
          tunerTransposeSemitones: clamped,
        });
      }
    },
    [userId],
  );

  const handleTransposePartPresetChange = useCallback(
    (partId: string | null) => {
      setTunerTransposePartId(partId);
      if (partId === null) {
        setTunerTransposeSemitones(0);
        if (userId) {
          saveTunerTransposePreferences(userId, {
            tunerTransposePartId: null,
            tunerTransposeSemitones: 0,
          });
        }
        return;
      }

      const part = transposePartOptions.find((option) => option.id === partId);
      const semitones = clampPartTransposeSemitones(
        part?.defaultTransposeSemitones ?? 0,
      );
      setTunerTransposeSemitones(semitones);
      if (userId) {
        saveTunerTransposePreferences(userId, {
          tunerTransposePartId: partId,
          tunerTransposeSemitones: semitones,
        });
      }
    },
    [transposePartOptions, userId],
  );

  const tunerTransposePartName = useMemo(() => {
    if (!tunerTransposePartId) {
      return null;
    }
    return (
      transposePartOptions.find((option) => option.id === tunerTransposePartId)
        ?.name ?? null
    );
  }, [tunerTransposePartId, transposePartOptions]);

  const isTransposeActive =
    tunerTransposeSemitones !== 0 || tunerTransposePartId !== null;

  const handleTunerReferenceA4Change = useCallback(
    (next: TunerReferenceA4Hz) => {
      setTunerReferenceA4Hz(next);
      if (userId) {
        saveTunerTransposePreferences(userId, { tunerReferenceA4Hz: next });
      }
    },
    [userId],
  );

  const transposeButtonLabel = useMemo(() => {
    if (!isTransposeActive) {
      return "Transpor";
    }
    return `Transpor: ${transposeKeyPitchClass(tunerTransposeSemitones)}`;
  }, [isTransposeActive, tunerTransposeSemitones]);

  const transposeCompactLabel = useMemo(() => {
    if (!isTransposeActive) {
      return transposeKeyPitchClass(0);
    }
    return transposeKeyPitchClass(tunerTransposeSemitones);
  }, [isTransposeActive, tunerTransposeSemitones]);

  const transposeButtonHint = useMemo(() => {
    if (!isTransposeActive) {
      return "Transpor";
    }
    const keyLabel = formatTransposeKeyWithSemitones(tunerTransposeSemitones);
    if (tunerTransposePartName) {
      return `${keyLabel} — ${tunerTransposePartName}`;
    }
    return keyLabel;
  }, [isTransposeActive, tunerTransposePartName, tunerTransposeSemitones]);

  return {
    semitones: tunerTransposeSemitones,
    partId: tunerTransposePartId,
    referenceA4Hz: tunerReferenceA4Hz,
    isActive: isTransposeActive,
    buttonLabel: transposeButtonLabel,
    compactLabel: transposeCompactLabel,
    buttonHint: transposeButtonHint,
    changeSemitones: handleTransposeSemitonesChange,
    changePart: handleTransposePartPresetChange,
    changeReferenceA4: handleTunerReferenceA4Change,
  };
}
