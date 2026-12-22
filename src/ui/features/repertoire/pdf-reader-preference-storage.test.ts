import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_METRONOME_BEATS,
  DEFAULT_METRONOME_BPM,
} from "@kairos/tools/metronome-engine";
import {
  DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  DEFAULT_METRONOME_VOLUME,
  loadAnnotationToolPreferences,
  loadHighlightPlaying,
  loadLeadBeats,
  loadPauseBehavior,
  loadMetronomePreferences,
  loadPdfInvertPreference,
  loadPdfNavigationPreference,
  loadPdfReaderPreferences,
  saveAnnotationToolPreferences,
  saveHighlightPlaying,
  saveLeadBeats,
  savePauseBehavior,
  loadTunerTransposePreferences,
  saveMetronomePreferences,
  saveTunerTransposePreferences,
  savePdfInvertPreference,
  savePdfNavigationPreference,
  savePdfReaderPreferences,
} from "./pdf-reader-preference-storage";

const USER_ID = "user-test-123";

const DEFAULTS = {
  inverted: false,
  colorMode: "light" as const,
  navigation: "horizontal" as const,
  detectContent: true,
  metronomeBpm: DEFAULT_METRONOME_BPM,
  metronomeBeatsPerMeasure: DEFAULT_METRONOME_BEATS,
  metronomeVolume: DEFAULT_METRONOME_VOLUME,
  annotationTools: DEFAULT_ANNOTATION_TOOL_PREFERENCES,
};

afterEach(() => {
  localStorage.clear();
});

