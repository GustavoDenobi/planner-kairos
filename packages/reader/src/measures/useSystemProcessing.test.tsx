// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useCallback, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SystemBand } from '../render';
import type { ScoreReaderController } from '../ui';
import { EMPTY_MEASURE_LAYOUT, type MeasureLayout } from './measure-layout';
import { SystemProcessingDialogs } from './SystemProcessingDialogs';
import { packSystems } from './system-map';
import { useMeasureLayout, type MeasureLayoutSaveFailure } from './useMeasureLayout';
import { useSystemProcessing } from './useSystemProcessing';

const detection = vi.hoisted(() => ({
  detect: vi.fn<(pdf: unknown, page: number) => Promise<unknown>>(),
}));
vi.mock('../render', async (original) => ({
  ...(await original<object>()),
  PdfPageThumbnail: () => null,
  detectPageSystems: detection.detect,
}));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));

const band = (top: number): SystemBand => ({
  top,
  bottom: top + 0.2,
  staffTop: top,
  staffBottom: top + 0.2,
  bars: [0.5],
});
const packed = (top: number) => packSystems([band(top)]);
const pdf = {} as PDFDocumentProxy;
let PAGES = 3;
vi.stubGlobal(
  'IntersectionObserver',
  class {
    observe() {}
    disconnect() {}
  },
);

let layout: MeasureLayout;
let resumed: boolean;
const save = vi.fn<() => Promise<MeasureLayoutSaveFailure | null>>();

function Host({ initial, canEdit }: { initial: MeasureLayout; canEdit: boolean }) {
  const [current, setCurrent] = useState(initial);
  layout = current;
  const measureLayout = useMeasureLayout({
    layout: current,
    update: useCallback((change) => setCurrent(change), []),
    flush: save,
    saveStatus: 'idle',
  });
  const [lineModeRequested, setLineModeRequested] = useState(false);
  const cancelLineMode = useCallback(() => setLineModeRequested(false), []);
  const systemsReady = measureLayout.systemMap.size === PAGES;
  const reader = useMemo(
    () =>
      ({
        pdf,
        numPages: PAGES,
        canEditLines: canEdit,
        systemsReady,
        lineModeRequested,
        cancelLineMode,
        resumeLineMode: () => {
          resumed = true;
          setLineModeRequested(false);
        },
      }) as unknown as ScoreReaderController,
    [canEdit, cancelLineMode, lineModeRequested, systemsReady],
  );
  const processing = useSystemProcessing({ reader, layout: measureLayout });
  return (
    <>
      <button onClick={() => setLineModeRequested(true)}>Pedir</button>
      <button onClick={processing.reprocessFile}>Refazer</button>
      <button onClick={() => processing.reprocessPage(2)}>Refazer 2</button>
      <button onClick={() => processing.ignorePage(2)}>Ignorar 2</button>
      <SystemProcessingDialogs
        processing={processing}
        pdf={pdf}
        numPages={PAGES}
        firstTocEntry={{ label: 'Lição 1', pageNumber: 3 }}
      />
    </>
  );
}

const click = async (name: string | RegExp, role = 'button') => {
  await act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
};
const start = (initial = EMPTY_MEASURE_LAYOUT, canEdit = true) =>
  render(<Host initial={initial} canEdit={canEdit} />);

const adjusted: MeasureLayout = {
  ...EMPTY_MEASURE_LAYOUT,
  systems: { 1: packed(0), 2: packed(0), 3: packed(0) },
  boundaries: { 2: [0.1, 0.9], 3: [0.1, 0.9] },
};

beforeEach(() => {
  PAGES = 3;
  resumed = false;
  save.mockReset().mockResolvedValue(null);
  detection.detect.mockReset().mockImplementation(async (_pdf, page) => [band(page / 10)]);
});
afterEach(cleanup);

