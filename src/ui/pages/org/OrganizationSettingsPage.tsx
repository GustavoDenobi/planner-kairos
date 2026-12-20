import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { OrganizationPlanOverview } from '@/domain/platform/plan';
import type { OrganizationBillingOverview } from '@/domain/platform/billing';
import { useDevice, useIdentity, useOffline } from '@/ui/app/AppServicesContext';
import { useOrg } from '@/ui/app/OrgProvider';
import { BackButton } from '@kairos/ui/BackButton';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import { OrgAvatar } from '@/ui/components/OrgAvatar';
import { Tabs } from '@kairos/ui/Tabs';
import { OrganizationBillingCard } from '@/ui/features/org/OrganizationBillingCard';
import { LoanTermsEditor } from '@/ui/features/instruments/LoanTermsEditor';
import { McpConnectorSection } from '@/ui/features/org/McpConnectorSection';
import { OrganizationPlanOverviewSection } from '@/ui/features/org/OrganizationPlanOverviewSection';
import { timeZoneOptions } from '@/ui/features/org/time-zone-options';
import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/domain/practice';
import { useIsOrgAdmin } from '@/ui/hooks/useIsOrgAdmin';
import { pageContentClass } from '@kairos/ui/ListPageLayout';
import { organizationImageErrorMessage } from '@/ui/utils/organizationImageValidation';

