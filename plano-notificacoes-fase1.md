# Plano técnico: Notificações internas, Fase 1

A Fase 1 entrega o **sino in-app**: avisos gerados no banco, entregues em tempo real e com link direto para o que aconteceu. Push, e-mail, cron (aniversários, prazos) e preferências ficam para as fases seguintes. O schema já nasce preparado para essas fases.

Decisões já tomadas (dezembro de 2026):

- **Maestro** é apenas a atribuição `ensemble_role = 'conductor'` em um grupo. **Professor** é `teacher`.
- Professores recebem aniversários (isso entra na Fase 2, via cron).
- **Alunos não recebem notificações** por enquanto. Os destinatários da Fase 1 são teacher, conductor e admin/owner.

---

## 0. Escopo da Fase 1

| Entra | Fica para depois |
|---|---|
| Tabela `notifications` + RLS | Preferências por tipo (Fase 2) |
| Função `notify_recipients()` com agrupamento | Cron: aniversários, prazo vencido (Fase 2) |
| Trigger: **atividade entregue** (incluindo atrasada) | Limpeza por retenção (Fase 2) |
| Trigger: **aluno entrou** (convite de grupo ou claim) | Push PWA/Capacitor (Fase 3) |
| Sino no cabeçalho (mobile) e na sidebar (desktop) | Avisos para alunos |
| Painel de avisos, marcar como lido, link direto | |
| Realtime + refetch ao focar | |

Ausência em evento ficou fora: hoje quem marca a ausência é o próprio professor (`event_absences.marked_by` = writer), então não há ninguém a avisar. O tipo entra quando o aluno puder informar a própria ausência.

---

## 1. Banco (uma migration: `2026120xxxxxxx_notifications.sql`)

### 1.1 Tipo e tabela

```sql
CREATE TYPE notification_kind AS ENUM (
  'practice_submitted',   -- aluno entregou gravação (payload.late indica atraso)
  'musician_joined'       -- aluno entrou pelo convite de grupo ou ativou a conta (claim)
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  kind notification_kind NOT NULL,
  -- Entidade principal, usada para montar o link (tarefa, músico).
  subject_type TEXT NOT NULL CHECK (subject_type IN ('practice_task', 'musician')),
  subject_id UUID NOT NULL,
  -- Quem causou; para agrupados, o mais recente.
  actor_musician_id UUID REFERENCES musicians (id) ON DELETE SET NULL,
  -- Avisos não lidos com a mesma chave se fundem (contador).
  group_key TEXT NOT NULL,
  event_count INT NOT NULL DEFAULT 1 CHECK (event_count > 0),
  -- Só IDs e textos não sensíveis: nada de telefone, e-mail, nascimento, nota do aluno.
  payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),  -- muda a cada fusão; ordena a lista
  read_at TIMESTAMPTZ
);

-- Lista do sino e contador de não lidas.
CREATE INDEX notifications_recipient_idx
  ON notifications (recipient_id, organization_id, updated_at DESC);
CREATE INDEX notifications_unread_idx
  ON notifications (recipient_id, organization_id) WHERE read_at IS NULL;
-- No máximo um aviso NÃO LIDO por chave e destinatário: é onde a fusão acontece.
CREATE UNIQUE INDEX notifications_open_group_uidx
  ON notifications (recipient_id, group_key) WHERE read_at IS NULL;
```

`subject_id` não tem FK porque é polimórfico. Para não deixar avisos órfãos, use triggers `AFTER DELETE` em `practice_tasks` e `musicians` que apagam os avisos com aquele `subject_id`. Assim, excluir o músico, por exemplo na exclusão de conta, limpa também os avisos.

Não há `seen_at` na Fase 1: o badge conta as **não lidas**. Se o contador incomodar, o `seen_at` entra depois.

### 1.2 RLS

```sql
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_select_own ON notifications
  FOR SELECT USING (recipient_id = (SELECT auth.uid()));

-- Sem INSERT/DELETE para authenticated: quem cria são as funções SECURITY DEFINER.
-- UPDATE só por RPC (abaixo), para o cliente não conseguir mexer em payload/kind.
```

Use o padrão `(SELECT auth.uid())` da migration `20261201120000_rls_performance.sql`.

### 1.3 RPCs para o cliente

```sql
mark_notifications_read(p_ids UUID[])            -- só as do auth.uid(); devolve qtd
mark_all_notifications_read(p_org_id UUID)       -- idem, por organização
count_unread_notifications() RETURNS TABLE (organization_id UUID, unread INT)
```

`count_unread_notifications` devolve o total **por organização**. O contador do sino é o da organização atual, e o seletor de organização pode mostrar um ponto nas demais. Esse ponto é opcional na Fase 1, mas sai de graça com essa RPC.

Marcar como lido libera o `group_key`: o próximo evento cria um aviso novo, em vez de reabrir o antigo. Esse é o comportamento desejado.

