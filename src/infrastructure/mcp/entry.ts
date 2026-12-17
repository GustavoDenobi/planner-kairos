import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleMcpHttp } from './http-handler';

/**
 * Entrada do pacote do servidor MCP (vite.mcp.ts → api/_generated/mcp-handler.mjs).
 * A função Vercel api/mcp.ts só reexporta este handler.
 */
function env(name: string): string {
  return (process.env[name] ?? '').trim().replace(/\/+$/, '');
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const supabaseUrl = env('VITE_SUPABASE_URL') || env('SUPABASE_URL');
  const supabaseAnonKey = env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'server_misconfigured' }));
    return;
  }
  try {
    await handleMcpHttp(req, res, { supabaseUrl, supabaseAnonKey, appUrl: env('VITE_APP_URL') || undefined });
  } catch (error) {
    console.error('[mcp] unhandled', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null }));
    }
  }
}
