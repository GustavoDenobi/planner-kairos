import { isPdfColorMode, type PdfColorMode } from "@kairos/reader/ui/color-mode";
import { clampPartTransposeSemitones } from "@/domain/ensemble";
import {
  DEFAULT_TUNER_REFERENCE_A4_HZ,
  normalizeTunerReferenceA4Hz,
  type TunerReferenceA4Hz,
} from "@kairos/tools/tuner-reference-a4";
import {
  clampMetronomeBpm,
  DEFAULT_METRONOME_BEATS,
  DEFAULT_METRONOME_BPM,
  normalizeBeatsPerMeasure,
} from "@kairos/tools/metronome-engine";
import {
  clampStrokeWidth,
  COVER_STROKE_WIDTH,
  findPreset,
  HIGHLIGHT_STROKE_WIDTH,
  PEN_STROKE_WIDTH,
  TEXT_FONT_SIZE,
  normalizeTextFontFamily,
} from "@/domain/repertoire";
import {
  DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  type AnnotationToolPreferences,
} from "@kairos/reader/annotations";
import type { PauseBehavior } from "@kairos/reader/measures";
import type {
  CoverDrawMode,
  HighlightStrokeMode,
} from "@kairos/reader/geometry";

import type { PdfNavigationMode } from "@kairos/reader/viewport";
export type { PdfNavigationMode };

export type { AnnotationToolPreferences };

export type PdfReaderPreferences = {
  inverted: boolean;
  /** Modo de cor da partitura; `inverted` acompanha `colorMode === 'dark'`. */
  colorMode?: PdfColorMode;
  navigation: PdfNavigationMode;
  detectContent?: boolean;
  /** Na rolagem vertical, lê linha a linha. */
  lineByLine?: boolean;
  /** Linhas por toque na leitura linha a linha. */
  lineStep?: number;
  /** Quantos tempos antes do fim da linha o avanço automático passa à seguinte. */
  leadBeats?: number;
  /** Na rolagem automática, pinta o compasso que está tocando (padrão: sim). */
  highlightPlaying?: boolean;
  /** Na rolagem automática, o que acontece ao pausar (padrão: voltar ao começo). */
  pauseBehavior?: PauseBehavior;
  metronomeBpm?: number;
  metronomeBeatsPerMeasure?: number;
  metronomeVolume?: number;
  tunerTransposeSemitones?: number;
  tunerTransposePartId?: string | null;
  tunerReferenceA4Hz?: number;
  annotationTools?: AnnotationToolPreferences;
};

const STORAGE_KEY = "planner-kairos:pdf-reader";
const LEGACY_INVERT_KEY = "planner-kairos:pdf-invert";

export const DEFAULT_METRONOME_VOLUME = 0.8;

export { DEFAULT_ANNOTATION_TOOL_PREFERENCES };

/** Por padrão a próxima linha aparece um tempo antes do fim. */
const DEFAULT_LEAD_BEATS = 1;
const MAX_LEAD_BEATS = 8;
const MAX_LINE_STEP = 4;

const DEFAULT_PREFERENCES: PdfReaderPreferences = {
  inverted: false,
  colorMode: "light",
  navigation: "horizontal",
  detectContent: true,
  metronomeBpm: DEFAULT_METRONOME_BPM,
  metronomeBeatsPerMeasure: DEFAULT_METRONOME_BEATS,
  metronomeVolume: DEFAULT_METRONOME_VOLUME,
  annotationTools: DEFAULT_ANNOTATION_TOOL_PREFERENCES,
};

function storageKey(userId: string): string {
  return `${STORAGE_KEY}:${userId}`;
}

function legacyInvertKey(userId: string): string {
  return `${LEGACY_INVERT_KEY}:${userId}`;
}

function parseHighlightStrokeMode(
  value: unknown,
  legacyHorizontal?: boolean,
): HighlightStrokeMode {
  if (
    value === "free" ||
    value === "horizontal" ||
    value === "vertical" ||
    value === "rect"
  ) {
    return value;
  }
  return legacyHorizontal === true ? "horizontal" : "free";
}

function parseCoverDrawMode(value: unknown): CoverDrawMode {
  return parseHighlightStrokeMode(value);
}

function parseMetronomeVolume(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_METRONOME_VOLUME;
  }
  return Math.min(1, Math.max(0, value));
}

function parseWholeNumber(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : undefined;
}

function parseMetronomePreferences(
  parsed: Partial<PdfReaderPreferences>,
): Pick<
  PdfReaderPreferences,
  "metronomeBpm" | "metronomeBeatsPerMeasure" | "metronomeVolume"
> {
  return {
    metronomeBpm:
      typeof parsed.metronomeBpm === "number"
        ? clampMetronomeBpm(parsed.metronomeBpm)
        : DEFAULT_METRONOME_BPM,
    metronomeBeatsPerMeasure:
      typeof parsed.metronomeBeatsPerMeasure === "number"
        ? normalizeBeatsPerMeasure(parsed.metronomeBeatsPerMeasure)
        : DEFAULT_METRONOME_BEATS,
    metronomeVolume: parseMetronomeVolume(parsed.metronomeVolume),
  };
}

