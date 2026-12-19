import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '@kairos/ui/Modal';
import { useLibrary } from '../app/library-context';
import {
  titleFromFileName,
  type ImportResult,
  type ImportTarget,
  type PieceInfo,
  type PieceListItem,
} from '../data/repertoire';
import { inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from './form-classes';
import { filterPieces } from './piece-list';
import { PieceFields } from './PieceFields';

type Destination = 'each' | 'new' | 'existing';

type ImportModalProps = {
  files: File[];
  onClose: () => void;
  onFinish: (results: ImportResult[]) => void;
};

export function ImportModal({ files, onClose, onFinish }: ImportModalProps) {
  const { repertoire } = useLibrary();
  const several = files.length > 1;
  const [destination, setDestination] = useState<Destination>(several ? 'each' : 'new');
  const [info, setInfo] = useState<PieceInfo>({
    title: titleFromFileName(files[0]!.name),
    composer: null,
    categoryId: null,
  });
  const [pieces, setPieces] = useState<PieceListItem[]>([]);
  const [search, setSearch] = useState('');
  const [pieceId, setPieceId] = useState<string | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const busy = current !== null;

  useEffect(() => {
    repertoire.listPieces().then(setPieces, (error: unknown) => {
      console.error('Falha ao listar o repertório', error);
    });
  }, [repertoire]);

  const visiblePieces = useMemo(
    () => filterPieces(pieces, { search, categoryId: '', sort: 'titulo' }),
    [pieces, search],
  );

  const options: { value: Destination; label: string }[] = [
    ...(several ? [{ value: 'each' as const, label: 'Uma obra para cada arquivo' }] : []),
    { value: 'new', label: several ? 'Todos na mesma obra nova' : 'Obra nova' },
    { value: 'existing', label: 'Obra que já está no repertório' },
  ];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (destination === 'existing' && !pieceId) {
      return;
    }
    // A obra nova nasce com o primeiro arquivo que der certo; os outros entram nela.
    let target: ImportTarget =
      destination === 'existing' && pieceId ? { pieceId } : { newPiece: info };
    const results: ImportResult[] = [];
    for (const [index, file] of files.entries()) {
      setCurrent(index + 1);
      if (destination === 'each') {
        target = { newPiece: { ...info, title: titleFromFileName(file.name) } };
      }
      const result = await repertoire.importFile(file, target);
      results.push(result);
      if (result.ok && destination === 'new') {
        target = { pieceId: result.pieceId };
      }
    }
    onFinish(results);
  }

  return (
    <Modal
      open
      onClose={onClose}
      closable={!busy}
      title={several ? `Importar ${files.length} arquivos` : 'Importar arquivo'}
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {!several ? <p className="truncate text-sm text-muted">{files[0]!.name}</p> : null}
        <fieldset className="space-y-2" disabled={busy}>
          <legend className={`${labelClass} mb-2`}>Guardar em</legend>
          {options.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm text-text ${
                destination === option.value ? 'border-primary bg-primary/10' : 'border-border bg-bg'
              }`}
            >
              <input
                type="radio"
                name="destination"
                checked={destination === option.value}
                onChange={() => setDestination(option.value)}
                className="accent-primary"
              />
              {option.label}
            </label>
          ))}
        </fieldset>

        {destination === 'existing' ? (
          <div className="space-y-2">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar obra"
              placeholder="Título ou compositor"
              disabled={busy}
              className={inputClass}
            />
            <div
              role="listbox"
              aria-label="Obras"
              className="max-h-56 overflow-y-auto rounded-lg border border-border bg-bg p-1"
            >
              {visiblePieces.length === 0 ? (
                <p className="px-2 py-1.5 text-sm text-muted">Nenhuma obra encontrada.</p>
              ) : (
                visiblePieces.map((piece) => (
                  <button
                    key={piece.id}
                    type="button"
                    role="option"
                    aria-selected={piece.id === pieceId}
                    disabled={busy}
                    onClick={() => setPieceId(piece.id)}
                    className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${
                      piece.id === pieceId ? 'bg-primary text-white' : 'text-text hover:bg-surface'
                    }`}
                  >
                    <span className="block truncate">{piece.title}</span>
                    {piece.composer ? (
                      <span className="block truncate text-xs opacity-75">{piece.composer}</span>
                    ) : null}
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <PieceFields
            value={info}
            onChange={setInfo}
            disabled={busy}
            showTitle={destination === 'new'}
          />
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} disabled={busy} className={secondaryButtonClass}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || (destination === 'existing' && !pieceId)}
            className={primaryButtonClass}
          >
            {!busy
              ? 'Importar'
              : several
                ? `Importando ${current} de ${files.length}…`
                : 'Importando…'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
