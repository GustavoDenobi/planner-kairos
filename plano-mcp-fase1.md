# Plano técnico: Conector MCP, Fase 1

O conector MCP permite que a organização ligue o Kairós à IA que já usa (Claude, ChatGPT e outros clientes MCP) e faça ali o que é particular dela: release de concerto, roteiro de apresentação, planilha de cachê, carta para patrocinador, programa de Natal montado a partir do histórico. Isso não cabe na IA do app, que continua cuidando do que lê o PDF e grava dados estruturados (`suggest-toc`, `suggest-part-split`, `suggest-file-part`, `suggest-piece-details`).

Decisões já tomadas (dezembro de 2026):

- **Só administradores.** Na Fase 1 só `owner` e `admin` da organização (`memberships.access_role`) usam o conector. Membros, professores e regentes que não são admin ficam de fora, mesmo que o RLS deixasse ler alguma coisa.
- **Só leitura.** Nenhuma ferramenta escreve no banco.
- **A IA do app não muda.** Tudo o que trabalha sobre o arquivo da partitura continua nas edge functions atuais.
- **Feature à parte, fora dos planos.** O admin do sistema (plataforma) libera e bloqueia o conector por organização. Depois de liberado, o owner liga e desliga na própria organização; qualquer admin usa.
- **Relatório para editais fica para depois** (seção 9).

---

## 0. Escopo da Fase 1

| Entra | Fica para depois |
|---|---|
| Servidor MCP remoto (Streamable HTTP) em `api/mcp` na Vercel | Ferramentas de escrita, em rascunho (Fase 2) |
| OAuth 2.1 pelo servidor OAuth do Supabase Auth + tela de consentimento | Acesso para regentes e professores não admin (Fase 3) |
| Acesso restrito a `owner`/`admin`, checado em toda chamada | Dados de prática e envios de alunos |
| Liberação pelo admin do sistema + chave do owner na organização | Links para baixar partituras |
| 10 ferramentas de leitura (seção 4) | Resources e prompts MCP |
| | Relatório para editais e patrocinadores (seção 9) |
| Registro de uso (`mcp_requests`) e limite por minuto | Painel de uso do MCP para o admin da plataforma |
| Lista de IAs conectadas e botões para desconectar (seção 2.4) | |
| Seção "Conectar à sua IA" em Configuração | Ajustes específicos do ChatGPT (Apps SDK, widgets) |

---

## 1. Arquitetura

```
Claude / ChatGPT ──HTTPS──▶ api/mcp (Vercel Function, Node)
        │                        │  Authorization: Bearer <access token do Supabase>
        │                        ▼
        │                 Supabase client por requisição (anon key + token do usuário)
        │                        │  RLS vale normalmente; nada roda com service role
        │                        ▼
        │                 ports + use cases de src/application (os mesmos do app)
        │
        └──OAuth 2.1──▶ Supabase Auth (servidor OAuth) ──▶ /oauth/consent (SPA)
```

### 1.1 Por que na Vercel e não numa edge function

- A pasta `api/` já existe (`api/convite/[token].ts`) e roda Node, que é o ambiente do `@modelcontextprotocol/sdk`.
- Na Vercel dá para importar `src/domain` e `src/application` diretamente, como `api/convite` já faz com `src/og`. Na edge function (Deno) seria preciso duplicar regras.
- Um MCP stateless (um request = uma chamada JSON-RPC, sem sessão em memória) funciona bem em Fluid Compute.

### 1.2 Reaproveitar a camada de aplicação

Hoje os repositórios Supabase importam um **singleton** de navegador (`src/infrastructure/supabase/client.ts`, com Capacitor e `import.meta.env`). O servidor precisa de um client **por requisição**, com o token do usuário.

**Como ficou (implementado):** os repositórios não mudaram.

