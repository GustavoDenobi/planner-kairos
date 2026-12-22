import type * as pdfjs from "pdfjs-dist";
import { samplePageInk, type InkSample } from "./content-bounds";
import { schedulePageWork } from "./page-work-queue";

/**
 * One system (a "line" of music) on a page, in page-height units (0–1).
 * `top`/`bottom` cut through the blank space between systems, so notes above
 * or below the staff stay with it; `staffTop`/`staffBottom` are the outer
 * staff lines.
 */
export type SystemBand = {
  top: number;
  bottom: number;
  staffTop: number;
  staffBottom: number;
  /**
   * Barras de compasso dentro do sistema, em fração da largura da página, sem
   * a barra que fecha a linha: n barras são n + 1 compassos. Ausente quando
   * não deu para procurar (sistema ajustado à mão).
   */
  bars?: number[];
  /** Onde a pauta começa e termina, em fração da largura. */
  staffLeft?: number;
  staffRight?: number;
  /** Primeira e última linha com tinta no sistema (o que precisa caber na tela). */
  contentTop?: number;
  contentBottom?: number;
};

/** Altura do que tem tinta num sistema, em fração da altura da página. */
export function bandContentHeight(band: SystemBand): number {
  return (band.contentBottom ?? band.bottom) - (band.contentTop ?? band.top);
}

/** Width the page is sampled at for system detection: staff lines need ~5 px apart. */
export const SYSTEM_SAMPLE_WIDTH_PX = 800;

/** Ink gaps this short (px) do not break a horizontal run (scan noise, thin breaks). */
const RUN_GAP_TOLERANCE = 2;
/** A staff line row runs at least this share of the page's longest run... */
const STAFF_LINE_SHARE_OF_LONGEST = 0.3;
/** ...and at least this share of the page width. */
const STAFF_LINE_MIN_WIDTH_SHARE = 0.12;
/** Lines closer than this many staff spaces belong to the same staff. */
const SAME_STAFF_GAP = 1.6;
/** A group needs this many lines to count as a staff (one may be lost to noise). */
const MIN_STAFF_LINES = 3;
/** Staff spaces are tiny next to the page; wider "spaces" mean one-line staves. */
const MAX_STAFF_SPACE_SHARE = 0.025;
/** A one-line staff is crossed by barlines reaching this far (px) above and below. */
const BARLINE_REACH = 3;
/** ...and needs at least this many of them (rules out volta brackets and dotted leaders). */
const MIN_CROSSINGS = 2;
/** Vertical ink gaps this short (px) do not break a barline that joins staves. */
const BARLINE_GAP_TOLERANCE = 1;
/** Staves further apart than this many staff spaces are never one system. */
const MAX_JOINED_STAFF_GAP = 14;

type Staff = { top: number; bottom: number };

/** Longest horizontal ink run per row, tolerating short gaps. */
function longestRuns(sample: InkSample): Uint32Array {
  const { ink, width, height } = sample;
  const runs = new Uint32Array(height);
  for (let y = 0; y < height; y += 1) {
    let best = 0;
    let start = -1;
    let lastInk = -1;
    for (let x = 0; x < width; x += 1) {
      if (!ink[y * width + x]) continue;
      if (start < 0 || x - lastInk - 1 > RUN_GAP_TOLERANCE) start = x;
      lastInk = x;
      best = Math.max(best, x - start + 1);
    }
    runs[y] = best;
  }
  return runs;
}

/** Rows that belong to a staff line (long horizontal runs). */
function staffLineMask(sample: InkSample): Uint8Array {
  const runs = longestRuns(sample);
  let longest = 0;
  for (const run of runs) longest = Math.max(longest, run);
  const threshold = Math.max(
    longest * STAFF_LINE_SHARE_OF_LONGEST,
    sample.width * STAFF_LINE_MIN_WIDTH_SHARE,
  );
  const mask = new Uint8Array(sample.height);
  for (let y = 0; y < sample.height; y += 1) mask[y] = runs[y]! >= threshold ? 1 : 0;
  return mask;
}

