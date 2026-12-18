import type { ScoreAnnotation } from "../format";

/**
 * Agrupa por página reaproveitando a lista anterior das páginas que não
 * mudaram, para que só a página editada seja redesenhada.
 */
export function groupAnnotationsByPage<T extends ScoreAnnotation>(
  annotations: readonly T[],
  previous: ReadonlyMap<number, T[]>,
): Map<number, T[]> {
  const grouped = new Map<number, T[]>();
  for (const annotation of annotations) {
    const bucket = grouped.get(annotation.pageNumber);
    if (bucket) {
      bucket.push(annotation);
    } else {
      grouped.set(annotation.pageNumber, [annotation]);
    }
  }
  for (const [pageNumber, next] of grouped) {
    const prior = previous.get(pageNumber);
    if (
      prior?.length === next.length &&
      prior.every((annotation, index) => annotation === next[index])
    ) {
      grouped.set(pageNumber, prior);
    }
  }
  return grouped;
}
