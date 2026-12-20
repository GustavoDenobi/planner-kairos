import { useCallback, useEffect, useState } from 'react';
import type { McpConnectedClient, McpOrgSettings, McpToolUsage } from '@/application/mcp';
import { useDevice, useMcpConnector } from '@/ui/app/AppServicesContext';
import { ConfirmModal } from '@kairos/ui/ConfirmModal';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { MarkdownContent } from '@kairos/ui/MarkdownContent';
import { Modal } from '@kairos/ui/Modal';
import { usePublicUrl } from '@/ui/utils/public-url';
import {
  MCP_CONTACT_URL,
  MCP_EXAMPLE_PROMPTS,
  MCP_NOTICE_MARKDOWN,
  MCP_TOOL_LABELS,
} from './mcp-connector-texts';
import { McpToolPermissionsSection } from './McpToolPermissionsSection';

type McpConnectorSectionProps = {
  organizationId: string;
  isOwner: boolean;
};

const cardClass = 'min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6';
const sectionLabelClass = 'text-xs font-semibold uppercase tracking-wide text-muted';
const primaryButtonClass =
  'rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50';
const secondaryButtonClass =
  'rounded-lg border border-border bg-bg px-3 py-2 text-sm font-medium text-text hover:bg-surface disabled:opacity-50';
const dangerButtonClass =
  'rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950 dark:text-red-300';

