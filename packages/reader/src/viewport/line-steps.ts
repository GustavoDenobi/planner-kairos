// Leitura linha a linha: a rolagem contínua para no início de cada sistema.
import type { SystemBand } from "../render/system-bands";

/** Sistemas já detectados de uma página; undefined enquanto não se sabe. */
export type SystemBandsLookup = (
  pageNumber: number,
) => readonly SystemBand[] | undefined;

/** Sem sistemas (ou sistema maior que a tela), avança esta fração da tela. */
const FALLBACK_STEP_SHARE = 0.85;
/** Paradas mais próximas que isso (px) viram uma só. */
const SAME_STOP_PX = 12;
/** Folga abaixo da pauta que precisa caber na tela (notas graves, dinâmicas), em fração da tela. */
const BELOW_STAFF_SHARE = 0.1;
/** Um passo pedido durante a animação parte do destino dela, não do meio do caminho. */
const PENDING_TARGET_MS = 800;

/** Marque com este atributo o que flutua por cima da partitura (barras do leitor). */
export const READER_OVERLAY_ATTRIBUTE = "data-reader-overlay";

/**
 * Quanto do topo da rolagem está coberto agora por barras flutuantes (tela
 * cheia, metrônomo): o sistema para logo abaixo delas, não escondido atrás.
 */
export function coveredTop(container: HTMLElement): number {
  const box = container.getBoundingClientRect();
  let covered = 0;
  for (const node of document.querySelectorAll(`[${READER_OVERLAY_ATTRIBUTE}]`)) {
    if (container.contains(node)) continue;
    const rect = node.getBoundingClientRect();
    const overlapsX = rect.right > box.left && rect.left < box.right;
    if (!overlapsX || rect.height <= 0 || rect.top > box.top + 1) continue;
    covered = Math.max(covered, rect.bottom - box.top);
  }
  return Math.min(Math.max(0, covered), container.clientHeight / 2);
}

/** Para em `from` e, se o trecho até `to` não couber na tela, de tela em tela. */
function fillStops(
  stops: number[],
  from: number,
  to: number,
  viewHeight: number,
  step: number,
) {
  let y = from;
  stops.push(y);
  while (to - y > viewHeight) {
    y += step;
    stops.push(y);
  }
}

/**
 * Posições de rolagem (scrollTop) onde começa cada parada de leitura, em
 * ordem. Lê as páginas renderizadas (`data-page-number`, com o recorte em
 * `data-crop-y`/`data-crop-height`), então já considera zoom e recorte.
 */
export function lineStopOffsets(
  container: HTMLElement,
  bandsFor: SystemBandsLookup,
): number[] {
  const inset = coveredTop(container);
  // Medido a partir da borda de baixo das barras: o conteúdo fica abaixo delas.
  const containerTop = container.getBoundingClientRect().top + inset;
  const viewHeight = container.clientHeight - inset;
  const step = Math.max(1, viewHeight * FALLBACK_STEP_SHARE);
  const raw: number[] = [];
  for (const node of container.querySelectorAll("[data-page-number]")) {
    const pageEl = node as HTMLElement;
    const rect = pageEl.getBoundingClientRect();
    if (rect.height <= 0) continue;
    const pageNumber = Number.parseInt(pageEl.dataset.pageNumber ?? "", 10);
    const cropY = Number.parseFloat(pageEl.dataset.cropY ?? "0") || 0;
    const cropHeight = Number.parseFloat(pageEl.dataset.cropHeight ?? "1") || 1;
    const pageTop = rect.top - containerTop + container.scrollTop;
    const pageBottom = pageTop + rect.height;
    const toOffset = (y: number) =>
      pageTop + Math.min(1, Math.max(0, (y - cropY) / cropHeight)) * rect.height;
    const bands = bandsFor(pageNumber) ?? [];
    if (bands.length === 0) {
      fillStops(raw, pageTop, pageBottom, viewHeight, step);
      continue;
    }
    bands.forEach((band, index) => {
      // O primeiro sistema leva junto o que vem antes (título, andamento).
      const top = index === 0 ? pageTop : toOffset(band.top);
      // O que importa ver é até a pauta; rodapé e espaço vazio não ganham parada.
      const bottom = Math.min(
        toOffset(band.bottom),
        toOffset(band.staffBottom) + viewHeight * BELOW_STAFF_SHARE,
      );
      fillStops(raw, top, bottom, viewHeight, step);
    });
  }
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
  const stops: number[] = [];
  for (const stop of raw.map((y) => Math.min(maxScroll, Math.max(0, y))).sort((a, b) => a - b)) {
    const last = stops[stops.length - 1];
    if (last === undefined || stop - last > SAME_STOP_PX) stops.push(stop);
  }
  return stops;
}