1. As funções da Vercel em `api/` **não resolvem o alias `@/`** (testado com `vercel build`). Por isso `npm run build` gera um pacote único do servidor (`vite.mcp.ts` → `api/_generated/mcp-handler.mjs`, fora do git), e `api/mcp.ts` só reexporta. A Vercel roda o build antes de empacotar as funções.
2. No pacote, `src/infrastructure/supabase/client.ts` é trocado por `src/infrastructure/mcp/request-client.ts`: um `supabase` que aponta para o client da requisição atual (`AsyncLocalStorage`), criado com o access token OAuth do usuário. Requisições simultâneas na mesma instância não se misturam.
3. Composição do servidor: `src/infrastructure/mcp/compose.ts`. Ferramentas, mapeadores e regras: `src/mcp/` (só dependem dos ports).
4. Em `npm run dev`, o Vite atende `/mcp` e `/.well-known/oauth-protected-resource` com o mesmo handler (plugin em `vite.mcp.ts`).

---

## 2. Autenticação e autorização

### 2.1 OAuth

- Ligar `[auth.oauth_server]` em `supabase/config.toml` e no projeto de produção:
  - `enabled = true`
  - `authorization_url_path = "/oauth/consent"`
  - `allow_dynamic_registration = true`. Claude e ChatGPT se registram sozinhos (DCR).
- `api/mcp` publica `/.well-known/oauth-protected-resource` (RFC 9728), apontando para o authorization server do Supabase. Sem token válido, responde `401` com `WWW-Authenticate: Bearer resource_metadata=...`.
- **Tela `/oauth/consent`** (SPA, nova rota):
  - Exige login (reaproveita `oauth-pending-context.ts` / `resume-oauth-pending-action.ts` para voltar à tela depois do login).
  - Mostra o nome do cliente ("Claude", "ChatGPT"), o que ele poderá ver e o aviso de que os dados vão para outro serviço.
  - Lista só as organizações em que o usuário é `owner`/`admin` **e** que têm o MCP ligado. Se não houver nenhuma, explica o motivo e não deixa aprovar.
- O token é validado pelo próprio Supabase: o servidor cria o client com `Authorization: Bearer <token>` e chama `auth.getUser()`.

### 2.2 Restrição a administradores

Checada **em toda chamada de ferramenta**, não só no consentimento: o papel pode mudar depois que o token foi emitido.

```sql
-- Retorna as orgs em que o usuário pode usar o MCP agora.
CREATE FUNCTION mcp_allowed_org_ids() RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.organization_id
  FROM memberships m
  JOIN organizations o ON o.id = m.organization_id
  WHERE m.user_id = auth.uid()
    AND m.access_role IN ('owner', 'admin')
    AND o.mcp_available   -- liberado pelo admin do sistema
    AND o.mcp_enabled;    -- ligado pelo owner
$$;
```

- Usa `memberships` diretamente, **não** `auth_admin_org_ids()`. Esta última transforma o admin da plataforma em admin de todas as orgs, e o conector não pode abrir esse caminho (ver `plano-protecao-menores.md`).
- Toda ferramenta recebe `organizacao` (slug) e falha com uma mensagem clara se a org não estiver em `mcp_allowed_org_ids()`.

### 2.3 Liberação

Duas chaves, nesta ordem:

1. **`organizations.mcp_available`**: o admin do sistema libera ou bloqueia, no detalhe da organização em `/admin/organizacoes/:id` (`PlatformOrganizationDetailPage`). Não depende do plano: é uma feature à parte, negociada fora dele. Toda mudança vai para `platform_audit_log`.
2. **`organizations.mcp_enabled`**: com o conector liberado, só o `owner` liga, em Configuração, aceitando o aviso de LGPD (seção 6.4).

Bloquear (`mcp_available = false`) corta o uso na próxima chamada, para todos os admins. A escolha do owner e as concessões OAuth ficam guardadas: se o admin do sistema liberar de novo, o conector volta como estava, sem reconectar.

### 2.4 Desconectar

"Sair" no app encerra só a sessão daquele aparelho e não mexe nas IAs conectadas. Por isso o desligamento do conector tem botões próprios:

