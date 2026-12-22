import type { MeasureLayout } from '@kairos/reader/measures/layout';

export type LocalMeasureLayout = {
  pieceFileId: string;
  organizationId: string;
  /** O que aparece na partitura. */
  layout: MeasureLayout;
  /** O que estava no servidor na revisão `revision`: diz o que mudou aqui. */
  base: MeasureLayout;
  revision: number;
  /** Há mudança que ainda não chegou ao servidor. */
  pending: boolean;
};

export type OfflineMeasureLayoutStore = {
  get(pieceFileId: string): Promise<LocalMeasureLayout | null>;
  put(record: LocalMeasureLayout): Promise<void>;
  listPending(): Promise<LocalMeasureLayout[]>;
  clearAll(): Promise<void>;
};
