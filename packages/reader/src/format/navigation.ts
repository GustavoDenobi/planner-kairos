/** Entrada do sumário de uma partitura. Posições vão de 0 a 1 na página. */
export type ScoreTocEntry = {
  id: string;
  label: string;
  sortOrder: number;
  targetPageNumber: number;
  targetX: number | null;
  targetY: number | null;
  endPageNumber: number | null;
};

export type ScoreTocEntryInput = {
  label: string;
  sortOrder?: number;
  targetPageNumber: number;
  targetX?: number | null;
  targetY?: number | null;
  endPageNumber?: number | null;
};

/** Botão desenhado na partitura (âncora) que leva a outro ponto dela (destino). */
export type ScoreShortcut = {
  id: string;
  label: string;
  color: string;
  sortOrder: number;
  targetPageNumber: number;
  targetX: number | null;
  targetY: number | null;
  anchorPageNumber: number | null;
  anchorX: number | null;
  anchorY: number | null;
};

export type ScoreShortcutInput = {
  label: string;
  color?: string;
  sortOrder?: number;
  targetPageNumber: number;
  targetX?: number | null;
  targetY?: number | null;
  anchorPageNumber?: number | null;
  anchorX?: number | null;
  anchorY?: number | null;
};
