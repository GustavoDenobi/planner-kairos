import { useMemo, useState } from 'react';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import { PartFilterInput } from '@/ui/components/PartFilterInput';
import {
  filterPartsWithDivisionsByName,
  shouldShowPartFilter,
} from '@/ui/utils/filter-parts';

export type PartLinkSelection = {
  partId: string;
  partDivisionId: string | null;
};

type PartLinkChecklistProps = {
  parts: PartWithDivisions[];
  links: PartLinkSelection[];
  onChange: (links: PartLinkSelection[]) => void;
  disabled?: boolean;
  /** Classes de altura da caixa rolável. */
  heightClassName?: string;
};

function partLinkKey(link: PartLinkSelection): string {
  return `${link.partId}:${link.partDivisionId ?? 'all'}`;
}

function isPartLinkSelected(
  links: PartLinkSelection[],
  partId: string,
  partDivisionId: string | null,
): boolean {
  return links.some((link) => link.partId === partId && link.partDivisionId === partDivisionId);
}

function togglePartLink(
  links: PartLinkSelection[],
  partId: string,
  partDivisionId: string | null,
): PartLinkSelection[] {
  const key = partLinkKey({ partId, partDivisionId });
  return links.some((link) => partLinkKey(link) === key)
    ? links.filter((link) => partLinkKey(link) !== key)
    : [...links, { partId, partDivisionId }];
}

const checkboxClass = 'rounded border-border text-primary focus:ring-primary';

/** Lista de checkboxes de partes e divisões, com filtro por nome. */
export function PartLinkChecklist({
  parts,
  links,
  onChange,
  disabled = false,
  heightClassName = 'max-h-48',
}: PartLinkChecklistProps) {
  const [query, setQuery] = useState('');
  const visibleParts = useMemo(
    () => filterPartsWithDivisionsByName(parts, query),
    [parts, query],
  );

  if (parts.length === 0) {
    return (
      <p className="rounded-lg border border-border p-3 text-sm text-muted">
        Nenhuma parte cadastrada na organização.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {shouldShowPartFilter(parts.length) && (
        <div className="flex items-center gap-2">
          <PartFilterInput value={query} onChange={setQuery} disabled={disabled} />
          {links.length > 0 && (
            <span className="shrink-0 text-xs text-muted">
              {links.length === 1 ? '1 marcada' : `${links.length} marcadas`}
            </span>
          )}
        </div>
      )}
      <div
        className={`${heightClassName} space-y-2 overflow-y-auto rounded-lg border border-border p-3`}
      >
        {visibleParts.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma parte encontrada.</p>
        ) : (
          visibleParts.map((part) => (
            <div key={part.id} className="space-y-1">
              <label className="flex items-center gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={isPartLinkSelected(links, part.id, null)}
                  onChange={() => onChange(togglePartLink(links, part.id, null))}
                  className={checkboxClass}
                />
                {part.name}
              </label>
              {part.divisions.map((division) => (
                <label
                  key={division.id}
                  className="ml-6 flex items-center gap-2 text-sm text-muted"
                >
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={isPartLinkSelected(links, part.id, division.id)}
                    onChange={() => onChange(togglePartLink(links, part.id, division.id))}
                    className={checkboxClass}
                  />
                  {division.name}
                </label>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
