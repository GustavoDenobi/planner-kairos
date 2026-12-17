import { useEffect, useState } from 'react';
import type { PartWithDivisions } from '@/application/ports/part-repository';
import type {
  InstrumentCondition,
  InstrumentListItem,
  InstrumentStoredStatus,
} from '@/domain/instruments';
import { parseBrazilianMoney } from '@/domain/instruments';
import { useInstruments } from '@/ui/app/AppServicesContext';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { Modal } from '@/ui/components/Modal';
import { PartSelect } from '@/ui/components/PartSelect';
import {
  INSTRUMENT_CONDITION_OPTIONS,
  INSTRUMENT_STORED_STATUS_OPTIONS,
  instrumentErrorMessage,
} from './instrument-labels';

type InstrumentFormModalProps = {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  parts: PartWithDivisions[];
  /** null = novo instrumento. */
  instrument: InstrumentListItem | null;
  onSaved: (instrumentId: string) => void;
};

const inputClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary';

function formatMoneyInput(value: number | null): string {
  if (value === null) {
    return '';
  }
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function InstrumentFormModal({
  open,
  onClose,
  organizationId,
  parts,
  instrument,
  onSaved,
}: InstrumentFormModalProps) {
  const instruments = useInstruments();
  const [partId, setPartId] = useState('');
  const [name, setName] = useState('');
  const [assetTag, setAssetTag] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [size, setSize] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [condition, setCondition] = useState<InstrumentCondition>('good');
  const [status, setStatus] = useState<InstrumentStoredStatus>('available');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setPartId(instrument?.partId ?? '');
    setName(instrument?.name ?? '');
    setAssetTag(instrument?.assetTag ?? '');
    setBrand(instrument?.brand ?? '');
    setModel(instrument?.model ?? '');
    setSerialNumber(instrument?.serialNumber ?? '');
    setSize(instrument?.size ?? '');
    setEstimatedValue(formatMoneyInput(instrument?.estimatedValue ?? null));
    setCondition(instrument?.condition ?? 'good');
    setStatus(instrument?.status ?? 'available');
    setNotes(instrument?.notes ?? '');
    setError(null);
  }, [open, instrument]);

  const hasOpenLoan = Boolean(instrument?.openLoan);

  function handlePartChange(value: string) {
    setPartId(value);
    // Nome em branco (ou igual ao da parte anterior) acompanha a parte escolhida.
    const previousPartName = parts.find((part) => part.id === partId)?.name ?? '';
    const nextPartName = parts.find((part) => part.id === value)?.name ?? '';
    if (nextPartName && (name.trim() === '' || name.trim() === previousPartName)) {
      setName(nextPartName);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const value = parseBrazilianMoney(estimatedValue);
    if (value !== null && Number.isNaN(value)) {
      setError(instrumentErrorMessage('invalid_value'));
      return;
    }

    setError(null);
    setIsSaving(true);
    const result = await instruments.saveInstrument(organizationId, instrument?.id ?? null, {
      partId: partId || null,
      name,
      assetTag,
      brand,
      model,
      serialNumber,
      size,
      estimatedValue: value,
      condition,
      status,
      notes,
    });
    setIsSaving(false);

    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      return;
    }
    onSaved(result.value.id);
  }

  return (
    <Modal
      open={open}
      onClose={() => !isSaving && onClose()}
      title={instrument ? 'Editar instrumento' : 'Novo instrumento'}
      size="lg"
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Parte
              <FieldHelp label="Parte">
                Liga o instrumento ao catálogo de partes. Assim, ao emprestar, aparecem primeiro os
                músicos que tocam esta parte.
              </FieldHelp>
            </span>
            <PartSelect
              value={partId}
              onChange={handlePartChange}
              options={parts.filter((part) => part.kind === 'instrument')}
              emptyLabel="Nenhuma"
              panel="inline"
              className={inputClass}
              aria-label="Parte"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nome</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Violino"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Nº de patrimônio
              <FieldHelp label="Nº de patrimônio">
                Código da etiqueta do instrumento na organização. Não pode repetir.
              </FieldHelp>
            </span>
            <input
              type="text"
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              placeholder="VL-012"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Nº de série</span>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Marca</span>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Modelo</span>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Tamanho
              <FieldHelp label="Tamanho">
                Para cordas: 1/4, 1/2, 3/4, 4/4. Ajuda a achar o instrumento certo para cada aluno.
              </FieldHelp>
            </span>
            <input
              type="text"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              placeholder="4/4"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Valor estimado (R$)
              <FieldHelp label="Valor estimado">
                Aparece no termo de empréstimo como limite do ressarcimento em caso de dano, perda
                ou furto.
              </FieldHelp>
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={estimatedValue}
              onChange={(e) => setEstimatedValue(e.target.value)}
              placeholder="1.500,00"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-text">Estado de conservação</span>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as InstrumentCondition)}
              className={inputClass}
            >
              {INSTRUMENT_CONDITION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Situação
              <FieldHelp label="Situação">
                &quot;Emprestado&quot; e &quot;Aguardando aceite&quot; vêm do empréstimo. Aqui você
                marca se ele está disponível, em manutenção ou baixado (perdido, vendido, sem
                conserto).
              </FieldHelp>
            </span>
            <select
              value={status}
              disabled={hasOpenLoan}
              onChange={(e) => setStatus(e.target.value as InstrumentStoredStatus)}
              className={`${inputClass} disabled:opacity-60`}
            >
              {INSTRUMENT_STORED_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-text">Observações</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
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
            {isSaving ? 'Salvando…' : 'Salvar'}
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