| Botão | Quem | Efeito |
|---|---|---|
| **Desconectar** (em cada linha da lista "IAs conectadas") | O próprio admin | Revoga a concessão OAuth daquele cliente para o usuário |
| **Desconectar todas as minhas IAs** | O próprio admin | Revoga todas as concessões OAuth do usuário |
| **Desconectar todas as IAs da organização** | Só o `owner` | Todos os admins da org precisam conectar de novo; o conector continua ligado |
| Chave **Conector ligado** → desligado | Só o `owner` | Bloqueia o uso até ser religado; as concessões continuam, então religar não exige reconectar |

Como funciona:

- **Revogar a concessão** usa a API de autorizações OAuth do Supabase Auth (listar e revogar as concessões do próprio usuário). Isso mata o refresh token, então o cliente não consegue renovar o acesso.
- **Corte imediato.** O access token é um JWT e continua válido até expirar. Para o efeito ser imediato, o servidor MCP compara a criação da sessão OAuth (claim `session_id` → `auth.sessions.created_at`) com dois marcos:
  - `profiles.mcp_disconnected_at`: atualizado pelos botões do próprio usuário;
  - `organizations.mcp_disconnected_at`: atualizado pelo botão do owner.

  Sessão criada antes do marco → `401`, e o cliente pede para conectar de novo. A comparação é com a **sessão**, não com o `iat` do token: um refresh emite um token novo, mas não cria uma sessão nova.
- O botão da organização não precisa revogar concessões de outros usuários (o que exigiria service role). O marco já basta: qualquer sessão anterior é recusada e só um novo consentimento cria uma sessão válida.
- As ações ficam registradas em `mcp_requests` com `tool = 'disconnect'` (quem, quando, qual escopo).

---

## 3. Banco (uma migration: `2026121xxxxxxx_mcp_connector.sql`)

```sql
ALTER TABLE organizations
  ADD COLUMN mcp_available BOOLEAN NOT NULL DEFAULT false,  -- admin do sistema
  ADD COLUMN mcp_available_at TIMESTAMPTZ,
  ADD COLUMN mcp_available_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  ADD COLUMN mcp_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN mcp_enabled_at TIMESTAMPTZ,
  ADD COLUMN mcp_enabled_by UUID REFERENCES profiles (id) ON DELETE SET NULL,
  ADD COLUMN mcp_disconnected_at TIMESTAMPTZ;   -- "Desconectar todas as IAs da organização"

ALTER TABLE profiles
  ADD COLUMN mcp_disconnected_at TIMESTAMPTZ;   -- "Desconectar todas as minhas IAs"

-- Registro de uso: auditoria e base para descobrir o que vira recurso nativo.
CREATE TABLE mcp_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles (id) ON DELETE SET NULL,
  client_name TEXT,            -- do registro OAuth ("Claude", "ChatGPT")
  tool TEXT NOT NULL,
  ok BOOLEAN NOT NULL,
  error_code TEXT,
  duration_ms INT,
  result_count INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  -- Sem os argumentos nem o resultado: a pergunta do usuário não é guardada.
);
CREATE INDEX mcp_requests_org_created_idx ON mcp_requests (organization_id, created_at DESC);
ALTER TABLE mcp_requests ENABLE ROW LEVEL SECURITY;
-- Leitura: owner/admin da org e admin da plataforma. Escrita: só via RPC.
```

