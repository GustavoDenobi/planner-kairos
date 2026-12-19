import { useEffect } from 'react';
import { CategoryBadge } from '@kairos/ui/CategoryBadge';
import { Modal } from '@kairos/ui/Modal';

export type SetlistItemSummary = {
  id: string;
  fileTitle: string;
  pieceTitle: string;
  partLabel?: string | null;
  /** Trecho e observação. */
  detail?: string | null;
  /** Por que não dá para abrir. */
  unavailableReason?: string | null;
  category?: { name: string; color: string | null; slug: string } | null;
};

type SetlistItemsModalProps = {
  open: boolean;
  onClose: () => void;
  name: string;
  items: SetlistItemSummary[];
  currentIndex: number;
  onSelect: (index: number) => void;
};

export function SetlistItemsModal({
  open,
  onClose,
  name,
  items,
  currentIndex,
  onSelect,
}: SetlistItemsModalProps) {
  useEffect(() => {
    if (!open) {
      return;
    }
    document.getElementById(`playlist-item-${currentIndex}`)?.scrollIntoView({
      block: 'nearest',
    });
  }, [open, currentIndex]);

  return (
    <Modal open={open} onClose={onClose} title={name} size="lg">
      {items.length === 0 ? (
        <p className="text-center text-sm text-muted">Nenhuma partitura no setlist.</p>
      ) : (
        <ol className="space-y-2">
          {items.map((item, index) => {
            const current = index === currentIndex;
            return (
              <li key={item.id}>
                <button
                  id={`playlist-item-${index}`}
                  type="button"
                  disabled={Boolean(item.unavailableReason)}
                  onClick={() => onSelect(index)}
                  className={`flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left disabled:cursor-default disabled:opacity-50 ${
                    current ? 'border-primary bg-primary/5' : 'border-border bg-surface'
                  }`}
                  aria-current={current ? 'true' : undefined}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-text">{item.fileTitle}</p>
                        {item.pieceTitle !== item.fileTitle ? (
                          <p className="text-sm text-muted">{item.pieceTitle}</p>
                        ) : null}
                        {item.partLabel ? (
                          <p className="mt-0.5 text-sm text-muted">{item.partLabel}</p>
                        ) : null}
                        {item.detail ? (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-text">
                            {item.detail}
                          </p>
                        ) : null}
                        {item.unavailableReason ? (
                          <p className="mt-0.5 text-xs text-muted">{item.unavailableReason}</p>
                        ) : null}
                      </div>
                      {item.category ? (
                        <CategoryBadge
                          label={item.category.name}
                          color={item.category.color}
                          slug={item.category.slug}
                          className="shrink-0"
                        />
                      ) : null}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
