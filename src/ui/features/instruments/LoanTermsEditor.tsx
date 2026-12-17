import { useEffect, useState } from 'react';
import { INSTRUMENT_LOAN_TERM_VARIABLES, type InstrumentLoanTerms } from '@/domain/instruments';
import { useInstruments } from '@/ui/app/AppServicesContext';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { MarkdownContent } from '@/ui/components/MarkdownContent';
import { instrumentErrorMessage } from './instrument-labels';

const inputClass =
  'w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary';

/** Aba "Termo de empréstimo" da configuração da organização. */
export function LoanTermsEditor({ organizationId }: { organizationId: string }) {
  const instruments = useInstruments();
  const [terms, setTerms] = useState<InstrumentLoanTerms | null>(null);
  const [title, setTitle] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void instruments.getLoanTerms(organizationId).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.ok) {
        setTerms(result.value);
        setTitle(result.value.title);
        setMarkdown(result.value.markdown);
      } else {
        setError(instrumentErrorMessage(result.error));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [instruments, organizationId]);

  async function handleSave() {
    setIsSaving(true);
    setError(null);
    setSaved(false);
    const result = await instruments.saveLoanTerms(organizationId, title, markdown);
    setIsSaving(false);
    if (!result.ok) {
      setError(instrumentErrorMessage(result.error));
      return;
    }
    setTerms({ title, markdown, version: result.value, isDefault: false });
    setSaved(true);
  }

  return (
    <article className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-sm font-semibold text-text">Termo de empréstimo de instrumentos</h2>
        <FieldHelp label="Termo de empréstimo">
          Texto que o músico aceita ao receber um instrumento da organização. Cada empréstimo guarda
          uma cópia do texto do dia em que foi criado: mudar o termo aqui não altera empréstimos
          já criados.
        </FieldHelp>
      </div>

      {terms === null && !error ? (
        <p className="mt-3 text-sm text-muted">Carregando…</p>
      ) : (
        <>
          {terms?.isDefault && (
            <p className="mt-3 rounded-lg bg-bg px-3 py-2 text-sm text-text">
              Este é o termo padrão do sistema. Revise com a coordenação (de preferência com apoio
              jurídico) e salve para usar a versão da sua organização.
            </p>
          )}

          <label className="mt-3 flex min-w-0 flex-col gap-1 text-sm">
            <span className="font-medium text-text">Título</span>
            <input
              type="text"
              value={title}
              disabled={isSaving}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </label>

          <label className="mt-3 flex min-w-0 flex-col gap-1 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-text">
              Texto (Markdown)
              <FieldHelp label="Variáveis do termo">
                <span className="block">Estas marcações são trocadas pelos dados do empréstimo:</span>
                {INSTRUMENT_LOAN_TERM_VARIABLES.map((variable) => (
                  <span key={variable.token} className="block">
                    <code>{variable.token}</code> — {variable.label}
                  </span>
                ))}
              </FieldHelp>
            </span>
            <textarea
              value={markdown}
              disabled={isSaving}
              rows={16}
              onChange={(e) => setMarkdown(e.target.value)}
              className={`${inputClass} font-mono text-xs`}
            />
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setShowPreview((current) => !current)}
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text hover:bg-bg disabled:opacity-50"
            >
              {showPreview ? 'Ocultar prévia' : 'Pré-visualizar'}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isSaving ? 'Salvando…' : 'Salvar termo'}
            </button>
          </div>

          {terms && !terms.isDefault && (
            <p className="mt-2 text-xs text-muted">Versão atual: v{terms.version}</p>
          )}
          {saved && <p className="mt-2 text-sm text-green-700">Termo salvo.</p>}

          {showPreview && markdown.trim() && (
            <div className="mt-3 rounded-lg border border-border bg-bg p-3">
              <p className="mb-2 font-semibold text-text">{title}</p>
              <MarkdownContent markdown={markdown} />
            </div>
          )}
        </>
      )}

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </article>
  );
}
