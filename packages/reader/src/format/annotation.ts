export type AnnotationLayer = 'personal' | 'section' | 'directed';

export type AnnotationType = 'stroke' | 'highlight' | 'text' | 'cover' | 'note';

export type NormalizedPoint = {
  x: number;
  y: number;
};

export type StrokeGeometry = {
  points: NormalizedPoint[];
  strokeWidth: number;
};

export type HighlightGeometry = {
  x: number;
  y: number;
  width: number;
  height: number;
};

import type { TextFontFamily } from './text-font-families';

export type TextFontWeight = 'bold';
export type TextFontStyle = 'italic';
export type { TextFontFamily };

export type TextGeometry = {
  x: number;
  y: number;
  content: string;
  fontSize: number;
  fontFamily?: TextFontFamily;
  fontWeight?: TextFontWeight;
  fontStyle?: TextFontStyle;
};

export type NoteGeometry = {
  x: number;
  y: number;
  title?: string;
  body: string;
};

export type AnnotationGeometry = StrokeGeometry | HighlightGeometry | TextGeometry | NoteGeometry;

export const TEXT_ANNOTATION_MAX_LENGTH = 200;
export const NOTE_TITLE_MAX_LENGTH = 80;
export const NOTE_BODY_MAX_LENGTH = 4000;
/** Stored color token; the marker uses the annotation layer color. */
export const NOTE_ANNOTATION_COLOR = 'note';

/** Versão do formato de anotação compartilhado entre os apps. */
export const ANNOTATION_FORMAT_VERSION = 1;

/**
 * Anotação no formato do leitor, independente de onde o PDF veio.
 * Cada app estende com seus próprios campos (organização, arquivo, autor…).
 */
export type ScoreAnnotation = {
  id: string;
  pageNumber: number;
  layer: AnnotationLayer;
  type: AnnotationType;
  geometry: AnnotationGeometry;
  color: string;
  /** Naipe da camada "section" (quando o app tem naipes). */
  sectionId?: string | null;
  /** Conjunto da camada "directed" (quando o app tem conjuntos dirigidos). */
  annotationSetId?: string | null;
  /** ISO 8601; usado como data de modificação na exportação. */
  updatedAt?: string;
};

/** Stored color token for opaque paper-tone cover annotations. */
export const COVER_ANNOTATION_COLOR = 'paper';

export const ANNOTATION_COLORS = {
  personal: '#2563eb',
  section: '#e11a37',
  directed: '#9333ea',
} as const;

/** Light mode: soft yellow applied with multiply — tints paper, preserves ink. */
export const HIGHLIGHT_COLORS = {
  personal: '#fde68a',
  section: '#4ade80',
  directed: '#c4b5fd',
} as const;

/** Dark mode (inverted PDF): inverted hue, applied with screen — subtle lighten, preserves ink. */
export const HIGHLIGHT_COLORS_INVERTED = {
  personal: '#0a2fff',
  section: '#b5217f',
  directed: '#6c2a02',
} as const;

export function resolveHighlightColor(layer: AnnotationLayer, inverted: boolean): string {
  const palette = inverted ? HIGHLIGHT_COLORS_INVERTED : HIGHLIGHT_COLORS;
  return palette[layer];
}
