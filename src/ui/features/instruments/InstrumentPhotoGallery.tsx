import { useCallback, useEffect, useRef, useState } from 'react';
import type { InstrumentPhotoWithUrl } from '@/application/instruments';
import type { InstrumentPhotoStage } from '@/domain/instruments';
import { MAX_PHOTOS_PER_GROUP, coverPhotoId } from '@/domain/instruments';
import { useInstruments } from '@/ui/app/AppServicesContext';
import { ConfirmModal } from '@/ui/components/ConfirmModal';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { Modal } from '@/ui/components/Modal';
import { IconCamera, IconCheck, IconTrash } from '@/ui/components/icons';
import { UnsupportedImageError, prepareInstrumentPhoto } from './image-to-jpeg';
import { instrumentErrorMessage } from './instrument-labels';

type InstrumentPhotoGalleryProps = {
  organizationId: string;
  instrumentId: string;
  /** null = fotos do acervo. */
  loanId: string | null;
  stage: InstrumentPhotoStage;
  title: string;
  /** Texto do "?" ao lado do título. */
  help?: string;
  canEdit: boolean;
  /** Mostrado quando não há fotos. */
  emptyText: string;
  /** Avisa o pai quando a lista muda (ex.: para o PDF). */
  onChange?: (photos: InstrumentPhotoWithUrl[]) => void;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

export function InstrumentPhotoGallery({
  organizationId,
  instrumentId,
  loanId,
  stage,
  title,
  help,
  canEdit,
  emptyText,
  onChange,
}: InstrumentPhotoGalleryProps) {
  const instruments = useInstruments();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<InstrumentPhotoWithUrl[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [viewing, setViewing] = useState<InstrumentPhotoWithUrl | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSettingCover, setIsSettingCover] = useState(false);

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const updatePhotos = useCallback((next: InstrumentPhotoWithUrl[]) => {
    setPhotos(next);
    onChangeRef.current?.(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void instruments
      .listPhotos(organizationId, loanId ? { loanId } : { instrumentId })
      .then((result) => {
        if (cancelled) {
          return;
        }
        setIsLoading(false);
        if (result.ok) {
          // Fotos de um empréstimo: só as desta etapa.
          updatePhotos(result.value.filter((photo) => photo.stage === stage));
        } else {
          setError(instrumentErrorMessage(result.error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [instruments, organizationId, instrumentId, loanId, stage, updatePhotos]);

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    if (files.length === 0) {
      return;
    }

    setError(null);
    let current = photos;
    const room = MAX_PHOTOS_PER_GROUP - current.length;
    const toSend = files.slice(0, Math.max(0, room));
    if (toSend.length < files.length) {
      setError(instrumentErrorMessage('too_many_photos'));
    }

    for (const [index, file] of toSend.entries()) {
      setProgress({ done: index, total: toSend.length });
      let prepared;
      try {
        prepared = await prepareInstrumentPhoto(file);
      } catch (cause) {
        setError(
          cause instanceof UnsupportedImageError
            ? `Não conseguimos abrir "${file.name}". Envie uma foto em JPG, PNG ou WebP.`
            : instrumentErrorMessage('unexpected'),
        );
        continue;
      }

      const result = await instruments.addPhoto(
        { organizationId, instrumentId, loanId, stage, ...prepared },
        current.length,
      );
      if (!result.ok) {
        setError(instrumentErrorMessage(result.error));
        break;
      }
      current = [...current, result.value];
      updatePhotos(current);
    }
    setProgress(null);
  }

  async function handleDelete() {
    if (!viewing) {
      return;
    }
    setIsDeleting(true);
    const result = await instruments.deletePhoto(viewing);
    setIsDeleting(false);
    setConfirmDelete(false);
    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      setViewing(null);
      return;
    }
    updatePhotos(photos.filter((photo) => photo.id !== viewing.id));
    setViewing(null);
  }

  async function handleSetCover() {
    if (!viewing) {
      return;
    }
    setIsSettingCover(true);
    const result = await instruments.setPrimaryPhoto(viewing.id);
    setIsSettingCover(false);
    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      return;
    }
    const next = photos.map((photo) => ({ ...photo, isPrimary: photo.id === viewing.id }));
    updatePhotos(next);
    setViewing({ ...viewing, isPrimary: true });
  }

  const isUploading = progress !== null;
  // Só o acervo tem capa (miniatura da listagem).
  const coverId = stage === 'catalog' ? coverPhotoId(photos) : null;
  const isFull = photos.length >= MAX_PHOTOS_PER_GROUP;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
          {title}
          {photos.length > 0 && <span className="font-normal text-muted">({photos.length})</span>}
          {help && <FieldHelp label={title}>{help}</FieldHelp>}
        </h2>
        {canEdit && (
          <>
            <button
              type="button"
              disabled={isUploading || isFull}
              onClick={() => inputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <IconCamera className="h-4 w-4" />
              {isUploading
                ? `Enviando ${progress.done + 1} de ${progress.total}…`
                : 'Adicionar fotos'}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => void handleFiles(event.target.files)}
            />
          </>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {isLoading ? (
        <p className="text-sm text-muted">Carregando fotos…</p>
      ) : photos.length === 0 ? (
        <p className="rounded-lg bg-bg px-3 py-2 text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {photos.map((photo) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => setViewing(photo)}
                className={`relative block aspect-square w-full overflow-hidden rounded-lg border bg-bg ${
                  photo.id === coverId ? 'border-primary ring-2 ring-primary/40' : 'border-border'
                }`}
                aria-label={photo.id === coverId ? 'Ver foto (capa)' : 'Ver foto'}
              >
                <img src={photo.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                {photo.id === coverId && (
                  <span className="absolute bottom-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium text-white">
                    Capa
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={viewing !== null && !confirmDelete}
        onClose={() => setViewing(null)}
        title={title}
        size="lg"
      >
        {viewing && (
          <figure className="flex flex-col gap-3">
            <img
              src={viewing.url}
              alt=""
              className="max-h-[60vh] w-full rounded-lg bg-bg object-contain"
            />
            <figcaption className="flex flex-col gap-3">
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {viewing.id === coverId && (
                  <span className="flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                    <IconCheck className="h-3.5 w-3.5" />
                    Capa
                  </span>
                )}
                {new Date(viewing.createdAt).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}{' '}
                · {formatBytes(viewing.byteSize)}
              </span>
              {canEdit && (
                <span className="flex flex-wrap gap-2">
                  {stage === 'catalog' && viewing.id !== coverId && (
                    <button
                      type="button"
                      disabled={isSettingCover}
                      onClick={() => void handleSetCover()}
                      className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {isSettingCover ? 'Salvando…' : 'Usar como capa'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                  >
                    <IconTrash className="h-4 w-4" />
                    Apagar foto
                  </button>
                </span>
              )}
            </figcaption>
          </figure>
        )}
      </Modal>

      <ConfirmModal
        open={confirmDelete}
        title="Apagar foto"
        message="A foto será apagada e o espaço volta para a cota da organização."
        confirmLabel="Apagar"
        isConfirming={isDeleting}
        onConfirm={() => void handleDelete()}
        onClose={() => !isDeleting && setConfirmDelete(false)}
      />
    </section>
  );
}
