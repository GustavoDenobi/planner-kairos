import { describe, expect, it } from "vitest";
import {
  annotationsBoundsRect,
  cropForPage,
  detectContentRectFromInk,
  detectContentRectFromPixels,
  eraseCoveredInk,
  inkSampleFromPixels,
  FULL_PAGE_RECT,
} from "./pdf-content-bounds";

function page(
  width: number,
  height: number,
  ink: [number, number, number, number],
) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const [x0, y0, x1, y1] = ink;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const offset = (y * width + x) * 4;
      data[offset] = 0;
      data[offset + 1] = 0;
      data[offset + 2] = 0;
    }
  }
  return data;
}

describe("detectContentRectFromPixels", () => {
  it("finds the inked area plus padding", () => {
    const rect = detectContentRectFromPixels(
      page(100, 100, [20, 10, 80, 90]),
      100,
      100,
    );
    expect(rect.x).toBeCloseTo(0.18);
    expect(rect.y).toBeCloseTo(0.08);
    expect(rect.width).toBeCloseTo(0.64);
    expect(rect.height).toBeCloseTo(0.84);
  });

  it("keeps the full page when blank", () => {
    expect(
      detectContentRectFromPixels(page(50, 50, [0, 0, 0, 0]), 50, 50),
    ).toBe(FULL_PAGE_RECT);
  });
});

describe("stray edge marks", () => {
  it("ignores a lone page number far above the music", () => {
    const data = page(100, 100, [10, 40, 90, 95]);
    for (let y = 3; y < 5; y += 1) {
      const offset = (y * 100 + 50) * 4;
      data[offset] = data[offset + 1] = data[offset + 2] = 0;
    }
    expect(detectContentRectFromPixels(data, 100, 100).y).toBeCloseTo(0.38);
  });
});

describe("negligible margins", () => {
  it("keeps the full page when cropping would remove almost nothing", () => {
    expect(
      detectContentRectFromPixels(page(100, 100, [0, 0, 100, 100]), 100, 100),
    ).toBe(FULL_PAGE_RECT);
  });
});

describe("annotationsBoundsRect", () => {
  const base = {
    id: "a",
    organizationId: "o",
    pieceFileId: "f",
    pageNumber: 1,
    layer: "personal" as const,
    color: "red",
    authorUserId: "u",
    sectionId: null,
    annotationSetId: null,
    createdAt: "",
    updatedAt: "",
  };

  it("returns null without annotations", () => {
    expect(annotationsBoundsRect([], 0.7)).toBeNull();
  });

  it("widens the crop to keep a margin note visible", () => {
    const crop = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
    const rect = annotationsBoundsRect(
      [
        {
          ...base,
          type: "note",
          geometry: { x: 0.03, y: 0.5, body: "respirar" },
        },
      ],
      0.7,
    );
    const widened = cropForPage(crop, rect);
    expect(widened.x).toBe(0);
    expect(widened.y).toBeCloseTo(0.1);
    expect(widened.x + widened.width).toBeCloseTo(0.9);
  });
});

describe("eraseCoveredInk", () => {
  // Main block plus a small header near the top margin.
  function withHeader() {
    const data = page(100, 100, [20, 30, 80, 90]);
    for (let y = 5; y < 10; y += 1) {
      for (let x = 40; x < 60; x += 1) {
        const offset = (y * 100 + x) * 4;
        data[offset] = data[offset + 1] = data[offset + 2] = 0;
      }
    }
    return inkSampleFromPixels(data, 100, 100);
  }
  const cover = (geometry: object) => ({ type: "cover", geometry }) as never;

  it("ignores ink hidden by a rectangle cover", () => {
    const sample = withHeader();
    expect(detectContentRectFromInk(sample).y).toBeCloseTo(0.03);
    const rect = detectContentRectFromInk(
      eraseCoveredInk(sample, [
        cover({ x: 0.35, y: 0, width: 0.3, height: 0.15 }),
      ]),
    );
    expect(rect.y).toBeCloseTo(0.28);
  });

  it("ignores ink hidden by a brush cover", () => {
    const rect = detectContentRectFromInk(
      eraseCoveredInk(withHeader(), [
        cover({
          points: [
            { x: 0.38, y: 0.075 },
            { x: 0.62, y: 0.075 },
          ],
          strokeWidth: 0.08,
        }),
      ]),
    );
    expect(rect.y).toBeCloseTo(0.28);
  });

  it("does not touch the original sample", () => {
    const sample = withHeader();
    eraseCoveredInk(sample, [cover({ x: 0, y: 0, width: 1, height: 1 })]);
    expect(detectContentRectFromInk(sample).y).toBeCloseTo(0.03);
  });
});

describe("annotationsBoundsRect with covers", () => {
  it("skips cover annotations", () => {
    expect(
      annotationsBoundsRect(
        [
          {
            type: "cover",
            geometry: { x: 0, y: 0, width: 0.1, height: 0.1 },
          } as never,
        ],
        0.7,
      ),
    ).toBeNull();
  });
});
