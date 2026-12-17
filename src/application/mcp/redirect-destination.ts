/**
 * Para onde vão os dados de uma autorização OAuth do conector, a partir do endereço de retorno
 * do cliente. Com o cadastro dinâmico de clientes, o nome do app é escolhido por quem o cadastrou;
 * o domínio do retorno não: é para lá que o código de acesso é entregue.
 */
export type McpRedirectDestination =
  /** IA conhecida (o código só serve para quem iniciou o fluxo nela, por causa do PKCE). */
  | { kind: 'trusted'; provider: string; host: string }
  /** Aplicativo neste aparelho (localhost ou esquema próprio, como `cursor://`). */
  | { kind: 'local'; label: string }
  /** Site desconhecido: pode ser golpe. */
  | { kind: 'unknown'; host: string };

const TRUSTED_PROVIDERS: ReadonlyArray<{ provider: string; domains: readonly string[] }> = [
  { provider: 'Claude', domains: ['claude.ai', 'claude.com', 'anthropic.com'] },
  { provider: 'ChatGPT', domains: ['chatgpt.com', 'openai.com'] },
];

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function describeMcpRedirectDestination(redirectUri: string): McpRedirectDestination {
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return { kind: 'unknown', host: redirectUri || 'endereço desconhecido' };
  }

  const host = url.hostname.toLowerCase();

  if (url.protocol === 'http:' || url.protocol === 'https:') {
    if (LOCAL_HOSTS.has(host)) {
      return { kind: 'local', label: 'localhost' };
    }
    if (url.protocol === 'https:') {
      const trusted = TRUSTED_PROVIDERS.find((entry) => entry.domains.some((domain) => matchesDomain(host, domain)));
      if (trusted) {
        return { kind: 'trusted', provider: trusted.provider, host };
      }
    }
    return { kind: 'unknown', host };
  }

  // Esquema próprio de aplicativo instalado (ex.: cursor://, vscode://).
  if (/^[a-z][a-z0-9+.-]*:$/.test(url.protocol) && !['javascript:', 'data:', 'file:'].includes(url.protocol)) {
    return { kind: 'local', label: `${url.protocol}//` };
  }

  return { kind: 'unknown', host: host || url.protocol };
}
