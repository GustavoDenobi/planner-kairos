/**
 * Pacote do servidor MCP: `vite build --config vite.mcp.ts` → api/_generated/mcp-handler.mjs.
 *
 * Por que um pacote: as funções da Vercel em api/ não resolvem o alias `@/` do app, e os
 * repositórios usam esse alias. O build da Vercel roda `npm run build` antes de empacotar
 * as funções, então o arquivo gerado já existe quando api/mcp.ts é empacotado.
 *
 * No pacote, `src/infrastructure/supabase/client.ts` (client do navegador, com Capacitor)
 * é trocado por `src/infrastructure/mcp/request-client.ts` (client da requisição).
 */
import { defineConfig, loadEnv, normalizePath, type Plugin, type ViteDevServer } from 'vite';
import path from 'node:path';

const SRC = path.resolve(__dirname, 'src');
const BROWSER_CLIENT = path.join(SRC, 'infrastructure', 'supabase', 'client');
// Mesmo formato de id que o Vite usa (barras normais): com `\` no Windows o módulo seria
// carregado duas vezes, cada cópia com seu AsyncLocalStorage, e os repositórios não achariam o client.
const REQUEST_CLIENT = normalizePath(path.join(SRC, 'infrastructure', 'mcp', 'request-client.ts'));

function normalize(file: string): string {
  return file.replace(/\\/g, '/').replace(/\.(ts|js)$/, '');
}

/** Troca o client do navegador pelo client da requisição, só em código de servidor (SSR). */
export function mcpRequestClientPlugin(): Plugin {
  return {
    name: 'mcp-request-client',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!options?.ssr || !importer) {
        return null;
      }
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && normalize(resolved.id) === normalize(BROWSER_CLIENT)) {
        return REQUEST_CLIENT;
      }
      return null;
    },
  };
}

/**
 * Em `npm run dev`, atende /mcp e /.well-known/oauth-protected-resource no próprio Vite,
 * carregando o handler como SSR (mesmo alias de client do build).
 */
export function mcpDevServerPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'mcp-dev-server',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        if (!/^\/(mcp|\.well-known\/oauth-protected-resource)(\/|\?|$)/.test(url)) {
          next();
          return;
        }
        try {
          const mod = (await server.ssrLoadModule('/src/infrastructure/mcp/http-handler.ts')) as {
            handleMcpHttp: (
              request: typeof req,
              response: typeof res,
              config: { supabaseUrl: string; supabaseAnonKey: string; appUrl?: string },
            ) => Promise<void>;
          };
          await mod.handleMcpHttp(req, res, {
            supabaseUrl: env.VITE_SUPABASE_URL ?? '',
            supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY ?? '',
          });
        } catch (error) {
          next(error as Error);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  loadEnv(mode, process.cwd(), '');
  return {
    resolve: {
      alias: { '@': SRC },
    },
    plugins: [mcpRequestClientPlugin()],
    publicDir: false,
    build: {
      ssr: 'src/infrastructure/mcp/entry.ts',
      outDir: 'api/_generated',
      emptyOutDir: true,
      target: 'node22',
      minify: false,
      sourcemap: false,
      copyPublicDir: false,
      rollupOptions: {
        output: {
          format: 'es',
          entryFileNames: 'mcp-handler.mjs',
          inlineDynamicImports: true,
        },
      },
    },
  };
});
