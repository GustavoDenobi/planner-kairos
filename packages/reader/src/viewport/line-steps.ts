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
/**
 * Folga acima da linha no topo da tela, em fração da altura da página (uns
 * 12 mm numa A4): anotações escritas em cima da pauta passam do corte entre
 * as linhas.
 */
const ABOVE_LINE_PAGE_SHARE = 0.04;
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

/**
 * Onde a rolagem põe o topo de um sistema e até onde ele precisa aparecer. A
 * folga de cima só usa o espaço que sobra: nunca empurra a pauta para fora.
 */
function lineSpan(
  bands: readonly SystemBand[],
  index: number,
  page: { top: number; height: number; cropY: number; cropHeight: number },
  viewHeight: number,
): { top: number; bottom: number } {
  const band = bands[index]!;
  const toOffset = (y: number) =>
    page.top + Math.min(1, Math.max(0, (y - page.cropY) / page.cropHeight)) * page.height;
  // O que importa ver é até a pauta; rodapé e espaço vazio não contam.
  const bottom = Math.min(
    toOffset(band.bottom),
    toOffset(band.staffBottom) + viewHeight * BELOW_STAFF_SHARE,
  );
  // O primeiro sistema leva junto o que vem antes (título, andamento).
  if (index === 0) return { top: page.top, bottom };
  const top = toOffset(band.top);
  const margin = (page.height / page.cropHeight) * ABOVE_LINE_PAGE_SHARE;
  const spare = Math.max(0, viewHeight - (bottom - top));
  return { top: Math.max(page.top, top - Math.min(margin, spare)), bottom };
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
    const page = { top: pageTop, height: rect.height, cropY, cropHeight };
    const bands = bandsFor(pageNumber) ?? [];
    if (bands.length === 0) {
      fillStops(raw, pageTop, pageBottom, viewHeight, step);
      continue;
    }
    bands.forEach((_, index) => {
      const { top, bottom } = lineSpan(bands, index, page, viewHeight);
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

/** Onde a rolagem está, ou para onde a animação em curso a leva. */
function settledTop(container: HTMLElement): number {
  const pending = pendingTargets.get(container);
  return pending && performance.now() - pending.at < PENDING_TARGET_MS
    ? pending.top
    : container.scrollTop;
}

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
  const current = settledTop(container);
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
  stopLineGlide(container);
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
  const inset = coveredTop(container);
  const containerTop = container.getBoundingClientRect().top + inset;
  const viewHeight = container.clientHeight - inset;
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
    const page = { top: pageTop, height: rect.height, cropY, cropHeight };
    bands.forEach((_, index) => {
      const { top } = lineSpan(bands, index, page, viewHeight);
      starts.push({ pageNumber, index, top: Math.min(maxScroll, Math.max(0, top)) });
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
  const position = settledTop(container);
  let index = 0;
  starts.forEach((start, i) => {
    if (start.top <= position + SAME_STOP_PX) index = i;
  });
  return { current: starts[index]!, next: starts[index + 1] ?? null };
}

/** Leva um sistema ao topo, com a mesma animação do passo manual. */
export function scrollToLineSystem(container: HTMLElement, start: LineSystemStart) {
  stopLineGlide(container);
  pendingTargets.set(container, { top: start.top, at: performance.now() });
  container.scrollTo({ top: start.top, behavior: "smooth" });
}

/** O sistema aparece inteiro na tela, sem nada dele atrás das barras? */
export function isLineSystemVisible(
  container: HTMLElement,
  bandsFor: SystemBandsLookup,
  pageNumber: number,
  index: number,
): boolean {
  const band = bandsFor(pageNumber)?.[index];
  const pageEl = container.querySelector<HTMLElement>(`[data-page-number="${pageNumber}"]`);
  if (!band || !pageEl) return false;
  const page = pageEl.getBoundingClientRect();
  if (page.height <= 0) return false;
  const box = container.getBoundingClientRect();
  const viewTop = box.top + coveredTop(container);
  const viewBottom = Math.min(box.top + container.clientHeight, window.innerHeight);
  const cropY = Number.parseFloat(pageEl.dataset.cropY ?? "0") || 0;
  const cropHeight = Number.parseFloat(pageEl.dataset.cropHeight ?? "1") || 1;
  // Conta de onde a rolagem vai parar, se ainda estiver a caminho.
  const pageTop = page.top + container.scrollTop - settledTop(container);
  const toY = (y: number) =>
    pageTop + Math.min(1, Math.max(0, (y - cropY) / cropHeight)) * page.height;
  const bottom = Math.min(
    toY(band.bottom),
    toY(band.staffBottom) + (viewBottom - viewTop) * BELOW_STAFF_SHARE,
  );
  return toY(band.top) >= viewTop - SAME_STOP_PX && bottom <= viewBottom + 1;
}

/** Rolagem fora de onde o deslize a deixou (px): alguém mexeu, e ele para. */
const GLIDE_DRIFT_PX = 4;
const glides = new WeakMap<HTMLElement, { top: number; frame: number }>();

/** Para o deslize lento onde estiver. */
export function stopLineGlide(container: HTMLElement) {
  const glide = glides.get(container);
  if (!glide) return;
  cancelAnimationFrame(glide.frame);
  glides.delete(container);
}

/** Sai devagar, ganha velocidade no meio e freia ao chegar. */
const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** Um trecho do deslize: de `from` a `to` (0–1 do tempo total dele). */
export type LineGlide = { from: number; to: number; durationMs: number; resume: boolean };

/**
 * Um trecho do deslize lento até um sistema, em `durationMs`. Chamado a cada
 * tempo, acompanha o andamento; a aceleração é do deslize inteiro, não de cada
 * trecho, senão a tela pulsaria a cada tempo. Com `resume`, só continua um deslize em curso: devolve false se
 * ele parou (o usuário rolou ou passou a linha).
 */
export function glideToLineSystem(
  container: HTMLElement,
  start: LineSystemStart,
  { from: fromTime, to: toTime, durationMs, resume }: LineGlide,
): boolean {
  const drifted = (top: number) => Math.abs(container.scrollTop - top) > GLIDE_DRIFT_PX;
  const previous = glides.get(container);
  if (resume && (!previous || drifted(previous.top))) {
    stopLineGlide(container);
    return false;
  }
  stopLineGlide(container);
  pendingTargets.delete(container);
  const from = resume && previous ? previous.top : container.scrollTop;
  const easedFrom = easeInOut(fromTime);
  const startedAt = performance.now();
  const glide = { top: from, frame: 0 };
  const tick = () => {
    if (drifted(glide.top)) {
      stopLineGlide(container);
      return;
    }
    const elapsed = Math.min(1, (performance.now() - startedAt) / Math.max(1, durationMs));
    const eased = easeInOut(fromTime + (toTime - fromTime) * elapsed);
    // Parte de onde a tela está: um atraso ou mudança de layout não vira salto.
    const share = easedFrom < 1 ? (eased - easedFrom) / (1 - easedFrom) : 1;
    glide.top = from + (start.top - from) * share;
    container.scrollTo({ top: glide.top, behavior: "auto" });
    if (elapsed < 1) glide.frame = requestAnimationFrame(tick);
  };
  glides.set(container, glide);
  glide.frame = requestAnimationFrame(tick);
  return true;
}