- RPC `platform_set_organization_mcp_available(p_org_id, p_available)`: `platform_require_admin()`; preenche `mcp_available_at`/`mcp_available_by` e grava em `platform_audit_log` (`action = 'organization.mcp_available'`).
- RPC `set_organization_mcp_enabled(p_org_id, p_enabled, p_notice_version)`: só `owner`, só com `mcp_available`; preenche `mcp_enabled_at`/`mcp_enabled_by` e registra a versão do aviso aceito (`organizations.mcp_notice_version TEXT`).
- `mcp_available`, `mcp_available_*`, `mcp_enabled*` e `mcp_disconnected_at` só mudam pelas RPCs. Desde `20261211120000_protect_organization_columns.sql`, o tenant só tem privilégio de `UPDATE` nas colunas que a Configuração edita, e coluna nova nasce sem esse privilégio. Basta **não** incluir as colunas do MCP no `GRANT UPDATE (...)`.
- RPC `disconnect_my_mcp_clients()`: preenche `profiles.mcp_disconnected_at = now()` do próprio usuário (a UI também revoga as concessões pela API do Auth).
- RPC `disconnect_organization_mcp_clients(p_org_id)`: só `owner`; preenche `organizations.mcp_disconnected_at = now()`.
- Função `mcp_session_is_valid(p_session_id UUID, p_org_id UUID)`: `SECURITY DEFINER`; lê `auth.sessions.created_at` e compara com os dois marcos.
- RPC `log_mcp_request(...)`: `SECURITY DEFINER`, confere `organization_id IN mcp_allowed_org_ids()`.
- Limite: `assert_rate_limit` dentro de `mcp_authorize_session()`, 120 requisições HTTP por minuto por usuário (conferido uma vez por requisição). Não conta na cota de IA do plano (`maxAiRequestsPerMonth`), porque quem paga o modelo é o usuário.

---

## 4. Ferramentas

Princípios:

- **Poucas e de alto nível**, cada uma respondendo a uma pergunta de negócio. Não é um CRUD espelhado.
- **Nomes e descrições em português**, com o glossário embutido (seção 4.2).
- **Resposta em JSON compacto**, com IDs e um `link` para a tela do app (`https://.../:orgSlug/...`), para o usuário abrir a partir do chat.
- **Paginação** (`limite`, `cursor`) em toda listagem; limite padrão 50, máximo 200.
- Todas marcadas com `readOnlyHint: true`.

### 4.1 Lista

| Ferramenta | Para que serve | Fonte |
|---|---|---|
| `listar_organizacoes` | Orgs em que o usuário pode usar o conector (slug, nome, fuso) | `mcp_allowed_org_ids()` |
| `buscar_repertorio` | Peças por texto, categoria, tema, compositor, duração, formação; inclui última execução | `piece-use-cases`, `report-use-cases` |
| `obter_peca` | Ficha da peça: metadados, temas, arquivos (nome, partes, divisões), sumário do arquivo | `piece`, `piece-file`, `toc-entry` |
| `historico_execucao` | Quando cada peça foi tocada, em que eventos, filtrável por período e por peça | `piece-event-history-use-cases`, `repertoire-report` |
| `listar_eventos` | Eventos num período, com tipo, local, grupos e se tem programa | `event-use-cases` (`listEventsInRange`) |
| `obter_evento` | Evento completo: programa (com trecho do sumário), convocados, ausências | `event-use-cases`, `program-use-cases`, `event-absence-use-cases` |
| `obter_formacao` | Grupos → naipes → partes → músicos atribuídos (só nome e papel musical) | `group`, `section`, `part`, `assignment` |
| `relatorio_frequencia` | Por período e grupo: eventos, presenças e ausências por músico e por naipe | `event-absence`, `musician-event-history-use-cases` |
| `listar_instrumentos` | Acervo: instrumento, estado, com quem está, vencimento do empréstimo | `instrument-repository` |
| `glossario` | Explica Formação, Naipe, Parte, Divisão, papel de acesso e papel musical | texto fixo |

Nenhuma regra de negócio nova: todas as ferramentas usam use cases que já existem.

### 4.2 Glossário nas descrições

O modelo genérico vai confundir **naipe** com **parte**. Toda ferramenta que devolve formação traz na descrição:

> Formação (`Group`) é o conjunto: orquestra, coral, turma. Naipe (`Section`) é um grupo de **pessoas** dentro da formação: metais, sopranos. Parte (`Part`) é o que se toca ou canta: trombone, soprano. Divisão (`PartDivision`) é a cadeira na partitura: trombone 1, 2, 3. Na orquestra, naipe ≠ parte ("madeiras" ≠ "flauta"). No coral costumam coincidir.

