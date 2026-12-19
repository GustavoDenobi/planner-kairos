import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { CategoryHuePicker } from '@kairos/ui/CategoryHuePicker';
import { DEFAULT_CATEGORY_HUE, formatCategoryHue, parseCategoryHue } from '@kairos/ui/category-color';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import type { Category } from '../data/categories';
import {
  dangerButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './form-classes';

type CategoryModalProps = {
  /** Sem categoria: cria uma nova. */
  category: Category | null;
  onClose: () => void;
  /** Recebe o id salvo, ou `null` se foi excluída. */
  onSaved: (id: string | null) => void;
};

export function CategoryModal({ category, onClose, onSaved }: CategoryModalProps) {
  const { categories } = useLibrary();
  const [name, setName] = useState(category?.name ?? '');
  const [hue, setHue] = useState(
    category ? parseCategoryHue(category.color, category.name) : DEFAULT_CATEGORY_HUE,
  );
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // Aberta dentro de outro formulário: no React o envio passaria também para ele.
    event.stopPropagation();
    setBusy(true);
    setError(null);
    try {
      const result = await categories.save({ name, color: formatCategoryHue(hue) }, category?.id);
      if (result.ok) {
        onSaved(result.id);
        return;
      }
      setError(
        result.reason === 'empty-name'
          ? 'Informe o nome da categoria.'
          : 'Já existe uma categoria com esse nome.',
      );
    } catch (cause) {
      console.error('Falha ao salvar a categoria', cause);
      setError('Não foi possível salvar a categoria.');
    }
    setBusy(false);
  }

  async function remove() {
    if (!category) {
      return;
    }
    setBusy(true);
    try {
      await categories.remove(category.id);
      onSaved(null);
    } catch (cause) {
      console.error('Falha ao excluir a categoria', cause);
      setError('Não foi possível excluir a categoria.');
      setConfirming(false);
      setBusy(false);
    }
  }

  return createPortal(
    <>
      <Modal
        open
        onClose={onClose}
        closable={!busy}
        title={category ? 'Editar categoria' : 'Nova categoria'}
      >
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <label className="block space-y-1">
            <span className={labelClass}>Nome</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              className={inputClass}
            />
          </label>
          <CategoryHuePicker hue={hue} onChange={setHue} previewLabel={name.trim() || 'Categoria'} />
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-between gap-2 border-t border-border pt-4">
            {category ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={busy}
                className={dangerButtonClass}
              >
                Excluir
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={busy} className={secondaryButtonClass}>
                Cancelar
              </button>
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
      <ConfirmModal
        open={confirming}
        title="Excluir categoria"
        message={
          <span>
            Excluir <strong>{category?.name}</strong>? As obras continuam no repertório, sem
            categoria.
          </span>
        }
        confirmLabel="Excluir"
        isConfirming={busy}
        onConfirm={() => void remove()}
        onClose={() => setConfirming(false)}
      />
    </>,
    document.body,
  );
}