### 1.4 Função central

```sql
notify_recipients(
  p_org_id UUID,
  p_recipients UUID[],          -- profiles; a função tira o próprio ator e duplicados
  p_kind notification_kind,
  p_subject_type TEXT,
  p_subject_id UUID,
  p_actor_musician_id UUID,
  p_group_key TEXT,
  p_payload JSONB
)
```

- `SECURITY DEFINER`, `SET search_path = public`, sem `GRANT` para `authenticated`: só triggers a chamam.
- Faz `INSERT ... ON CONFLICT (recipient_id, group_key) WHERE read_at IS NULL DO UPDATE SET event_count = notifications.event_count + 1, actor_musician_id = EXCLUDED.actor_musician_id, payload = notifications.payload || EXCLUDED.payload, updated_at = now()`.
- Exclui `auth.uid()` dos destinatários: quem fez a ação não é avisado dela.
- Filtra destinatários que ainda são membros da organização (`memberships`).
- Na Fase 2, é aqui que entram as preferências.

### 1.5 Quem recebe: helper

```sql
group_staff_profile_ids(p_org_id UUID, p_group_ids UUID[]) RETURNS UUID[]
  -- musicians.user_id de assignments com ensemble_role IN ('teacher','conductor')
  -- nos grupos dados, com user_id NOT NULL.

org_admin_profile_ids(p_org_id UUID) RETURNS UUID[]
  -- memberships com access_role IN ('owner','admin').
```

### 1.6 Gatilho: atividade entregue

`AFTER INSERT ON practice_submissions FOR EACH ROW`:

- **Destinatários**: o `created_by` da tarefa, mais `group_staff_profile_ids` dos grupos da tarefa (`practice_task_groups`) **e** dos grupos do aluno quando a tarefa é por aluno (`practice_task_musicians`, que cruza com `assignments` do aluno). Isso espelha `can_manage_practice_task`, menos admin/owner: admin não recebe cada entrega, para não virar ruído. Se o admin também for teacher/conductor do grupo, recebe por esse papel.
- `group_key = 'practice_submitted:' || task_id`. Todas as entregas de uma tarefa se fundem enquanto não lidas.
- `payload`: `{ "task_title": ..., "musician_first_name": ..., "late": NEW.submitted_at > t.due_at, "late_count": n, "attempt": NEW.attempt }`. O título é cópia, para a lista renderizar sem joins e sem esbarrar na RLS. O primeiro nome vale para o "Ana e mais 11". Quando há fusão, `late_count` soma.
- **Não** incluir `student_note`, duração nem caminho do áudio.

### 1.7 Gatilho: aluno entrou

Há dois caminhos no código atual:

1. **Convite de grupo** (`redeem_group_invite`): faz `INSERT INTO assignments` com o próprio aluno logado. Trigger `AFTER INSERT ON assignments` quando `ensemble_role = 'member'` **e** `auth.uid()` é o `user_id` do músico, ou seja, foi o próprio aluno que entrou e não um admin montando a turma.
   - Destinatários: `group_staff_profile_ids(org, [group_id])` + `org_admin_profile_ids(org)`.
   - `group_key = 'musician_joined:' || group_id || ':' || current_date`, um aviso por grupo por dia ("3 novos alunos em *Cordas infantil*").
   - `subject_type = 'musician'`, `subject_id` = músico; `payload`: `{ "group_name", "musician_first_name" }`.
2. **Claim** (`musician-claim-signup`): `UPDATE musicians SET user_id` de NULL para um valor. Trigger `AFTER UPDATE OF user_id ON musicians`.
   - Destinatários: staff dos grupos atuais do músico + admins.
   - `group_key = 'musician_joined:claim:' || current_date`; `payload.via = 'claim'`.

Um teste precisa confirmar que um convite resgatado por quem **já** tinha músico na organização (o caminho do `UPDATE musicians` na linha 22 da migration `group_invite_multi_use`) também dispara pelo `assignments`.

