type PartFilterInputProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

/** Campo de texto para filtrar listas de partes no front. */
export function PartFilterInput({
  value,
  onChange,
  disabled = false,
  className = '',
}: PartFilterInputProps) {
  return (
    <input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        // Evita submeter o formulário ao pressionar Enter no filtro.
        if (event.key === 'Enter') {
          event.preventDefault();
        }
      }}
      disabled={disabled}
      placeholder="Filtrar partes…"
      aria-label="Filtrar partes"
      className={`w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary disabled:opacity-50 ${className}`.trim()}
    />
  );
}
