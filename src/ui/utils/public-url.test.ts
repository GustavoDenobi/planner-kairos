import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPublicUrl } from './public-url';

describe('buildPublicUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('usa a origem atual no navegador', () => {
    expect(buildPublicUrl('/convite/abc', false)).toBe(`${window.location.origin}/convite/abc`);
  });

  it('usa VITE_APP_URL no app nativo', () => {
    vi.stubEnv('VITE_APP_URL', 'https://exemplo.com/ ');
    expect(buildPublicUrl('reivindicar/xyz', true)).toBe('https://exemplo.com/reivindicar/xyz');
  });

  it('cai no domínio de produção se VITE_APP_URL estiver vazio no app nativo', () => {
    vi.stubEnv('VITE_APP_URL', '');
    expect(buildPublicUrl('/convite/abc', true)).toBe('https://planner.d9digital.com/convite/abc');
  });
});
