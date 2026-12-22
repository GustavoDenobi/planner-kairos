import { describe, expect, it } from "vitest";
import type { InkSample } from "./content-bounds";
import { detectSystemBands } from "./system-bands";

const WIDTH = 400;

function blank(height: number): InkSample {
  return { ink: new Uint8Array(WIDTH * height), width: WIDTH, height };
}

function hline(sample: InkSample, y: number, x0 = 20, x1 = WIDTH - 20) {
  for (let x = x0; x < x1; x += 1) sample.ink[y * WIDTH + x] = 1;
}

function vline(sample: InkSample, x: number, y0: number, y1: number) {
  for (let y = y0; y <= y1; y += 1) sample.ink[y * WIDTH + x] = 1;
}

/** Five-line staff with spacing 6 px whose top line is at `top`; returns the bottom line. */
function staff(sample: InkSample, top: number, x1?: number): number {
  for (let line = 0; line < 5; line += 1) hline(sample, top + line * 6, 20, x1);
  return top + 24;
}

describe("detectSystemBands", () => {
  it("finds one band per staff in a single part", () => {
    const sample = blank(400);
    const tops = [40, 120, 200, 280];
    for (const top of tops) staff(sample, top);
    const bands = detectSystemBands(sample);
    expect(bands).toHaveLength(4);
    bands.forEach((band, index) => {
      expect(band.staffTop * 400).toBeCloseTo(tops[index]!, 0);
      expect(band.staffBottom * 400).toBeCloseTo(tops[index]! + 24, 0);
    });
    // Bands tile the page between systems.
    expect(bands[0]!.bottom).toBeCloseTo(bands[1]!.top);
    expect(bands[1]!.bottom).toBeGreaterThan(bands[1]!.staffBottom);
  });

  it("cuts through the empty space, keeping notes below a staff with it", () => {
    const sample = blank(300);
    const bottom = staff(sample, 40);
    staff(sample, 160);
    // A low note hanging under the first staff.
    vline(sample, 100, bottom, bottom + 30);
    const [first] = detectSystemBands(sample);
    expect(first!.bottom * 300).toBeGreaterThan(bottom + 30);
  });

  it("joins staves connected by a system barline (piano, duets)", () => {
    const sample = blank(400);
    const firstBottom = staff(sample, 40);
    const secondBottom = staff(sample, 90);
    vline(sample, 20, 40, secondBottom);
    staff(sample, 200);
    staff(sample, 250);
    vline(sample, 20, 200, 274);
    expect(firstBottom).toBeLessThan(90);
    const bands = detectSystemBands(sample);
    expect(bands).toHaveLength(2);
    expect(bands[0]!.staffBottom * 400).toBeCloseTo(secondBottom, 0);
  });

  it("keeps a short final staff", () => {
    const sample = blank(300);
    staff(sample, 40);
    staff(sample, 140);
    staff(sample, 240, 160);
    expect(detectSystemBands(sample)).toHaveLength(3);
  });

  it("ignores text and handles one-line percussion staves", () => {
    const sample = blank(300);
    hline(sample, 10, 150, 200); // title-ish short stroke
    for (const y of [60, 140, 220]) {
      hline(sample, y);
      for (const x of [20, 200, WIDTH - 21]) vline(sample, x, y - 8, y + 8);
    }
    // A volta bracket: long line with hooks only downward.
    hline(sample, 100, 40, 300);
    vline(sample, 40, 100, 108);
    expect(detectSystemBands(sample)).toHaveLength(3);
  });

  it("returns nothing for a page without staves", () => {
    expect(detectSystemBands(blank(100))).toEqual([]);
  });
});