export function OrganizationSettingsPage() {
  const { orgSlug } = useParams();
  const identity = useIdentity();
  const offline = useOffline();
  const { organizations, refreshOrganizations } = useOrg();
  const organization = organizations.find((org) => org.slug === orgSlug);

  const [name, setName] = useState('');
  const [rulesTitle, setRulesTitle] = useState('Regulamento interno');
  const [rulesMarkdown, setRulesMarkdown] = useState('');
  const [requiresRulesAcceptance, setRequiresRulesAcceptance] = useState(false);
  const [showRulesPreview, setShowRulesPreview] = useState(false);
  const [planOverview, setPlanOverview] = useState<OrganizationPlanOverview | null>(null);
  const [isPlanLoading, setIsPlanLoading] = useState(true);
  const { isNative } = useDevice();
  const [billingOverview, setBillingOverview] = useState<OrganizationBillingOverview | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesSaved, setRulesSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = useIsOrgAdmin(organization);
  // Organizações em cache offline (de antes do fuso existir) podem vir sem ele.
  const currentTimeZone = organization?.timeZone ?? DEFAULT_ORGANIZATION_TIME_ZONE;
  const zoneOptions = useMemo(() => timeZoneOptions(currentTimeZone), [currentTimeZone]);

  useEffect(() => {
    if (!organization) {
      return;
    }

    setName(organization.name);
    setRulesTitle(organization.rules?.title ?? 'Regulamento interno');
    setRulesMarkdown(organization.rules?.markdown ?? '');
    setRequiresRulesAcceptance(organization.rules?.requiresAcceptance ?? false);
    setError(null);
    setRulesSaved(false);
    setShowRulesPreview(false);
  }, [organization]);

  useEffect(() => {
    if (!organization || !isAdmin) {
      return;
    }

    let cancelled = false;
    setIsPlanLoading(true);

    // A cobrança fica só no site: a loja não aceita outro meio de pagamento dentro do app.
    if (!isNative) {
      void identity.getOrganizationBillingOverview(organization.id).then((result) => {
        if (!cancelled) {
          setBillingOverview(result.ok ? result.value : null);
        }
      });
    }

    void identity.getOrganizationPlanOverview(organization.id).then((result) => {
      if (cancelled) {
        return;
      }

      setIsPlanLoading(false);
      if (result.ok) {
        setPlanOverview(result.value);
      } else {
        setPlanOverview(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [organization?.id, isAdmin, identity, isNative]);

  if (!organization) {
    return (
      <div className="flex min-h-[12rem] items-center justify-center text-muted">
        Carregando…
      </div>
    );
  }

  if (!isAdmin) {
    return <Navigate to={`/${orgSlug}/agenda`} replace />;
  }

  async function handleSaveName() {
    if (name.trim() === organization!.name) {
      return;
    }

    setIsBusy(true);
    setError(null);
    const result = await identity.setOrganizationName(organization!.id, name);
    setIsBusy(false);

    if (!result.ok) {
      setError('Informe um nome válido com pelo menos 2 caracteres.');
      return;
    }

    await refreshOrganizations();
  }

  async function handleSaveTimeZone(timeZone: string) {
    if (timeZone === currentTimeZone) {
      return;
    }

    setIsBusy(true);
    setError(null);
    const result = await identity.setOrganizationTimeZone(organization!.id, timeZone);
    setIsBusy(false);

    if (!result.ok) {
      setError('Não foi possível salvar o fuso horário. Tente de novo.');
      return;
    }

    await refreshOrganizations();
  }

  async function handleSaveRules() {
    setIsBusy(true);
    setError(null);
    setRulesSaved(false);

    const result = await identity.setOrganizationRules({
      organizationId: organization!.id,
      title: rulesTitle,
      markdown: rulesMarkdown,
      requiresAcceptance: requiresRulesAcceptance,
    });

    setIsBusy(false);

    if (!result.ok) {
      setError('Informe um título e o texto do regulamento.');
      return;
    }

    setRulesSaved(true);
    await refreshOrganizations();
  }

  async function handleUpload(file: File) {
    setIsBusy(true);
    setError(null);

    const result = await identity.setOrganizationImage(
      organization!.id,
      file,
      organization!.imageStorageKey,
    );

    setIsBusy(false);

    if (!result.ok) {
      setError(organizationImageErrorMessage(result.error));
      return;
    }

    if (organization!.imageStorageKey) {
      await offline.removeOrgImageFromCache(organization!.imageStorageKey);
    }
    if (result.value.imageStorageKey) {
      offline.prefetchOrgImages([result.value.imageStorageKey]);
    }

    await refreshOrganizations();
  }

  async function handleRemove() {
    setIsBusy(true);
    setError(null);
    try {
      if (organization!.imageStorageKey) {
        await offline.removeOrgImageFromCache(organization!.imageStorageKey);
      }
      await identity.removeOrganizationImage(
        organization!.id,
        organization!.imageStorageKey,
      );
      await refreshOrganizations();
    } catch {
      setError('Não foi possível remover a imagem. Tente novamente em instantes.');
    }
    setIsBusy(false);
  }

  return (
    <div className={pageContentClass}>
      <div className="flex items-center gap-2">
        <BackButton fallbackTo={`/${orgSlug}/agenda`} />
        <h1 className="text-2xl font-semibold text-text">Editar organização</h1>
      </div>

      <div className="mt-6 min-w-0">
        <Tabs
          defaultTab="visao-geral"
          tabs={[
            {
              id: 'visao-geral',
              label: 'Visão Geral',
              content: (
                <article className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6">
                  <div className="flex min-w-0 flex-col gap-6">
                    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
                      <OrgAvatar organization={organization} size="lg" variant="square" />
                      <div className="min-w-0 flex-1">
                        <label className="flex min-w-0 flex-col gap-1 text-sm">
                          <span className="font-medium text-text">Nome</span>
                          <input
                            type="text"
                            value={name}
                            disabled={isBusy}
                            onChange={(e) => setName(e.target.value)}
                            onBlur={handleSaveName}
                            className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="min-w-0 flex flex-col gap-2">
                      <label className="text-sm font-medium text-text">Imagem da organização</label>
                      <p className="text-xs text-muted">PNG, JPEG ou WebP, mínimo 200×200 px.</p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={isBusy}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) {
                            handleUpload(file);
                          }
                        }}
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-fit rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Escolher imagem
                      </button>
                      {organization.imageStorageKey && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={handleRemove}
                          className="w-fit text-sm text-red-600 hover:underline disabled:opacity-50"
                        >
                          Remover imagem
                        </button>
                      )}
                    </div>

                    <label className="flex min-w-0 flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Fuso horário</span>
                      <span className="text-xs text-muted">
                        Define o que é &quot;hoje&quot; nas tarefas diárias.
                      </span>
                      <select
                        value={currentTimeZone}
                        disabled={isBusy}
                        onChange={(e) => void handleSaveTimeZone(e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary sm:max-w-md"
                      >
                        {zoneOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {billingOverview && (
                      <div className="min-w-0 border-t border-border pt-6">
                        <OrganizationBillingCard overview={billingOverview} />
                      </div>
                    )}

                    <div className="min-w-0 border-t border-border pt-6">
                      <OrganizationPlanOverviewSection
                        overview={planOverview}
                        isLoading={isPlanLoading}
                      />
                    </div>

                    {error && <p className="text-sm text-red-600">{error}</p>}
                    {isBusy && <p className="text-sm text-muted">Processando…</p>}
                  </div>
                </article>
              ),
            },
            {
              id: 'regulamento',
              label: 'Regulamento',
              content: (
                <article className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-text">Regulamento da organização</h2>
                    <p className="mt-1 text-xs text-muted">
                      Texto exibido no convite e no vínculo de músicos. Texto formatado em Markdown.
                    </p>

                    <label className="mt-3 flex min-w-0 flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Título</span>
                      <input
                        type="text"
                        value={rulesTitle}
                        disabled={isBusy}
                        onChange={(e) => setRulesTitle(e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
                      />
                    </label>

                    <label className="mt-3 flex min-w-0 flex-col gap-1 text-sm">
                      <span className="font-medium text-text">Conteúdo (Markdown)</span>
                      <textarea
                        value={rulesMarkdown}
                        disabled={isBusy}
                        rows={12}
                        onChange={(e) => setRulesMarkdown(e.target.value)}
                        className="w-full min-w-0 rounded-lg border border-border bg-bg px-3 py-2 text-text outline-none focus:border-primary"
                      />
                    </label>

                    <label className="mt-3 flex items-center gap-2 text-sm text-text">
                      <input
                        type="checkbox"
                        checked={requiresRulesAcceptance}
                        disabled={isBusy}
                        onChange={(e) => setRequiresRulesAcceptance(e.target.checked)}
                      />
                      Exigir aceite no cadastro de músicos
                    </label>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setShowRulesPreview((current) => !current)}
                        className="rounded-lg border border-border px-3 py-2 text-sm text-text hover:bg-bg disabled:opacity-50"
                      >
                        {showRulesPreview ? 'Ocultar prévia' : 'Pré-visualizar'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleSaveRules}
                        className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Salvar regulamento
                      </button>
                    </div>

                    {organization.rules && (
                      <p className="mt-2 text-xs text-muted">
                        Versão atual: v{organization.rules.version}
                      </p>
                    )}

                    {rulesSaved && (
                      <p className="mt-2 text-sm text-green-700">Regulamento salvo com sucesso.</p>
                    )}

                    {showRulesPreview && rulesMarkdown.trim() && (
                      <div className="mt-3 rounded-lg border border-border bg-bg p-3">
                        <MarkdownContent markdown={rulesMarkdown} />
                      </div>
                    )}

                    {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
                    {isBusy && <p className="mt-3 text-sm text-muted">Processando…</p>}
                  </div>
                </article>
              ),
            },
            {
              id: 'termo-emprestimo',
              label: 'Termo de empréstimo',
              content: <LoanTermsEditor organizationId={organization.id} />,
            },
            {
              id: 'conectar-ia',
              label: 'Conectar à sua IA',
              content: (
                <McpConnectorSection
                  organizationId={organization.id}
                  isOwner={organization.accessRole === 'owner'}
                />
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
