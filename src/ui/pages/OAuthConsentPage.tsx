import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { describeMcpRedirectDestination, type McpAuthorizationRequest } from '@/application/mcp';
import { useMcpConnector } from '@/ui/app/AppServicesContext';
import { useAuth } from '@/ui/app/auth/AuthProvider';
import { useOrg } from '@/ui/app/OrgProvider';

/**
 * Consentimento OAuth do conector de IA (servidor OAuth do Supabase Auth).
 * A IA (Claude, ChatGPT...) manda o usuário para cá com ?authorization_id=...
 */
export function OAuthConsentPage() {
  const [searchParams] = useSearchParams();
  const authorizationId = searchParams.get('authorization_id') ?? '';
  const mcp = useMcpConnector();
  const { session } = useAuth();
  const { organizations, isPlatformAdmin } = useOrg();

  const [request, setRequest] = useState<Extract<McpAuthorizationRequest, { kind: 'consent' }> | null>(null);
  const [allowedOrgIds, setAllowedOrgIds] = useState<string[] | null>(null);
  const [orgsFailed, setOrgsFailed] = useState(false);
  const [checkingOrgs, setCheckingOrgs] = useState(false);
  const [adminOrgIds, setAdminOrgIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmedUnknown, setConfirmedUnknown] = useState(false);

  useEffect(() => {
    if (!authorizationId) {
      setError('Pedido de autorização inválido. Comece de novo pela sua IA.');
      return;
    }
    let cancelled = false;
    void (async () => {
      const [requestResult, orgsResult, adminResult] = await Promise.all([
        mcp.getAuthorizationRequest(authorizationId),
        mcp.listAllowedOrganizationIds(),
        mcp.listMyAdminOrganizationIds(),
      ]);
      if (cancelled) {
        return;
      }
      if (!requestResult.ok) {
        setError('Este pedido de autorização expirou ou não existe. Comece de novo pela sua IA.');
        return;
      }
      if (requestResult.value.kind === 'redirect') {
        window.location.assign(requestResult.value.redirectUrl);
        return;
      }
      setRequest(requestResult.value);
      setAllowedOrgIds(orgsResult.ok ? orgsResult.value : []);
      setOrgsFailed(!orgsResult.ok);
      setAdminOrgIds(adminResult.ok ? adminResult.value : []);
    })();
    return () => {
      cancelled = true;
    };
  }, [authorizationId, mcp]);

  const recheckOrganizations = useCallback(async () => {
    setCheckingOrgs(true);
    const result = await mcp.listAllowedOrganizationIds();
    setAllowedOrgIds(result.ok ? result.value : []);
    setOrgsFailed(!result.ok);
    setCheckingOrgs(false);
  }, [mcp]);

  const destination = useMemo(
    () => (request ? describeMcpRedirectDestination(request.redirectUri) : null),
    [request],
  );
  const needsConfirmation = destination?.kind === 'unknown';

  const allowedOrgs = useMemo(
    () => organizations.filter((org) => allowedOrgIds?.includes(org.id)),
    [organizations, allowedOrgIds],
  );
  const adminOrgs = useMemo(
    () => organizations.filter((org) => adminOrgIds.includes(org.id)),
    [organizations, adminOrgIds],
  );

  const blockedReason = orgsFailed
    ? 'Não foi possível verificar suas organizações.'
    : allowedOrgs.length === 0
      ? 'Nenhuma organização sua tem o conector ligado.'
      : needsConfirmation && !confirmedUnknown
        ? 'Confirme acima que foi você que iniciou esta conexão.'
        : null;

  async function decide(approve: boolean) {
    if (!request) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = approve
      ? await mcp.approveAuthorization(request.authorizationId)
      : await mcp.denyAuthorization(request.authorizationId);
    if (!result.ok) {
      setBusy(false);
      setError('Não foi possível concluir. Tente de novo.');
      return;
    }
    window.location.assign(result.value);
  }

  const email = session?.user.email ?? '';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-sm">
        {!request && !error && <p className="text-center text-sm text-muted">Carregando…</p>}

        {error && !request && (
          <div className="text-center">
            <h1 className="font-brand text-xl font-bold text-text">Conectar à sua IA</h1>
            <p className="mt-3 text-sm text-red-600">{error}</p>
          </div>
        )}

        {request && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3">
              {request.clientLogoUri ? (
                <img src={request.clientLogoUri} alt="" className="h-10 w-10 rounded-lg border border-border object-contain" />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-white">
                  {request.clientName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-brand text-lg font-bold text-text">
                  {request.clientName} quer acessar o Planner Musical
                </h1>
                {email && <p className="truncate text-xs text-muted">Em nome de {email}</p>}
              </div>
            </div>

            {destination?.kind === 'trusted' && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-600/30 bg-emerald-600/10 p-3 text-sm text-text">
                <span aria-hidden className="font-bold text-emerald-600">✓</span>
                <p>
                  Os dados irão para <strong>{destination.provider}</strong> ({destination.host}).
                </p>
              </div>
            )}

            {destination?.kind === 'local' && (
              <div className="rounded-lg border border-border bg-bg p-3 text-sm text-text">
                Os dados irão para um aplicativo instalado neste aparelho ({destination.label}).
              </div>
            )}

            {destination?.kind === 'unknown' && (
              <div className="flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-text">
                <p className="font-semibold">Aplicativo não reconhecido pelo Planner Musical</p>
                <p>
                  Os dados irão para <strong className="break-all">{destination.host}</strong>. O nome “
                  {request.clientName}” foi escolhido por quem cadastrou o aplicativo e pode não ser verdadeiro. Só
                  permita se foi você que iniciou esta conexão, nesse endereço.
                </p>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={confirmedUnknown}
                    onChange={(event) => setConfirmedUnknown(event.target.checked)}
                  />
                  <span>Fui eu que iniciei esta conexão e confio em {destination.host}.</span>
                </label>
              </div>
            )}

            <div className="rounded-lg border border-border bg-bg p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Poderá ler</p>
              <p className="mt-1 text-sm text-text">
                Repertório, agenda e programas, formações e naipes (nomes e partes dos músicos), presenças e
                ausências, e o acervo de instrumentos.
              </p>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Não poderá ver</p>
              <p className="mt-1 text-sm text-text">
                Contatos e datas de nascimento, dados de estudo dos alunos, arquivos de partitura e áudio. Também não
                poderá alterar nada.
              </p>
            </div>

            <div className="rounded-lg border border-border bg-bg p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Organizações</p>
              {allowedOrgs.length > 0 ? (
                <ul className="mt-1 list-disc pl-5 text-sm text-text">
                  {allowedOrgs.map((org) => (
                    <li key={org.id}>{org.name}</li>
                  ))}
                </ul>
              ) : orgsFailed ? (
                <p className="mt-1 text-sm text-text">Não foi possível verificar suas organizações agora.</p>
              ) : adminOrgs.length === 0 ? (
                <p className="mt-1 text-sm text-text">
                  O conector só pode ser usado por owners e administradores, e você não é owner nem administrador de
                  nenhuma organização.
                </p>
              ) : (
                <div className="mt-1 flex flex-col gap-2 text-sm text-text">
                  <p>Nenhuma organização sua tem o conector ligado ainda. Para ligar:</p>
                  <ol className="list-decimal pl-5">
                    <li>O conector precisa estar liberado para a organização pelo Planner Musical.</li>
                    <li>O owner liga em Configuração → Conectar à sua IA.</li>
                  </ol>
                  <ul className="flex flex-col gap-1">
                    {adminOrgs.map((org) => (
                      <li key={org.id}>
                        <a
                          href={`/${org.slug}/configuracao?aba=conectar-ia`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-primary underline"
                        >
                          Abrir Conectar à sua IA em {org.name}
                        </a>
                        {isPlatformAdmin && (
                          <>
                            {' · '}
                            <a
                              href={`/admin/organizacoes/${org.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-primary underline"
                            >
                              liberar (admin do sistema)
                            </a>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted">
                    Os links abrem em outra aba. Depois de ligar, volte aqui e clique em Verificar de novo.
                  </p>
                </div>
              )}
            </div>

            <p className="text-xs text-muted">
              Os dados consultados serão tratados por {request.clientName}, conforme os termos desse serviço. Você
              pode desconectar quando quiser em Configuração → Conectar à sua IA.
            </p>

            {error && <p className="text-sm text-red-600">{error}</p>}
            {!error && blockedReason && <p className="text-right text-sm text-muted">{blockedReason}</p>}

            <div className="flex flex-wrap justify-end gap-2">
              {(orgsFailed || allowedOrgs.length === 0) && (
                <button
                  type="button"
                  disabled={checkingOrgs}
                  onClick={() => void recheckOrganizations()}
                  className="rounded-lg border border-border bg-bg px-4 py-2 text-sm font-medium text-text hover:bg-surface disabled:opacity-50"
                >
                  {checkingOrgs ? 'Verificando…' : 'Verificar de novo'}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide(false)}
                className="rounded-lg border border-border bg-bg px-4 py-2 text-sm font-medium text-text hover:bg-surface disabled:opacity-50"
              >
                Recusar
              </button>
              <button
                type="button"
                disabled={busy || blockedReason !== null}
                onClick={() => void decide(true)}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'Aguarde…' : 'Permitir'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
