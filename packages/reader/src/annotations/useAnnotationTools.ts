import { useCallback, useEffect, useRef, useState } from "react";
import {
  COVER_ANNOTATION_COLOR,
  COVER_STROKE_WIDTH,
  DEFAULT_TEXT_FONT_FAMILY,
  HIGHLIGHT_STROKE_WIDTH,
  LASER_DEFAULT_PRESET_ID,
  LASER_FADE_MS,
  LASER_FADE_OUT_MS,
  LASER_STROKE_WIDTH,
  NOTE_ANNOTATION_COLOR,
  PEN_COLOR_PRESETS,
  PEN_STROKE_WIDTH,
  TEXT_FONT_SIZE,
  clampStrokeWidth,
  formatPresetColor,
  normalizeTextFontFamily,
  parsePresetColor,
  resolvePresetAppearance,
  resolvePresetStroke,
  type AnnotationGeometry,
  type AnnotationType,
  type HighlightGeometry,
  type NormalizedPoint,
  type NoteGeometry,
  type ScoreAnnotation,
  type StrokeGeometry,
  type TextFontFamily,
  type TextGeometry,
} from "../format";
import {
  simplifyPenStrokeGeometry,
  simplifyStrokeGeometry,
  type CoverDrawMode,
  type HighlightStrokeMode,
} from "../geometry";
import type { LaserStroke } from "./AnnotationOverlay";
import type { ScoreAnnotationUpdate } from "./useAnnotationSession";

/** Preferências das ferramentas de anotação (cor, espessura, modo, fonte). */
export type AnnotationToolPreferences = {
  penPresetId: string;
  penStrokeWidth: number;
  highlightPresetId: string;
  highlightStrokeWidth: number;
  highlightStrokeMode: HighlightStrokeMode;
  coverStrokeWidth: number;
  coverDrawMode: CoverDrawMode;
  textPresetId: string;
  textFontSize: number;
  textFontFamily: TextFontFamily;
};

export const DEFAULT_ANNOTATION_TOOL_PREFERENCES: AnnotationToolPreferences = {
  penPresetId: PEN_COLOR_PRESETS[0]!.id,
  penStrokeWidth: PEN_STROKE_WIDTH.default,
  highlightPresetId: "yellow",
  highlightStrokeWidth: HIGHLIGHT_STROKE_WIDTH.default,
  highlightStrokeMode: "free",
  coverStrokeWidth: COVER_STROKE_WIDTH.default,
  coverDrawMode: "free",
  textPresetId: PEN_COLOR_PRESETS[0]!.id,
  textFontSize: TEXT_FONT_SIZE.default,
  textFontFamily: DEFAULT_TEXT_FONT_FAMILY,
};

/** Onde o app guarda as preferências; sem adaptador, ficam só na memória. */
export type AnnotationToolPreferencesAdapter = {
  load: () => AnnotationToolPreferences;
  /** Grava a alteração e devolve as preferências já normalizadas. */
  save: (patch: Partial<AnnotationToolPreferences>) => AnnotationToolPreferences;
};

export type TextAnnotationEditSession = {
  pageNumber: number;
  geometry: TextGeometry;
  colorPresetId: string;
  editingId?: string;
};

export type NoteAnnotationEditSession = {
  pageNumber: number;
  geometry: NoteGeometry;
  editingId?: string;
};

/** O que as ferramentas criam; o app completa com camada, autor etc. */
export type ScoreDraftBase = {
  pageNumber: number;
  type: AnnotationType;
  geometry: AnnotationGeometry;
  color: string;
};

export type UseAnnotationToolsOptions<T extends ScoreAnnotation> = {
  annotations: T[];
  /** Sem permissão de criar na camada em edição. */
  readOnly: boolean;
  inverted: boolean;
  /** Zoom/pan em andamento: fecha o editor de texto aberto. */
  isGesturing: boolean;
  preferences?: AnnotationToolPreferencesAdapter | null;
  addDraft: (base: ScoreDraftBase) => string | null | undefined;
  applyUpdate: (id: string, update: ScoreAnnotationUpdate) => T | null;
  recordUpdate: (before: T, after: T) => void;
  erase: (id: string) => void;
};

