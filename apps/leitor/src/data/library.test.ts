// @vitest-environment node
import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSqlJsDatabase } from '../platform/sqljs-database';
import type { FileStorage } from './file-storage';
import { createLibrary, type Library } from './library';
import { migrate } from './migrations';
import type { AnnotationInput } from './repertoire';
import type { SqlDatabase } from './sql-database';

let db: SqlDatabase;
let stored: Map<string, Blob>;
let files: FileStorage;
let library: Library;

const pdf = (name: string, content = '%PDF-1.7 conteúdo') =>
  new File([content], name, { type: 'application/pdf' });

const stroke: AnnotationInput = {
  pageNumber: 2,
  type: 'stroke',
  geometry: { points: [{ x: 0.1, y: 0.2 }], strokeWidth: 0.004 } as never,
  color: '#e11d48',
};

async function openDatabase(): Promise<SqlDatabase> {
  const SQL = await initSqlJs();
  return createSqlJsDatabase(new SQL.Database());
}

beforeEach(async () => {
  db = await openDatabase();
  stored = new Map();
  files = {
    write: async (path, data) => void stored.set(path, data),
    read: async (path) => {
      const data = stored.get(path);
      if (!data) {
        throw new Error('file_not_found');
      }
      return data;
    },
    remove: async (path) => void stored.delete(path),
  };
  await migrate(db);
  library = createLibrary(db, files);
});

async function importOne(name = 'Sonata.pdf') {
  const result = await library.repertoire.importPdf(pdf(name));
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result;
}

describe('migrate', () => {
  it('roda cada alteração uma vez só e desfaz a que falhar no meio', async () => {
    const first = ['CREATE TABLE extra (id TEXT)'];
    const fresh = await openDatabase();
    await migrate(fresh, [first]);
    await migrate(fresh, [first]);

    await expect(
      migrate(fresh, [first, ['CREATE TABLE outra (id TEXT)', 'ISTO NÃO É SQL']]),
    ).rejects.toThrow();
    await migrate(fresh, [first, ['CREATE TABLE outra (id TEXT)']]);
    expect(await fresh.query('SELECT version FROM schema_migrations')).toHaveLength(2);
  });
});

