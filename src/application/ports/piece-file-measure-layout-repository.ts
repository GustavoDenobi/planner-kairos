import type { MeasureLayout } from '@kairos/reader/measures/layout';

/** Os ajustes de compassos de uma partitura, como estão no servidor. */
export type SharedMeasureLayout = {
  layout: MeasureLayout;
  /** Sobe a cada gravação; 0 = ainda não há ajuste no servidor. */
  revision: number;
};

export type SaveMeasureLayoutResult =
  | { status: 'saved'; revision: number }
  /** Outra pessoa gravou depois da revisão informada. */
  | { status: 'conflict'; current: SharedMeasureLayout }
  /** O usuário não pode ajustar esta partitura. */
  | { status: 'forbidden' };

/** Falha de rede, de sessão ou do servidor lança erro: a mudança continua na fila. */
export type PieceFileMeasureLayoutRepository = {
  get(organizationId: string, pieceFileId: string): Promise<SharedMeasureLayout>;
  save(
    organizationId: string,
    pieceFileId: string,
    layout: MeasureLayout,
    baseRevision: number,
  ): Promise<SaveMeasureLayoutResult>;
};