### 4.3 O que não sai pelo conector

Mesmo para admin, que no app vê tudo:

| Dado | Por quê |
|---|---|
| `musicians.phone`, `email`, `birth_date`, `notes` | Dados pessoais, muitos de menores; uma planilha de cachê não precisa deles. Se surgir um caso real, vira um escopo separado na Fase 2 |
| Aniversários | Derivam de `birth_date` |
| Tarefas de estudo, envios e áudios de prática | Dados de alunos, a maioria menores (`plano-protecao-menores.md`) |
| Arquivos de partitura (PDF) e áudios das peças | Tamanho, direitos autorais; já existe a IA do app para isso |
| Convites, membros, papéis, plano, cobrança, armazenamento | Administração, não conteúdo |
| Notificações e dados de outras organizações | Fora do propósito |

Os mappers de resposta do MCP ficam em `src/mcp/` e escolhem campo a campo (lista de permitidos). Nada de devolver a linha inteira do repositório.

---

## 5. Servidor (`api/mcp.ts` e `src/mcp/`)

```
api/
  mcp.ts                      # handler Vercel: transporte Streamable HTTP, stateless
  .well-known/
    oauth-protected-resource.ts
src/mcp/
  server.ts                   # cria o McpServer e registra as ferramentas
  context.ts                  # token → client Supabase → user → orgs permitidas
  tools/
    repertoire.ts             # buscar_repertorio, obter_peca, historico_execucao
    agenda.ts                 # listar_eventos, obter_evento, relatorio_frequencia
    ensemble.ts               # obter_formacao
    instruments.ts            # listar_instrumentos
    meta.ts                   # listar_organizacoes, glossario
  mappers.ts                  # projeções com lista de campos permitidos
  errors.ts                   # erros padronizados (org não permitida, não encontrado, limite)
  *.test.ts
```

Fluxo de cada chamada:

1. Lê o Bearer; sem token → `401` com o `WWW-Authenticate` da seção 2.1.
2. Cria o client por requisição, `auth.getUser()`.
3. Confere `mcp_session_is_valid(session_id, org)` (seção 2.4); sessão anterior a um "desconectar" → `401`.
4. `consumeRateLimit('mcp', user_id, 60, 60)`.
5. Resolve `organizacao` (slug) → id e confere em `mcp_allowed_org_ids()`.
6. Chama o use case, aplica o mapper, devolve `structuredContent` + um texto curto.
7. `log_mcp_request` (sem bloquear a resposta, `waitUntil`).

Dependências novas: `@modelcontextprotocol/sdk` e `zod` (para os schemas de entrada, se ainda não estiver no projeto).

Variáveis de ambiente na Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_APP_URL` (já usadas por `api/convite`). Sem service role.

Endereço do conector: `https://<domínio>/mcp` (rewrite para `api/mcp`). Nome mostrado ao usuário e à IA: **Planner Musical**.

---

## 6. UI

### 6.1 Configuração → "Conectar à sua IA" (owner/admin)

- **Conector não liberado:** a seção continua visível, explica o recurso e diz que ele é contratado à parte, com um botão "Quero usar" que abre o contato (sem botão sumindo).
- **Owner, conector liberado:** chave para ligar; ao ligar, abre o aviso da seção 6.4, que precisa ser aceito. Depois mostra "Ligado por X em dd/mm".
- **Admin que não é owner:** vê o estado; se estiver desligado, a mensagem diz que só o owner liga.
- **Com o MCP ligado:**
  - URL do servidor com botão de copiar.
  - Passo a passo curto para Claude (Configurações → Conectores → Adicionar conector personalizado) e ChatGPT (conectores/apps em modo desenvolvedor), com um "?" (FieldHelp) para os detalhes.
  - Exemplos de pedidos ("Monte um release do próximo concerto", "Quantos ensaios fizemos no semestre?").
  - Uso dos últimos 30 dias: chamadas por ferramenta, a partir de `mcp_requests`.
