import type { ReactNode } from 'react';
import { Modal } from './Modal';

export type AudioPickerItem = { id: string; title: string; detail?: string };

type AudioPickerModalProps = {
  open: boolean;
  onClose: () => void;
  items: AudioPickerItem[];
  onSelect: (id: string) => void;
  footer?: ReactNode;
};

export function AudioPickerModal({ open, onClose, items, onSelect, footer }: AudioPickerModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Áudios da obra">
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nenhum áudio disponível.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-left hover:bg-bg"
              >
                <p className="font-medium text-text">{item.title}</p>
                {item.detail ? <p className="mt-0.5 text-sm text-muted">{item.detail}</p> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {footer ? <div className="mt-4 flex justify-end">{footer}</div> : null}
    </Modal>
  );
}
