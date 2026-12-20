import { describe, expect, it, vi } from 'vitest';
import { deleteEventType, listEventTypes } from '@/application/agenda/event-type-use-cases';
import { getPieceEventHistory } from '@/application/agenda/piece-event-history-use-cases';
import { listGroupInvites } from '@/application/identity/list-group-invites';
import { deletePieceCategory, listPieceCategories } from '@/application/repertoire/category-use-cases';
import { getPiece, searchPieces } from '@/application/repertoire/piece-use-cases';
import { listPieceThemes } from '@/application/repertoire/theme-use-cases';

const down = vi.fn(async () => {
  throw new Error('Failed to fetch');
});
const remove = vi.fn();
/** Repositório sem rede: toda consulta falha. */
const repo = {
  list: down,
  listForOrg: down,
  search: down,
  getById: down,
  getPieceEventHistory: down,
  countEventsUsingType: down,
  countPiecesUsingCategory: down,
  delete: remove,
} as never;

const loadFailed = { ok: false, error: 'load_failed' };

describe('falha de rede não parece lista vazia', () => {
  it.each([
    ['tipos de evento', () => listEventTypes(repo, 'org')],
    ['categorias', () => listPieceCategories(repo, 'org')],
    ['temas', () => listPieceThemes(repo, 'org')],
    ['convites', () => listGroupInvites(repo, 'org')],
    ['obras', () => searchPieces(repo, 'org')],
    ['obra aberta', () => getPiece(repo, 'org', 'p1')],
    ['histórico da obra', () => getPieceEventHistory(repo, 'org', 'p1')],
  ])('%s', async (_name, run) => {
    expect(await run()).toEqual(loadFailed);
  });

  it('does not delete what it could not confirm to be unused', async () => {
    expect((await deleteEventType(repo, 'org', 't1')).ok).toBe(false);
    expect((await deletePieceCategory(repo, 'org', 'c1')).ok).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });
});
