/** Telas que abrem com a cópia do aparelho. */
const OFFLINE_SECTIONS = new Set([
  'inicio',
  'agenda',
  'eventos',
  'setlist',
  'musicos',
  'grupos',
  'avisos',
  'ferramentas',
]);

/** `pathname` no formato `/organização/seção/…`. */
export function isOfflineAllowedPath(pathname: string): boolean {
  const [, section, ...rest] = pathname.split('/').filter(Boolean);
  if (!section) {
    return false;
  }
  // A lista de tarefas tem cópia; a tarefa aberta e o formulário, não.
  return OFFLINE_SECTIONS.has(section) || (section === 'tarefas' && rest.length === 0);
}
