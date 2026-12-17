import { useState } from 'react';
import type { AiSuggestionError } from '@/application/ports';
import { buildPieceDetailsChanges } from '@/domain/repertoire';
import type {
  PieceCategory,
  PieceDetailsChange,
  PieceDetailsValues,
  PieceFileWithLinks,
  PieceTheme,
  SuggestedPieceDetails,
} from '@/domain/repertoire';
import type { Result } from '@/domain/shared';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { IconSparkles } from '@/ui/components/icons';
import {
  AI_ANALYSIS_COST_NOTE,
  aiSuggestionErrorMessage,
} from '@/ui/features/repertoire/ai-suggestion-labels';

type PieceDetailsSuggestionPanelProps = {
  /** PDFs de partitura da obra (a IA lê as primeiras páginas do escolhido). */
  scoreFiles: PieceFileWithLinks[];
  current: PieceDetailsValues;
  categories: PieceCategory[];
  themes: PieceTheme[];
  disabled?: boolean;
  onSuggest: (fileId: string) => Promise<Result<SuggestedPieceDetails, AiSuggestionError>>;
  /** Recebe só as mudanças marcadas, para aplicar ao formulário (ainda sem salvar). */
  onApply: (changes: PieceDetailsChange[]) => void;
};

const FIELD_LABELS: Record<PieceDetailsChange['field'], string> = {
  title: 'Título',
  composer: 'Compositor',
  aliases: 'Outros títulos',
  categoryId: 'Categoria',
  description: 'Descrição',
  themeIds: 'Temas',
};

export function PieceDetailsSuggestionPanel({
  scoreFiles,
  current,
  categories,
  themes,
  disabled = false,
  onSuggest,
  onApply,
}: PieceDetailsSuggestionPanelProps) {
  const [fileId, setFileId] = useState(scoreFiles[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const [changes, setChanges] = useState<PieceDetailsChange[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (scoreFiles.length === 0) {
    return null;
  }

  function display(change: PieceDetailsChange, value: string | string[]): string {
    if (change.field === 'categoryId') {
      return categories.find((category) => category.id === value)?.name ?? '—';
    }
    if (change.field === 'themeIds') {
      const names = (value as string[]).map((id) => themes.find((theme) => theme.id === id)?.name ?? '');
      return names.filter(Boolean).join(', ') || '—';
    }
    if (Array.isArray(value)) {
      return value.join(', ') || '—';
    }
    return value.trim() || '—';
  }

  async function suggest() {
    if (!fileId) {
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    setChanges(null);
    const result = await onSuggest(fileId);
    setLoading(false);
    if (!result.ok) {
      setError(
        aiSuggestionErrorMessage(result.error, {
          forbidden: 'Só administradores podem alterar a ficha da obra.',
        }),
      );
      return;
    }
    const next = buildPieceDetailsChanges(current, result.value);
    if (next.length === 0) {
      setMessage('A IA não encontrou nada diferente do que já está na ficha.');
      return;
    }
    setChanges(next);
  }

  function toggle(index: number) {
    setChanges(
      (list) =>
        list?.map((change, position) =>
          position === index ? ({ ...change, selected: !change.selected } as PieceDetailsChange) : change,
        ) ?? null,
    );
  }

  function apply() {
    if (!changes) {
      return;
    }
    onApply(changes.filter((change) => change.selected));
    setChanges(null);
    setMessage('Sugestões aplicadas ao formulário. Revise e salve para gravar.');
  }

  const selectedCount = changes?.filter((change) => change.selected).length ?? 0;

  return (
    <div className="space-y-3 rounded-lg bg-primary/10 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {scoreFiles.length > 1 && (
          <select
            value={fileId}
            onChange={(event) => setFileId(event.target.value)}
            disabled={disabled || loading}
            aria-label="Partitura a ser lida"
            className="min-w-0 max-w-full flex-1 rounded-lg border border-border bg-bg px-2 py-2 text-sm"
          >
            {scoreFiles.map((file) => (
              <option key={file.id} value={file.id}>
                {file.title}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => void suggest()}
          disabled={disabled || loading || !fileId}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          <IconSparkles className="h-4 w-4" />
          {loading ? 'Lendo a partitura…' : 'Preencher pela partitura'}
        </button>
        <FieldHelp label="Preencher pela partitura">
          <p>
            A IA lê as primeiras páginas da partitura e sugere título, compositor, arranjo, formação,
            categoria e temas. Você escolhe o que aplicar; nada é salvo antes de clicar em Salvar.
          </p>
          <p className="mt-1">{AI_ANALYSIS_COST_NOTE}</p>
        </FieldHelp>
      </div>

      {changes && (
        <div className="space-y-2">
          <ul className="space-y-2">
            {changes.map((change, index) => (
              <li key={change.field}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={change.selected}
                    onChange={() => toggle(index)}
                    disabled={disabled}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-text">{FIELD_LABELS[change.field]}</span>
                    <span className="block whitespace-pre-line text-text">
                      {display(change, change.suggested)}
                    </span>
                    <span className="block text-xs text-muted">
                      Hoje: {display(change, change.current)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setChanges(null)}
              disabled={disabled}
              className="rounded-lg bg-surface px-3 py-2 text-sm text-text"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={apply}
              disabled={disabled || selectedCount === 0}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              Aplicar {selectedCount} {selectedCount === 1 ? 'campo' : 'campos'}
            </button>
          </div>
        </div>
      )}
      {message && <p className="text-sm text-text">{message}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
