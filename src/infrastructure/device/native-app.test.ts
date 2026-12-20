import { describe, expect, it } from 'vitest';
import { NATIVE_OAUTH_REDIRECT, oauthCallbackPath } from './native-app';
import { safeFilename } from './native-files';

describe('oauthCallbackPath', () => {
  it('leva o código do login para a tela de retorno', () => {
    expect(oauthCallbackPath(`${NATIVE_OAUTH_REDIRECT}?code=abc-123`)).toBe(
      '/auth/callback?code=abc-123',
    );
  });

  it('repassa a recusa do login', () => {
    expect(oauthCallbackPath(`${NATIVE_OAUTH_REDIRECT}?error=access_denied`)).toBe(
      '/auth/callback?error=access_denied',
    );
  });

  it('descarta parâmetros desconhecidos e tokens no fragmento', () => {
    expect(oauthCallbackPath(`${NATIVE_OAUTH_REDIRECT}?code=a&next=/x#access_token=t`)).toBe(
      '/auth/callback?code=a',
    );
  });

  it('ignora outros links', () => {
    expect(oauthCallbackPath('com.d9digital.plannermusical://outro?code=a')).toBeNull();
    expect(oauthCallbackPath(`${NATIVE_OAUTH_REDIRECT}/extra?code=a`)).toBeNull();
  });
});

describe('safeFilename', () => {
  it('mantém acentos e troca o que o sistema não aceita', () => {
    expect(safeFilename('Canção: nº 1/2.pdf')).toBe('Canção- nº 1-2.pdf');
  });

  it('nunca sai da pasta nem fica vazio', () => {
    expect(safeFilename('../../x')).toBe('-..-x');
    expect(safeFilename('  ')).toBe('arquivo');
  });
});