function formatDate(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  return new Date(iso).toLocaleDateString('pt-BR');
}

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return 'nunca';
  }
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function McpConnectorSection({ organizationId, isOwner }: McpConnectorSectionProps) {
  const mcp = useMcpConnector();
  const { isNative } = useDevice();
  const publicUrl = usePublicUrl();
  const serverUrl = publicUrl('/mcp');

  const [settings, setSettings] = useState<McpOrgSettings | null>(null);
  const [usage, setUsage] = useState<McpToolUsage[]>([]);
  const [clients, setClients] = useState<McpConnectedClient[]>([]);
  const [clientsError, setClientsError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  const [confirm, setConfirm] = useState<null | 'disable' | 'mine' | 'org' | { clientId: string; name: string }>(
    null,
  );

  const loadClients = useCallback(async () => {
    const result = await mcp.listConnectedClients();
    if (result.ok) {
      setClients(result.value);
      setClientsError(false);
    } else {
      setClientsError(true);
    }
  }, [mcp]);

  const load = useCallback(async () => {
    setIsLoading(true);
    const settingsResult = await mcp.getOrgSettings(organizationId);
    if (!settingsResult.ok) {
      setLoadError(true);
      setIsLoading(false);
      return;
    }
    setLoadError(false);
    setSettings(settingsResult.value);
    if (settingsResult.value.available) {
      const [usageResult] = await Promise.all([mcp.getOrgUsage(organizationId), loadClients()]);
      setUsage(usageResult.ok ? usageResult.value : []);
    }
    setIsLoading(false);
  }, [mcp, organizationId, loadClients]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<{ ok: boolean }>, failure: string) {
    setBusy(true);
    setActionError(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      setActionError(failure);
      return false;
    }
    await load();
    return true;
  }

  async function handleEnable() {
    const ok = await run(() => mcp.enableForOrg(organizationId), 'Não foi possível ligar o conector.');
    if (ok) {
      setNoticeOpen(false);
      setNoticeAccepted(false);
    }
  }

  async function handleConfirm() {
    if (!confirm) {
      return;
    }
    if (confirm === 'disable') {
      await run(() => mcp.disableForOrg(organizationId), 'Não foi possível desligar o conector.');
    } else if (confirm === 'mine') {
      await run(() => mcp.disconnectAllMyClients(), 'Não foi possível desconectar as suas IAs.');
    } else if (confirm === 'org') {
      await run(() => mcp.disconnectOrganization(organizationId), 'Não foi possível desconectar as IAs da organização.');
    } else {
      const clientId = confirm.clientId;
      await run(() => mcp.disconnectClient(clientId), 'Não foi possível desconectar esta IA.');
    }
    setConfirm(null);
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(serverUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (isLoading && !settings) {
    return (
      <article className={cardClass}>
        <p className="text-sm text-muted">Carregando…</p>
      </article>
    );
  }

  if (loadError || !settings) {
    return (
      <article className={cardClass}>
        <h2 className="text-sm font-semibold text-text">Conector de IA</h2>
        <p className="mt-2 text-sm text-red-600">Não foi possível carregar a configuração do conector.</p>
        <button type="button" onClick={() => void load()} className={`mt-3 ${secondaryButtonClass}`}>
          Tentar de novo
        </button>
      </article>
    );
  }

  const unavailableLabel = isNative ? 'Não disponível' : 'Não contratado';
  const statusLabel = !settings.available ? unavailableLabel : settings.enabled ? 'Ligado' : 'Desligado';
  const statusClass = !settings.available
    ? 'bg-bg text-muted'
    : settings.enabled
      ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <article className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
            Conector de IA
            <FieldHelp label="Conector de IA">
              Liga o Planner Musical ao Claude, ao ChatGPT ou a outra IA compatível com MCP. Os administradores
              consultam repertório, agenda, formações, frequência e instrumentos direto na conversa, para escrever
              releases, montar programas, planilhas e relatórios. Por padrão a IA só consulta; alterações dependem de
              permissão separada, logo abaixo.
            </FieldHelp>
          </h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClass}`}>{statusLabel}</span>
        </div>

        {/* No app da loja não há convite à compra; a contratação é feita pelo site. */}
        {!settings.available && isNative && (
          <p className="mt-3 text-sm text-text">O conector não está disponível para esta organização.</p>
        )}

        {!settings.available && !isNative && (
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-sm text-text">
              Use o Planner Musical dentro da sua IA favorita. O conector é contratado à parte.
            </p>
            <a href={MCP_CONTACT_URL} target="_blank" rel="noreferrer" className={`w-fit ${primaryButtonClass}`}>
              Quero usar
            </a>
          </div>
        )}

        {settings.available && !settings.enabled && (
          <div className="mt-3 flex flex-col gap-3">
            {isOwner ? (
              <>
                <p className="text-sm text-text">
                  O conector está liberado para esta organização. Ligue para que os administradores possam usar.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setNoticeOpen(true)}
                  className={`w-fit ${primaryButtonClass}`}
                >
                  Ligar conector
                </button>
              </>
            ) : (
              <p className="text-sm text-text">O conector está liberado, mas desligado. Só o owner da organização pode ligar.</p>
            )}
          </div>
        )}

        {settings.available && settings.enabled && (
          <div className="mt-3 flex flex-col gap-4">
            <p className="text-sm text-muted">
              Ligado por {settings.enabledByName ?? 'um owner'} em {formatDate(settings.enabledAt)}.
            </p>

            <div className="flex min-w-0 flex-col gap-2">
              <span className={`flex items-center gap-1.5 ${sectionLabelClass}`}>
                Endereço do conector
                <FieldHelp label="Endereço do conector">
                  No Claude: Configurações → Conectores → Adicionar conector personalizado, cole este endereço e entre
                  com a sua conta do Planner Musical. No ChatGPT: Configurações → Aplicativos e conectores → modo
                  desenvolvedor → Criar, com este endereço e autenticação OAuth. Os nomes dos menus podem mudar.
                </FieldHelp>
              </span>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  readOnly
                  value={serverUrl}
                  className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text"
                />
                <button type="button" onClick={() => void handleCopy()} className={secondaryButtonClass}>
                  {copied ? 'Copiado!' : 'Copiar endereço'}
                </button>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <span className={sectionLabelClass}>Exemplos de pedidos</span>
              <ul className="list-disc space-y-1 pl-5 text-sm text-text">
                {MCP_EXAMPLE_PROMPTS.map((prompt) => (
                  <li key={prompt}>{prompt}</li>
                ))}
              </ul>
            </div>

            {isOwner && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm('disable')}
                className={`w-fit ${secondaryButtonClass}`}
              >
                Desligar conector
              </button>
            )}
          </div>
        )}

        {actionError && <p className="mt-3 text-sm text-red-600">{actionError}</p>}
      </article>

      {settings.available && settings.enabled && (
        <McpToolPermissionsSection
          organizationId={organizationId}
          isOwner={isOwner}
          settings={settings}
          onChanged={load}
        />
      )}

      {settings.available && (
        <article className={cardClass}>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
            Suas IAs conectadas
            <FieldHelp label="Suas IAs conectadas">
              IAs que você autorizou a acessar o Planner Musical com a sua conta. Desconectar corta o acesso na hora;
              para usar de novo, conecte outra vez pela IA.
            </FieldHelp>
          </h2>

          {clientsError ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-sm text-red-600">Não foi possível carregar as IAs conectadas.</p>
              <button type="button" onClick={() => void loadClients()} className={`w-fit ${secondaryButtonClass}`}>
                Tentar de novo
              </button>
            </div>
          ) : clients.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nenhuma IA conectada.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-border rounded-lg border border-border bg-bg">
              {clients.map((client) => (
                <li key={client.clientId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">{client.clientName}</p>
                    <p className="text-xs text-muted">
                      Conectada em {formatDate(client.grantedAt)} · último uso: {formatDateTime(client.lastUsedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirm({ clientId: client.clientId, name: client.clientName })}
                    className={secondaryButtonClass}
                  >
                    Desconectar
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || clientsError || clients.length === 0}
              onClick={() => setConfirm('mine')}
              className={dangerButtonClass}
            >
              Desconectar todas as minhas IAs
            </button>
          </div>

          {isOwner && (
            <div className="mt-4 border-t border-border pt-4">
              <span className={`flex items-center gap-1.5 ${sectionLabelClass}`}>
                Toda a organização
                <FieldHelp label="Desconectar todas as IAs da organização">
                  Corta o acesso de todas as IAs conectadas por qualquer administrador desta organização. O conector
                  continua ligado: cada um precisa conectar de novo.
                </FieldHelp>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirm('org')}
                className={`mt-2 ${dangerButtonClass}`}
              >
                Desconectar todas as IAs da organização
              </button>
              {settings.disconnectedAt && (
                <p className="mt-2 text-xs text-muted">Última vez: {formatDateTime(settings.disconnectedAt)}.</p>
              )}
            </div>
          )}
        </article>
      )}

      {settings.available && (
        <article className={cardClass}>
          <h2 className="text-sm font-semibold text-text">Uso nos últimos 30 dias</h2>
          {usage.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nenhuma consulta ainda.</p>
          ) : (
            <table className="mt-3 w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted">
                  <th className="py-1 font-semibold">Consulta</th>
                  <th className="py-1 text-right font-semibold">Chamadas</th>
                  <th className="py-1 text-right font-semibold">Falhas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {usage.map((row) => (
                  <tr key={row.tool}>
                    <td className="py-1.5 text-text">{MCP_TOOL_LABELS[row.tool] ?? row.tool}</td>
                    <td className="py-1.5 text-right tabular-nums text-text">{row.calls}</td>
                    <td className="py-1.5 text-right tabular-nums text-muted">{row.failures}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      )}

      <Modal
        open={noticeOpen}
        onClose={() => {
          if (!busy) {
            setNoticeOpen(false);
            setNoticeAccepted(false);
          }
        }}
        title="Antes de ligar o conector de IA"
        size="lg"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-border bg-bg p-3 text-sm">
            <MarkdownContent markdown={MCP_NOTICE_MARKDOWN} />
          </div>
          <label className="flex items-start gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={noticeAccepted}
              disabled={busy}
              onChange={(event) => setNoticeAccepted(event.target.checked)}
              className="mt-0.5"
            />
            Li e concordo, em nome da organização.
          </label>
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setNoticeOpen(false);
                setNoticeAccepted(false);
              }}
              className={secondaryButtonClass}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy || !noticeAccepted}
              onClick={() => void handleEnable()}
              className={primaryButtonClass}
            >
              {busy ? 'Ligando…' : 'Ligar conector'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirm !== null}
        title={
          confirm === 'disable'
            ? 'Desligar o conector?'
            : confirm === 'mine'
              ? 'Desconectar todas as suas IAs?'
              : confirm === 'org'
                ? 'Desconectar todas as IAs da organização?'
                : 'Desconectar esta IA?'
        }
        message={
          confirm === 'disable'
            ? 'Nenhum administrador conseguirá usar o conector até ele ser ligado de novo. As conexões ficam guardadas.'
            : confirm === 'mine'
              ? 'Todas as IAs que você conectou perdem o acesso agora. Para usar de novo, conecte outra vez pela IA.'
              : confirm === 'org'
                ? 'Todas as IAs conectadas por administradores desta organização perdem o acesso agora. Cada um precisa conectar de novo.'
                : confirm
                  ? `${confirm.name} perde o acesso ao Planner Musical agora.`
                  : ''
        }
        confirmLabel={confirm === 'disable' ? 'Desligar' : 'Desconectar'}
        isConfirming={busy}
        onConfirm={() => void handleConfirm()}
        onClose={() => {
          if (!busy) {
            setConfirm(null);
          }
        }}
      />
    </div>
  );
}
