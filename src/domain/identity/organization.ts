import type { OrganizationRules } from './legal-documents';

export type Organization = {
  id: string;
  name: string;
  slug: string;
  imageStorageKey: string | null;
  /** Fuso IANA (ex.: America/Sao_Paulo): define o "hoje" das tarefas diárias. */
  timeZone: string;
  rules: OrganizationRules | null;
};

/**
 * Primeiros segmentos de URL usados pelo site e pelo app; uma organização com
 * um desses slugs ficaria inacessível em `/:orgSlug`.
 */
export const RESERVED_ORGANIZATION_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'assets',
  'auth',
  'conta',
  'convite',
  'excluir-conta',
  'fonts',
  'inicio',
  'login',
  'musico',
  'og',
  'orgs',
  'pdfjs',
  'privacidade',
  'reaceitar-termos',
  'reivindicar',
  'site',
  'termos',
]);

export function isReservedOrganizationSlug(slug: string): boolean {
  return RESERVED_ORGANIZATION_SLUGS.has(slug.trim().toLowerCase());
}
