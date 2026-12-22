// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolPreferencesContext, type ToolPreferencesStore } from '../preferences';
import { PianoEngine } from './piano-engine';
import { PIANO_KEYS, PIANO_WHITE_KEY_COUNT, pianoKeyFrequency } from './piano-keys';
import { StudyPianoCard } from './StudyPianoCard';

// O jsdom não tem PointerEvent; sem isso o evento chega sem `button`.
vi.stubGlobal('PointerEvent', window.PointerEvent ?? MouseEvent);

const store: ToolPreferencesStore = {
  loadMetronome: () => ({}),
  saveMetronome: () => undefined,
  loadTuner: () => ({
    tunerTransposeSemitones: 0,
    tunerTransposePartId: null,
    tunerReferenceA4Hz: 442,
  }),
  saveTuner: () => undefined,
};

const start = vi.spyOn(PianoEngine.prototype, 'start').mockImplementation(() => undefined);
const stop = vi.spyOn(PianoEngine.prototype, 'stop').mockImplementation(() => undefined);

const key = (name: string) => screen.getByRole('button', { name });
const isOn = (name: string) => key(name).getAttribute('aria-pressed') === 'true';
const down = (name: string) => fireEvent.pointerDown(key(name), { button: 0, pointerType: 'touch' });
const tap = (name: string) => {
  down(name);
  fireEvent.pointerUp(key(name));
};
const togglePedal = () => fireEvent.click(screen.getByRole('switch', { name: 'Pedal' }));

beforeEach(() => {
  start.mockClear();
  stop.mockClear();
  render(
    <ToolPreferencesContext.Provider value={store}>
      <StudyPianoCard userId="u1" />
    </ToolPreferencesContext.Provider>,
  );
});

afterEach(cleanup);

describe('teclas do piano', () => {
  it('tem 88 teclas com nome e afinação corretos', () => {
    expect(PIANO_KEYS).toHaveLength(88);
    expect(PIANO_WHITE_KEY_COUNT).toBe(52);
    expect(PIANO_KEYS[0]).toMatchObject({ solfege: 'Lá', cipher: 'A0' });
    expect(PIANO_KEYS[87]).toMatchObject({ solfege: 'Dó', cipher: 'C8' });
    expect(pianoKeyFrequency(60, 440)).toBeCloseTo(261.63, 2);
  });
});

describe('StudyPianoCard', () => {
  it('sem pedal, soa só enquanto a tecla está apertada, na referência do afinador', () => {
    down('Lá 4');
    expect(start).toHaveBeenCalledWith(69, 442);
    expect(isOn('Lá 4')).toBe(true);
    fireEvent.pointerUp(key('Lá 4'));
    expect(isOn('Lá 4')).toBe(false);
    expect(stop).toHaveBeenCalledWith(69);
  });

  it('com pedal, sustenta várias notas até cada uma ser tocada de novo', () => {
    togglePedal();
    tap('Dó 4');
    tap('Mi 4');
    expect(isOn('Dó 4') && isOn('Mi 4')).toBe(true);
    tap('Dó 4');
    expect(isOn('Dó 4')).toBe(false);
    expect(isOn('Mi 4')).toBe(true);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('desligar o pedal solta as notas presas', () => {
    togglePedal();
    tap('Dó 4');
    tap('Sol♯ 4');
    togglePedal();
    expect(isOn('Dó 4') || isOn('Sol♯ 4')).toBe(false);
  });

  it('rolar o teclado não prende nem solta notas', () => {
    togglePedal();
    down('Ré 4');
    fireEvent.pointerCancel(key('Ré 4'));
    expect(isOn('Ré 4')).toBe(false);

    tap('Mi 4');
    down('Mi 4');
    fireEvent.pointerCancel(key('Mi 4'));
    expect(isOn('Mi 4')).toBe(true);
  });

  it('toca pelo teclado do computador e ignora a repetição da tecla', () => {
    fireEvent.keyDown(key('Dó 4'), { key: ' ' });
    fireEvent.keyDown(key('Dó 4'), { key: ' ', repeat: true });
    expect(start).toHaveBeenCalledTimes(1);
    fireEvent.keyUp(key('Dó 4'), { key: ' ' });
    expect(isOn('Dó 4')).toBe(false);
  });
});
