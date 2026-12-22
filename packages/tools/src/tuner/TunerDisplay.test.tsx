// @vitest-environment jsdom
import { createSource } from '@audio-ui/core';
import { nearestNote } from '@audio-ui/core/pitch';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TunerDisplay } from './TunerDisplay';
import type { PitchReading } from './usePitch';

afterEach(cleanup);

const reading = (frequency: number): PitchReading => ({
  ...nearestNote(frequency, 440)!,
  confidence: 1,
  frequency,
});

describe('TunerDisplay', () => {
  it('diz o que fazer com a afinação', () => {
    const source = createSource<PitchReading | null>(null);
    render(<TunerDisplay source={source} size="large" />);
    const meter = screen.getByRole('meter');
    expect(meter.textContent).toContain('Toque uma nota');

    act(() => source.set(reading(440)));
    expect(meter.textContent).toContain('ALá 4');
    expect(meter.textContent).toContain('Afinado');
    expect(meter.hasAttribute('data-in-tune')).toBe(true);

    act(() => source.set(reading(440 * 2 ** (-20 / 1200))));
    expect(meter.textContent).toContain('Grave: suba 20 cents');
    act(() => source.set(reading(440 * 2 ** (20 / 1200))));
    expect(meter.textContent).toContain('Agudo: desça 20 cents');
    expect(meter.hasAttribute('data-in-tune')).toBe(false);

    act(() => source.set(null));
    expect(meter.textContent).toContain('Toque uma nota');
  });

  it('transposto, mostra a nota escrita', () => {
    const source = createSource<PitchReading | null>(reading(440));
    render(<TunerDisplay source={source} transposeSemitones={2} />);
    expect(screen.getByRole('meter').textContent).toContain('BSi 4');
  });
});
