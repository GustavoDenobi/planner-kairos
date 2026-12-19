import { BackButton } from '@kairos/ui/BackButton';
import { IconChevronRight, IconPlaylist } from '@kairos/ui/icons';
import type { ScoreReaderController } from '../ui';
import type { ScoreAnnotation } from '../format';
import { ReaderScoreHeading } from './ReaderScoreHeading';
import { stepSetlist, type SetlistNavigation } from './setlist-navigation';

/** Título da obra entre os botões de obra anterior e próxima. */
export function SetlistHeading({
  setlist,
  isAnnotating = false,
}: {
  setlist: SetlistNavigation;
  isAnnotating?: boolean;
}) {
  return (
    <ReaderScoreHeading
      pieceTitle={setlist.pieceTitle}
      partLabel={setlist.partLabel}
      segment={setlist.segment}
      observation={setlist.observation}
      onTitleClick={setlist.onTitleClick}
      playlistNav={{
        canGoPrevious: setlist.canGoPrevious,
        canGoNext: setlist.canGoNext,
        onPrevious: () => stepSetlist(setlist, 'prev', isAnnotating),
        onNext: () => stepSetlist(setlist, 'next', isAnnotating),
      }}
    />
  );
}

export function SetlistItemsButton({
  name,
  onClick,
  compact = false,
}: {
  name: string;
  onClick: () => void;
  /** Divide a barra com outros controles: o nome só aparece em telas largas. */
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Itens do setlist"
      title={name}
      className="inline-flex max-w-[12rem] shrink-0 items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-sm font-medium text-text hover:bg-bg"
    >
      <IconPlaylist className="h-6 w-6 shrink-0" />
      <span
        className={`hidden max-w-[8rem] truncate ${compact ? '2xl:inline-block' : 'sm:inline-block'}`}
      >
        {name}
      </span>
    </button>
  );
}

export function SetlistPosition({
  index,
  total,
  compact = false,
}: {
  index: number;
  total: number;
  compact?: boolean;
}) {
  return (
    <span
      className={`hidden shrink-0 text-xs font-medium tabular-nums text-muted ${compact ? 'xl:inline' : 'md:inline'}`}
      aria-label={`Item ${index + 1} de ${total}`}
    >
      {index + 1} / {total}
    </span>
  );
}

/** Cabeçalho da tela cheia quando se toca um setlist. */
export function SetlistFullscreenHeader({
  setlist,
  closeTo,
  isAnnotating,
}: {
  setlist: SetlistNavigation;
  closeTo: string | null;
  isAnnotating: boolean;
}) {
  return (
    <div className="flex w-full items-center gap-2 border-b border-border bg-surface/95 px-3 py-2">
      {closeTo ? <BackButton fallbackTo={closeTo} variant="close" /> : null}
      {setlist.onOpenItems ? (
        <SetlistItemsButton name={setlist.name} onClick={setlist.onOpenItems} />
      ) : null}
      <SetlistPosition index={setlist.currentIndex} total={setlist.totalItems} />
      <div className="min-w-0 flex-1">
        <SetlistHeading setlist={setlist} isAnnotating={isAnnotating} />
      </div>
    </div>
  );
}

/** Depois da última página, na rolagem vertical (slot `afterPages`). */
export function SetlistNextButton<T extends ScoreAnnotation>({
  setlist,
  reader,
}: {
  setlist: SetlistNavigation | null | undefined;
  reader: ScoreReaderController<T>;
}) {
  if (!setlist?.canGoNext || reader.isAnnotating) {
    return null;
  }
  return (
    <div className="flex w-full shrink-0 justify-center px-4 pb-24 pt-6">
      <button
        type="button"
        onClick={() => stepSetlist(setlist, 'next', reader.isAnnotating)}
        className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-semibold text-white shadow-md hover:opacity-90"
      >
        Próxima obra ({setlist.currentIndex + 2} de {setlist.totalItems})
        <IconChevronRight className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
