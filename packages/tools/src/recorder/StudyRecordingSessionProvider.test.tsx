// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudyRecordingSession } from './recording-session-context';
import type {
  StudyRecordingInput,
  StudyRecordingRecord,
  StudyRecordingStore,
} from './recording-types';
import { StudyRecordingSessionProvider } from './StudyRecordingSessionProvider';
import { useStudyRecordings } from './useStudyRecordings';

class FakeMediaRecorder {
  static isTypeSupported = () => true;
  state = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['audio']) });
    this.onstop?.();
  }
}

function createMemoryStore() {
  const rows: StudyRecordingRecord[] = [];
  const store: StudyRecordingStore = {
    list: vi.fn(async () => [...rows]),
    add: vi.fn(async (input: StudyRecordingInput) => {
      const record: StudyRecordingRecord = {
        ...input,
        id: `r${rows.length + 1}`,
        createdAt: input.createdAt ?? '2026-12-19T10:00:00.000Z',
        byteSize: input.blob.size,
      };
      rows.push(record);
      return record;
    }),
    rename: vi.fn(async (_id: string, title: string) => title),
    remove: vi.fn(async () => undefined),
    createDraft: vi.fn(async () => undefined),
    appendDraftChunk: vi.fn(async () => undefined),
    removeDraft: vi.fn(async () => undefined),
    recoverStaleDrafts: vi.fn(async () => []),
    requestPersistence: vi.fn(async () => true),
  };
  return store;
}

function renderSession(store: StudyRecordingStore) {
  const user = { id: 'u1' as string | null };
  const view = renderHook(
    () => ({
      session: useStudyRecordingSession(),
      list: useStudyRecordings({ organizationId: 'org', userId: 'u1' }),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <StudyRecordingSessionProvider store={store} userId={user.id}>
          {children}
        </StudyRecordingSessionProvider>
      ),
    },
  );
  return { ...view, user };
}

const stopTrack = vi.fn();

beforeEach(() => {
  stopTrack.mockClear();
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop: stopTrack }] }) },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('StudyRecordingSessionProvider', () => {
  it('grava no armazenamento recebido, apaga o rascunho e atualiza a lista', async () => {
    const store = createMemoryStore();
    const { result } = renderSession(store);
    expect(store.recoverStaleDrafts).toHaveBeenCalledWith('u1');

    await act(() =>
      result.current.session.start({
        organizationId: 'org',
        userId: 'u1',
        titlePrefix: 'Sonata',
        pieceFileId: 'f1',
        startPage: 3,
      }),
    );
    expect(result.current.session.status).toBe('recording');

    await act(async () => {
      await result.current.session.stop();
    });

    expect(store.add).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org',
        userId: 'u1',
        title: expect.stringMatching(/^Sonata · /),
        pageMarks: [{ atSec: 0, pieceFileId: 'f1', page: 3 }],
      }),
    );
    expect(store.removeDraft).toHaveBeenCalledOnce();
    expect(stopTrack).toHaveBeenCalled();
    expect(result.current.session.status).toBe('idle');
    await waitFor(() => expect(result.current.list.recordings).toHaveLength(1));
  });

  it('salva a gravação em andamento quando o usuário sai', async () => {
    const store = createMemoryStore();
    const { result, rerender, user } = renderSession(store);
    await act(() => result.current.session.start({ organizationId: 'org', userId: 'u1' }));

    user.id = null;
    rerender();

    await waitFor(() => expect(store.add).toHaveBeenCalledOnce());
    await waitFor(() => expect(result.current.session.status).toBe('idle'));
  });
});
