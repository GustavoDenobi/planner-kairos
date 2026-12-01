import { useCallback } from 'react';
import { normalizeSiteOrigin } from '@/domain/shared';
import { useDevice } from '@/ui/app/AppServicesContext';

/** Mesmo fallback de `api/convite/[token].ts`. */
const DEFAULT_PUBLIC_ORIGIN = 'https://planner.d9digital.com';

/**
 * Origem pública para links compartilhados (convites, cadastro de músico).
 * No navegador usa a origem atual (funciona também em previews da Vercel);
 * no app nativo a origem é `https://localhost`, então usa `VITE_APP_URL`.
 */
export function resolvePublicOrigin(isNative: boolean): string {
  if (!isNative && typeof window !== 'undefined') {
    return window.location.origin;
  }
  return normalizeSiteOrigin(import.meta.env.VITE_APP_URL ?? '') || DEFAULT_PUBLIC_ORIGIN;
}

export function buildPublicUrl(path: string, isNative: boolean): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${resolvePublicOrigin(isNative)}${normalizedPath}`;
}

/** Monta URLs públicas (para copiar/compartilhar) a partir de um caminho do app. */
export function usePublicUrl(): (path: string) => string {
  const { isNative } = useDevice();
  return useCallback((path: string) => buildPublicUrl(path, isNative), [isNative]);
}
