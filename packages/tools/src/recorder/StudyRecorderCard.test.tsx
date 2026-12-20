// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyRecordingRecord, StudyRecordingStore } from './recording-types';
import { StudyRecorderCard } from './StudyRecorderCard';
import { StudyRecordingSessionProvider } from './StudyRecordingSessionProvider';

const base = {
  organizationId: 'org',
  userId: 'u1',
  createdAt: '2026-12-19T10:00:00.000Z',
  durationMs: 1000,
  mimeType: 'audio/webm',
  byteSize: 3,
};
const inPiece: StudyRecordingRecord = {
  ...base,
  id: 'r1',
  title: 'Da obra',
  pieceId: 'p1',
  pieceFileId: 'f1',
  startPage: 2,
};
const loose: StudyRecordingRecord = { ...base, id: 'r2', title: 'Avulsa' };

function renderCard(
  props: Partial<Parameters<typeof StudyRecorderCard>[0]> = {},
  rows = [inPiece, loose],
  readAudio: StudyRecordingStore['readAudio'] = vi.fn(async () => new Blob(['som'])),
) {
  const store = {
    list: async () => rows,
    readAudio,
    recoverStaleDrafts: async () => [],
  } as Partial<StudyRecordingStore> as StudyRecordingStore;
  render(
    <StudyRecordingSessionProvider store={store} userId="u1">
      <StudyRecorderCard organizationId="org" userId="u1" {...props} />
    </StudyRecordingSessionProvider>,
  );
  return { readAudio };
}

const play = vi.fn(async () => undefined);

beforeEach(() => {
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  URL.createObjectURL = () => 'blob:som';
  URL.revokeObjectURL = () => undefined;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StudyRecorderCard', () => {
  it('lê o áudio só quando a gravação é tocada', async () => {
    const { readAudio } = renderCard({}, [loose]);
    const button = await screen.findByRole('button', { name: 'Reproduzir gravação' });
    expect(readAudio).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => expect(play).toHaveBeenCalledOnce());
    expect(readAudio).toHaveBeenCalledWith('r2');
  });

  it('toca no próprio toque o áudio que já veio na lista', async () => {
    const { readAudio } = renderCard({}, [{ ...loose, blob: new Blob(['som']) }]);
    fireEvent.click(await screen.findByRole('button', { name: 'Reproduzir gravação' }));
    expect(play).toHaveBeenCalledOnce();
    expect(readAudio).not.toHaveBeenCalled();
  });

  it('avisa quando o áudio se perdeu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderCard({}, [loose], async () => {
      throw new Error('perdido');
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Reproduzir gravação' }));
    await screen.findByText('Não foi possível tocar esta gravação.');
    screen.getByRole('button', { name: 'Reproduzir gravação' });
  });

  it('na tela da obra, mostra só as gravações dela', async () => {
    renderCard({ piece: { id: 'p1', title: 'Sonata' } });
    await screen.findByText('Da obra');
    expect(screen.queryByText('Avulsa')).toBeNull();
  });

  it('abre a partitura só das gravações feitas no leitor', async () => {
    const onOpenScore = vi.fn();
    renderCard({ onOpenScore });
    await screen.findByText('Da obra');
    const [first, second] = screen.getAllByRole('button', { name: 'Mais opções da gravação' });

    fireEvent.click(second!);
    expect(screen.queryByRole('menuitem', { name: 'Abrir partitura' })).toBeNull();
    fireEvent.mouseDown(document.body);

    fireEvent.click(first!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Abrir partitura' }));
    expect(onOpenScore).toHaveBeenCalledWith(inPiece);
  });
});