describe("pdf-reader-preference-storage", () => {
  it("defaults to horizontal navigation and no invert", () => {
    expect(loadPdfReaderPreferences(USER_ID)).toEqual(DEFAULTS);
  });

  it("persists combined preferences per user", () => {
    savePdfReaderPreferences(USER_ID, {
      inverted: true,
      navigation: "horizontal",
    });
    expect(loadPdfReaderPreferences(USER_ID)).toEqual({
      ...DEFAULTS,
      inverted: true,
      colorMode: "dark",
    });
  });

  it("keeps line by line reading when another preference is saved", () => {
    savePdfReaderPreferences(USER_ID, {
      ...DEFAULTS,
      navigation: "vertical",
      lineByLine: true,
      lineStep: 2,
    });
    saveLeadBeats(USER_ID, 3);
    saveMetronomePreferences(USER_ID, { metronomeBpm: 90 });

    const stored = loadPdfReaderPreferences(USER_ID);
    expect(stored.lineByLine).toBe(true);
    expect(stored.lineStep).toBe(2);
    expect(loadLeadBeats(USER_ID)).toBe(3);
  });

  it("anticipates one beat by default and accepts none", () => {
    expect(loadLeadBeats(USER_ID)).toBe(1);
    saveLeadBeats(USER_ID, 0);
    expect(loadLeadBeats(USER_ID)).toBe(0);
  });

  it("highlights the playing measure until turned off", () => {
    expect(loadHighlightPlaying(USER_ID)).toBe(true);
    saveHighlightPlaying(USER_ID, false);
    saveLeadBeats(USER_ID, 2);
    expect(loadHighlightPlaying(USER_ID)).toBe(false);
    saveHighlightPlaying(USER_ID, true);
    expect(loadHighlightPlaying(USER_ID)).toBe(true);
  });

  it("returns to the start on pause until changed", () => {
    expect(loadPauseBehavior(USER_ID)).toBe("return");
    savePauseBehavior(USER_ID, "stay");
    saveLeadBeats(USER_ID, 2);
    expect(loadPauseBehavior(USER_ID)).toBe("stay");
    savePauseBehavior(USER_ID, "return");
    expect(loadPauseBehavior(USER_ID)).toBe("return");
  });

  it("updates invert without resetting navigation", () => {
    savePdfNavigationPreference(USER_ID, "horizontal");
    savePdfInvertPreference(USER_ID, true);

    expect(loadPdfInvertPreference(USER_ID)).toBe(true);
    expect(loadPdfNavigationPreference(USER_ID)).toBe("horizontal");
  });

  it("isolates preferences between users", () => {
    savePdfReaderPreferences("user-a", {
      inverted: true,
      navigation: "horizontal",
    });
    savePdfReaderPreferences("user-b", {
      inverted: false,
      navigation: "vertical",
    });

    expect(loadPdfReaderPreferences("user-a").navigation).toBe("horizontal");
    expect(loadPdfReaderPreferences("user-b").inverted).toBe(false);
  });

  it("persists sepia and dim color modes", () => {
    savePdfReaderPreferences(USER_ID, {
      inverted: false,
      colorMode: "sepia",
      navigation: "horizontal",
    });
    expect(loadPdfReaderPreferences(USER_ID).colorMode).toBe("sepia");
    savePdfReaderPreferences(USER_ID, {
      inverted: false,
      colorMode: "dim",
      navigation: "horizontal",
    });
    expect(loadPdfReaderPreferences(USER_ID).colorMode).toBe("dim");
  });

  it("migrates legacy invert-only storage", () => {
    localStorage.setItem(`planner-kairos:pdf-invert:${USER_ID}`, "true");
    expect(loadPdfReaderPreferences(USER_ID)).toEqual({
      ...DEFAULTS,
      inverted: true,
      colorMode: "dark",
    });
  });

  it("persists metronome preferences and clamps invalid values", () => {
    savePdfReaderPreferences(USER_ID, {
      inverted: false,
      navigation: "vertical",
      metronomeBpm: 999,
      metronomeBeatsPerMeasure: 9,
      metronomeVolume: 2,
    });

    expect(loadPdfReaderPreferences(USER_ID)).toEqual({
      ...DEFAULTS,
      inverted: false,
      navigation: "vertical",
      metronomeBpm: 208,
      metronomeBeatsPerMeasure: 1,
      metronomeVolume: 1,
    });
  });

  it("updates metronome preferences without resetting navigation", () => {
    savePdfNavigationPreference(USER_ID, "horizontal");
    saveMetronomePreferences(USER_ID, {
      metronomeBpm: 96,
      metronomeBeatsPerMeasure: 3,
      metronomeVolume: 0.5,
    });

    expect(loadMetronomePreferences(USER_ID)).toEqual({
      metronomeBpm: 96,
      metronomeBeatsPerMeasure: 3,
      metronomeVolume: 0.5,
    });
    expect(loadPdfNavigationPreference(USER_ID)).toBe("horizontal");
  });

  it("keeps the tuner settings when read again and when another preference is saved", () => {
    saveTunerTransposePreferences("user-1", { tunerReferenceA4Hz: 442 });
    saveTunerTransposePreferences("user-1", {
      tunerTransposeSemitones: 2,
      tunerTransposePartId: "clarinet",
    });
    saveMetronomePreferences("user-1", { metronomeBpm: 90 });

    expect(loadTunerTransposePreferences("user-1")).toEqual({
      tunerReferenceA4Hz: 442,
      tunerTransposeSemitones: 2,
      tunerTransposePartId: "clarinet",
    });
  });

  it("persists any beats-per-measure from 1 to 8", () => {
    saveMetronomePreferences(USER_ID, {
      metronomeBeatsPerMeasure: 8,
    });

    expect(loadMetronomePreferences(USER_ID).metronomeBeatsPerMeasure).toBe(8);
  });

  it("persists annotation tool preferences and clamps invalid values", () => {
    saveAnnotationToolPreferences(USER_ID, {
      penPresetId: "unknown",
      penStrokeWidth: 999,
      highlightPresetId: "pink",
      highlightStrokeWidth: 0.001,
    });

    expect(loadAnnotationToolPreferences(USER_ID)).toEqual({
      penPresetId: DEFAULT_ANNOTATION_TOOL_PREFERENCES.penPresetId,
      penStrokeWidth: 0.008,
      highlightPresetId: "pink",
      highlightStrokeWidth: 0.005,
      highlightStrokeMode: "free",
      coverStrokeWidth: DEFAULT_ANNOTATION_TOOL_PREFERENCES.coverStrokeWidth,
      coverDrawMode: "free",
      textPresetId: DEFAULT_ANNOTATION_TOOL_PREFERENCES.textPresetId,
      textFontSize: DEFAULT_ANNOTATION_TOOL_PREFERENCES.textFontSize,
      textFontFamily: DEFAULT_ANNOTATION_TOOL_PREFERENCES.textFontFamily,
    });
  });

  it("updates annotation tool preferences without resetting navigation", () => {
    savePdfNavigationPreference(USER_ID, "vertical");
    saveAnnotationToolPreferences(USER_ID, {
      penPresetId: "red",
      penStrokeWidth: 0.004,
    });

    expect(loadAnnotationToolPreferences(USER_ID)).toMatchObject({
      penPresetId: "red",
      penStrokeWidth: 0.004,
      highlightPresetId: DEFAULT_ANNOTATION_TOOL_PREFERENCES.highlightPresetId,
    });
    expect(loadPdfNavigationPreference(USER_ID)).toBe("vertical");
  });
});