/** Centers of horizontal lines long enough to be staff lines. */
function staffLineRows(sample: InkSample, mask = staffLineMask(sample)): number[] {
  const lines: number[] = [];
  let start = -1;
  for (let y = 0; y <= sample.height; y += 1) {
    const isLine = y < sample.height && mask[y] === 1;
    if (isLine && start < 0) start = y;
    if (!isLine && start >= 0) {
      lines.push((start + y - 1) / 2);
      start = -1;
    }
  }
  return lines;
}

/** Columns where ink crosses the line, reaching above and below it. */
function crossings(sample: InkSample, line: number): number {
  const { ink, width, height } = sample;
  const y = Math.round(line);
  if (y - BARLINE_REACH < 0 || y + BARLINE_REACH >= height) return 0;
  let count = 0;
  let previous = false;
  for (let x = 0; x < width; x += 1) {
    let crossed = true;
    for (let dy = -BARLINE_REACH; dy <= BARLINE_REACH && crossed; dy += 1) {
      crossed = ink[(y + dy) * width + x] === 1;
    }
    if (crossed && !previous) count += 1;
    previous = crossed;
  }
  return count;
}

function singleLineStaves(sample: InkSample, lines: number[]): Staff[] {
  return lines
    .filter((line) => crossings(sample, line) >= MIN_CROSSINGS)
    .map((line) => ({ top: line, bottom: line }));
}

/** Groups lines into staves; single-line (percussion) staves when no 5-line staff exists. */
function groupStaves(sample: InkSample, lines: number[]): { staves: Staff[]; space: number } {
  if (lines.length === 0) return { staves: [], space: 0 };
  const gaps = lines.slice(1).map((line, index) => line - lines[index]!);
  const sorted = [...gaps].sort((a, b) => a - b);
  // Inside a part, intra-staff gaps outnumber gaps between staves 4 to 1.
  const space = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.25)]! : 0;
  if (space > sample.height * MAX_STAFF_SPACE_SHARE) {
    return { staves: singleLineStaves(sample, lines), space: 0 };
  }
  const groups: number[][] = [[lines[0]!]];
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]! - lines[index - 1]! <= space * SAME_STAFF_GAP) {
      groups[groups.length - 1]!.push(lines[index]!);
    } else {
      groups.push([lines[index]!]);
    }
  }
  const full = groups.filter((group) => group.length >= MIN_STAFF_LINES);
  if (full.length > 0) {
    return {
      staves: full.map((group) => ({ top: group[0]!, bottom: group[group.length - 1]! })),
      space,
    };
  }
  // No multi-line staff: every long line is a one-line staff.
  return { staves: singleLineStaves(sample, lines), space: 0 };
}

