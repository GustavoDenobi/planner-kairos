import { buildMeasureMap, type MeasureMapTocEntry, type SystemMeasures } from '../render/measure-map';
import { paperOrder, type PaperMeasure } from '../render/performance-order';
import { bandsWithBoundaries } from '../render/system-bands';
import type { MeasureLayout } from './measure-layout';
import { unpackSystems } from './system-map';

/**
 * Trecho por compassos: os números, contados dentro do item do Sumário (null:
 * do começo do arquivo). 0 é a anacruse; sem `end`, vai até o fim do item.
 */
export type MeasureExcerpt = {
  tocEntryId: string | null;
  start: number;
  end: number | null;
};

/** Um pedaço da partitura com contagem própria, para escolher compassos nele. */
export type MeasureSection = {
  tocEntryId: string | null;
  label: string | null;
  first: number;
  last: number;
  measures: PaperMeasure[];
};

/** Os compassos numerados de uma partitura, fora do leitor (só com o que foi gravado). */
export function measureMapOf(
  layout: MeasureLayout,
  tocEntries: readonly MeasureMapTocEntry[],
): Map<number, SystemMeasures[]> {
  const pages = Object.keys(layout.systems).map(Number);
  return buildMeasureMap({
    numPages: Math.max(0, ...pages),
    bandsFor: (page) => {
      const systems = layout.systems[page];
      return systems === undefined
        ? undefined
        : bandsWithBoundaries(unpackSystems(systems ?? []), layout.boundaries[page]);
    },
    barsFor: (page, index, band) => layout.bars[`${page}:${index}`] ?? band.bars ?? [],
    tocEntries,
    changeFor: (page, index, measure) => layout.measures[`${page}:${index}:${measure}`],
  });
}

/** Os compassos numerados do item, até começar o próximo. */
function sectionMeasures(
  map: Map<number, SystemMeasures[]>,
  paper: readonly PaperMeasure[],
  tocEntryId: string | null,
): PaperMeasure[] {
  const from =
    tocEntryId === null
      ? 0
      : paper.findIndex(
          (measure) =>
            measure.startsItem &&
            map
              .get(measure.pageNumber)
              ?.[measure.index]?.tocEntries.some((entry) => entry.id === tocEntryId),
        );
  if (from < 0) return [];
  const next = paper.findIndex((measure, index) => index > from && measure.startsItem);
  return paper
    .slice(from, next < 0 ? undefined : next)
    .filter((measure) => measure.info?.number != null);
}

const lastNumber = (measure: PaperMeasure) => measure.info!.number! + measure.info!.span - 1;

/** Onde dá para escolher compassos: cada item do Sumário, ou o arquivo todo, sem Sumário. */
export function measureSections(
  layout: MeasureLayout,
  tocEntries: readonly MeasureMapTocEntry[],
): MeasureSection[] {
  const map = measureMapOf(layout, tocEntries);
  const paper = paperOrder(map);
  const items: readonly { id: string | null; label: string | null }[] =
    tocEntries.length > 0 ? tocEntries : [{ id: null, label: null }];
  return items.flatMap(({ id, label }) => {
    const measures = sectionMeasures(map, paper, id);
    if (measures.length === 0) return [];
    return [
      {
        tocEntryId: id,
        label,
        first: measures[0]!.info!.number!,
        last: lastNumber(measures[measures.length - 1]!),
        measures,
      },
    ];
  });
}

const inRange = (measures: readonly PaperMeasure[], start: number, end: number | null) =>
  measures.filter(
    (measure) => lastNumber(measure) >= start && (end === null || measure.info!.number! <= end),
  );

/** Páginas de um intervalo digitado; null quando ele não existe no item. */
export function measureRangePages(
  section: MeasureSection,
  start: number,
  end: number | null,
): { startPage: number; endPage: number } | null {
  if (!Number.isInteger(start) || start < section.first || start > section.last) return null;
  if (end !== null && (!Number.isInteger(end) || end < start || end > section.last)) return null;
  const found = inRange(section.measures, start, end);
  if (found.length === 0) return null;
  return {
    startPage: found[0]!.pageNumber,
    endPage: found[found.length - 1]!.pageNumber,
  };
}

/** Os compassos do trecho na partitura aberta; vazio se o começo não existe mais. */
export function excerptMeasures(
  map: Map<number, SystemMeasures[]>,
  paper: readonly PaperMeasure[],
  excerpt: MeasureExcerpt,
): PaperMeasure[] {
  return inRange(sectionMeasures(map, paper, excerpt.tocEntryId), excerpt.start, excerpt.end);
}