- **IAs conectadas** (cartão próprio, visível para qualquer admin enquanto o conector estiver liberado, mesmo desligado pelo owner):
  - Uma linha por cliente com concessão ativa: nome ("Claude", "ChatGPT"), quando conectou, último uso (de `mcp_requests`) e o botão **Desconectar**.
  - Sem nenhuma: texto "Nenhuma IA conectada", com o link para o passo a passo.
  - Botão **Desconectar todas as minhas IAs**, sempre visível (desabilitado se a lista estiver vazia).
  - Para o owner, um bloco separado **Desconectar todas as IAs da organização**, com confirmação dizendo que todos os admins vão precisar conectar de novo.

### 6.2 `/oauth/consent`

Tela simples, cartão preenchido (sem botões só de contorno): logo do cliente, "Claude quer acessar o Kairós como você", o que pode ver, o que **não** pode ver (contatos, alunos, arquivos), escolha da organização quando houver mais de uma e os botões Permitir e Recusar.

### 6.3 Admin do sistema

- `PlatformOrganizationDetailPage`: cartão "Conector de IA (MCP)" com a chave **Liberado**, quem liberou e quando, o estado da chave do owner (ligado/desligado, versão do aviso aceito) e o uso dos últimos 30 dias.
- `PlatformOrganizationsPage`: indicador na lista para as orgs com o conector liberado.
- Planos (`PlatformPlanFormPage`, `PlatformPlansPage`) não mudam.

### 6.4 Aviso ao ligar o conector (rascunho, a validar)

Mostrado ao owner numa modal, com a caixa "Li e concordo" e o botão **Ligar conector**. Versão: `mcp-aviso-v1`.

> **Antes de ligar o conector de IA**
>
> Com o conector ligado, os administradores desta organização podem conectar o Kairós a um assistente de IA de outra empresa, como o Claude (Anthropic) ou o ChatGPT (OpenAI), usando a conta pessoal ou de trabalho que eles já têm nesse serviço.
>
> **O que o assistente pode ver:** repertório, agenda, programas dos eventos, formações e naipes (com os nomes dos músicos e o que cada um toca), presenças e ausências, e o acervo de instrumentos.
>
> **O que o assistente não vê:** telefone, e-mail, data de nascimento e observações dos músicos; tarefas, envios e gravações de prática dos alunos; os arquivos das partituras e áudios; e qualquer dado de administração da conta.
>
> **O assistente só lê.** Ele não cria, altera nem apaga nada no Kairós.
>
> **Responsabilidades.** A organização é a controladora dos dados dos seus músicos. Ao conectar um assistente, os dados consultados passam a ser tratados também pela empresa desse assistente, conforme os termos e a política de privacidade dela, e não pelo Kairós. A organização é responsável por:
>
> - escolher um serviço de IA compatível com as suas obrigações de proteção de dados (LGPD), principalmente em relação a dados de crianças e adolescentes;
> - informar os músicos e, quando for o caso, os responsáveis, de que esses dados podem ser consultados por um assistente de IA;
> - orientar os administradores a usar o conector só para as finalidades da organização.
>
> **Controle.** Cada administrador pode desconectar as próprias IAs a qualquer momento, e o owner pode desconectar todas as IAs da organização ou desligar o conector. O Kairós registra quais consultas foram feitas e quando, mas não guarda as perguntas nem as respostas.

Na tela de consentimento OAuth (6.2), para cada admin, uma versão curta:

> O **Claude** vai poder ler o repertório, a agenda, as formações e o acervo de **Orquestra Kairós** em seu nome. Os dados consultados serão tratados pela Anthropic, conforme os termos dela. Contatos dos músicos, dados de alunos e arquivos de partitura não são compartilhados. Você pode desconectar quando quiser em Configuração.

---

## 7. Testes

