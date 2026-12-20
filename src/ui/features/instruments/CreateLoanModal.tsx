import { useEffect, useMemo, useState } from 'react';
import type { InstrumentListItem } from '@/domain/instruments';
import type { MusicianListItem } from '@/domain/ensemble';
import { useEnsemble, useInstruments } from '@/ui/app/AppServicesContext';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { Modal } from '@kairos/ui/Modal';
import { matchesSearchText } from '@kairos/ui/normalize-search-text';
import { conditionLabel, instrumentDescription, instrumentErrorMessage } from './instrument-labels';

type CreateLoanModalProps = {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  /** Data local de hoje (YYYY-MM-DD), no fuso da organização. */
  today: string;
  onCreated: (loanId: string) => void;
} & (
  | { instrument: InstrumentListItem; musician?: undefined }
  | { musician: { id: string; fullName: string; partNames: string[] }; instrument?: undefined }
);

const inputClass =
  'rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary';

/**
 * Cria o empréstimo (fica aguardando aceite). Aberto a partir do instrumento (escolhe o
 * músico) ou do músico (escolhe o instrumento). Sugere primeiro quem toca / o que combina
 * com a parte.
 */
export function CreateLoanModal(props: CreateLoanModalProps) {
  const { open, onClose, organizationId, today, onCreated } = props;
  const ensemble = useEnsemble();
  const instruments = useInstruments();

  const [musicians, setMusicians] = useState<MusicianListItem[]>([]);
  const [availableInstruments, setAvailableInstruments] = useState<InstrumentListItem[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fixedInstrument = props.instrument ?? null;
  const fixedMusician = props.musician ?? null;

  useEffect(() => {
    if (!open) {
      return;
    }

    setQuery('');
    setSelectedId('');
    setDueOn('');
    setCheckoutNotes('');
    setError(null);
    setIsLoadingOptions(true);

    let cancelled = false;

    if (fixedInstrument) {
      void ensemble.listMusicians(organizationId, { limit: 2000 }).then((result) => {
        if (cancelled) {
          return;
        }
        setIsLoadingOptions(false);
        if (result.ok) {
          setMusicians(result.value.items);
        } else {
          setError('Não foi possível carregar os músicos.');
        }
      });
    } else {
      void instruments.listInstruments(organizationId).then((result) => {
        if (cancelled) {
          return;
        }
        setIsLoadingOptions(false);
        if (result.ok) {
          setAvailableInstruments(
            result.value.filter((item) => item.status === 'available' && !item.openLoan),
          );
        } else {
          setError(instrumentErrorMessage(result.error));
        }
      });
    }

    return () => {
      cancelled = true;
    };
    // Recarrega só ao abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, organizationId]);

  const musicianOptions = useMemo(() => {
    const partName = fixedInstrument?.partName ?? null;
    return musicians
      .filter((musician) => matchesSearchText(musician.fullName, query))
      .map((musician) => ({
        id: musician.id,
        label: musician.fullName,
        detail: [...new Set(musician.assignments.map((a) => a.partName).filter(Boolean))].join(', '),
        suggested:
          partName !== null && musician.assignments.some((a) => a.partName === partName),
      }))
      .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.label.localeCompare(b.label, 'pt-BR'));
  }, [musicians, query, fixedInstrument?.partName]);

  const instrumentOptions = useMemo(() => {
    const partNames = new Set(fixedMusician?.partNames ?? []);
    return availableInstruments
      .filter((item) =>
        matchesSearchText(`${item.name} ${item.assetTag ?? ''} ${item.brand ?? ''}`, query),
      )
      .map((item) => ({
        id: item.id,
        label: instrumentDescription(item),
        detail: `Estado: ${conditionLabel(item.condition)}`,
        suggested: item.partName !== null && partNames.has(item.partName),
      }))
      .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.label.localeCompare(b.label, 'pt-BR'));
  }, [availableInstruments, query, fixedMusician?.partNames]);

  const options = fixedInstrument ? musicianOptions : instrumentOptions;
  const pickerLabel = fixedInstrument ? 'Músico' : 'Instrumento';

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId) {
      setError(fixedInstrument ? 'Escolha o músico.' : 'Escolha o instrumento.');
      return;
    }
    if (dueOn && dueOn < today) {
      setError(instrumentErrorMessage('invalid_due_date'));
      return;
    }

    setError(null);
    setIsSaving(true);
    const result = await instruments.createLoan({
      instrumentId: fixedInstrument ? fixedInstrument.id : selectedId,
      musicianId: fixedMusician ? fixedMusician.id : selectedId,
      dueOn: dueOn || null,
      checkoutNotes: checkoutNotes || null,
    });
    setIsSaving(false);

    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      return;
    }

    onCreated(result.value);
  }

  return (
    <Modal open={open} onClose={() => !isSaving && onClose()} title="Emprestar instrumento" size="lg">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="rounded-lg bg-bg px-3 py-2 text-sm">
          {fixedInstrument ? (
            <>
              <p className="font-medium text-text">{instrumentDescription(fixedInstrument)}</p>
              <p className="mt-0.5 text-muted">
                Estado na entrega: {conditionLabel(fixedInstrument.condition)}
              </p>
            </>
          ) : (
            <p className="font-medium text-text">Para {fixedMusician?.fullName}</p>
          )}
        </div>

        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium text-text">{pickerLabel}</legend>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={fixedInstrument ? 'Buscar músico…' : 'Buscar instrumento…'}
            className={inputClass}
          />
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border bg-surface">
            {isLoadingOptions ? (
              <p className="px-3 py-3 text-muted">Carregando…</p>
            ) : error && options.length === 0 && !query ? (
              <p className="px-3 py-3 text-muted">A lista não foi carregada.</p>
            ) : options.length === 0 ? (
              <p className="px-3 py-3 text-muted">
                {fixedInstrument
                  ? 'Nenhum músico encontrado.'
                  : 'Nenhum instrumento disponível. Cadastre um em Instrumentos ou devolva um emprestado.'}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {options.map((option) => (
                  <li key={option.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-bg">
                      <input
                        type="radio"
                        name="loan-target"
                        value={option.id}
                        checked={selectedId === option.id}
                        onChange={() => setSelectedId(option.id)}
                        className="mt-1"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-text">{option.label}</span>
                          {option.suggested && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                              Sugerido
                            </span>
                          )}
                        </span>
                        {option.detail && (
                          <span className="block text-xs text-muted">{option.detail}</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-1.5 font-medium text-text">
            Devolução prevista
            <FieldHelp label="Devolução prevista">
              Opcional. Sem data, o termo diz que a devolução é quando a organização pedir. Um
              prazo comum é o fim da temporada.
            </FieldHelp>
          </span>
          <input
            type="date"
            value={dueOn}
            min={today}
            onChange={(e) => setDueOn(e.target.value)}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-1.5 font-medium text-text">
            Observações da entrega
            <FieldHelp label="Observações da entrega">
              Acessórios que acompanham (estojo, arco, breu, surdina) e detalhes do estado, como
              riscos já existentes. Fica registrado no empréstimo para conferir na devolução.
            </FieldHelp>
          </span>
          <textarea
            rows={3}
            value={checkoutNotes}
            onChange={(e) => setCheckoutNotes(e.target.value)}
            placeholder="Estojo, arco e breu. Risco pequeno no tampo."
            className={inputClass}
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {isSaving ? 'Criando…' : 'Criar empréstimo'}
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-bg disabled:opacity-50"
          >
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  );
}
