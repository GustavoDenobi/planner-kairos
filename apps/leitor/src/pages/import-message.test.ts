import { describe, expect, it } from 'vitest';
import { importMessage } from './import-message';

const ok = { ok: true, pieceId: 'p', fileId: 'f' } as const;

describe('importMessage', () => {
  it('só fala quando há algo a dizer', () => {
    expect(importMessage([ok])).toBeNull();
    expect(importMessage([ok, ok])).toBe('2 arquivos importados.');
    expect(importMessage([ok, { ok: false, fileName: 'a.pdf', reason: 'unsupported' }])).toBe(
      '1 arquivo importado. “a.pdf”: não é PDF nem áudio.',
    );
    expect(importMessage([{ ok: false, fileName: 'a.pdf', reason: 'storage' }])).toBe(
      'Não foi possível guardar “a.pdf”. Verifique o espaço livre.',
    );
  });
});
