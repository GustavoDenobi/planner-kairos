/**
 * Servidor MCP do Kairós (conector para Claude, ChatGPT e outros clientes MCP).
 * O código vive em src/infrastructure/mcp e src/mcp; `npm run build` gera o pacote
 * api/_generated/mcp-handler.mjs (vite.mcp.ts), que esta função só reexporta.
 * Rotas em vercel.json: /mcp e /.well-known/oauth-protected-resource[/mcp].
 */
// @ts-expect-error -- arquivo gerado no build (vite.mcp.ts), sem declaração de tipos.
export { default } from './_generated/mcp-handler.mjs';
