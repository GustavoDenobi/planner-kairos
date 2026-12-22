// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SystemBand } from '../render/system-bands';
import {
  currentLineSystem,
  glideToLineSystem,
  isLineSystemVisible,
  lineStopOffsets,
  lineSystemStarts,
  scrollToLineSystem,
} from './line-steps';

const band = (top: number): SystemBand => ({
  top,
  bottom: top + 0.2,
  staffTop: top,
  staffBottom: top + 0.2,
});
const bands = [0, 0.2, 0.4, 0.6, 0.8].map(band);

/** Uma página de 1000 px numa tela de 500: cada linha tem 200. */
function makeContainer(viewHeight = 500) {
  const container = document.createElement('div');
  const page = document.createElement('div');
  page.dataset.pageNumber = '1';
  container.append(page);
  document.body.append(container);
  Object.defineProperty(container, 'clientHeight', { value: viewHeight });
  Object.defineProperty(container, 'scrollHeight', { value: 1000 });
  container.getBoundingClientRect = () => new DOMRect(0, 0, 400, viewHeight);
  page.getBoundingClientRect = () => new DOMRect(0, -container.scrollTop, 400, 1000);
  container.scrollTo = ((options: ScrollToOptions) => {
    if (options.behavior !== 'smooth') container.scrollTop = options.top!;
  }) as typeof container.scrollTo;
  return container;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('folga acima da linha', () => {
  const tops = (container: HTMLElement) =>
    lineSystemStarts(container, () => bands).map((start) => Math.round(start.top));

  it('deixa espaço para anotações, menos no começo da página', () => {
    const container = makeContainer(300);
    expect(tops(container)).toEqual([0, 160, 360, 560, 700]);
    // Passar a linha à mão para nos mesmos lugares.
    expect(lineStopOffsets(container, () => bands).map(Math.round)).toEqual(tops(container));
  });

  it('usa só o que sobra da tela, sem esconder a parte de baixo da linha', () => {
    expect(tops(makeContainer(215))).toEqual([0, 185, 385, 585, 785]);
    expect(tops(makeContainer(200))).toEqual([0, 200, 400, 600, 800]);
  });

  it('a linha com a folga em cima continua sendo a atual', () => {
    const container = makeContainer(300);
    container.scrollTop = 360;
    expect(currentLineSystem(container, () => bands)?.current.index).toBe(2);
  });
});

describe('isLineSystemVisible', () => {
  it('só quando a linha cabe inteira na tela', () => {
    const container = makeContainer();
    const visible = () => bands.map((_, i) => isLineSystemVisible(container, () => bands, 1, i));
    expect(visible()).toEqual([true, true, false, false, false]);
    container.scrollTop = 250;
    expect(visible()).toEqual([false, false, true, false, false]);
  });

  it('no meio de uma animação, conta de onde ela vai parar', () => {
    const container = makeContainer();
    scrollToLineSystem(container, { pageNumber: 1, index: 1, top: 200 });
    expect(isLineSystemVisible(container, () => bands, 1, 2)).toBe(true);
    expect(isLineSystemVisible(container, () => bands, 1, 0)).toBe(false);
  });
});

describe('glideToLineSystem', () => {
  const target = { pageNumber: 1, index: 1, top: 200 };

  it('acelera no começo e freia no fim do deslize inteiro, não de cada tempo', () => {
    const container = makeContainer();
    const moved = [0, 0.25, 0.5, 0.75].map((from) => {
      const before = container.scrollTop;
      expect(
        glideToLineSystem(container, target, {
          from,
          to: from + 0.25,
          durationMs: 1000,
          resume: from > 0,
        }),
      ).toBe(true);
      vi.advanceTimersByTime(1100);
      return container.scrollTop - before;
    });
    expect(container.scrollTop).toBeCloseTo(200);
    expect(moved.map(Math.round)).toEqual([31, 69, 69, 31]);
  });

  it('para quando o usuário rola ou passa a linha', () => {
    const container = makeContainer();
    const resume = { from: 0, to: 1, durationMs: 1000, resume: true };
    glideToLineSystem(container, target, { ...resume, resume: false });
    vi.advanceTimersByTime(300);
    container.scrollTop = 400;
    vi.advanceTimersByTime(300);
    expect(container.scrollTop).toBe(400);
    expect(glideToLineSystem(container, target, resume)).toBe(false);

    glideToLineSystem(container, target, { ...resume, resume: false });
    scrollToLineSystem(container, target);
    expect(glideToLineSystem(container, target, resume)).toBe(false);
  });
});
