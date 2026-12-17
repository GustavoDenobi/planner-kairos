import { describe, expect, it } from 'vitest';
import { describeMcpRedirectDestination } from './redirect-destination';

describe('destino do retorno OAuth do conector', () => {
  it('reconhece Claude e ChatGPT', () => {
    expect(describeMcpRedirectDestination('https://claude.ai/api/mcp/auth_callback')).toEqual({
      kind: 'trusted',
      provider: 'Claude',
      host: 'claude.ai',
    });
    expect(describeMcpRedirectDestination('https://chatgpt.com/connector_platform_oauth_redirect')).toMatchObject({
      kind: 'trusted',
      provider: 'ChatGPT',
    });
  });

  it('não se deixa enganar por domínios parecidos', () => {
    expect(describeMcpRedirectDestination('https://claude.ai.golpe.com/cb')).toEqual({
      kind: 'unknown',
      host: 'claude.ai.golpe.com',
    });
    expect(describeMcpRedirectDestination('https://fakeclaude.ai/cb').kind).toBe('unknown');
    expect(describeMcpRedirectDestination('http://claude.ai/cb').kind).toBe('unknown');
  });

  it('trata localhost e esquemas de aplicativo como aplicativo no aparelho', () => {
    expect(describeMcpRedirectDestination('http://localhost:33418/callback')).toEqual({ kind: 'local', label: 'localhost' });
    expect(describeMcpRedirectDestination('http://127.0.0.1:9999/cb').kind).toBe('local');
    expect(describeMcpRedirectDestination('cursor://anysphere.cursor-mcp/oauth/callback')).toEqual({
      kind: 'local',
      label: 'cursor://',
    });
  });

  it('marca o resto como desconhecido', () => {
    expect(describeMcpRedirectDestination('https://planner-oficial.com/cb')).toEqual({
      kind: 'unknown',
      host: 'planner-oficial.com',
    });
    expect(describeMcpRedirectDestination('não é url').kind).toBe('unknown');
  });
});
