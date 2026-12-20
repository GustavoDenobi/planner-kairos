import type * as pdfjs from 'pdfjs-dist';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusPageWork, schedulePageWork, type PageWorkKind } from './page-work-queue';

function documentWithQueue() {
  const started: string[] = [];
  const cleaned: number[] = [];
  const pdf = {
    getPage: async (pageNumber: number) => ({ cleanup: () => cleaned.push(pageNumber) }),
  } as unknown as pdfjs.PDFDocumentProxy;
  const finish = new Map<string, () => void>();
  const add = (pageNumber: number, kind: PageWorkKind = 'render') => {
    const name = `${kind}:${pageNumber}`;
    return schedulePageWork(pdf, pageNumber, kind, () => {
      started.push(name);
      return new Promise((resolve) => finish.set(name, resolve));
    });
  };
  const complete = async (name: string) => {
    finish.get(name)!();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { pdf, started, cleaned, add, complete };
}

describe('fila de páginas', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('desenha uma por vez, da mais próxima da tela para a mais distante', async () => {
    const { pdf, started, add, complete } = documentWithQueue();
    focusPageWork(pdf, 10);
    [8, 12, 11, 10].forEach((page) => add(page));
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toEqual(['render:10']);

    // A pessoa continuou rolando: a ordem acompanha.
    await vi.advanceTimersByTimeAsync(300);
    focusPageWork(pdf, 12);
    await complete('render:10');
    expect(started.at(-1)).toBe('render:12');
    await complete('render:12');
    expect(started.at(-1)).toBe('render:11');
  });

  it('não desenha a página que saiu da tela antes da vez dela', async () => {
    const { started, add, complete } = documentWithQueue();
    add(1);
    const left = add(2);
    add(3);
    await vi.advanceTimersByTimeAsync(0);
    left.cancel();
    await complete('render:1');
    expect(started).toEqual(['render:1', 'render:3']);
  });

  it('desenha a página assim que é medida, antes de abrir outra', async () => {
    const { pdf, started, add, complete } = documentWithQueue();
    focusPageWork(pdf, 14);
    add(14, 'sample');
    add(13, 'sample');
    await vi.advanceTimersByTimeAsync(0);
    await complete('sample:14');
    // O pedido de desenho chega um instante depois da medida.
    add(14);
    await vi.advanceTimersByTimeAsync(50);
    expect(started).toEqual(['sample:14', 'render:14']);
    await complete('render:14');
    expect(started.at(-1)).toBe('sample:13');
  });

  it('não começa página nenhuma durante um salto rápido', async () => {
    const { pdf, started, add } = documentWithQueue();
    for (const page of [3, 6, 9]) {
      focusPageWork(pdf, page);
      add(page);
      await vi.advanceTimersByTimeAsync(page === 3 ? 0 : 100);
    }
    expect(started).toEqual(['render:3']);
  });

  it('mede as margens das páginas distantes só quando a leitura assenta', async () => {
    const { pdf, started, add } = documentWithQueue();
    focusPageWork(pdf, 5);
    add(20, 'sample');
    await vi.advanceTimersByTimeAsync(300);
    focusPageWork(pdf, 6);
    await vi.advanceTimersByTimeAsync(500);
    expect(started).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(started).toEqual(['sample:20']);
  });

  it('solta as páginas já usadas, e todas quando não há mais o que fazer', async () => {
    const { cleaned, add, complete } = documentWithQueue();
    [1, 2, 3].forEach((page) => add(page));
    await vi.advanceTimersByTimeAsync(0);
    await complete('render:1');
    await complete('render:2');
    expect(cleaned).toEqual([]);
    await complete('render:3');
    expect(cleaned).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(cleaned).toEqual([1, 2, 3]);
  });

  it('segue em frente quando uma página falha', async () => {
    const { pdf, started, add } = documentWithQueue();
    const failed = schedulePageWork(pdf, 1, 'render', () => Promise.reject(new Error('falhou')));
    const outcome = expect(failed.done).rejects.toThrow('falhou');
    add(2);
    await vi.advanceTimersByTimeAsync(0);
    await outcome;
    expect(started).toEqual(['render:2']);
  });
});
