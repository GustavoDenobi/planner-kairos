// @vitest-environment node
import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSqlJsDatabase } from '../platform/sqljs-database';
import type { FileStorage } from './file-storage';
import { createLibrary, type Library } from './library';
import { migrate } from './migrations';
import { WHOLE_SCORE } from './setlists';
import type { AnnotationInput, ImportTarget } from './repertoire';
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
    size: async (path) => stored.get(path)?.size ?? null,
    remove: async (path) => void stored.delete(path),
  };
  await migrate(db);
  library = createLibrary(db, files);
});

const newPiece = (title: string): ImportTarget => ({
  newPiece: { title, composer: null, categoryId: null },
});

async function importOne(name = 'Sonata.pdf', target = newPiece(name)) {
  const result = await library.repertoire.importFile(pdf(name), target);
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
  it('importa o PDF e devolve o mesmo conteúdo', async () => {
    const aria = await importOne('Ária_da  capo.PDF', newPiece('  Ária da capo '));

    const score = await library.repertoire.getScore(aria.fileId);
    expect(score).toMatchObject({
      title: 'Ária da capo',
      fileTitle: 'Ária da capo',
      scoreCount: 1,
      pieceId: aria.pieceId,
    });
    expect(await (await library.repertoire.readFile(score!)).text()).toBe('%PDF-1.7 conteúdo');
  });

  it('recusa o que não é PDF nem áudio, mesmo com a extensão de PDF', async () => {
    const result = await library.repertoire.importFile(
      pdf('foto.pdf', 'isto é outra coisa'),
      newPiece('Foto'),
    );
    expect(result).toEqual({ ok: false, fileName: 'foto.pdf', reason: 'unsupported' });
    expect(stored.size).toBe(0);
  });

  it('não deixa obra nem arquivo para trás quando não consegue gravar', async () => {
    files.write = async (path, data) => {
      stored.set(path, data);
      throw new Error('sem espaço');
    };
    const result = await library.repertoire.importFile(pdf('Sonata.pdf'), newPiece('Sonata'));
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

describe('arquivos da obra', () => {
  it('reúne partituras e áudios, reordena, renomeia e exclui um sem afetar os outros', async () => {
    const { repertoire } = library;
    const { pieceId, fileId: first } = await importOne('Violino I.pdf', newPiece('Sinfonia'));
    const audio = await repertoire.importFile(new File(['som'], 'Ensaio.MP3'), { pieceId });
    const { fileId: second } = await importOne('Op. 27.pdf', { pieceId });
    if (!audio.ok) {
      throw new Error(audio.reason);
    }

    const piece = await repertoire.getPiece(pieceId);
    expect(piece?.files.map(({ title, mimeType }) => [title, mimeType])).toEqual([
      ['Violino I', 'application/pdf'],
      ['Ensaio', 'audio/mpeg'],
      ['Op. 27', 'application/pdf'],
    ]);

    await repertoire.reorderFiles([audio.fileId, second, first]);
    await repertoire.renameFile(second, ' Violino II ');
    // O áudio não conta como outra partitura.
    expect(await repertoire.getScore(first)).toMatchObject({ scoreCount: 2 });
    // O atalho da lista abre a primeira partitura, não o áudio.
    expect((await repertoire.listPieces())[0]).toMatchObject({ scoreFileId: second });

    await repertoire.createAnnotations(first, [stroke]);
    await repertoire.removeFile(piece!.files[0]!);
    expect((await repertoire.getPiece(pieceId))?.files.map(({ title }) => title)).toEqual([
      'Ensaio',
      'Violino II',
    ]);
    expect(await repertoire.listAnnotations(first)).toEqual([]);
    expect(stored.size).toBe(2);
  });
});

describe('sumário e atalhos', () => {
  it('guarda, altera, reordena e apaga junto com o arquivo', async () => {
    const { navigation, repertoire } = library;
    const { pieceId, fileId } = await importOne();
    const { fileId: otherFile } = await importOne('Outra.pdf');
    const coda = await navigation.toc.create(fileId, {
      label: 'Coda',
      targetPageNumber: 4,
      targetX: 0.2,
      targetY: 0.5,
      endPageNumber: 5,
    });
    const intro = await navigation.toc.create(fileId, { label: 'Introdução', targetPageNumber: 1 });
    expect([coda.sortOrder, intro.sortOrder, intro.targetY]).toEqual([0, 1, null]);

    // Só muda o que foi informado; null limpa a posição.
    await navigation.toc.update(coda.id, { targetX: null, targetY: null });
    await navigation.toc.reorder([intro.id, coda.id]);
    expect(await navigation.toc.list(fileId)).toMatchObject([
      { label: 'Introdução' },
      { label: 'Coda', targetPageNumber: 4, targetY: null, endPageNumber: 5 },
    ]);

    const shortcut = {
      targetPageNumber: 2,
      targetX: 0.5,
      targetY: 0.5,
      anchorPageNumber: 3,
      anchorX: 0.9,
      anchorY: 0.9,
    };
    const segno = await navigation.shortcuts.create(fileId, { label: 'Segno', ...shortcut });
    const fine = await navigation.shortcuts.create(fileId, { label: 'Fine', ...shortcut });
    expect(segno).toMatchObject({ label: 'Segno', ...shortcut });
    expect(fine.color).not.toBe(segno.color);
    await navigation.shortcuts.remove(segno.id);
    expect((await navigation.shortcuts.list(fileId)).map(({ label }) => label)).toEqual(['Fine']);
    expect(await navigation.shortcuts.list(otherFile)).toEqual([]);

    await repertoire.removePiece(pieceId);
    expect(await navigation.toc.list(fileId)).toEqual([]);
    expect(await navigation.shortcuts.list(fileId)).toEqual([]);
  });
});

describe('setlists', () => {
  it('acompanha o sumário, guarda a ordem e perde os itens de obras excluídas', async () => {
    const { navigation, repertoire, setlists } = library;
    const { fileId: book } = await importOne('Método.pdf', newPiece('Método'));
    const { pieceId: sonata, fileId: sonataFile } = await importOne('Sonata.pdf', newPiece('Sonata'));
    const [first, second] = [
      await navigation.toc.create(book, { label: 'Lição 1', targetPageNumber: 3 }),
      await navigation.toc.create(book, { label: 'Lição 2', targetPageNumber: 6 }),
    ];

    const id = await setlists.create(' Recital ');
    const lesson = { ...WHOLE_SCORE, tocEntryId: first.id, label: first.label, startPage: 3 };
    await setlists.addItem(id, book, lesson);
    await setlists.addItem(id, sonataFile, WHOLE_SCORE);
    expect(await setlists.list()).toEqual([{ id, name: 'Recital', itemCount: 2 }]);

    const item = async () => (await setlists.get(id))!.items.find(({ fileId }) => fileId === book)!;
    // Vai até a página anterior à próxima lição; com posição marcada, até a mesma página.
    expect(await item()).toMatchObject({ segment: 'Lição 1', startPage: 3, endPage: 5 });
    await navigation.toc.update(second.id, { targetY: 0.5 });
    expect(await item()).toMatchObject({ endPage: 6 });
    await navigation.toc.update(second.id, { targetPageNumber: 3 });
    expect(await item()).toMatchObject({ startPage: 3, endPage: 3 });
    await navigation.toc.update(first.id, { label: 'Estudo 1', targetPageNumber: 4, endPageNumber: 4 });
    expect(await item()).toMatchObject({ segment: 'Estudo 1', startPage: 4, endPage: 4 });
    await navigation.toc.remove(first.id);
    expect(await item()).toMatchObject({ tocEntryId: null, segment: 'Lição 1', startPage: 3 });

    const { items } = (await setlists.get(id))!;
    await setlists.reorderItems(items.map((entry) => entry.id).reverse());
    await setlists.updateItem(items[0]!.id, {
      ...WHOLE_SCORE,
      startPage: 2,
      endPage: 4,
      notes: ' Com repetição ',
    });
    expect((await setlists.get(id))!.items).toMatchObject([
      { pieceTitle: 'Sonata', startPage: null, endPage: null },
      { pieceTitle: 'Método', segment: null, startPage: 2, endPage: 4, notes: 'Com repetição' },
    ]);

    await repertoire.removePiece(sonata);
    expect((await setlists.get(id))!.items.map(({ pieceTitle }) => pieceTitle)).toEqual(['Método']);
    await setlists.remove(id);
    expect(await setlists.list()).toEqual([]);
    expect(await setlists.get(id)).toBeNull();
  });
});

describe('categorias', () => {
  it('não repete nome e, ao excluir, mantém as obras sem categoria', async () => {
    const { categories, repertoire } = library;
    const saved = await categories.save({ name: ' Coral ', color: '160' });
    await categories.save({ name: 'Solo', color: '20' });
    if (!saved.ok) {
      throw new Error(saved.reason);
    }
    expect(await categories.save({ name: 'córal', color: '1' })).toEqual({
      ok: false,
      reason: 'duplicate-name',
    });
    expect(await categories.save({ name: 'Corais', color: '161' }, saved.id)).toMatchObject({
      ok: true,
    });
    await categories.reorder((await categories.list()).map(({ id }) => id).reverse());
    expect((await categories.list()).map(({ name }) => name)).toEqual(['Solo', 'Corais']);

    const { pieceId } = await importOne();
    await repertoire.updatePiece(pieceId, { title: 'Moteto', composer: ' ', categoryId: saved.id });
    expect(await repertoire.getPiece(pieceId)).toMatchObject({
      title: 'Moteto',
      composer: null,
      categoryId: saved.id,
    });
    await categories.remove(saved.id);
    expect(await repertoire.getPiece(pieceId)).toMatchObject({ categoryId: null });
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
    expect(listed!.blob).toBeUndefined();
    expect(await (await recordings.readAudio!(added.id)).text()).toBe('som');

    await recordings.remove(added.id);
    await expect(recordings.readAudio!(added.id)).rejects.toThrow();
    expect(await recordings.list('local', 'local')).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('um áudio perdido não esconde as outras gravações', async () => {
    const { recordings } = library;
    const lost = await recordings.add(input);
    stored.clear();
    await recordings.add(input);
    expect(await recordings.list('local', 'local')).toHaveLength(2);
    await expect(recordings.readAudio!(lost.id)).rejects.toThrow();
  });

  it('continua na lista, sem o vínculo, quando a obra ou a partitura são excluídas', async () => {
    const { recordings, repertoire } = library;
    const { pieceId, fileId } = await importOne();
    await recordings.add({ ...input, pieceId, pieceFileId: fileId, startPage: 2 });
    const links = async () => {
      const [row] = await recordings.list('local', 'local');
      return [row!.pieceId, row!.pieceFileId];
    };
    expect(await links()).toEqual([pieceId, fileId]);

    const piece = await repertoire.getPiece(pieceId);
    await repertoire.removeFile(piece!.files[0]!);
    expect(await links()).toEqual([pieceId, null]);

    await repertoire.removePiece(pieceId);
    expect(await links()).toEqual([null, null]);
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
    expect(await (await recordings.readAudio!(listed[0]!.id)).text()).toBe('umdoisdez');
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