describe('repertório', () => {
  it('importa o PDF, lista em ordem alfabética e devolve o mesmo conteúdo', async () => {
    const aria = await importOne('Ária_da  capo.PDF');
    await importOne('Zarabanda.pdf');
    await importOne('Bolero.pdf');

    const pieces = await library.repertoire.listPieces();
    expect(pieces.map((piece) => piece.title)).toEqual(['Ária da capo', 'Bolero', 'Zarabanda']);

    const score = await library.repertoire.getScore(aria.fileId);
    expect(score).toMatchObject({ title: 'Ária da capo', pieceId: aria.pieceId });
    expect(await (await library.repertoire.readScore(score!)).text()).toBe('%PDF-1.7 conteúdo');
  });

  it('recusa o que não é PDF, mesmo com a extensão certa', async () => {
    const result = await library.repertoire.importPdf(pdf('foto.pdf', 'isto é outra coisa'));
    expect(result).toEqual({ ok: false, fileName: 'foto.pdf', reason: 'not-pdf' });
    expect(stored.size).toBe(0);
  });

  it('não deixa obra nem arquivo para trás quando não consegue gravar', async () => {
    files.write = async (path, data) => {
      stored.set(path, data);
      throw new Error('sem espaço');
    };
    const result = await library.repertoire.importPdf(pdf('Sonata.pdf'));
    expect(result).toMatchObject({ ok: false, reason: 'storage' });
    expect(await library.repertoire.listPieces()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('excluir a obra apaga o arquivo e mantém só o registro da exclusão', async () => {
    const { pieceId, fileId } = await importOne();
    await library.repertoire.createAnnotations(fileId, [stroke]);
    await library.repertoire.removePiece(pieceId);

    expect(await library.repertoire.listPieces()).toEqual([]);
    expect(await library.repertoire.getScore(fileId)).toBeNull();
    expect(await library.repertoire.listAnnotations(fileId)).toEqual([]);
    expect(stored.size).toBe(0);
    expect(await db.query('SELECT id FROM pieces WHERE deleted_at IS NOT NULL')).toHaveLength(1);
  });
});

describe('anotações', () => {
  it('grava, altera só o pedido e apaga', async () => {
    const { repertoire } = library;
    const { fileId } = await importOne();
    const [first, second] = await repertoire.createAnnotations(fileId, [
      stroke,
      { ...stroke, pageNumber: 3 },
    ]);
    expect(await repertoire.listAnnotations(fileId)).toEqual([first, second]);

    const updated = await repertoire.updateAnnotation(first!.id, { color: '#000000' });
    expect(updated).toMatchObject({ color: '#000000', geometry: stroke.geometry });

    await repertoire.removeAnnotation(first!.id);
    expect((await repertoire.listAnnotations(fileId)).map(({ id }) => id)).toEqual([second!.id]);
    expect(await repertoire.updateAnnotation(first!.id, { color: '#fff' })).toBeNull();
  });
});

describe('gravações', () => {
  const input = {
    organizationId: 'local',
    userId: 'local',
    title: 'Estudo',
    durationMs: 1500.4,
    mimeType: 'audio/webm',
    blob: new Blob(['som'], { type: 'audio/webm' }),
  };
  const draft = {
    id: 'r1',
    organizationId: 'local',
    userId: 'local',
    title: 'Estudo',
    mimeType: 'audio/webm',
    startedAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    durationMs: 0,
    pieceId: null,
    pieceFileId: 'f1',
    startPage: 1,
    pageMarks: [],
  };

  it('guarda, renomeia e exclui', async () => {
    const { recordings } = library;
    const added = await recordings.add(input);
    expect(await recordings.rename(added.id, '  Novo  ')).toBe('Novo');
    expect(await recordings.rename(added.id, '   ')).toBeNull();

    const [listed] = await recordings.list('local', 'local');
    expect(listed).toMatchObject({ title: 'Novo', durationMs: 1500, byteSize: 3 });
    expect(await listed!.blob.text()).toBe('som');

    await recordings.remove(added.id);
    expect(await recordings.list('local', 'local')).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('um áudio perdido não esconde as outras gravações', async () => {
    await library.recordings.add(input);
    stored.clear();
    await library.recordings.add(input);
    expect(await library.recordings.list('local', 'local')).toHaveLength(2);
  });

  it('recupera uma vez só a gravação interrompida, com os trechos em ordem', async () => {
    const { recordings } = library;
    await recordings.createDraft(draft);
    const chunk = (seq: number, text: string) =>
      recordings.appendDraftChunk({
        draftId: 'r1',
        seq,
        blob: new Blob([text]),
        durationMs: seq * 1000,
        pageMarks: [{ atSec: 0, pieceFileId: 'f1', page: 1 }],
      });
    await chunk(2, 'dois');
    await chunk(10, 'dez');
    await chunk(1, 'um');

    const [recovered] = await recordings.recoverStaleDrafts('local');
    await recordings.recoverStaleDrafts('local');
    expect(recovered).toMatchObject({ title: 'Estudo (recuperada)', pieceFileId: 'f1' });
    const listed = await recordings.list('local', 'local');
    expect(listed).toHaveLength(1);
    expect(await listed[0]!.blob.text()).toBe('umdoisdez');
    expect(stored.size).toBe(1);
  });

  it('não mexe na gravação em andamento', async () => {
    await library.recordings.createDraft({
      ...draft,
      startedAt: new Date(Date.now() + 1000).toISOString(),
    });
    expect(await library.recordings.recoverStaleDrafts('local')).toEqual([]);
    expect(await db.query('SELECT id FROM recording_drafts')).toHaveLength(1);
  });
});
