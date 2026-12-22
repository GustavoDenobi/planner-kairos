// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MetronomeBar } from './MetronomeBar';
import type { MetronomeController } from './useMetronome';

afterEach(cleanup);

const controller = () =>
  ({
    isPlaying: false,
    beatPulse: 0,
    downbeatPulse: false,
    bpm: 120,
    beatsPerMeasure: 4,
    minBpm: 40,
    maxBpm: 208,
    togglePlay: vi.fn(),
    stop: vi.fn(),
    setBpm: vi.fn(),
    setBeatsPerMeasure: vi.fn(),
    registerTap: vi.fn(),
  }) as unknown as MetronomeController;

describe('MetronomeBar', () => {
  it('ajusta andamento e compasso na janela, sem virar a página', () => {
    const metronome = controller();
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    render(<MetronomeBar metronome={metronome} />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Ajustar o metrônomo: 120/ }));

    fireEvent.click(screen.getByRole('radio', { name: '3' }));
    expect(metronome.setBeatsPerMeasure).toHaveBeenCalledWith(3);

    const field = screen.getByRole('textbox');
    field.focus();
    fireEvent.change(field, { target: { value: '96' } });
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(metronome.setBpm).toHaveBeenCalledWith(96);
    expect(onWindowKey).not.toHaveBeenCalled();

    field.focus();
    fireEvent.change(field, { target: { value: '50' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    fireEvent.blur(field);
    expect(metronome.setBpm).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', onWindowKey);
  });
});
