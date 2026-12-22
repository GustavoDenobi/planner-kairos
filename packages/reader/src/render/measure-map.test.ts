import { describe, expect, it } from "vitest";
import { buildMeasureMap, tocEntrySystemIndex } from "./measure-map";
import type { SystemBand } from "./system-bands";

const band = (top: number, bottom: number, bars: number[]): SystemBand => ({
  top,
  bottom,
  staffTop: top,
  staffBottom: bottom,
  bars,
  staffLeft: 0.1,
});

describe("buildMeasureMap", () => {
  const pages = new Map<number, SystemBand[]>([
    [1, [band(0, 0.3, [0.4, 0.7]), band(0.3, 0.6, [0.5]), band(0.6, 1, [])]],
    [2, [band(0, 0.5, [0.5])]],
  ]);
  const input = {
    numPages: 2,
    bandsFor: (page: number) => pages.get(page),
    barsFor: (_page: number, _index: number, found: SystemBand) => found.bars ?? [],
  };

  it("numera em sequência entre sistemas e páginas", () => {
    const map = buildMeasureMap({ ...input, tocEntries: [] });
    expect(map.get(1)!.map((system) => system.first)).toEqual([1, 4, 6]);
    expect(map.get(2)![0]!.first).toBe(7);
    expect(map.get(1)![0]!.starts).toEqual([0.1, 0.4, 0.7]);
  });

  it("recomeça no sistema onde começa um item do Sumário", () => {
    const map = buildMeasureMap({
      ...input,
      tocEntries: [{ id: "b", label: "Lição 2", targetPageNumber: 1, targetY: 0.45 }],
    });
    expect(map.get(1)!.map((system) => system.first)).toEqual([1, 1, 3]);
    expect(map.get(1)![1]!.tocEntries.map((entry) => entry.id)).toEqual(["b"]);
    expect(map.get(2)![0]!.first).toBe(4);
  });

  it("para de contar depois de uma página ainda sem sistemas", () => {
    const map = buildMeasureMap({ ...input, numPages: 3, bandsFor: (page) => (page === 2 ? undefined : pages.get(page === 3 ? 2 : page)), tocEntries: [] });
    expect(map.get(3)![0]!.first).toBeNull();
  });

  it("anacruse é o compasso 0", () => {
    const map = buildMeasureMap({
      ...input,
      tocEntries: [],
      changeFor: (page, index, measure) =>
        page === 1 && index === 0 && measure === 0 ? { pickup: true } : undefined,
    });
    expect(map.get(1)![0]!.measures.map((m) => m.number)).toEqual([0, 1, 2]);
    expect(map.get(1)![1]!.first).toBe(3);
  });

  it("conta a pausa de vários compassos como todos eles", () => {
    const map = buildMeasureMap({
      ...input,
      tocEntries: [],
      changeFor: (page, index, measure) =>
        page === 1 && index === 0 && measure === 1 ? { rest: 16 } : undefined,
    });
    const first = map.get(1)![0]!;
    expect(first.measures.map((m) => [m.number, m.span])).toEqual([
      [1, 1],
      [2, 16],
      [18, 1],
    ]);
    expect(map.get(1)![1]!.first).toBe(19);
  });

  it("leva tempos e andamento adiante até a próxima mudança", () => {
    const map = buildMeasureMap({
      ...input,
      tocEntries: [],
      changeFor: (page, index, measure) =>
        page === 1 && index === 0 && measure === 1
          ? { beats: 3, bpm: 90 }
          : page === 1 && index === 1 && measure === 0
            ? { bpm: 60 }
            : undefined,
    });
    const flat = [...map.get(1)!, ...map.get(2)!].flatMap((system) => system.measures);
    expect(flat.map((m) => m.beats)).toEqual([null, 3, 3, 3, 3, 3, 3, 3]);
    expect(flat.map((m) => m.bpm)).toEqual([null, 90, 90, 60, 60, 60, 60, 60]);
  });

  it("acha o sistema de um item pela altura", () => {
    const bands = pages.get(1)!;
    expect(tocEntrySystemIndex({ targetY: null }, bands)).toBe(0);
    expect(tocEntrySystemIndex({ targetY: 0.7 }, bands)).toBe(2);
    expect(tocEntrySystemIndex({ targetY: 1.2 }, bands)).toBe(2);
  });
});
