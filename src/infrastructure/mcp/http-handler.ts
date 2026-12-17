import type { IncomingMessage, ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createKairosMcpServer } from '@/mcp/server';
import { McpAccessError } from '@/mcp/types';
import { authorizeMcpSession } from './access-gateway';
import { createMcpDeps } from './compose';
import { createRequestClient, runWithRequestClient } from './request-client';

/**
 * Servidor MCP remoto (Streamable HTTP, sem estado) + metadados OAuth do recurso.
 * Rotas (vercel.json): /mcp → api/mcp, /.well-known/oauth-protected-resource[/mcp] → api/mcp.
 * Autorização: OAuth 2.1 do Supabase Auth; o token é usado direto no PostgREST (RLS).
 */

export type McpHttpConfig = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** Origem pública do app (links nas respostas). Sem ela, usa a origem da requisição. */
  appUrl?: string;
};

export const MCP_PATH = '/mcp';
export const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource';

type RequestWithBody = IncomingMessage & { body?: unknown };

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

export function requestOrigin(req: IncomingMessage): string {
  const proto = header(req, 'x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  const host = header(req, 'x-forwarded-host')?.split(',')[0]?.trim() || header(req, 'host') || 'localhost';
  const scheme = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : proto;
  return `${scheme}://${host}`;
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [key, value] of Object.entries(headers)) {
    res.setHeader(key, value);
  }
  res.end(JSON.stringify(body));
}

function setCors(res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  );
  res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Session-Id');
}

export function protectedResourceMetadata(origin: string, config: McpHttpConfig) {
  return {
    resource: `${origin}${MCP_PATH}`,
    authorization_servers: [`${config.supabaseUrl.replace(/\/+$/, '')}/auth/v1`],
    bearer_methods_supported: ['header'],
    resource_name: 'Planner Musical',
    resource_documentation: `${origin}/`,
  };
}

function unauthorized(res: ServerResponse, origin: string, error?: 'invalid_token', description?: string) {
  const parts = [`resource_metadata="${origin}${PROTECTED_RESOURCE_PATH}${MCP_PATH}"`];
  if (error) {
    parts.unshift(`error="${error}"`);
    if (description) {
      parts.push(`error_description="${description}"`);
    }
  }
  sendJson(
    res,
    401,
    { error: error ?? 'unauthorized', error_description: description ?? 'Conecte o Planner Musical pela sua IA.' },
    { 'WWW-Authenticate': `Bearer ${parts.join(', ')}` },
  );
}

async function readBody(req: RequestWithBody): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body ? JSON.parse(req.body) : undefined;
    }
    if (Buffer.isBuffer(req.body)) {
      return req.body.length ? JSON.parse(req.body.toString('utf8')) : undefined;
    }
    return req.body;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    size += buffer.length;
    if (size > 1_000_000) {
      throw new Error('body_too_large');
    }
    chunks.push(buffer);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : undefined;
}

/** Erros do PostgREST quando o JWT é inválido ou expirou. */
function isJwtError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /JWT|PGRST30[0-9]|invalid claim|token is expired/i.test(message);
}

export async function handleMcpHttp(req: RequestWithBody, res: ServerResponse, config: McpHttpConfig) {
  const origin = requestOrigin(req);
  const url = new URL(req.url ?? '/', origin);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  // Na Vercel o rewrite de /.well-known/... chega como /api/mcp?route=resource-metadata.
  if (path.startsWith(PROTECTED_RESOURCE_PATH) || url.searchParams.get('route') === 'resource-metadata') {
    sendJson(res, 200, protectedResourceMetadata(origin, config), { 'Cache-Control': 'public, max-age=300' });
    return;
  }

  if (req.method !== 'POST') {
    // Servidor sem estado: sem stream SSE (GET) nem encerramento de sessão (DELETE).
    sendJson(res, 405, { error: 'method_not_allowed' }, { Allow: 'POST, OPTIONS' });
    return;
  }

  const authorization = header(req, 'authorization') ?? '';
  const token = /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim();
  if (!token) {
    unauthorized(res, origin);
    return;
  }

  let body: unknown;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 400, { jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null });
    return;
  }

  const client = createRequestClient(config.supabaseUrl, config.supabaseAnonKey, token);

  try {
    await authorizeMcpSession(client);
  } catch (error) {
    if (error instanceof McpAccessError && error.code === 'rate_limited') {
      sendJson(res, 429, { error: 'rate_limited' }, { 'Retry-After': '60' });
      return;
    }
    if (error instanceof McpAccessError || isJwtError(error)) {
      unauthorized(res, origin, 'invalid_token', 'Conexao expirada ou desconectada.');
      return;
    }
    console.error('[mcp] session check failed', error);
    sendJson(res, 503, { error: 'unavailable' });
    return;
  }

  await runWithRequestClient(client, async () => {
    const server = createKairosMcpServer(createMcpDeps(client, (config.appUrl || origin).replace(/\/+$/, '')));
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  });
}