function parseAnnotationToolPreferences(
  parsed: Partial<PdfReaderPreferences>,
): AnnotationToolPreferences {
  const raw = parsed.annotationTools;
  const penPresetId =
    typeof raw?.penPresetId === "string" && raw.penPresetId.trim()
      ? findPreset("stroke", raw.penPresetId).id
      : DEFAULT_ANNOTATION_TOOL_PREFERENCES.penPresetId;
  const highlightPresetId =
    typeof raw?.highlightPresetId === "string" && raw.highlightPresetId.trim()
      ? findPreset("highlight", raw.highlightPresetId).id
      : DEFAULT_ANNOTATION_TOOL_PREFERENCES.highlightPresetId;
  const textPresetId =
    typeof raw?.textPresetId === "string" && raw.textPresetId.trim()
      ? findPreset("text", raw.textPresetId).id
      : DEFAULT_ANNOTATION_TOOL_PREFERENCES.textPresetId;

  return {
    penPresetId,
    penStrokeWidth: clampStrokeWidth(
      typeof raw?.penStrokeWidth === "number"
        ? raw.penStrokeWidth
        : DEFAULT_ANNOTATION_TOOL_PREFERENCES.penStrokeWidth,
      PEN_STROKE_WIDTH,
    ),
    highlightPresetId,
    highlightStrokeWidth: clampStrokeWidth(
      typeof raw?.highlightStrokeWidth === "number"
        ? raw.highlightStrokeWidth
        : DEFAULT_ANNOTATION_TOOL_PREFERENCES.highlightStrokeWidth,
      HIGHLIGHT_STROKE_WIDTH,
    ),
    highlightStrokeMode: parseHighlightStrokeMode(
      raw?.highlightStrokeMode,
      (raw as { highlightHorizontal?: boolean } | undefined)
        ?.highlightHorizontal,
    ),
    coverStrokeWidth: clampStrokeWidth(
      typeof raw?.coverStrokeWidth === "number"
        ? raw.coverStrokeWidth
        : DEFAULT_ANNOTATION_TOOL_PREFERENCES.coverStrokeWidth,
      COVER_STROKE_WIDTH,
    ),
    coverDrawMode: parseCoverDrawMode(raw?.coverDrawMode),
    textPresetId,
    textFontSize: clampStrokeWidth(
      typeof raw?.textFontSize === "number"
        ? raw.textFontSize
        : DEFAULT_ANNOTATION_TOOL_PREFERENCES.textFontSize,
      TEXT_FONT_SIZE,
    ),
    textFontFamily: normalizeTextFontFamily(
      raw?.textFontFamily ?? DEFAULT_ANNOTATION_TOOL_PREFERENCES.textFontFamily,
    ),
  };
}

export function loadPdfReaderPreferences(userId: string): PdfReaderPreferences {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PdfReaderPreferences>;
      return {
        inverted: parsed.inverted === true,
        colorMode: isPdfColorMode(parsed.colorMode)
          ? parsed.colorMode
          : parsed.inverted === true
            ? "dark"
            : "light",
        navigation:
          parsed.navigation === "horizontal" ? "horizontal" : "vertical",
        detectContent: parsed.detectContent !== false,
        lineByLine: parsed.lineByLine === true ? true : undefined,
        lineStep: parseWholeNumber(parsed.lineStep, 1, MAX_LINE_STEP),
        leadBeats: parseWholeNumber(parsed.leadBeats, 0, MAX_LEAD_BEATS),
        highlightPlaying: parsed.highlightPlaying === false ? false : undefined,
        pauseBehavior: parsed.pauseBehavior === "stay" ? "stay" : undefined,
        ...parseMetronomePreferences(parsed),
        // Validados em loadTunerTransposePreferences.
        tunerTransposeSemitones: parsed.tunerTransposeSemitones,
        tunerTransposePartId: parsed.tunerTransposePartId,
        tunerReferenceA4Hz: parsed.tunerReferenceA4Hz,
        annotationTools: parseAnnotationToolPreferences(parsed),
      };
    }

    const legacyInvert = localStorage.getItem(legacyInvertKey(userId));
    if (legacyInvert !== null) {
      return {
        ...DEFAULT_PREFERENCES,
        inverted: legacyInvert === "true",
        colorMode: legacyInvert === "true" ? "dark" : "light",
      };
    }

    return DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePdfReaderPreferences(
  userId: string,
  preferences: PdfReaderPreferences,
): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
  } catch {
    // ignore storage errors
  }
}

export function loadPdfInvertPreference(userId: string): boolean {
  return loadPdfReaderPreferences(userId).inverted;
}

export function savePdfInvertPreference(
  userId: string,
  inverted: boolean,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, {
    ...current,
    inverted,
    colorMode: inverted ? "dark" : "light",
  });
}

export function loadPdfNavigationPreference(userId: string): PdfNavigationMode {
  return loadPdfReaderPreferences(userId).navigation;
}

export function savePdfNavigationPreference(
  userId: string,
  navigation: PdfNavigationMode,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, { ...current, navigation });
}