/** True when some column is inked all the way from one staff to the next (a system barline). */
function joinedByBarline(sample: InkSample, upper: Staff, lower: Staff): boolean {
  const { ink, width } = sample;
  const from = Math.round(upper.bottom);
  const to = Math.round(lower.top);
  for (let x = 0; x < width; x += 1) {
    let gap = 0;
    let ok = true;
    for (let y = from; y <= to; y += 1) {
      if (ink[y * width + x]) {
        gap = 0;
      } else if ((gap += 1) > BARLINE_GAP_TOLERANCE) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function rowInk(sample: InkSample, y: number): number {
  let count = 0;
  const offset = y * sample.width;
  for (let x = 0; x < sample.width; x += 1) count += sample.ink[offset + x]!;
  return count;
}

/** Row to cut at between two systems: the middle of the emptiest stretch. */
function cutBetween(sample: InkSample, above: number, below: number): number {
  const from = Math.ceil(above) + 1;
  const to = Math.floor(below) - 1;
  if (to < from) return (above + below) / 2;
  const values: number[] = [];
  for (let y = from; y <= to; y += 1) values.push(rowInk(sample, y));
  const least = Math.min(...values);
  let bestStart = 0;
  let bestLength = 0;
  let runStart = -1;
  for (let index = 0; index <= values.length; index += 1) {
    if (index < values.length && values[index] === least) {
      if (runStart < 0) runStart = index;
      continue;
    }
    if (runStart >= 0 && index - runStart > bestLength) {
      bestStart = runStart;
      bestLength = index - runStart;
    }
    runStart = -1;
  }
  return from + bestStart + (bestLength - 1) / 2;
}

/** First and last inked rows, or null for a blank page. */
function inkExtent(sample: InkSample): [number, number] | null {
  let first = -1;
  let last = -1;
  for (let y = 0; y < sample.height; y += 1) {
    if (rowInk(sample, y) > 0) {
      if (first < 0) first = y;
      last = y;
    }
  }
  return first < 0 ? null : [first, last + 1];
}

/** A barline is at most this many staff spaces wide (thick final bars included). */
const MAX_BARLINE_WIDTH_SPACES = 0.8;
/** Barlines closer than this (staff spaces) are one: double bars, repeat signs. */
const MERGE_BARLINES_SPACES = 2.5;
/** Beside a barline, between the staff lines, at most this share is ink. */
const MAX_BARLINE_NEIGHBOR_INK = 0.3;
/**
 * Barlines this close (staff spaces) to where the staff starts open the system
 * (the system's own line, the brace, the clef's stems): no measure is that short.
 */
const SYSTEM_START_SPACES = 4;
/** No measure is narrower than this (staff spaces): a closer barline is noise. */
const MIN_MEASURE_SPACES = 4;
/** A barline this close (staff spaces) to where the staff ends closes the system. */
const SYSTEM_END_SPACES = 2;

/** Leftmost and rightmost inked column of a staff line row. */
function lineExtent(sample: InkSample, row: number): [number, number] {
  const y = Math.round(row);
  const offset = y * sample.width;
  let left = -1;
  let right = -1;
  for (let x = 0; x < sample.width; x += 1) {
    if (sample.ink[offset + x]) {
      if (left < 0) left = x;
      right = x;
    }
  }
  return [Math.max(0, left), Math.max(0, right)];
}

/** True when column x is inked from the top to the bottom line of every staff. */
function crossesStaves(sample: InkSample, staves: Staff[], x: number): boolean {
  const { ink, width } = sample;
  for (const staff of staves) {
    let gap = 0;
    for (let y = Math.round(staff.top); y <= Math.round(staff.bottom); y += 1) {
      if (ink[y * width + x]) gap = 0;
      else if ((gap += 1) > BARLINE_GAP_TOLERANCE) return false;
    }
  }
  return true;
}

/** Share of ink in column x between the staff lines (ignoring the lines themselves). */
function inkBetweenLines(sample: InkSample, staves: Staff[], mask: Uint8Array, x: number): number {
  if (x < 0 || x >= sample.width) return 0;
  let inked = 0;
  let total = 0;
  for (const staff of staves) {
    for (let y = Math.round(staff.top); y <= Math.round(staff.bottom); y += 1) {
      if (mask[y]) continue;
      total += 1;
      inked += sample.ink[y * sample.width + x]!;
    }
  }
  return total === 0 ? 0 : inked / total;
}

/** A barline stops at the staff; a stem goes on past it for this many staff spaces. */
const STEM_OVERSHOOT_SPACES = 0.6;

/** True when ink continues straight past the outer staff lines in column x (a stem). */
function overshoots(sample: InkSample, staves: Staff[], space: number, x: number): boolean {
  const reach = Math.max(2, Math.round(space * STEM_OVERSHOOT_SPACES));
  const { ink, width, height } = sample;
  const inked = (y: number) =>
    y >= 0 && y < height && [x - 1, x, x + 1].some((cx) => cx >= 0 && cx < width && ink[y * width + cx] === 1);
  const top = Math.round(staves[0]!.top);
  const bottom = Math.round(staves[staves.length - 1]!.bottom);
  let up = true;
  let down = true;
  for (let d = 2; d <= reach && (up || down); d += 1) {
    up = up && inked(top - d);
    down = down && inked(bottom + d);
  }
  return up || down;
}

/** Mean ink between the staff lines over a few columns beside a candidate. */
function inkBeside(
  sample: InkSample,
  staves: Staff[],
  mask: Uint8Array,
  from: number,
  step: 1 | -1,
  side: number,
): number {
  let total = 0;
  let columns = 0;
  for (let x = from + step; columns < side && x >= 0 && x < sample.width; x += step) {
    if (crossesStaves(sample, staves, x)) continue;
    total += inkBetweenLines(sample, staves, mask, x);
    columns += 1;
  }
  return columns === 0 ? 0 : total / columns;
}

/**
 * Barlines of one system: thin columns inked across every staff, with
 * little ink on either side (stems have note heads and beams beside them).
 * Returns the separators between measures, in pixels, without the barline
 * that opens or closes the line.
 */
function detectBarlines(
  sample: InkSample,
  staves: Staff[],
  space: number,
  mask: Uint8Array,
  left: number,
  right: number,
): number[] {
  if (staves.length === 0 || space <= 0) return [];
  const maxWidth = Math.max(2, Math.round(space * MAX_BARLINE_WIDTH_SPACES));
  const side = Math.max(2, Math.round(space * 0.6));
  const runs: Array<[number, number]> = [];
  let start = -1;
  for (let x = left; x <= right + 1; x += 1) {
    const hit = x <= right && crossesStaves(sample, staves, x);
    if (hit && start < 0) start = x;
    if (!hit && start >= 0) {
      runs.push([start, x - 1]);
      start = -1;
    }
  }
  const bars: number[] = [];
  for (const [from, to] of runs) {
    if (to - from + 1 > maxWidth) continue;
    const before = inkBeside(sample, staves, mask, from, -1, side);
    const after = inkBeside(sample, staves, mask, to, 1, side);
    if (Math.max(before, after) > MAX_BARLINE_NEIGHBOR_INK) continue;
    if (overshoots(sample, staves, space, Math.round((from + to) / 2))) continue;
    const center = (from + to) / 2;
    const previous = bars[bars.length - 1];
    if (previous !== undefined && center - previous < space * MERGE_BARLINES_SPACES) {
      bars[bars.length - 1] = center;
    } else {
      bars.push(center);
    }
  }
  const kept: number[] = [];
  for (const x of bars) {
    if (x - left <= space * SYSTEM_START_SPACES || right - x <= space * SYSTEM_END_SPACES) continue;
    const previous = kept[kept.length - 1];
    if (previous !== undefined && x - previous < space * MIN_MEASURE_SPACES) continue;
    kept.push(x);
  }
  return kept;
}

/** A blank stretch this tall (staff spaces) ends what belongs to a system. */
const CONTENT_GAP_SPACES = 2.5;
/** Notes and markings reach at most this far (staff spaces) beyond the staff. */
const MAX_CONTENT_REACH_SPACES = 6;

/**
 * Splits a page of a part into systems. Built for single parts: staves are
 * found by their long horizontal lines, and consecutive staves joined by a
 * barline (piano, duets) become one system. Returns [] when no staff is found,
 * so callers fall back to plain scrolling.
 */
export function detectSystemBands(sample: InkSample): SystemBand[] {
  const mask = staffLineMask(sample);
  const { staves, space } = groupStaves(sample, staffLineRows(sample, mask));
  if (staves.length === 0) return [];
  const systems: Staff[] = [{ ...staves[0]! }];
  const members: Staff[][] = [[staves[0]!]];
  for (let index = 1; index < staves.length; index += 1) {
    const current = systems[systems.length - 1]!;
    const next = staves[index]!;
    const closeEnough = space === 0 || next.top - current.bottom <= space * MAX_JOINED_STAFF_GAP;
    if (closeEnough && space > 0 && joinedByBarline(sample, current, next)) {
      current.bottom = next.bottom;
      members[members.length - 1]!.push(next);
    } else {
      systems.push({ ...next });
      members.push([next]);
    }
  }
  const extent = inkExtent(sample)!;
  const height = sample.height;
  const cuts = systems
    .slice(1)
    .map((system, index) => cutBetween(sample, systems[index]!.bottom, system.top));
  return systems.map((system, index) => {
    const [left, right] = lineExtent(sample, system.top);
    const bars = detectBarlines(sample, members[index]!, space, mask, left, right);
    const top = index === 0 ? Math.min(extent[0], system.top) : cuts[index - 1]!;
    const bottom =
      index === systems.length - 1 ? Math.max(extent[1], system.bottom + 1) : cuts[index]!;
    // O que tem tinta junto da pauta: para num vão em branco largo (título,
    // texto entre as peças de um método ficam de fora).
    const gap = Math.max(3, Math.round((space || 8) * CONTENT_GAP_SPACES));
    const reach = (from: number, limit: number, step: 1 | -1) => {
      let edge = from;
      let blank = 0;
      for (let y = from + step; step < 0 ? y >= limit : y <= limit; y += step) {
        if (rowInk(sample, y) > 0) {
          edge = y;
          blank = 0;
        } else if ((blank += 1) >= gap) {
          break;
        }
      }
      return edge;
    };
    const farthest = Math.round((space || 8) * MAX_CONTENT_REACH_SPACES);
    const contentTop = reach(
      Math.round(system.top),
      Math.max(0, Math.floor(top), Math.round(system.top) - farthest),
      -1,
    );
    const contentBottom = reach(
      Math.round(system.bottom),
      Math.min(sample.height - 1, Math.ceil(bottom) - 1, Math.round(system.bottom) + farthest),
      1,
    );
    return {
      top: top / height,
      bottom: bottom / height,
      contentTop: contentTop / height,
      contentBottom: (contentBottom + 1) / height,
      staffTop: system.top / height,
      staffBottom: system.bottom / height,
      bars: bars.map((x) => x / sample.width),
      staffLeft: left / sample.width,
      staffRight: (right + 1) / sample.width,
    };
  });
}

/**
 * Desenha a página e acha os sistemas dela; [] quando não há nenhum. É caro:
 * só roda quando o usuário pede o processamento, e o resultado é gravado.
 */
export async function detectPageSystems(
  pdf: pdfjs.PDFDocumentProxy,
  pageNumber: number,
): Promise<SystemBand[]> {
  let bands: SystemBand[] = [];
  // Entra na fila como desenho: quem pediu está esperando na tela.
  await schedulePageWork(pdf, pageNumber, "render", async () => {
    const sample = await samplePageInk(pdf, pageNumber, SYSTEM_SAMPLE_WIDTH_PX);
    if (!sample) {
      throw new Error("no_canvas");
    }
    bands = detectSystemBands(sample);
  }).done;
  return bands;
}

/**
 * Divisões de uma página: onde começa o primeiro sistema, onde termina cada
 * um e onde termina o último (n + 1 valores para n sistemas). É o que o
 * usuário ajusta à mão quando a detecção erra.
 */
export function boundariesFromBands(bands: readonly SystemBand[]): number[] {
  if (bands.length === 0) return [];
  return [...bands.map((band) => band.top), bands[bands.length - 1]!.bottom];
}

/** Sistemas a partir das divisões ajustadas à mão (a pauta é a faixa inteira). */
export function bandsFromBoundaries(boundaries: readonly number[]): SystemBand[] {
  const sorted = [...boundaries].sort((a, b) => a - b);
  const bands: SystemBand[] = [];
  for (let index = 0; index + 1 < sorted.length; index += 1) {
    const top = sorted[index]!;
    const bottom = sorted[index + 1]!;
    bands.push({ top, bottom, staffTop: top, staffBottom: bottom });
  }
  return bands;
}

/**
 * Sistemas da página com as divisões ajustadas à mão (sem elas, os detectados):
 * as barras de compasso vêm do sistema detectado na mesma altura.
 */
export function bandsWithBoundaries(
  detected: readonly SystemBand[] | undefined,
  boundaries: readonly number[] | undefined,
): readonly SystemBand[] | undefined {
  if (!boundaries) return detected;
  return bandsFromBoundaries(boundaries).map((band) => {
    const inside = (detected ?? []).filter((found) => {
      const middle = (found.staffTop + found.staffBottom) / 2;
      return middle >= band.top && middle < band.bottom;
    });
    if (inside.length === 0) return band;
    return {
      ...band,
      staffTop: Math.min(...inside.map((found) => found.staffTop)),
      staffBottom: Math.max(...inside.map((found) => found.staffBottom)),
      bars: inside.flatMap((found) => found.bars ?? []).sort((a, b) => a - b),
      staffLeft: inside[0]!.staffLeft,
      staffRight: inside[0]!.staffRight,
      contentTop: Math.max(
        band.top,
        Math.min(...inside.map((found) => found.contentTop ?? found.top)),
      ),
      contentBottom: Math.min(
        band.bottom,
        Math.max(...inside.map((found) => found.contentBottom ?? found.bottom)),
      ),
    };
  });
}
