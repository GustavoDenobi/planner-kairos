import type { ScoreTocEntry, ScoreTocEntryInput } from '@kairos/reader/format';

export type PieceFileTocEntry = ScoreTocEntry & {
  organizationId: string;
  pieceFileId: string;
  createdAt: string;
  updatedAt: string;
};

export type CreatePieceFileTocEntryInput = ScoreTocEntryInput & { pieceFileId: string };

export type UpdatePieceFileTocEntryInput = Partial<ScoreTocEntryInput>;

export type ReorderPieceFileTocEntriesInput = {
  pieceFileId: string;
  orderedIds: string[];
};
