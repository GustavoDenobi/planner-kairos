import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { StudyRecorderCard } from '@kairos/tools/StudyRecorderCard';
import { BackButton } from '@kairos/ui/BackButton';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { IconPencil, IconPlay, IconScoreSheet, IconShare } from '@kairos/ui/icons';
import { ListPageLayout } from '@kairos/ui/ListPageLayout';
import { clickableRowClass, rowClick } from '@kairos/ui/row-click';
import { SortableDragHandle, SortableList } from '@kairos/ui/SortableList';
import { Toast } from '@kairos/ui/Toast';
import { useGoBack } from '@kairos/ui/useGoBack';
import { useLoadingBar } from '@kairos/ui/useLoadingBar';
import { useImport } from '../app/import-context';
import { useLibrary } from '../app/library-context';
import { useFileShare } from '../app/useFileShare';
import { useOpenRecordingScore } from '../app/useOpenRecordingScore';
import { LOCAL_LIBRARY_ID, LOCAL_USER_ID } from '../data/recordings';
import { isScoreFile, type ImportResult, type Piece, type PieceFile } from '../data/repertoire';
import { AudioFilePlayer } from './AudioFilePlayer';
import { FileEditModal } from './FileEditModal';
import { FilePickerButton } from './FilePickerButton';
import { rowButtonClass, secondaryButtonClass } from './form-classes';
import { importMessage } from './import-message';
import { PieceEditModal } from './PieceEditModal';
import { useCategories } from './useCategories';

const REPERTOIRE = '/repertorio';

export function PiecePage() {
  const { pieceId = '' } = useParams();
  const { repertoire } = useLibrary();
  const { version } = useImport();
  const { categories, reload: reloadCategories } = useCategories();
  const navigate = useNavigate();
  const goBack = useGoBack(REPERTOIRE);
  const openRecordingScore = useOpenRecordingScore();
  const [piece, setPiece] = useState<Piece | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingFile, setEditingFile] = useState<PieceFile | null>(null);
  const [playing, setPlaying] = useState<PieceFile | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { share, sharing, shareModal } = useFileShare(setMessage);
  useLoadingBar('obra', status === 'loading' || busy || sharing);

  const reload = useCallback(async () => {
    try {
      const loaded = await repertoire.getPiece(pieceId);
      setPiece(loaded);
      setStatus(loaded ? 'ready' : 'failed');
    } catch (error) {
      console.error('Falha ao abrir a obra', error);
      setStatus('failed');
    }
  }, [pieceId, repertoire]);
  useEffect(() => {
    void reload();
  }, [reload, version]);

  async function addFiles(files: File[]) {
    setBusy(true);
    const results: ImportResult[] = [];
    for (const file of files) {
      results.push(await repertoire.importFile(file, { pieceId }));
    }
    await reload();
    setBusy(false);
    setMessage(importMessage(results));
  }

  async function reorder(files: PieceFile[]) {
    setPiece((current) => current && { ...current, files });
    try {
      await repertoire.reorderFiles(files.map(({ id }) => id));
    } catch (error) {
      console.error('Falha ao reordenar os arquivos', error);
      setMessage('Não foi possível salvar a nova ordem.');
      await reload();
    }
  }

  function open(file: PieceFile) {
    if (isScoreFile(file)) {
      navigate(`/partitura/${file.id}`);
    } else {
      setPlaying(file);
    }
  }

  const category = categories?.find(({ id }) => id === piece?.categoryId);

  return (
    <>
      <ListPageLayout
        header={
          <>
            <div className="flex flex-wrap items-center gap-2">
              <BackButton fallbackTo={REPERTOIRE} />
              <div className="ml-1 min-w-0 flex-1">
                <h1 className="text-xl font-semibold text-text sm:text-2xl">{piece?.title}</h1>
                {piece?.composer ? <p className="text-sm text-muted">{piece.composer}</p> : null}
              </div>
              {category ? (
                <CategoryBadge
                  label={category.name}
                  color={category.color}
                  slug={category.name}
                  className="shrink-0"
                />
              ) : null}
            </div>
            {piece ? (
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-medium text-text">Arquivos</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className={secondaryButtonClass}
                  >
                    <IconPencil className="h-4 w-4" />
                    Editar obra
                  </button>
                  <FilePickerButton
                    label="Arquivo"
                    onFiles={(files) => void addFiles(files)}
                    disabled={busy}
                  />
                </div>
              </div>
            ) : null}
          </>
        }
      >
        {status === 'failed' ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-red-600">
            Não foi possível abrir esta obra.
          </p>
        ) : piece && piece.files.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
            Esta obra ainda não tem arquivos.
          </p>
        ) : piece ? (
          <SortableList
            items={piece.files}
            onReorder={(files) => void reorder(files)}
            ariaLabel="Arquivos"
            className="space-y-2"
            renderItem={(file, handle) => {
              const isScore = isScoreFile(file);
              const OpenIcon = isScore ? IconScoreSheet : IconPlay;
              return (
                <div
                  onClick={rowClick(() => open(file))}
                  className={`flex items-center gap-2 rounded-xl border border-border bg-surface py-3 pr-3 pl-1.5 ${clickableRowClass}`}
                >
                  <SortableDragHandle {...handle} label={`Reordenar ${file.title}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words text-text">{file.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{isScore ? 'Partitura' : 'Áudio'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => open(file)}
                    aria-label={isScore ? `Abrir ${file.title} no leitor` : `Ouvir ${file.title}`}
                    title={isScore ? 'Abrir no leitor' : 'Ouvir'}
                    className="rounded-lg bg-primary p-2 text-white"
                  >
                    <OpenIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void share(file)}
                    disabled={busy || sharing}
                    aria-label={`Compartilhar ${file.title}`}
                    title="Compartilhar"
                    className={rowButtonClass}
                  >
                    <IconShare className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingFile(file)}
                    aria-label={`Editar ${file.title}`}
                    title="Editar"
                    className={rowButtonClass}
                  >
                    <IconPencil className="h-4 w-4" />
                  </button>
                </div>
              );
            }}
          />
        ) : null}
        {piece ? (
          <div className="mt-6">
            <StudyRecorderCard
              organizationId={LOCAL_LIBRARY_ID}
              userId={LOCAL_USER_ID}
              piece={piece}
              onOpenScore={openRecordingScore}
            />
          </div>
        ) : null}
      </ListPageLayout>

      {editing && piece ? (
        <PieceEditModal
          piece={piece}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void reloadCategories();
            void reload();
          }}
          onRemoved={goBack}
        />
      ) : null}
      {editingFile ? (
        <FileEditModal
          file={editingFile}
          onClose={() => setEditingFile(null)}
          onChanged={() => {
            setEditingFile(null);
            void reload();
          }}
        />
      ) : null}
      {shareModal}
      {playing ? <AudioFilePlayer file={playing} onClose={() => setPlaying(null)} /> : null}
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </>
  );
}
