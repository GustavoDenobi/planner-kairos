import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFunctionsInvoke = vi.fn();
const mockRefreshSession = vi.fn();

vi.mock('./client', () => ({
  supabase: {
    auth: {
      refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
    },
    functions: {
      invoke: (...args: unknown[]) => mockFunctionsInvoke(...args),
    },
  },
}));

import {
  createTocSuggestionGateway,
  mapTocSuggestionResponse,
} from '@/infrastructure/supabase/toc-suggestion-gateway';

describe('mapTocSuggestionResponse', () => {
  it('maps lessons and drops malformed items', () => {
    const result = mapTocSuggestionResponse({
      lessons: [
        { label: ' Lição 1 ', lessonNumber: 1, pageNumber: 3, targetX: 0.5, targetY: 0.2 },
        { label: 'Lição 2', lessonNumber: null, pageNumber: 4, targetX: null, targetY: 0.4 },
        { label: '', pageNumber: 5 },
        { label: 'Sem página' },
        { label: 'Página zero', pageNumber: 0 },
        null,
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: [
        { label: 'Lição 1', lessonNumber: 1, pageNumber: 3, targetX: 0.5, targetY: 0.2 },
        { label: 'Lição 2', lessonNumber: null, pageNumber: 4, targetX: null, targetY: null },
      ],
    });
  });

  it('maps known errors and falls back to suggestion_failed', () => {
    expect(mapTocSuggestionResponse({ error: 'rate_limited' })).toEqual({
      ok: false,
      error: 'rate_limited',
    });
    expect(mapTocSuggestionResponse({ error: 'ai_busy' })).toEqual({
      ok: false,
      error: 'ai_busy',
    });
    expect(mapTocSuggestionResponse({ error: 'ai_failed' })).toEqual({
      ok: false,
      error: 'suggestion_failed',
    });
    expect(mapTocSuggestionResponse(null)).toEqual({ ok: false, error: 'suggestion_failed' });
  });
});

describe('createTocSuggestionGateway', () => {
  beforeEach(() => {
    mockFunctionsInvoke.mockReset();
    mockRefreshSession.mockReset();
  });

  const notAuthenticated = () => ({
    data: null,
    error: {
      context: new Response(JSON.stringify({ error: 'not_authenticated' }), { status: 401 }),
    },
  });

  it('calls the suggest-toc function with the file id', async () => {
    mockFunctionsInvoke.mockResolvedValue({ data: { lessons: [] }, error: null });
    const result = await createTocSuggestionGateway().suggestForFile('file-1');
    expect(mockFunctionsInvoke).toHaveBeenCalledWith('suggest-toc', {
      body: { pieceFileId: 'file-1' },
    });
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('reads the error body of a non-2xx response', async () => {
    mockFunctionsInvoke.mockResolvedValue({
      data: null,
      error: { context: new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }) },
    });
    const result = await createTocSuggestionGateway().suggestForFile('file-1');
    expect(result).toEqual({ ok: false, error: 'forbidden' });
  });

  it('refreshes the session and retries once when the session is gone', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce(notAuthenticated())
      .mockResolvedValueOnce({ data: { lessons: [] }, error: null });
    mockRefreshSession.mockResolvedValue({ data: { session: { access_token: 't' } }, error: null });
    const result = await createTocSuggestionGateway().suggestForFile('file-1');
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('gives up when the refresh fails', async () => {
    mockFunctionsInvoke.mockResolvedValue(notAuthenticated());
    mockRefreshSession.mockResolvedValue({ data: { session: null }, error: new Error('gone') });
    const result = await createTocSuggestionGateway().suggestForFile('file-1');
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, error: 'not_authenticated' });
  });
});
