import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocalFirst } from './useLocalFirst';

type Item = { id: string; text: string };
const describeItems = (items: Item[]) =>
  items.map((item) => ({ key: item.id, slot: 'seg', content: item.text }));
const A = { id: 'a', text: 'A' };
const B = { id: 'b', text: 'B' };

function setup() {
  const { result } = renderHook(() => useLocalFirst(describeItems));
  act(() => result.current.showLocal('semana', [A]));
  const receive = (value: Item[], options?: { quiet?: boolean; hold?: boolean }, context = 'semana') => {
    let outcome: ReturnType<typeof result.current.receive> | undefined;
    act(() => {
      outcome = result.current.receive(context, value, options);
    });
    return outcome;
  };
  return { result, receive };
}

describe('useLocalFirst', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resposta igual não muda nada', () => {
    const { result, receive } = setup();
    const before = result.current.shown;
    expect(receive([{ ...A }])).toEqual({ result: 'same', withdrew: false });
    expect(result.current.shown).toBe(before);
    expect(result.current.highlightedKeys.size).toBe(0);
  });

  it('aplica direto enquanto o usuário não mexeu, com destaque de 2 s', () => {
    const { result, receive } = setup();
    expect(receive([A, B])?.result).toBe('applied');
    expect(result.current.shown?.value).toEqual([A, B]);
    expect([...result.current.highlightedKeys]).toEqual(['b']);
    act(() => void vi.advanceTimersByTime(2_000));
    expect(result.current.highlightedKeys.size).toBe(0);
  });

  it('depois de mexer, item novo espera o "Mostrar"', () => {
    const { result, receive } = setup();
    fireEvent.pointerDown(window);
    expect(receive([A, B])?.result).toBe('pending');
    expect(result.current.shown?.value).toEqual([A]);
    expect(result.current.hasPending).toBe(true);

    act(() => result.current.applyPending());
    expect(result.current.shown?.value).toEqual([A, B]);
    expect(result.current.hasPending).toBe(false);
    expect([...result.current.highlightedKeys]).toEqual(['b']);
  });

  it('depois de mexer, texto alterado no lugar entra sozinho', () => {
    const { result, receive } = setup();
    fireEvent.wheel(window);
    expect(receive([{ id: 'a', text: 'A2' }])?.result).toBe('applied');
    expect(result.current.hasPending).toBe(false);
  });

  it('mudança do próprio usuário entra sem espera nem destaque', () => {
    const { result, receive } = setup();
    fireEvent.pointerDown(window);
    expect(receive([A, B], { quiet: true })?.result).toBe('applied');
    expect(result.current.highlightedKeys.size).toBe(0);
  });

  it('com edição em curso, até a troca no lugar espera', () => {
    const { result, receive } = setup();
    expect(receive([{ id: 'a', text: 'A2' }], { hold: true })?.result).toBe('pending');
    expect(result.current.shown?.value).toEqual([A]);
    expect(result.current.getLatest()).toEqual([{ id: 'a', text: 'A2' }]);
  });

  it('retira a espera se o servidor voltar ao que está na tela', () => {
    const { result, receive } = setup();
    fireEvent.pointerDown(window);
    receive([A, B]);
    expect(receive([A])).toEqual({ result: 'same', withdrew: true });
    expect(result.current.hasPending).toBe(false);
  });

  it('outro período começa do zero, e a cópia nunca cobre o que já está na tela', () => {
    const { result, receive } = setup();
    fireEvent.pointerDown(window);
    receive([A, B]);
    expect(receive([B], undefined, 'outra')?.result).toBe('first');
    expect(result.current.hasPending).toBe(false);
    act(() => result.current.showLocal('outra', [A]));
    expect(result.current.shown?.value).toEqual([B]);
  });
});
