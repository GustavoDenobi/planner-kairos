import { useState } from 'react';
import type { McpOrgSettings } from '@/application/mcp';
import { MCP_TOOL_CATALOG, isMcpToolSwitchedOn, type McpToolInfo } from '@/domain/mcp/tool-catalog';
import { useMcpConnector } from '@/ui/app/AppServicesContext';
import { ConfirmModal } from '@/ui/components/ConfirmModal';
import { FieldHelp } from '@/ui/components/FieldHelp';

type McpToolPermissionsSectionProps = {
  organizationId: string;
  isOwner: boolean;
  settings: McpOrgSettings;
  onChanged: () => Promise<void>;
};

const cardClass = 'min-w-0 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-6';
const sectionLabelClass = 'text-xs font-semibold uppercase tracking-wide text-muted';

const READ_TOOLS = MCP_TOOL_CATALOG.filter((tool) => tool.access === 'read');
const WRITE_TOOLS = MCP_TOOL_CATALOG.filter((tool) => tool.access === 'write');

export function McpToolPermissionsSection({ organizationId, isOwner, settings, onChanged }: McpToolPermissionsSectionProps) {
  const mcp = useMcpConnector();
  const [pendingTool, setPendingTool] = useState<string | null>(null);
  const [confirmTool, setConfirmTool] = useState<McpToolInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  function isEffectivelyOn(tool: McpToolInfo) {
    const switchedOn = isMcpToolSwitchedOn(tool.name, settings.toolSettings);
    return tool.access === 'write' ? switchedOn && settings.writeEnabled : switchedOn;
  }

  async function applyToggle(tool: McpToolInfo, enabled: boolean): Promise<boolean> {
    if (tool.access === 'read') {
      return (await mcp.setToolEnabled(organizationId, tool.name, enabled)).ok;
    }

    if (enabled) {
      if (!settings.writeEnabled) {
        // Escrita estava bloqueada: só esta ferramenta deve passar a valer.
        for (const other of WRITE_TOOLS) {
          if (other.name !== tool.name && isMcpToolSwitchedOn(other.name, settings.toolSettings)) {
            if (!(await mcp.setToolEnabled(organizationId, other.name, false)).ok) return false;
          }
        }
      }
      if (!(await mcp.setToolEnabled(organizationId, tool.name, true)).ok) return false;
      if (!settings.writeEnabled && !(await mcp.setWriteEnabled(organizationId, true)).ok) return false;
      return true;
    }

    if (!(await mcp.setToolEnabled(organizationId, tool.name, false)).ok) return false;
    const anyOtherOn = WRITE_TOOLS.some((other) => other.name !== tool.name && isEffectivelyOn(other));
    if (!anyOtherOn && !(await mcp.setWriteEnabled(organizationId, false)).ok) return false;
    return true;
  }

  async function toggleTool(tool: McpToolInfo, enabled: boolean) {
    setPendingTool(tool.name);
    setError(null);
    const ok = await applyToggle(tool, enabled);
    if (!ok) {
      setError(`Não foi possível ${enabled ? 'ligar' : 'desligar'} "${tool.label}".`);
    }
    await onChanged();
    setPendingTool(null);
    setConfirmTool(null);
  }

  function requestToggle(tool: McpToolInfo) {
    const on = isEffectivelyOn(tool);
    if (!on && tool.access === 'write' && !settings.writeEnabled) {
      setConfirmTool(tool);
      return;
    }
    void toggleTool(tool, !on);
  }

  function renderTool(tool: McpToolInfo) {
    const on = isEffectivelyOn(tool);
    const disabled = !isOwner || pendingTool !== null;
    return (
      <li key={tool.name} className="flex items-center justify-between gap-3 px-3 py-2">
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-text">
          <span id={`mcp-tool-${tool.name}`} className="truncate">
            {tool.label}
          </span>
          <FieldHelp label={tool.label}>{tool.description}</FieldHelp>
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-muted">
            {pendingTool === tool.name ? 'Salvando…' : on ? 'Ligada' : 'Desligada'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby={`mcp-tool-${tool.name}`}
            disabled={disabled}
            onClick={() => requestToggle(tool)}
            className="disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span
              aria-hidden
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                on ? 'bg-primary' : 'bg-border'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  on ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      </li>
    );
  }

  return (
    <article className={cardClass}>
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-text">
        O que a IA pode fazer
        <FieldHelp label="O que a IA pode fazer">
          Ligue ou desligue cada ferramenta do conector para esta organização. Vale para todas as IAs conectadas por
          qualquer administrador. Só o owner pode mudar.
        </FieldHelp>
      </h2>

      <div className="mt-4 flex min-w-0 flex-col gap-2">
        <span className={sectionLabelClass}>Consultas</span>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-bg">
          {READ_TOOLS.map(renderTool)}
        </ul>
      </div>

      <div className="mt-5 flex min-w-0 flex-col gap-2">
        <span className={`flex items-center gap-1.5 ${sectionLabelClass}`}>
          Alterações
          <FieldHelp label="Alterações">
            Ferramentas que criam e alteram dados no Planner Musical. A IA nunca apaga nada, e cada alteração fica
            registrada no uso do conector. Antes de alterar, a sua IA deve pedir a sua confirmação.
          </FieldHelp>
        </span>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-bg">
          {WRITE_TOOLS.map(renderTool)}
        </ul>
        {!isOwner && <p className="text-xs text-muted">Só o owner pode mudar estas opções.</p>}
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <ConfirmModal
        open={confirmTool !== null}
        title={`Permitir que a IA use "${confirmTool?.label ?? ''}"?`}
        message="Os administradores poderão pedir à IA para alterar dados com esta ferramenta. A IA não apaga nada. As alterações ficam em nome de quem conectou a IA."
        confirmLabel="Permitir"
        isConfirming={pendingTool !== null}
        onConfirm={() => confirmTool && void toggleTool(confirmTool, true)}
        onClose={() => {
          if (pendingTool === null) {
            setConfirmTool(null);
          }
        }}
      />
    </article>
  );
}
