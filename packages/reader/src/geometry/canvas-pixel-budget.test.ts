import { describe, expect, it } from 'vitest';
import { cappedCanvasPixelRatio } from './canvas-pixel-budget';

describe('cappedCanvasPixelRatio', () => {
  it('keeps the device ratio when the canvas is small', () => {
    expect(cappedCanvasPixelRatio(800, 1100, 2, 4_000_000)).toBe(2);
  });

  it('lowers the ratio so a deeply zoomed canvas stays within the pixel budget', () => {
    const ratio = cappedCanvasPixelRatio(6000, 8000, 3, 4_000_000);
    expect(ratio).toBeLessThan(3);
    expect(6000 * ratio * 8000 * ratio).toBeLessThanOrEqual(4_000_000 + 1);
  });

  it('keeps each side within the max dimension', () => {
    const ratio = cappedCanvasPixelRatio(20000, 100, 2, 100_000_000, 8192);
    expect(20000 * ratio).toBeLessThanOrEqual(8192);
  });

  it('falls back safely for empty sizes', () => {
    expect(cappedCanvasPixelRatio(0, 0, 2, 4_000_000)).toBe(2);
  });
});
