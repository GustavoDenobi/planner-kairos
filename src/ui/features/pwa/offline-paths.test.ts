import { describe, expect, it } from 'vitest';
import { isOfflineAllowedPath } from './offline-paths';

describe('isOfflineAllowedPath', () => {
  it.each(['inicio', 'agenda', 'eventos/1', 'setlist', 'setlist/1', 'musicos', 'grupos/1', 'avisos', 'tarefas', 'tarefas/', 'ferramentas'])(
    'opens %s',
    (path) => expect(isOfflineAllowedPath(`/orq/${path}`)).toBe(true),
  );

  it.each(['', 'repertorio', 'repertorio/1', 'partes', 'instrumentos', 'configuracao', 'tarefas/1', 'tarefas/nova'])(
    'asks for a connection on "%s"',
    (path) => expect(isOfflineAllowedPath(`/orq/${path}`)).toBe(false),
  );

  it('does not confuse the organization name with a section', () => {
    expect(isOfflineAllowedPath('/agenda/partes')).toBe(false);
  });
});