const NO_PREFERENCES: AnnotationToolPreferencesAdapter | null = null;

function isTextAnnotation(annotation: ScoreAnnotation | undefined): boolean {
  return (
    !!annotation &&
    annotation.type === "text" &&
    "content" in annotation.geometry
  );
}

function isNoteAnnotation(annotation: ScoreAnnotation | undefined): boolean {
  return (
    !!annotation &&
    annotation.type === "note" &&
    "body" in annotation.geometry &&
    !("content" in annotation.geometry)
  );
}

/**
 * Ferramentas de anotação: preferências, criação de rascunhos por ferramenta,
 * editores de texto e nota (com arrasto e desfazer) e o apontador laser.
 */
export function useAnnotationTools<T extends ScoreAnnotation>({
  annotations,
  readOnly,
  inverted,
  isGesturing,
  preferences: adapter = NO_PREFERENCES,
  addDraft,
  applyUpdate,
  recordUpdate,
  erase,
}: UseAnnotationToolsOptions<T>) {
  const [preferences, setPreferences] = useState<AnnotationToolPreferences>(
    () => adapter?.load() ?? DEFAULT_ANNOTATION_TOOL_PREFERENCES,
  );
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;

  const reloadPreferences = useCallback(() => {
    const current = adapterRef.current;
    if (current) setPreferences(current.load());
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<AnnotationToolPreferences>) => {
      const current = adapterRef.current;
      if (current) {
        setPreferences(current.save(patch));
        return;
      }
      setPreferences((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const setPenPreset = useCallback(
    (penPresetId: string) => updatePreferences({ penPresetId }),
    [updatePreferences],
  );
  const setPenStrokeWidth = useCallback(
    (width: number) =>
      updatePreferences({
        penStrokeWidth: clampStrokeWidth(width, PEN_STROKE_WIDTH),
      }),
    [updatePreferences],
  );
  const setHighlightPreset = useCallback(
    (highlightPresetId: string) => updatePreferences({ highlightPresetId }),
    [updatePreferences],
  );
  const setHighlightStrokeWidth = useCallback(
    (width: number) =>
      updatePreferences({
        highlightStrokeWidth: clampStrokeWidth(width, HIGHLIGHT_STROKE_WIDTH),
      }),
    [updatePreferences],
  );
  const setHighlightStrokeMode = useCallback(
    (highlightStrokeMode: HighlightStrokeMode) =>
      updatePreferences({ highlightStrokeMode }),
    [updatePreferences],
  );
  const setCoverStrokeWidth = useCallback(
    (width: number) =>
      updatePreferences({
        coverStrokeWidth: clampStrokeWidth(width, COVER_STROKE_WIDTH),
      }),
    [updatePreferences],
  );
  const setCoverDrawMode = useCallback(
    (coverDrawMode: CoverDrawMode) => updatePreferences({ coverDrawMode }),
    [updatePreferences],
  );
  const setTextStyle = useCallback(
    (style: {
      textPresetId: string;
      textFontSize: number;
      textFontFamily: TextFontFamily;
    }) => updatePreferences(style),
    [updatePreferences],
  );

  const penColor = resolvePresetAppearance(
    "stroke",
    preferences.penPresetId,
    inverted,
  ).stroke;
  const highlightColor = resolvePresetAppearance(
    "highlight",
    preferences.highlightPresetId,
    inverted,
  ).stroke;
  const laserColor = resolvePresetStroke(
    "stroke",
    LASER_DEFAULT_PRESET_ID,
    inverted,
  );

  // --- Traços, marca-texto e correção ---

  const completeStroke = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      if (readOnly) return;
      addDraft({
        pageNumber,
        type: "stroke",
        geometry: simplifyPenStrokeGeometry(geometry),
        color: formatPresetColor(preferences.penPresetId),
      });
    },
    [addDraft, preferences.penPresetId, readOnly],
  );

  const completeHighlight = useCallback(
    (pageNumber: number, geometry: StrokeGeometry | HighlightGeometry) => {
      if (readOnly) return;
      addDraft({
        pageNumber,
        type: "highlight",
        geometry:
          "points" in geometry ? simplifyStrokeGeometry(geometry) : geometry,
        color: formatPresetColor(preferences.highlightPresetId),
      });
    },
    [addDraft, preferences.highlightPresetId, readOnly],
  );

  const completeCover = useCallback(
    (pageNumber: number, geometry: StrokeGeometry | HighlightGeometry) => {
      if (readOnly) return;
      addDraft({
        pageNumber,
        type: "cover",
        geometry:
          "points" in geometry ? simplifyStrokeGeometry(geometry) : geometry,
        color: COVER_ANNOTATION_COLOR,
      });
    },
    [addDraft, readOnly],
  );

  // --- Texto ---

  const [textEditSession, setTextEditSession] =
    useState<TextAnnotationEditSession | null>(null);
  const textDragBeforeRef = useRef<T | null>(null);

  const placeText = useCallback(
    (pageNumber: number, point: NormalizedPoint) => {
      if (readOnly) return;
      setTextEditSession({
        pageNumber,
        colorPresetId: preferences.textPresetId,
        geometry: {
          x: point.x,
          y: point.y,
          content: "",
          fontSize: preferences.textFontSize,
          fontFamily: preferences.textFontFamily,
        },
      });
    },
    [
      preferences.textFontFamily,
      preferences.textFontSize,
      preferences.textPresetId,
      readOnly,
    ],
  );

  const selectText = useCallback(
    (annotation: T) => {
      if (!isTextAnnotation(annotation)) return;
      setTextEditSession({
        pageNumber: annotation.pageNumber,
        geometry: annotation.geometry as TextGeometry,
        editingId: annotation.id,
        colorPresetId:
          parsePresetColor(annotation.color) ?? preferences.textPresetId,
      });
    },
    [preferences.textPresetId],
  );

  const moveText = useCallback(
    (annotationId: string, point: NormalizedPoint) => {
      const current = annotations.find((a) => a.id === annotationId);
      if (!current || !isTextAnnotation(current)) return;
      if (textDragBeforeRef.current?.id !== annotationId) {
        textDragBeforeRef.current = current;
      }
      applyUpdate(annotationId, {
        geometry: {
          ...(current.geometry as TextGeometry),
          x: Math.min(1, Math.max(0, point.x)),
          y: Math.min(1, Math.max(0, point.y)),
        },
      });
    },
    [annotations, applyUpdate],
  );

  const finishTextDrag = useCallback(
    (annotationId: string) => {
      const before = textDragBeforeRef.current;
      textDragBeforeRef.current = null;
      if (!before || before.id !== annotationId) return;
      const after = annotations.find((a) => a.id === annotationId);
      if (
        !after ||
        JSON.stringify(after.geometry) === JSON.stringify(before.geometry)
      ) {
        return;
      }
      recordUpdate(before, after);
    },
    [annotations, recordUpdate],
  );

  const commitText = useCallback(
    (session: TextAnnotationEditSession) => {
      const color = formatPresetColor(session.colorPresetId);
      setTextEditSession(null);
      updatePreferences({
        textPresetId: session.colorPresetId,
        textFontSize: session.geometry.fontSize,
        textFontFamily: normalizeTextFontFamily(
          session.geometry.fontFamily ?? preferences.textFontFamily,
        ),
      });

      if (!session.editingId) {
        if (readOnly) return;
        addDraft({
          pageNumber: session.pageNumber,
          type: "text",
          geometry: session.geometry,
          color,
        });
        return;
      }

      const before = annotations.find((a) => a.id === session.editingId);
      const after = applyUpdate(session.editingId, {
        geometry: session.geometry,
        color,
      });
      if (before && after) recordUpdate(before, after);
    },
    [
      addDraft,
      annotations,
      applyUpdate,
      preferences.textFontFamily,
      readOnly,
      recordUpdate,
      updatePreferences,
    ],
  );

  const cloneText = useCallback(
    (session: TextAnnotationEditSession) => {
      if (readOnly) return;
      // Grava a original (com as mudanças em andamento) antes de copiar.
      commitText(session);

      // Um pouco para o lado; perto da margem direita, vai para a esquerda.
      const offset = 0.04;
      const x =
        session.geometry.x + offset <= 0.9
          ? session.geometry.x + offset
          : Math.max(0, session.geometry.x - offset);
      const geometry: TextGeometry = { ...session.geometry, x };
      const id = addDraft({
        pageNumber: session.pageNumber,
        type: "text",
        geometry,
        color: formatPresetColor(session.colorPresetId),
      });
      if (id) {
        setTextEditSession({
          pageNumber: session.pageNumber,
          colorPresetId: session.colorPresetId,
          geometry,
          editingId: id,
        });
      }
    },
    [addDraft, commitText, readOnly],
  );

  const cancelText = useCallback(() => setTextEditSession(null), []);

  useEffect(() => {
    if (!textEditSession || !isGesturing) return;
    if (textEditSession.geometry.content.trim()) {
      commitText(textEditSession);
    } else {
      cancelText();
    }
  }, [cancelText, commitText, isGesturing, textEditSession]);

  // --- Notas ---

  const [noteEditSession, setNoteEditSession] =
    useState<NoteAnnotationEditSession | null>(null);
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [noteDisplayOffsets, setNoteDisplayOffsets] = useState<
    Record<string, { dx: number; dy: number }>
  >({});
  const noteDragBeforeRef = useRef<T | null>(null);

  const clearNoteUi = useCallback((annotationId: string) => {
    setExpandedNoteIds((current) => {
      if (!current.has(annotationId)) return current;
      const next = new Set(current);
      next.delete(annotationId);
      return next;
    });
    setNoteDisplayOffsets((current) => {
      if (!(annotationId in current)) return current;
      const next = { ...current };
      delete next[annotationId];
      return next;
    });
    setFocusedNoteId((current) => (current === annotationId ? null : current));
  }, []);

  const toggleNoteExpanded = useCallback((annotationId: string) => {
    setExpandedNoteIds((current) => {
      const next = new Set(current);
      if (next.has(annotationId)) next.delete(annotationId);
      else next.add(annotationId);
      return next;
    });
    setFocusedNoteId(annotationId);
  }, []);

  const focusNote = useCallback((annotationId: string) => {
    setFocusedNoteId(annotationId);
  }, []);

  const editNote = useCallback((annotation: T) => {
    if (!isNoteAnnotation(annotation)) return;
    setNoteEditSession({
      pageNumber: annotation.pageNumber,
      geometry: annotation.geometry as NoteGeometry,
      editingId: annotation.id,
    });
    setFocusedNoteId(annotation.id);
  }, []);

  const moveNote = useCallback(
    (
      annotationId: string,
      point: NormalizedPoint,
      options: { persist: boolean },
    ) => {
      const current = annotations.find((a) => a.id === annotationId);
      if (!current || !isNoteAnnotation(current)) return;
      const geometry = current.geometry as NoteGeometry;

      if (options.persist) {
        if (noteDragBeforeRef.current?.id !== annotationId) {
          noteDragBeforeRef.current = current;
        }
        setNoteDisplayOffsets((offsets) => {
          if (!(annotationId in offsets)) return offsets;
          const next = { ...offsets };
          delete next[annotationId];
          return next;
        });
        applyUpdate(annotationId, {
          geometry: { ...geometry, x: point.x, y: point.y },
        });
        return;
      }

      setNoteDisplayOffsets((offsets) => ({
        ...offsets,
        [annotationId]: { dx: point.x - geometry.x, dy: point.y - geometry.y },
      }));
    },
    [annotations, applyUpdate],
  );

  const finishNoteDrag = useCallback(
    (annotationId: string, persist: boolean) => {
      const before = noteDragBeforeRef.current;
      noteDragBeforeRef.current = null;
      if (!persist || !before || before.id !== annotationId) return;
      const after = annotations.find((a) => a.id === annotationId);
      if (
        !after ||
        JSON.stringify(after.geometry) === JSON.stringify(before.geometry)
      ) {
        return;
      }
      recordUpdate(before, after);
    },
    [annotations, recordUpdate],
  );

  const placeNote = useCallback(
    (pageNumber: number, point: NormalizedPoint) => {
      if (readOnly) return;
      setNoteEditSession({
        pageNumber,
        geometry: { x: point.x, y: point.y, body: "" },
      });
    },
    [readOnly],
  );

  const commitNote = useCallback(
    (session: NoteAnnotationEditSession) => {
      setNoteEditSession(null);
      if (!session.editingId) {
        if (readOnly) return;
        addDraft({
          pageNumber: session.pageNumber,
          type: "note",
          geometry: session.geometry,
          color: NOTE_ANNOTATION_COLOR,
        });
        return;
      }
      const before = annotations.find((a) => a.id === session.editingId);
      const after = applyUpdate(session.editingId, {
        geometry: session.geometry,
      });
      if (before && after) recordUpdate(before, after);
    },
    [addDraft, annotations, applyUpdate, readOnly, recordUpdate],
  );

  const cancelNote = useCallback(() => setNoteEditSession(null), []);

  // --- Apagar ---

  const eraseAnnotation = useCallback(
    (annotationId: string) => {
      clearNoteUi(annotationId);
      erase(annotationId);
    },
    [clearNoteUi, erase],
  );

  const deleteEditingNote = useCallback(() => {
    const editingId = noteEditSession?.editingId;
    if (!editingId) return;
    eraseAnnotation(editingId);
    setNoteEditSession(null);
  }, [eraseAnnotation, noteEditSession?.editingId]);

  const deleteEditingText = useCallback(() => {
    const editingId = textEditSession?.editingId;
    if (!editingId) return;
    eraseAnnotation(editingId);
    setTextEditSession(null);
  }, [eraseAnnotation, textEditSession?.editingId]);

  // --- Laser ---

  const [laserStrokes, setLaserStrokes] = useState<LaserStroke[]>([]);
  const laserTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );

  const scheduleLaserTimeout = useCallback(
    (callback: () => void, delayMs: number) => {
      const timeoutId = setTimeout(() => {
        laserTimeoutsRef.current.delete(timeoutId);
        callback();
      }, delayMs);
      laserTimeoutsRef.current.add(timeoutId);
    },
    [],
  );

  const clearLaserStrokes = useCallback(() => {
    laserTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    laserTimeoutsRef.current.clear();
    setLaserStrokes([]);
  }, []);

  useEffect(() => {
    const timeouts = laserTimeoutsRef.current;
    return () => timeouts.forEach((timeoutId) => clearTimeout(timeoutId));
  }, []);

  const completeLaserStroke = useCallback(
    (pageNumber: number, geometry: StrokeGeometry) => {
      const id = crypto.randomUUID();
      setLaserStrokes((current) => [
        ...current,
        { id, pageNumber, geometry, color: laserColor },
      ]);
      scheduleLaserTimeout(() => {
        setLaserStrokes((current) =>
          current.map((item) =>
            item.id === id ? { ...item, fading: true } : item,
          ),
        );
        scheduleLaserTimeout(() => {
          setLaserStrokes((current) => current.filter((item) => item.id !== id));
        }, LASER_FADE_OUT_MS);
      }, LASER_FADE_MS);
    },
    [laserColor, scheduleLaserTimeout],
  );

  return {
    preferences,
    reloadPreferences,
    updatePreferences,
    setPenPreset,
    setPenStrokeWidth,
    setHighlightPreset,
    setHighlightStrokeWidth,
    setHighlightStrokeMode,
    setCoverStrokeWidth,
    setCoverDrawMode,
    setTextStyle,
    penColor,
    highlightColor,
    laserColor,
    laserStrokeWidth: LASER_STROKE_WIDTH,
    completeStroke,
    completeHighlight,
    completeCover,
    textEditSession,
    placeText,
    selectText,
    moveText,
    finishTextDrag,
    commitText,
    cloneText,
    cancelText,
    deleteEditingText,
    noteEditSession,
    expandedNoteIds,
    focusedNoteId,
    noteDisplayOffsets,
    clearNoteUi,
    toggleNoteExpanded,
    focusNote,
    editNote,
    moveNote,
    finishNoteDrag,
    placeNote,
    commitNote,
    cancelNote,
    deleteEditingNote,
    eraseAnnotation,
    laserStrokes,
    clearLaserStrokes,
    completeLaserStroke,
  };
}

export type AnnotationTools<T extends ScoreAnnotation> = ReturnType<
  typeof useAnnotationTools<T>
>;