export function loadLeadBeats(userId: string): number {
  return loadPdfReaderPreferences(userId).leadBeats ?? DEFAULT_LEAD_BEATS;
}

export function saveLeadBeats(userId: string, leadBeats: number): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, { ...current, leadBeats });
}

export function loadHighlightPlaying(userId: string): boolean {
  return loadPdfReaderPreferences(userId).highlightPlaying ?? true;
}

export function saveHighlightPlaying(
  userId: string,
  highlightPlaying: boolean,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, { ...current, highlightPlaying });
}

export function loadPauseBehavior(userId: string): PauseBehavior {
  return loadPdfReaderPreferences(userId).pauseBehavior ?? "return";
}

export function savePauseBehavior(
  userId: string,
  pauseBehavior: PauseBehavior,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, { ...current, pauseBehavior });
}

export function loadMetronomePreferences(
  userId: string,
): Pick<
  PdfReaderPreferences,
  "metronomeBpm" | "metronomeBeatsPerMeasure" | "metronomeVolume"
> {
  const preferences = loadPdfReaderPreferences(userId);
  return {
    metronomeBpm: preferences.metronomeBpm ?? DEFAULT_METRONOME_BPM,
    metronomeBeatsPerMeasure:
      preferences.metronomeBeatsPerMeasure ?? DEFAULT_METRONOME_BEATS,
    metronomeVolume: preferences.metronomeVolume ?? DEFAULT_METRONOME_VOLUME,
  };
}

export function loadTunerTransposePreferences(userId: string): {
  tunerTransposeSemitones: number;
  tunerTransposePartId: string | null;
  tunerReferenceA4Hz: TunerReferenceA4Hz;
} {
  const preferences = loadPdfReaderPreferences(userId);
  const partId = preferences.tunerTransposePartId;
  return {
    tunerTransposeSemitones: clampPartTransposeSemitones(
      preferences.tunerTransposeSemitones ?? 0,
    ),
    tunerTransposePartId:
      typeof partId === "string" && partId.length > 0 ? partId : null,
    tunerReferenceA4Hz: normalizeTunerReferenceA4Hz(
      preferences.tunerReferenceA4Hz ?? DEFAULT_TUNER_REFERENCE_A4_HZ,
    ),
  };
}

export function saveTunerTransposePreferences(
  userId: string,
  patch: Partial<
    Pick<
      PdfReaderPreferences,
      "tunerTransposeSemitones" | "tunerTransposePartId" | "tunerReferenceA4Hz"
    >
  >,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, {
    ...current,
    tunerTransposeSemitones:
      patch.tunerTransposeSemitones === undefined
        ? current.tunerTransposeSemitones
        : clampPartTransposeSemitones(patch.tunerTransposeSemitones),
    tunerTransposePartId:
      patch.tunerTransposePartId === undefined
        ? current.tunerTransposePartId
        : patch.tunerTransposePartId,
    tunerReferenceA4Hz:
      patch.tunerReferenceA4Hz === undefined
        ? current.tunerReferenceA4Hz
        : normalizeTunerReferenceA4Hz(patch.tunerReferenceA4Hz),
  });
}

export function saveMetronomePreferences(
  userId: string,
  patch: Partial<
    Pick<
      PdfReaderPreferences,
      "metronomeBpm" | "metronomeBeatsPerMeasure" | "metronomeVolume"
    >
  >,
): void {
  const current = loadPdfReaderPreferences(userId);
  savePdfReaderPreferences(userId, {
    ...current,
    ...patch,
  });
}

export function loadAnnotationToolPreferences(
  userId: string,
): AnnotationToolPreferences {
  return (
    loadPdfReaderPreferences(userId).annotationTools ??
    DEFAULT_ANNOTATION_TOOL_PREFERENCES
  );
}

export function saveAnnotationToolPreferences(
  userId: string,
  patch: Partial<AnnotationToolPreferences>,
): void {
  const current = loadPdfReaderPreferences(userId);
  const merged = {
    ...(current.annotationTools ?? DEFAULT_ANNOTATION_TOOL_PREFERENCES),
    ...patch,
  };
  savePdfReaderPreferences(userId, {
    ...current,
    annotationTools: {
      penPresetId: findPreset("stroke", merged.penPresetId).id,
      penStrokeWidth: clampStrokeWidth(merged.penStrokeWidth, PEN_STROKE_WIDTH),
      highlightPresetId: findPreset("highlight", merged.highlightPresetId).id,
      highlightStrokeWidth: clampStrokeWidth(
        merged.highlightStrokeWidth,
        HIGHLIGHT_STROKE_WIDTH,
      ),
      highlightStrokeMode: parseHighlightStrokeMode(merged.highlightStrokeMode),
      coverStrokeWidth: clampStrokeWidth(
        merged.coverStrokeWidth,
        COVER_STROKE_WIDTH,
      ),
      coverDrawMode: parseCoverDrawMode(merged.coverDrawMode),
      textPresetId: findPreset("text", merged.textPresetId).id,
      textFontSize: clampStrokeWidth(merged.textFontSize, TEXT_FONT_SIZE),
      textFontFamily: normalizeTextFontFamily(merged.textFontFamily),
    },
  });
}
