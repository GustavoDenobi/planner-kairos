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
  createScoreAiGateway,
  mapFilePartResponse,
  mapPartSplitResponse,
  mapPieceDetailsResponse,
} from '@/infrastructure/supabase/score-ai-gateway';

describe('mapPartSplitResponse', () => {
  it('maps segments and drops malformed ones', () => {
    const result = mapPartSplitResponse({
      segments: [
        { label: ' Flauta 1 ', startPage: 1, endPage: 2, partId: 'p1', partDivisionId: 'd1' },
        { label: '', startPage: 3, endPage: 2, partId: null, partDivisionId: 'd9' },
        { label: 'Sem página', endPage: 4 },
        null,
      ],
      cached: false,
    });
    expect(result).toEqual({
      ok: true,
      value: [
        { label: 'Flauta 1', startPage: 1, endPage: 2, partId: 'p1', partDivisionId: 'd1' },
        { label: 'Páginas 3–2', startPage: 3, endPage: 3, partId: null, partDivisionId: null },
      ],
    });
  });

  it('maps quota errors', () => {
    expect(mapPartSplitResponse({ error: 'quota_exceeded' })).toEqual({
      ok: false,
      error: 'quota_exceeded',
    });
    expect(mapPartSplitResponse({ error: 'weird' })).toEqual({
      ok: false,
      error: 'suggestion_failed',
    });
  });
});

describe('mapPieceDetailsResponse', () => {
  it('normalizes empty text to null', () => {
    const result = mapPieceDetailsResponse({
      details: {
        title: ' Noite feliz ',
        composer: '',
        aliases: ['Stille Nacht', 3, ' '],
        categoryId: 'c1',
        themeIds: ['t1'],
      },
    });
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'Noite feliz',
        composer: null,
        arranger: null,
        aliases: ['Stille Nacht'],
        instrumentation: null,
        key: null,
        tempo: null,
        duration: null,
        categoryId: 'c1',
        themeIds: ['t1'],
      },
    });
  });
});

describe('createScoreAiGateway', () => {
  beforeEach(() => {
    mockFunctionsInvoke.mockReset();
    mockRefreshSession.mockReset();
  });

  it('calls the part split function with the file id', async () => {
    mockFunctionsInvoke.mockResolvedValue({ data: { segments: [] }, error: null });
    const result = await createScoreAiGateway().suggestPartSplit('file-1');
    expect(mockFunctionsInvoke).toHaveBeenCalledWith('suggest-part-split', {
      body: { pieceFileId: 'file-1' },
    });
    expect(result).toEqual({ ok: true, value: [] });
  });

  it('reads the error body of a non-2xx answer', async () => {
    mockFunctionsInvoke.mockResolvedValue({
      data: null,
      error: { context: new Response(JSON.stringify({ error: 'ai_disabled' }), { status: 403 }) },
    });
    const result = await createScoreAiGateway().suggestPieceDetails('file-1');
    expect(mockFunctionsInvoke).toHaveBeenCalledWith('suggest-piece-details', {
      body: { pieceFileId: 'file-1' },
    });
    expect(result).toEqual({ ok: false, error: 'ai_disabled' });
  });
});

describe('mapFilePartResponse', () => {
  it('maps a part, no part, and errors', () => {
    expect(mapFilePartResponse({ part: { partId: 'p1', partDivisionId: null, printedName: 'Fl' } })).toEqual({
      ok: true,
      value: { partId: 'p1', partDivisionId: null },
    });
    expect(mapFilePartResponse({ part: null, cached: true })).toEqual({ ok: true, value: null });
    expect(mapFilePartResponse({ error: 'quota_exceeded' })).toEqual({
      ok: false,
      error: 'quota_exceeded',
    });
  });

  it('sends the first page as base64 with the hash', async () => {
    mockFunctionsInvoke.mockReset();
    mockFunctionsInvoke.mockResolvedValue({ data: { part: null }, error: null });
    // jsdom's Blob has no arrayBuffer(); browsers do.
    const page = Object.assign(new Blob(['%PDF-1'], { type: 'application/pdf' }), {
      arrayBuffer: async () => new TextEncoder().encode('%PDF-1').buffer,
    });
    await createScoreAiGateway().suggestFilePart('org-1', page, 'a'.repeat(64));
    expect(mockFunctionsInvoke).toHaveBeenCalledWith('suggest-file-part', {
      body: { organizationId: 'org-1', contentHash: 'a'.repeat(64), firstPagePdf: btoa('%PDF-1') },
    });
  });
});
