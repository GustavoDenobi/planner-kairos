import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LASER_FADE_MS,
  LASER_FADE_OUT_MS,
  PEN_STROKE_WIDTH,
  type ScoreAnnotation,
} from "../format";
import {
  DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  useAnnotationTools,
  type UseAnnotationToolsOptions,
} from "./useAnnotationTools";

const stroke = { points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }], strokeWidth: 0.002 };

function note(id: string): ScoreAnnotation {
  return {
    id,
    pageNumber: 1,
    layer: "personal",
    type: "note",
    geometry: { x: 0.2, y: 0.2, body: "oi" },
    color: "note",
  };
}

function text(id: string): ScoreAnnotation {
  return {
    id,
    pageNumber: 1,
    layer: "personal",
    type: "text",
    geometry: { x: 0.3, y: 0.3, content: "f", fontSize: 0.02 },
    color: "preset:blue",
  };
}

function setup(overrides: Partial<UseAnnotationToolsOptions<ScoreAnnotation>> = {}) {
  const options: UseAnnotationToolsOptions<ScoreAnnotation> = {
    annotations: [],
    readOnly: false,
    inverted: false,
    isGesturing: false,
    addDraft: vi.fn(() => "draft-1"),
    applyUpdate: vi.fn((id, update) => ({ ...text(id), ...update }) as ScoreAnnotation),
    recordUpdate: vi.fn(),
    erase: vi.fn(),
    ...overrides,
  };
  const hook = renderHook((props) => useAnnotationTools(props), {
    initialProps: options,
  });
  return { ...hook, options };
}

describe("useAnnotationTools", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("cria rascunho de caneta com a cor do preset", () => {
    const { result, options } = setup();
    act(() => result.current.completeStroke(2, stroke));
    expect(options.addDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        pageNumber: 2,
        type: "stroke",
        color: `preset:${DEFAULT_ANNOTATION_TOOL_PREFERENCES.penPresetId}`,
      }),
    );
  });

  it("não cria nada sem permissão", () => {
    const { result, options } = setup({ readOnly: true });
    act(() => {
      result.current.completeStroke(1, stroke);
      result.current.completeCover(1, stroke);
      result.current.placeText(1, { x: 0.5, y: 0.5 });
      result.current.placeNote(1, { x: 0.5, y: 0.5 });
    });
    expect(options.addDraft).not.toHaveBeenCalled();
    expect(result.current.textEditSession).toBeNull();
    expect(result.current.noteEditSession).toBeNull();
  });

  it("limita a espessura e grava pelo adaptador", () => {
    const save = vi.fn((patch) => ({
      ...DEFAULT_ANNOTATION_TOOL_PREFERENCES,
      ...patch,
    }));
    const { result } = setup({
      preferences: { load: () => DEFAULT_ANNOTATION_TOOL_PREFERENCES, save },
    });
    act(() => result.current.setPenStrokeWidth(999));
    expect(save).toHaveBeenCalledWith({ penStrokeWidth: PEN_STROKE_WIDTH.max });
    expect(result.current.preferences.penStrokeWidth).toBe(PEN_STROKE_WIDTH.max);
  });

  it("texto novo vira rascunho; texto existente vira alteração com desfazer", () => {
    const existing = text("t1");
    const { result, options } = setup({ annotations: [existing] });

    act(() => result.current.placeText(1, { x: 0.4, y: 0.4 }));
    const session = result.current.textEditSession!;
    act(() =>
      result.current.commitText({
        ...session,
        geometry: { ...session.geometry, content: "p" },
      }),
    );
    expect(options.addDraft).toHaveBeenCalledWith(
      expect.objectContaining({ type: "text", pageNumber: 1 }),
    );
    expect(result.current.textEditSession).toBeNull();

    act(() => result.current.selectText(existing));
    expect(result.current.textEditSession?.editingId).toBe("t1");
    act(() => result.current.commitText(result.current.textEditSession!));
    expect(options.applyUpdate).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ color: "preset:blue" }),
    );
    expect(options.recordUpdate).toHaveBeenCalledTimes(1);
  });

  it("gesto de zoom fecha o editor de texto vazio sem criar nada", () => {
    const { result, rerender, options } = setup();
    act(() => result.current.placeText(1, { x: 0.4, y: 0.4 }));
    rerender({ ...options, isGesturing: true });
    expect(result.current.textEditSession).toBeNull();
    expect(options.addDraft).not.toHaveBeenCalled();
  });

  it("arrastar nota registra um único desfazer ao soltar", () => {
    const original = note("n1");
    const moved: ScoreAnnotation = {
      ...original,
      geometry: { x: 0.6, y: 0.6, body: "oi" },
    };
    const { result, rerender, options } = setup({ annotations: [original] });

    act(() => result.current.moveNote("n1", { x: 0.5, y: 0.5 }, { persist: false }));
    expect(result.current.noteDisplayOffsets.n1).toBeDefined();

    act(() => result.current.moveNote("n1", { x: 0.6, y: 0.6 }, { persist: true }));
    expect(result.current.noteDisplayOffsets.n1).toBeUndefined();
    rerender({ ...options, annotations: [moved] });
    act(() => result.current.finishNoteDrag("n1", true));
    expect(options.recordUpdate).toHaveBeenCalledWith(original, moved);
  });

  it("apagar limpa o estado da nota", () => {
    const { result, options } = setup({ annotations: [note("n1")] });
    act(() => result.current.toggleNoteExpanded("n1"));
    expect(result.current.expandedNoteIds.has("n1")).toBe(true);
    act(() => result.current.eraseAnnotation("n1"));
    expect(result.current.expandedNoteIds.has("n1")).toBe(false);
    expect(result.current.focusedNoteId).toBeNull();
    expect(options.erase).toHaveBeenCalledWith("n1");
  });

  it("o traço do laser some depois do esmaecimento", () => {
    const { result } = setup();
    act(() => result.current.completeLaserStroke(1, stroke));
    expect(result.current.laserStrokes).toHaveLength(1);
    act(() => vi.advanceTimersByTime(LASER_FADE_MS));
    expect(result.current.laserStrokes[0]?.fading).toBe(true);
    act(() => vi.advanceTimersByTime(LASER_FADE_OUT_MS));
    expect(result.current.laserStrokes).toHaveLength(0);
  });
});