### 1.8 Realtime

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
```

O Realtime respeita a RLS, então cada cliente só recebe as próprias linhas. O filtro no cliente é `recipient_id=eq.<uid>`.

### 1.9 Testes SQL (`supabase/tests/notifications_rls.sql`)

Sigam o modelo de `practice_tasks_rls.sql`:

- Aluno entrega → professor e regente do grupo recebem; o aluno **não** recebe; admin que não é staff **não** recebe.
- Duas entregas na mesma tarefa → 1 linha com `event_count = 2`. Marcar como lida e entregar de novo → linha nova.
- Usuário A não lê, não marca e não conta avisos de B.
- `authenticated` não consegue `INSERT`/`UPDATE` direto.
- Entrada pelo convite → staff do grupo + admins; admin adicionando aluno manualmente → nada.
- Apagar a tarefa ou o músico → avisos somem.

Depois da migration, regenerar os tipos com `npm run supabase:types`.

---

## 2. Domínio e aplicação

**`src/domain/notifications/`**
- `notification.ts`: tipo `Notification` (`id, organizationId, kind, subject, actorMusicianId, eventCount, payload, updatedAt, readAt`) e o mapeamento `kind` → texto/ícone.
- `describe-notification.ts`: função pura que monta o texto. Por exemplo: "Ana entregou *Escalas, semana 3*" / "Ana e mais 11 entregaram…" / "3 entregas atrasadas". Fica no domínio para ser testável sem UI.
- `notification-link.ts`: `subject` → rota (`/:orgSlug/tarefas/:taskId`, `/:orgSlug/musicos/:musicianId`).
- Testes unitários dessas três peças.

**`src/application/ports/notification-repository.ts`**
```ts
export type NotificationRepository = {
  list(orgId: string, opts: { limit: number; before?: string }): Promise<Notification[]>;
  countUnreadByOrg(): Promise<Record<string, number>>;
  markRead(ids: string[]): Promise<void>;
  markAllRead(orgId: string): Promise<void>;
  subscribe(userId: string, onChange: () => void): () => void; // devolve unsubscribe
};
```

**`src/application/notifications/`**: `createNotificationUseCases(deps)`, no padrão de `practice`: `listRecent`, `unreadCounts`, `markRead`, `markAllRead`, `watch`. Registrar em `src/composition/root.ts`.

**`src/infrastructure/supabase/notification-repository.ts`**: queries e RPCs, mais `supabase.channel('notifications:'+uid).on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_id=eq.'+uid }, …)`.

Offline: a Fase 1 não guarda cache local. Offline, o sino mostra o último estado em memória e, no painel, a mensagem "Sem conexão". Ao reconectar, `watch` refaz o fetch.

---

## 3. Interface

**Onde fica o sino** (sempre visível e só para quem é teacher, conductor ou admin/owner na organização; para alunos ele não aparece):
- `MobileHeader.tsx`: entre o `OrgPickerDropdown` e o `UserMenuDropdown`.
- `Sidebar.tsx`: no topo, junto ao avatar da organização; na sidebar recolhida, só o ícone com o badge.
- Badge preenchido com o número de não lidas da organização atual; acima de 99 mostra "99+".

**Painel** (`src/ui/features/notifications/`):
- `NotificationBell.tsx`: botão + badge; abre um popover no desktop e uma página/folha inteira no mobile (`/:orgSlug/avisos`).
- `NotificationList.tsx`: seções "Hoje", "Esta semana" e "Anteriores". Cada aviso é um **card preenchido**: ícone do tipo, texto, tempo relativo e ponto de não lida. Clicar marca como lida e navega para a entidade.
- Botão **"Marcar tudo como lido"** sempre visível (desabilitado quando não há não lidas, nunca escondido).
- **Estado vazio**: card "Nenhum aviso por aqui. Você será avisado quando alunos entregarem tarefas ou entrarem nos seus grupos." **Erro**: card com "Tentar de novo".
- Paginação por "Carregar mais" (`before = updated_at` do último).
- `useNotifications(orgId)`: hook que liga `watch` + `unreadCounts`, refaz o fetch em `visibilitychange`/`online` e invalida no evento do Realtime.

Na página da tarefa, considere marcar como lidos os avisos daquela tarefa ao abri-la (`subject_id = taskId`). Assim o badge não fica "atrasado" para quem chega pela lista de tarefas.

---

## 4. Ordem de execução sugerida

1. Migration (tabela, RLS, RPCs, `notify_recipients`, helpers, os dois gatilhos, limpeza de órfãos, publication) + testes SQL.
2. `supabase:types`, domínio (`describe`, `link`) + testes.
3. Port, repositório Supabase, use cases, composição.
4. Sino + painel + página mobile + hook com Realtime.
5. Teste manual com `seed:demo`: logar como aluno, entregar; ver o sino do professor e do regente mudar em tempo real.

---

## 5. Riscos e pontos de atenção

- **Custo do trigger em `practice_submissions`**: a resolução de destinatários faz alguns joins por entrega. É barato no volume atual, mas confira o `EXPLAIN` no teste.
- **Falha no aviso não pode impedir a entrega.** Envolver o corpo dos gatilhos em `BEGIN … EXCEPTION WHEN OTHERS THEN RAISE WARNING … END` para que um bug na notificação nunca derrube o envio do aluno.
- **Fusão concorrente**: duas entregas simultâneas na mesma tarefa são resolvidas pelo `ON CONFLICT` sobre o índice único parcial. Teste com duas sessões.
- **Membros de várias organizações**: o avatar e o link usam `organization_id` do aviso. O clique sempre navega para o slug da organização certa, mesmo que seja outra.
- **Menores**: o payload guarda só o primeiro nome e o título da tarefa. Revise junto com o `plano-protecao-menores.md` antes da Fase 2 (aniversários para professores).
