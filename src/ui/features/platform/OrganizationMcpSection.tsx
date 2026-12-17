import { useCallback, useEffect, useState } from 'react';
import type { PlatformOrgMcpSettings } from '@/application/mcp';
import { useMcpConnector } from '@/ui/app/AppServicesContext';
import { ConfirmModal } from '@/ui/components/ConfirmModal';
import { FieldHelp } from '@/ui/components/FieldHelp';
import { adminPrimaryButtonClass, adminSectionClass } from '@/ui/features/platform/admin-page-shell';

function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

/** Liberação do conector de IA (MCP) para a organização. Feature à parte, fora dos planos. */
export function OrganizationMcpSection({ organizationId }: { organizationId: string }) {
  const mcp = useMcpConnector();
  const [settings, setSettings] = useState<PlatformOrgMcpSettings | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    const result = await mcp.platformGetOrgSettings(organizationId);
    if (result.ok) {
      setSettings(result.value);
      setLoadError(false);
    } else {
      setLoadError(true);
    }
  }, [mcp, organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function setAvailable(available: boolean) {
    setBusy(true);
    setActionError(null);
    const result = await mcp.platformSetOrgAvailable(organizationId, available);
    setBusy(false);
    setConfirmOpen(false);
    if (!result.ok) {
      setActionError('Não foi possível salvar.');
      return;
    }
    await load();
  }

  return (
    <section className={`mt-8 ${adminSectionClass}`}>
      <h2 className="flex items-center gap-1.5 font-semibold text-text">
        Conector de IA (MCP)
        <FieldHelp label="Conector de IA">
          Liberado aqui, o owner da organização pode ligar o conector em Configuração → Conectar à sua IA. Bloquear
          corta o uso na hora; liberar de novo volta como estava, sem reconectar.
        </FieldHelp>
      </h2>

      {loadError && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-red-600">Não foi possível carregar o conector.</p>
          <button type="button" onClick={() => void load()} className={`w-fit ${adminPrimaryButtonClass}`}>
            Tentar de novo
          </button>
        </div>
      )}

      {!loadError && !settings && <p className="mt-3 text-sm text-muted">Carregando…</p>}

      {settings && (
        <div className="mt-3 flex flex-col gap-3">
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted">Liberado</dt>
            <dd className="text-text">
              {settings.available ? 'Sim' : 'Não'}
              {settings.availableAt &&
                ` · ${settings.available ? 'liberado' : 'bloqueado'} por ${settings.availableByName ?? '—'} em ${formatDate(settings.availableAt)}`}
            </dd>
            <dt className="text-muted">Chave do owner</dt>
            <dd className="text-text">
              {settings.enabled ? 'Ligado' : 'Desligado'}
              {settings.enabledAt && ` · ligado por ${settings.enabledByName ?? '—'} em ${formatDate(settings.enabledAt)}`}
            </dd>
            <dt className="text-muted">Aviso aceito</dt>
            <dd className="text-text">{settings.noticeVersion ?? '—'}</dd>
            <dt className="text-muted">Consultas (30 dias)</dt>
            <dd className="text-text tabular-nums">{settings.requestsLast30Days}</dd>
          </dl>

          <button
            type="button"
            disabled={busy}
            onClick={() => (settings.available ? setConfirmOpen(true) : void setAvailable(true))}
            className={`w-fit ${adminPrimaryButtonClass}`}
          >
            {settings.available ? 'Bloquear conector' : 'Liberar conector'}
          </button>
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Bloquear o conector de IA?"
        message="Os administradores desta organização deixam de conseguir usar o conector na próxima consulta. A chave do owner e as conexões ficam guardadas."
        confirmLabel="Bloquear"
        isConfirming={busy}
        onConfirm={() => void setAvailable(false)}
        onClose={() => {
          if (!busy) {
            setConfirmOpen(false);
          }
        }}
      />
    </section>
  );
}
