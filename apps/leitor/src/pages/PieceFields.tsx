import { useEffect, useId, useState } from 'react';
import { IconPlus } from '@kairos/ui/icons';
import { useLibrary } from '../app/library-context';
import type { PieceInfo } from '../data/repertoire';
import { CategoryModal } from './CategoryModal';
import { inputClass, labelClass, primaryButtonClass } from './form-classes';
import { useCategories } from './useCategories';

type PieceFieldsProps = {
  value: PieceInfo;
  onChange: (value: PieceInfo) => void;
  disabled?: boolean;
  /** Desligado quando cada arquivo vira uma obra com o próprio nome. */
  showTitle?: boolean;
};

/** Ficha da obra: título, compositor e categoria, que pode ser criada ali mesmo. */
export function PieceFields({ value, onChange, disabled, showTitle = true }: PieceFieldsProps) {
  const { repertoire } = useLibrary();
  const { categories, reload } = useCategories();
  const [composers, setComposers] = useState<string[]>([]);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const composersId = useId();
  const categoryFieldId = useId();

  useEffect(() => {
    let cancelled = false;
    repertoire.listPieces().then(
      (pieces) => {
        if (!cancelled) {
          const names = new Set(pieces.flatMap(({ composer }) => (composer ? [composer] : [])));
          setComposers([...names].sort((a, b) => a.localeCompare(b, 'pt-BR')));
        }
      },
      () => {
        // Sem as sugestões de compositor, o campo continua funcionando.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repertoire]);

  return (
    <>
      {showTitle ? (
        <label className="block space-y-1">
          <span className={labelClass}>Título</span>
          <input
            value={value.title}
            onChange={(event) => onChange({ ...value, title: event.target.value })}
            required
            disabled={disabled}
            className={inputClass}
          />
        </label>
      ) : null}
      <label className="block space-y-1">
        <span className={labelClass}>Compositor</span>
        <input
          value={value.composer ?? ''}
          onChange={(event) => onChange({ ...value, composer: event.target.value })}
          list={composersId}
          autoComplete="off"
          disabled={disabled}
          className={inputClass}
        />
        <datalist id={composersId}>
          {composers.map((composer) => (
            <option key={composer} value={composer} />
          ))}
        </datalist>
      </label>
      <div className="space-y-1">
        <label htmlFor={categoryFieldId} className={labelClass}>
          Categoria
        </label>
        <div className="flex gap-2">
          <select
            id={categoryFieldId}
            value={value.categoryId ?? ''}
            onChange={(event) => onChange({ ...value, categoryId: event.target.value || null })}
            disabled={disabled}
            className={`${inputClass} min-w-0 flex-1`}
          >
            <option value="">Sem categoria</option>
            {(categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setCreatingCategory(true)}
            disabled={disabled}
            className={primaryButtonClass}
          >
            <IconPlus className="h-4 w-4" />
            Nova
          </button>
        </div>
      </div>
      {creatingCategory ? (
        <CategoryModal
          category={null}
          onClose={() => setCreatingCategory(false)}
          onSaved={(categoryId) => {
            setCreatingCategory(false);
            void reload();
            onChange({ ...value, categoryId });
          }}
        />
      ) : null}
    </>
  );
}
