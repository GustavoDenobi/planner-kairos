// @vitest-environment node
import initSqlJs from 'sql.js';
import { describe, expect, it, vi } from 'vitest';
import { createSqlJsDatabase } from '../platform/sqljs-database';
import type { MeasureLayout } from '@kairos/reader/measures/layout';
import { BACKUP_TABLES, type BackupError } from './backup';
import type { FileStorage } from './file-storage';
import { createLibrary } from './library';
import { migrate } from './migrations';
import { createZipWriter, readStoredZip } from './stored-zip';

async function device() {
  const SQL = await initSqlJs();
  const db = createSqlJsDatabase(new SQL.Database());
  const stored = new Map<string, Blob>();
  const files: FileStorage = {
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
  return { db, stored, files, library: createLibrary(db, files) };
}

const MEASURES: MeasureLayout = {
  systems: { 1: [[1000, 9000, 1500, 8500, 0, 10000, 1000, 9000, 5000]] },
  boundaries: { 1: [0.1, 0.5, 0.9] },
  bars: { '1:0': [0.5] },
  measures: { '1:0:1': { beats: 3 } },
  jumps: [],
};

type Device = Awaited<ReturnType<typeof device>>;

async function addPiece({ library }: Device, title: string) {
  const result = await library.repertoire.importFile(
    new File([`%PDF-1.7 ${title}`], `${title}.pdf`, { type: 'application/pdf' }),
    { newPiece: { title, composer: 'Compositora', categoryId: null } },
  );
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result;
}

const record = ({ library }: Device, pieceId: string) =>
  library.recordings.add({
    organizationId: 'local',
    userId: 'local',
    title: 'Estudo',
    durationMs: 10,
    mimeType: 'audio/webm',
    blob: new Blob(['som']),
    pieceId,
  });

async function backupOf({ library }: Device) {
  const chunks: Blob[] = [];
  const result = await library.backups.create(
    async (chunk) => void chunks.push(chunk),
    () => {},
  );
  return { file: new Blob(chunks), ...result };
}

async function restoreOn({ library }: Device, file: Blob) {
  await library.backups.restore(await library.backups.open(file), () => {});
}

async function zipOf(entries: Record<string, string>) {
  const chunks: Blob[] = [];
  const zip = createZipWriter(async (chunk) => void chunks.push(chunk));
  for (const [name, text] of Object.entries(entries)) {
    await zip.add(name, new Blob([text]));
  }
  await zip.finish();
  return new Blob(chunks);
}

const titles = async ({ library }: Device) =>
  (await library.repertoire.listPieces()).map(({ title }) => title);

describe('backup', () => {
  it('inclui toda tabela com conteúdo do usuário', async () => {
    const { db } = await device();
    const tables = await db.query<{ name: string }>(
      `SELECT m.name FROM sqlite_master m
        WHERE m.type = 'table'
          AND EXISTS (SELECT 1 FROM pragma_table_info(m.name) c WHERE c.name = 'deleted_at')`,
    );
    expect(tables.map(({ name }) => name).sort()).toEqual([...BACKUP_TABLES].sort());
  });

  it('leva tudo para outro aparelho e substitui o que havia nele', async () => {
    const source = await device();
    const { pieceId, fileId } = await addPiece(source, 'Sonata');
    const annotations = await source.library.repertoire.createAnnotations(fileId, [
      { pageNumber: 1, type: 'stroke', geometry: { points: [] } as never, color: '#000' },
    ]);
    await source.library.measureLayouts.save(fileId, MEASURES);
    await record(source, pieceId);
    const removed = await addPiece(source, 'Excluída');
    await source.library.repertoire.removePiece(removed.pieceId);
    const { file, missingFiles } = await backupOf(source);
    expect(missingFiles).toBe(0);

    const target = await device();
    const { library } = target;
    await addPiece(target, 'Antiga');
    const backup = await library.backups.open(file);
    expect(backup.summary).toEqual({ pieces: 1, setlists: 0, recordings: 1 });
    expect(await titles(target)).toEqual(['Antiga']);

    const progress = vi.fn();
    await library.backups.restore(backup, progress);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
    expect(await library.backups.summary()).toEqual(backup.summary);
    expect(await titles(target)).toEqual(['Sonata']);
    expect(await library.repertoire.listAnnotations(fileId)).toEqual(annotations);
    expect(await library.measureLayouts.get(fileId)).toEqual(MEASURES);
    const score = await library.repertoire.getScore(fileId);
    expect(await (await library.repertoire.readFile(score!)).text()).toBe('%PDF-1.7 Sonata');
    const [recording] = await library.recordings.list('local', 'local');
    expect(await (await library.recordings.readAudio!(recording!.id)).text()).toBe('som');
    // O arquivo da obra substituída também sai.
    expect(target.stored.size).toBe(2);
  });

  it('traz de volta o que foi excluído depois do backup', async () => {
    const own = await device();
    const { pieceId } = await addPiece(own, 'Sonata');
    const { file } = await backupOf(own);
    await own.library.repertoire.removePiece(pieceId);
    await restoreOn(own, file);
    expect(await titles(own)).toEqual(['Sonata']);
    expect(own.stored.size).toBe(1);
  });

  it('não grava de novo o arquivo que já está no aparelho', async () => {
    const own = await device();
    await addPiece(own, 'Sonata');
    const { file } = await backupOf(own);
    const write = vi.spyOn(own.files, 'write');
    await restoreOn(own, file);
    expect(write).not.toHaveBeenCalled();
    expect(own.stored.size).toBe(1);
  });

  it('um arquivo perdido não impede o backup do resto', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    const own = await device();
    await addPiece(own, 'Perdida');
    own.stored.clear();
    await addPiece(own, 'Sonata');
    const { file, missingFiles } = await backupOf(own);
    expect(missingFiles).toBe(1);
    const other = await device();
    await restoreOn(other, file);
    expect(await titles(other)).toEqual(['Perdida', 'Sonata']);
  });

  it('falha ao gravar os arquivos ou o banco deixa o acervo como estava', async () => {
    const source = await device();
    await addPiece(source, 'Uma');
    await addPiece(source, 'Duas');
    const { file } = await backupOf(source);

    const target = await device();
    const { backups } = target.library;
    await addPiece(target, 'Antiga');
    const backup = await backups.open(file);
    const { write } = target.files;
    let writes = 0;
    target.files.write = async (path, data) => {
      await write(path, data);
      writes += 1;
      if (writes === 2) {
        throw new Error('sem espaço');
      }
    };
    await expect(backups.restore(backup, () => {})).rejects.toThrow('sem espaço');
    expect(await titles(target)).toEqual(['Antiga']);
    expect(target.stored.size).toBe(1);

    // Linha que o banco recusa: a troca é desfeita por inteiro.
    backup.manifest.tables.pieces.push({ id: null });
    await expect(backups.restore(backup, () => {})).rejects.toThrow();
    expect(await titles(target)).toEqual(['Antiga']);
    expect(target.stored.size).toBe(1);
  });

  it('recusa arquivo corrompido sem perder o acervo', async () => {
    const source = await device();
    await addPiece(source, 'Sonata');
    const { file } = await backupOf(source);
    const bytes = new Uint8Array(await file.arrayBuffer());
    bytes[new TextDecoder('latin1').decode(bytes).lastIndexOf('%PDF')] = 0;

    const target = await device();
    await addPiece(target, 'Antiga');
    await expect(restoreOn(target, new Blob([bytes]))).rejects.toThrow('zip_invalid');
    expect(await titles(target)).toEqual(['Antiga']);
  });

  it('recusa o que não é backup, versão mais nova e caminho fora das pastas do app', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { library } = await device();
    const reasonFor = (file: Blob) =>
      library.backups.open(file).then(
        () => null,
        (error: BackupError) => error.reason,
      );
    const reasonForManifest = async (extra: object) =>
      reasonFor(
        await zipOf({
          'backup.json': JSON.stringify({
            format: 'leitor-musical-backup',
            schemaVersion: 1,
            createdAt: '2026-12-20T10:00:00.000Z',
            tables: {},
            ...extra,
          }),
        }),
      );

    expect(await reasonForManifest({})).toBeNull();
    expect(await reasonFor(new Blob(['%PDF-1.7']))).toBe('invalid');
    expect(await reasonFor(await zipOf({ 'outro.txt': 'oi' }))).toBe('invalid');
    expect(await reasonForManifest({ format: 'outro' })).toBe('invalid');
    expect(await reasonForManifest({ schemaVersion: 999 })).toBe('newer');
    expect(
      await reasonForManifest({ tables: { recordings: [{ storage_path: 'gravacoes/../x.db' }] } }),
    ).toBe('invalid');
    log.mockRestore();
  });
});

describe('ZIP sem compressão', () => {
  it('lê o que escreveu, com nomes acentuados e itens vazios', async () => {
    const entries = await readStoredZip(await zipOf({ 'ária.txt': 'olá', vazio: '' }));
    expect([...entries.keys()]).toEqual(['ária.txt', 'vazio']);
    expect(await (await entries.get('ária.txt')!.read()).text()).toBe('olá');
    expect((await entries.get('vazio')!.read()).size).toBe(0);
  });
});
