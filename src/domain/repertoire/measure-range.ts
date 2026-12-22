/**
 * Trecho por compassos: os números como aparecem na partitura, contados dentro
 * do item do sumário (ou do começo do arquivo, sem item). 0 é a anacruse; sem
 * `end`, vai até o fim.
 */
export type MeasureRange = { start: number; end: number | null };

export function isValidMeasureRange(range: MeasureRange): boolean {
  return (
    Number.isInteger(range.start) &&
    range.start >= 0 &&
    (range.end === null || (Number.isInteger(range.end) && range.end >= range.start))
  );
}

export function measureRangeOf(source: {
  startMeasure?: number | null;
  endMeasure?: number | null;
}): MeasureRange | null {
  return source.startMeasure == null
    ? null
    : { start: source.startMeasure, end: source.endMeasure ?? null };
}

/** "c. 9–16", "c. 9" ou "c. 9 em diante". */
export function formatMeasureRange(range: MeasureRange): string {
  if (range.end === null) {
    return `c. ${range.start} em diante`;
  }
  return range.end === range.start ? `c. ${range.start}` : `c. ${range.start}–${range.end}`;
}
