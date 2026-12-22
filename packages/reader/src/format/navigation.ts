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
