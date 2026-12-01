import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconCheck, IconChevronDown } from '@/ui/components/icons';
import { PartFilterInput } from '@/ui/components/PartFilterInput';
import { filterPartsByName, shouldShowPartFilter } from '@/ui/utils/filter-parts';

export type PartSelectOption = {
  id: string;
  name: string;
};

type PartSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: PartSelectOption[];
  /** Opção de valor vazio ("Nenhuma", "Todas as partes"…). Omitir quando não há. */
  emptyLabel?: string;
  disabled?: boolean;
  /** Classes do campo (iguais às de um `<select>`). */
  className?: string;
  /** `inline` abre a lista no fluxo (use em modais, que cortam popovers). */
  panel?: 'popover' | 'inline';
  'aria-label'?: string;
};

/**
 * Seleção única de parte. Com poucas opções usa `<select>` nativo; com muitas,
 * vira uma lista com campo de filtro por nome.
 */
export function PartSelect({
  value,
  onChange,
  options,
  emptyLabel,
  disabled = false,
  className = '',
  panel = 'popover',
  'aria-label': ariaLabel,
}: PartSelectProps) {
  if (!shouldShowPartFilter(options.length)) {
    return (
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className={className}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    );
  }

  return (
    <FilterablePartSelect
      value={value}
      onChange={onChange}
      options={options}
      emptyLabel={emptyLabel}
      disabled={disabled}
      className={className}
      panel={panel}
      aria-label={ariaLabel}
    />
  );
}

function FilterablePartSelect({
  value,
  onChange,
  options,
  emptyLabel,
  disabled,
  className,
  panel,
  'aria-label': ariaLabel,
}: PartSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const visibleOptions = useMemo(() => filterPartsByName(options, query), [options, query]);
  const selected = options.find((option) => option.id === value);
  const summary = selected?.name ?? emptyLabel ?? '';

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function pick(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}: ${summary}` : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className={`flex w-full items-center justify-between gap-2 text-left disabled:opacity-50 ${className}`.trim()}
      >
        <span className="truncate">{summary}</span>
        <IconChevronDown className="h-4 w-4 shrink-0 text-muted" />
      </button>

      {open && (
        <div
          id={panelId}
          className={`mt-1 rounded-lg border border-border bg-surface p-2 ${
            panel === 'inline' ? '' : 'absolute left-0 right-0 top-full z-30 min-w-56 shadow-lg'
          }`}
        >
          <div
            onKeyDown={(event) => {
              if (event.key === 'Enter' && visibleOptions.length > 0) {
                pick(visibleOptions[0].id);
              }
            }}
          >
            <FocusOnMount>
              <PartFilterInput value={query} onChange={setQuery} />
            </FocusOnMount>
          </div>
          <div role="listbox" aria-label={ariaLabel} className="mt-2 max-h-64 overflow-y-auto">
            {emptyLabel !== undefined && !query.trim() && (
              <OptionButton checked={value === ''} onClick={() => pick('')}>
                {emptyLabel}
              </OptionButton>
            )}
            {visibleOptions.length === 0 ? (
              <p className="px-2 py-1.5 text-sm text-muted">Nenhuma parte encontrada.</p>
            ) : (
              visibleOptions.map((option) => (
                <OptionButton
                  key={option.id}
                  checked={option.id === value}
                  onClick={() => pick(option.id)}
                >
                  {option.name}
                </OptionButton>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FocusOnMount({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('input')?.focus();
  }, []);
  return <div ref={ref}>{children}</div>;
}

function OptionButton({
  checked,
  onClick,
  children,
}: {
  checked: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={checked}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-text hover:bg-bg ${
        checked ? 'font-medium' : ''
      }`}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-primary" aria-hidden>
        {checked && <IconCheck className="h-4 w-4" strokeWidth={3} />}
      </span>
      <span className="truncate">{children}</span>
    </button>
  );
}