const pendingTargets = new WeakMap<HTMLElement, { top: number; at: number }>();

/**
 * Rola `count` paradas para frente ou para trás. Devolve false na borda do
 * documento (nada a rolar), para quem chamou decidir o que fazer.
 */
export function stepLines(
  container: HTMLElement,
  direction: "next" | "prev",
  count: number,
  bandsFor: SystemBandsLookup,
): boolean {
  const stops = lineStopOffsets(container, bandsFor);
  if (stops.length === 0) return false;
  const pending = pendingTargets.get(container);
  const current =
    pending && performance.now() - pending.at < PENDING_TARGET_MS
      ? pending.top
      : container.scrollTop;
  const steps = Math.max(1, Math.round(count));
  let index: number;
  if (direction === "next") {
    const first = stops.findIndex((stop) => stop > current + SAME_STOP_PX);
    if (first < 0) return false;
    index = Math.min(stops.length - 1, first + steps - 1);
  } else {
    let last = -1;
    stops.forEach((stop, i) => {
      if (stop < current - SAME_STOP_PX) last = i;
    });
    if (last < 0) return false;
    index = Math.max(0, last - steps + 1);
  }
  const top = stops[index]!;
  pendingTargets.set(container, { top, at: performance.now() });
  container.scrollTo({ top, behavior: "smooth" });
  return true;
}

/** Um sistema na rolagem: página, posição nela e onde a rolagem o põe no topo. */
export type LineSystemStart = { pageNumber: number; index: number; top: number };

/** Início de cada sistema (sem as paradas intermediárias de sistemas altos). */
export function lineSystemStarts(
  container: HTMLElement,
  bandsFor: SystemBandsLookup,
): LineSystemStart[] {
  const containerTop = container.getBoundingClientRect().top + coveredTop(container);
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
  const starts: LineSystemStart[] = [];
  for (const node of container.querySelectorAll("[data-page-number]")) {
    const pageEl = node as HTMLElement;
    const rect = pageEl.getBoundingClientRect();
    if (rect.height <= 0) continue;
    const pageNumber = Number.parseInt(pageEl.dataset.pageNumber ?? "", 10);
    const cropY = Number.parseFloat(pageEl.dataset.cropY ?? "0") || 0;
    const cropHeight = Number.parseFloat(pageEl.dataset.cropHeight ?? "1") || 1;
    const pageTop = rect.top - containerTop + container.scrollTop;
    const bands = bandsFor(pageNumber) ?? [];
    if (bands.length === 0) {
      starts.push({ pageNumber, index: 0, top: Math.min(maxScroll, pageTop) });
      continue;
    }
    bands.forEach((band, index) => {
      const y =
        index === 0
          ? pageTop
          : pageTop + Math.min(1, Math.max(0, (band.top - cropY) / cropHeight)) * rect.height;
      starts.push({ pageNumber, index, top: Math.min(maxScroll, Math.max(0, y)) });
    });
  }
  return starts.sort((a, b) => a.top - b.top);
}

/** O sistema no topo da tela agora (ou para onde a rolagem está indo). */
export function currentLineSystem(
  container: HTMLElement,
  bandsFor: SystemBandsLookup,
): { current: LineSystemStart; next: LineSystemStart | null } | null {
  const starts = lineSystemStarts(container, bandsFor);
  if (starts.length === 0) return null;
  const pending = pendingTargets.get(container);
  const position =
    pending && performance.now() - pending.at < PENDING_TARGET_MS
      ? pending.top
      : container.scrollTop;
  let index = 0;
  starts.forEach((start, i) => {
    if (start.top <= position + SAME_STOP_PX) index = i;
  });
  return { current: starts[index]!, next: starts[index + 1] ?? null };
}

/** Leva um sistema ao topo, com a mesma animação do passo manual. */
export function scrollToLineSystem(container: HTMLElement, start: LineSystemStart) {
  pendingTargets.set(container, { top: start.top, at: performance.now() });
  container.scrollTo({ top: start.top, behavior: "smooth" });
}