describe('useSystemProcessing', () => {
  it('não analisa nada sem o usuário pedir', async () => {
    start();
    await act(async () => {});
    expect(detection.detect).not.toHaveBeenCalled();
  });

  it('processa tudo uma vez, grava, avisa e segue para o que foi pedido', async () => {
    start();
    await click('Pedir');
    expect(await screen.findByText('Partitura processada')).toBeTruthy();
    expect(detection.detect).toHaveBeenCalledTimes(PAGES);
    expect(layout.systems).toEqual({ 1: packed(0.1), 2: packed(0.2), 3: packed(0.3) });
    expect(save).toHaveBeenCalledTimes(1);
    expect(resumed).toBe(false);
    await click('OK');
    expect(resumed).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mostra o progresso, e cancelar descarta tudo', async () => {
    let release = () => {};
    detection.detect.mockImplementation((_pdf, page) =>
      page === 1
        ? Promise.resolve([band(0.1)])
        : new Promise((resolve) => (release = () => resolve([band(0.2)]))),
    );
    start();
    await click('Pedir');
    expect(screen.getByText('1 de 3 páginas')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('33');
    await click('Cancelar');
    await act(async () => release());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(layout).toBe(EMPTY_MEASURE_LAYOUT);
    expect(save).not.toHaveBeenCalled();
    expect(detection.detect).toHaveBeenCalledTimes(2);
    expect(resumed).toBe(false);
  });

  it('com várias páginas, escolhe antes e só processa as marcadas', async () => {
    PAGES = 6;
    start();
    await click('Pedir');
    expect(screen.getByText('Quais páginas têm música?')).toBeTruthy();
    expect(detection.detect).not.toHaveBeenCalled();
    await click(/Ignorar páginas 1 a 2/);
    await click('Página 5');
    await click('Ignorar da 5 em diante');
    await click('Página 6, ignorada');
    await click('Processar 3 de 6 páginas');
    await screen.findByText('Partitura processada');
    expect(detection.detect.mock.calls.map(([, page]) => page)).toEqual([3, 4, 6]);
    expect(layout.systems).toEqual({
      1: null,
      2: null,
      3: packed(0.3),
      4: packed(0.4),
      5: null,
      6: packed(0.6),
    });
    await click('OK');
    expect(resumed).toBe(true);

    // Reprocessando, a escolha começa como ficou.
    await click('Refazer');
    expect(screen.getByRole('button', { name: 'Processar 3 de 6 páginas' })).toBeTruthy();
  });

  it('cancelar a escolha não muda nada, e sem página marcada não processa', async () => {
    PAGES = 6;
    start();
    await click('Pedir');
    await click('Página 1');
    await click('Ignorar da 1 em diante');
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: /^Processar 0/ }).disabled,
    ).toBe(true);
    await click('Cancelar');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(layout).toBe(EMPTY_MEASURE_LAYOUT);
    expect(resumed).toBe(false);
  });

  it('ignorar uma página ajustada pergunta antes; processá-la de novo a traz de volta', async () => {
    start(adjusted);
    await click('Ignorar 2');
    expect(layout).toBe(adjusted);
    await click('Ignorar página');
    expect(layout.systems[2]).toBeNull();
    expect(layout.boundaries).toEqual({ 3: [0.1, 0.9] });
    expect(save).toHaveBeenCalledTimes(1);
    await click('Refazer 2');
    await screen.findByText('Partitura processada');
    expect(layout.systems[2]).toEqual(packed(0.2));
  });

  it('sem permissão, avisa em vez de processar', async () => {
    start(EMPTY_MEASURE_LAYOUT, false);
    await click('Pedir');
    expect(screen.getByText('Ainda não disponível')).toBeTruthy();
    expect(detection.detect).not.toHaveBeenCalled();
    await click('OK');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reprocessa só a página e descarta o ajuste dela', async () => {
    start(adjusted);
    await click('Refazer 2');
    expect(screen.getByText(/serão descartados/)).toBeTruthy();
    expect(detection.detect).not.toHaveBeenCalled();
    await click('Reprocessar página');
    await screen.findByText('Partitura processada');
    expect(detection.detect.mock.calls.map(([, page]) => page)).toEqual([2]);
    expect(layout.systems[2]).toEqual(packed(0.2));
    expect(layout.boundaries).toEqual({ 3: [0.1, 0.9] });
  });

  it('reprocessa o arquivo todo mantendo as páginas ajustadas, ou não', async () => {
    start(adjusted);
    await click('Refazer');
    expect(screen.queryByText(/perderão os ajustes/)).toBeNull();
    await click(/^Processar 3/);
    await screen.findByText('Partitura processada');
    expect(layout.boundaries).toEqual(adjusted.boundaries);
    expect(layout.systems).toEqual({ 1: packed(0.1), 2: packed(0.2), 3: packed(0.3) });
    await click('OK');

    await click('Refazer');
    await click(/Manter os ajustes das 2 páginas/, 'checkbox');
    await click(/^Processar 3/);
    await screen.findByText('Partitura processada');
    expect(layout.boundaries).toEqual({});
  });

  it('uma página ilegível não apaga o que ela já tinha', async () => {
    detection.detect.mockImplementation(async (_pdf, page) => {
      if (page === 2) throw new Error('ilegível');
      return [band(page / 10)];
    });
    start(adjusted);
    await click('Refazer');
    await click(/Manter os ajustes das 2 páginas/, 'checkbox');
    await click(/^Processar 3/);
    expect(await screen.findByText(/Não foi possível ler a página 2/)).toBeTruthy();
    expect(layout.systems[2]).toEqual(packed(0));
    expect(layout.boundaries).toEqual({ 2: [0.1, 0.9] });
  });

  it('se nada pôde ser lido, não grava, e dá para tentar de novo', async () => {
    detection.detect.mockRejectedValue(new Error('sem memória'));
    start();
    await click('Pedir');
    expect(await screen.findByText('Não foi possível processar')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    detection.detect.mockImplementation(async () => [band(0.1)]);
    await click('Tentar de novo');
    await screen.findByText('Partitura processada');
    await click('OK');
    expect(resumed).toBe(true);
  });

  it('diz quando o resultado não foi gravado', async () => {
    save.mockResolvedValue({ message: 'Sem espaço no aparelho.', restored: null });
    start();
    await click('Pedir');
    expect(await screen.findByText('Sem espaço no aparelho.')).toBeTruthy();
  });
});
