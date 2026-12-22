// Compassos na leitura linha a linha: numeração, ajuste à mão, saltos e avanço
// automático com o metrônomo. Cada app só diz onde guardar os ajustes.
export * from './measure-layout';
export * from './useMeasureLayout';
export * from './useAutoSavedMeasureLayout';
export * from './useMeasureReading';
export * from './MeasureReading';
export type { MeasureExcerpt } from './excerpt';
export type { BeatSource, PauseBehavior } from './useAutoAdvance';
