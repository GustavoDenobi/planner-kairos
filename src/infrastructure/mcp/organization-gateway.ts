import type { SupabaseClient } from '@supabase/supabase-js';
import type { McpOrganizationGateway } from '@/mcp/types';

const BUCKET = 'org-assets';
const SIGNED_URL_TTL_SECONDS = 60 * 60;
/** Imagens maiores não vão inline (só o link), para não estourar o contexto da IA. */
const MAX_INLINE_BYTES = 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

function isBrandingKey(organizationId: string, key: string): boolean {
  return key.startsWith(`${organizationId}/branding/`) && !key.includes('..') && !key.includes('\\');
}

export function createMcpOrganizationGateway(client: SupabaseClient): McpOrganizationGateway {
  return {
    async getProfile(organizationId) {
      const { data, error } = await client
        .from('organizations')
        .select('rules_title, image_storage_key')
        .eq('id', organizationId)
        .maybeSingle();
      if (error) {
        throw new Error(error.message);
      }
      return {
        rulesTitle: (data?.rules_title as string | null | undefined) ?? null,
        imageStorageKey: (data?.image_storage_key as string | null | undefined) ?? null,
      };
    },

    async loadImage(organizationId, storageKey) {
      if (!isBrandingKey(organizationId, storageKey)) {
        return null;
      }
      const [download, signed] = await Promise.all([
        client.storage.from(BUCKET).download(storageKey),
        client.storage.from(BUCKET).createSignedUrl(storageKey, SIGNED_URL_TTL_SECONDS),
      ]);
      if (download.error || !download.data) {
        console.warn('[mcp] org image download failed', download.error?.message);
        return null;
      }
      const extension = storageKey.split('.').pop()?.toLowerCase() ?? '';
      const mimeType = download.data.type || MIME_BY_EXTENSION[extension] || 'application/octet-stream';
      const bytes = Buffer.from(await download.data.arrayBuffer());
      return {
        data: bytes.byteLength <= MAX_INLINE_BYTES ? bytes.toString('base64') : '',
        mimeType,
        url: signed.data?.signedUrl ?? null,
      };
    },
  };
}
