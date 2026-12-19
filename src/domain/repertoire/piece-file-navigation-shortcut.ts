import type { ScoreShortcut, ScoreShortcutInput } from '@kairos/reader/format';

export type PdfNavigationShortcut = ScoreShortcut & {
  organizationId: string;
  pieceFileId: string;
  authorUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type CreatePdfNavigationShortcutInput = ScoreShortcutInput & { pieceFileId: string };

export type UpdatePdfNavigationShortcutInput = Partial<ScoreShortcutInput>;

export type ReorderPdfNavigationShortcutsInput = {
  pieceFileId: string;
  orderedIds: string[];
};
