import { describe, expect, it } from 'vitest';
import { base64Chunks } from './blob-base64';

describe('base64Chunks', () => {
  it('os pedaços juntos são o base64 do arquivo inteiro', async () => {
    const bytes = Uint8Array.from({ length: 20 }, (_, index) => index * 12);
    const chunks: string[] = [];
    for await (const chunk of base64Chunks(new Blob([bytes]), 6)) {
      chunks.push(chunk);
    }
    expect(chunks).toHaveLength(4);
    expect(chunks.join('')).toBe(btoa(String.fromCharCode(...bytes)));
  });
});