- **Unitários (`src/mcp/*.test.ts`):** cada mapper descarta os campos proibidos da seção 4.3 (teste com uma linha completa de músico).
- **Autorização** (contra o Supabase local, com seed):
  - `member` com token válido → toda ferramenta recusa;
  - `admin` de outra org → recusa;
  - admin da plataforma sem membership → recusa;
  - admin com o conector não liberado pelo admin do sistema → recusa;
  - liberado mas desligado pelo owner → recusa;
  - bloqueado pelo admin do sistema e liberado de novo → volta a funcionar sem reconectar;
  - owner/admin tentando gravar `mcp_available` direto em `organizations` → recusa;
  - admin rebaixado depois de emitido o token → a próxima chamada recusa;
  - "Desconectar todas as minhas IAs" → o token ainda não expirado é recusado na próxima chamada, e o refresh falha;
  - "Desconectar todas as IAs da organização" → tokens de todos os admins recusados; depois de um novo consentimento, a chamada volta a funcionar;
  - desligar e religar o conector → volta a funcionar sem reconectar.
- **Protocolo:** MCP Inspector (`npx @modelcontextprotocol/inspector`) apontando para `vercel dev`: descoberta OAuth, DCR, consentimento, `tools/list`, `tools/call`.
- **Ponta a ponta manual:** conectar no Claude e no ChatGPT com a org de demonstração (`scripts/seed-demo-data.mjs`) e rodar os exemplos da seção 6.1.

---

## 8. Ordem de entrega

1. Migration (seção 3) + tipos (`database.types.ts`) + liberação no detalhe da organização em `/admin/organizacoes`.
2. Refatoração dos repositórios para aceitar o client + `server-root.ts`.
3. `src/mcp` com `listar_organizacoes` e `glossario`; `api/mcp` e a descoberta OAuth; consentimento. Validar no Inspector.
4. Ferramentas de repertório e agenda.
5. Formação, frequência, instrumentos.
6. Seção em Configuração + uso dos 30 dias + IAs conectadas e botões de desconectar.
7. Testes de autorização, teste no Claude e no ChatGPT, deploy.

---

## 9. Fases seguintes (para registro)

- **Relatório para editais e patrocinadores:** contagens por período (ensaios, apresentações, peças executadas, músicos ativos, frequência). Antes, decidir se o evento ganha um campo opcional de público estimado. A regra deve nascer em `src/domain/agenda`, para servir também a uma tela do app.
- **Fase 2: escrita em rascunho.** Criar evento/ensaio (por exemplo, a partir de um e-mail), montar o programa de um evento, criar categoria ou tema. Tudo nasce marcado como rascunho ou pede confirmação no app. Nunca excluir. `destructiveHint` sempre falso.
- **Fase 3: regentes e professores não admin**, com ferramentas limitadas aos grupos da atribuição, seguindo as mesmas regras de visibilidade do app.
- **Descoberta de recursos:** revisar `mcp_requests` a cada trimestre. O que várias orgs pedem com frequência vira recurso nativo.

## 10. Pontos em aberto

- Servidor OAuth do Supabase: **disponível** no projeto de produção (confirmado em dezembro de 2026). Falta ver como ele mostra o nome do cliente registrado por DCR na tela de consentimento e na lista de IAs conectadas.
- Confirmar que os tokens emitidos pelo servidor OAuth trazem o claim `session_id` (base do corte imediato da seção 2.4). Se não trouxerem, usar o `iat` combinado com a revogação das concessões, aceitando o atraso até o token expirar, e reduzir o tempo de vida do access token dos clientes MCP.
- Tempo de vida do access token e do refresh token para clientes MCP.
- ~~Falha do `plan_id`~~: corrigida em `20261211120000_protect_organization_columns.sql` (privilégio de `UPDATE` por coluna em `organizations`).
- Texto do aviso de LGPD (seção 6.4, rascunho `mcp-aviso-v1`): validar com o mesmo advogado do plano de menores. Trava a ida para produção, não o desenvolvimento.
