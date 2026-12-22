import { useMemo } from 'react';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { PartSelect } from '@kairos/ui/PartSelect';
import {
  clampPartTransposeSemitones,
  describeTransposition,
  formatSemitones,
  MAX_PART_TRANSPOSE_SEMITONES,
  MIN_PART_TRANSPOSE_SEMITONES,
} from './transpose-semitones';
import { TUNER_REFERENCE_A4_OPTIONS, type TunerReferenceA4Hz } from './tuner-reference-a4';

export type TransposePartOption = {
  id: string;
  name: string;
  defaultTransposeSemitones: number;
};

/** O que o afinador guarda e como mudar; cada app traz de onde salva. */
export type TunerSettingsValue = {
  referenceA4Hz: TunerReferenceA4Hz;
  semitones: number;
  /** Instrumento de onde veio a transposição. */
  partId: string | null;
  partOptions: TransposePartOption[];
  changeReferenceA4: (next: TunerReferenceA4Hz) => void;
  changeSemitones: (semitones: number) => void;
  changePart: (partId: string | null) => void;
};

const STEP_BUTTON =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-border/60 text-xl text-text hover:bg-border disabled:opacity-40';

/** Referência e transposição, com nome em cada campo. Na janela da barra e no cartão de Ferramentas. */
export function TunerSettings({ settings }: { settings: TunerSettingsValue }) {
  const { referenceA4Hz, partId, partOptions } = settings;
  const semitones = clampPartTransposeSemitones(settings.semitones);
  const instruments = useMemo(
    () =>
      partOptions.map((part) => ({
        id: part.id,
        name: `${part.name} (${formatSemitones(part.defaultTransposeSemitones)})`,
      })),
    [partOptions],
  );

  return (
    // As setas aqui mexem nos campos, não viram a página da partitura.
    <div className="space-y-5" onKeyDown={(event) => event.stopPropagation()}>
      <section>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-text">
          Referência do Lá
          <FieldHelp label="Referência do Lá">
            A frequência do Lá que serve de base para as outras notas. Use a mesma do seu grupo; as
            mais comuns são 440 e 442 Hz.
          </FieldHelp>
        </h3>
        <div
          className="grid grid-cols-3 rounded-lg bg-border/60 p-0.5"
          role="radiogroup"
          aria-label="Referência do Lá"
        >
          {TUNER_REFERENCE_A4_OPTIONS.map((hz) => (
            <button
              key={hz}
              type="button"
              role="radio"
              aria-checked={referenceA4Hz === hz}
              onClick={() => settings.changeReferenceA4(hz)}
              className={`h-9 rounded-md text-sm tabular-nums ${
                referenceA4Hz === hz ? 'bg-primary text-white shadow-sm' : 'text-text hover:bg-border'
              }`}
            >
              {hz} Hz
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-text">
          Transposição
          <FieldHelp label="Transposição">
            Para instrumentos transpositores, como clarinete e trompete: o afinador mostra a nota que
            está escrita na sua partitura, e não a que soa.
          </FieldHelp>
        </h3>
        {instruments.length > 0 ? (
          <PartSelect
            panel="inline"
            value={partId ?? ''}
            onChange={(value) => settings.changePart(value === '' ? null : value)}
            options={instruments}
            emptyLabel="Escolher pelo instrumento"
            className="mb-3 rounded-lg border border-border bg-bg px-3 py-2 text-text"
          />
        ) : null}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => settings.changeSemitones(semitones - 1)}
            disabled={semitones <= MIN_PART_TRANSPOSE_SEMITONES}
            aria-label="Diminuir transposição em um semitom"
            className={STEP_BUTTON}
          >
            −
          </button>
          <div className="w-44 text-center" aria-live="polite">
            <p className="text-base font-semibold tabular-nums text-text">
              {semitones === 0 ? 'Sem transposição' : formatSemitones(semitones)}
            </p>
            <p className="text-xs text-muted">{describeTransposition(semitones)}</p>
          </div>
          <button
            type="button"
            onClick={() => settings.changeSemitones(semitones + 1)}
            disabled={semitones >= MAX_PART_TRANSPOSE_SEMITONES}
            aria-label="Aumentar transposição em um semitom"
            className={STEP_BUTTON}
          >
            +
          </button>
        </div>
      </section>
    </div>
  );
}
