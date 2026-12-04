# Plano técnico — Proteção de dados de menores (LGPD art. 14 + ECA Digital)

Plano para operar o Kairós com alunos menores de idade, que são a maioria dos usuários previstos. Ele parte do que o código faz hoje (dezembro de 2026) e se divide em fases que podem ir para produção uma de cada vez.

> Este plano é de produto e engenharia. As escolhas de base legal, os textos dos termos e a política de privacidade precisam ser validados por um advogado de proteção de dados antes da Fase 2 ir para produção.

---

## 0. Ponto de partida (o que o código faz hoje)

| Área | Hoje | Risco com menores |
|---|---|---|
| `musicians` | `full_name`, `email`, `phone`, `birth_date`, `notes`, `user_id`, `claim_token_hash` | Não há conceito de menor nem de responsável |
| RLS `musicians_select_visible` | admin/owner, o próprio músico **e professores** (`musician_in_teacher_groups`) leem a **linha inteira** | Professor vê telefone, e-mail, nascimento e `notes` de todos os alunos dos grupos dele |
| `auth_admin_org_ids()` | admin da plataforma vira admin de **todas** as orgs | O operador (d9Digital) lê dados de menores de todas as escolas, sem registro |
| Convite de grupo (`invite-signup`, `accept-group-invite.ts`) | autocadastro com e-mail, **telefone e nascimento obrigatórios** e senha | Uma criança de 9 anos cria conta sozinha e entrega telefone, sem nenhum responsável |
| Claim link (`musician-claim-signup`) | o admin gera um link e quem abre assume o cadastro | O link vai direto para a criança |
| `notes` | texto livre, sem orientação | Lugar natural para dados de saúde ou família (dado sensível, art. 11) |
| Aniversários (`birthday-use-cases.ts`) | só admin/owner | ✅ ok |
| Envios de prática (áudio) | bucket privado `org-assets` | Voz da criança sem prazo de retenção |
| Exclusão de conta (`delete-own-account`) | existe | Não existe pedido feito pelo responsável nem exportação de dados |
| Rastreadores (analytics/pixels) | nenhum no `package.json` | ✅ manter assim |

---

## 1. Papéis e bases legais (decisão a registrar)

- **Organização (escola)**: **controladora**. Decide a finalidade, tem o contrato com a família e coleta o consentimento na matrícula.
- **d9Digital (Kairós)**: **operadora**. Trata os dados por conta da escola, conforme um DPA aceito pela organização.
- **Bases legais sugeridas**, conforme o Enunciado CD/ANPD nº 1/2023 e sempre observando o melhor interesse do menor:

| Finalidade | Criança (< 12) | Adolescente (12–17) |
|---|---|---|
| Cadastro, grupos, agenda, partituras | Execução de contrato com o responsável + **consentimento do responsável** (art. 14 §1, por segurança) | Execução de contrato |
| Conta própria (login) | Consentimento específico do responsável | Execução de contrato + **responsável informado** |
| Gravações de áudio (prática) | Consentimento específico do responsável | Consentimento do responsável (finalidade separada) |
| Contato (telefone/e-mail) | Do **responsável**, não da criança | Do adolescente opcional; do responsável obrigatório |

---

## 2. Fases

| Fase | Entrega | Depende de |
|---|---|---|
| **A** | Minimização imediata: professor deixa de ver contato e notas; aviso no campo de notas; acesso da plataforma registrado | — |
| **B** | Faixa etária + responsáveis + registro de consentimento (modelo de dados) | — |
| **C** | DPA da organização + fluxo de cadastro de menor pelo admin | B |
| **D** | Autocadastro por convite e claim link conscientes da idade (consentimento do responsável por e-mail) | B, C |
| **E** | Área do responsável (ver, exportar, revogar, pedir exclusão) | D |
| **F** | Retenção (áudio, alunos inativos), auditoria e transição de idade | B |
| **G** | Documentos: política de privacidade, versão para alunos, RIPD, plano de incidente | em paralelo |

A Fase A não depende de nenhuma decisão jurídica e fecha o maior vazamento atual. É por ela que vale começar.

---

## Fase A — Minimização imediata

### A1. Separar dados de contato da linha do músico

O RLS do Postgres filtra linhas, não colunas. Como o professor precisa ler `musicians` (para ver nome e atribuição), os campos sensíveis vão para uma tabela própria.

```sql
-- migration: 2026120X_musician_private_fields.sql
CREATE TABLE musician_private (
  musician_id     UUID PRIMARY KEY REFERENCES musicians (id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  email      TEXT,
  phone      TEXT,
  birth_date DATE,
  notes      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO musician_private (musician_id, organization_id, email, phone, birth_date, notes)
SELECT id, organization_id, email, phone, birth_date, notes FROM musicians;

ALTER TABLE musician_private ENABLE ROW LEVEL SECURITY;

CREATE POLICY musician_private_select ON musician_private
  FOR SELECT TO authenticated
  USING (
    organization_id = ANY ((SELECT auth_member_admin_org_ids())::UUID[]) -- ver A3
    OR EXISTS (SELECT 1 FROM musicians m
               WHERE m.id = musician_id AND m.user_id = (SELECT auth.uid()))
  );
CREATE POLICY musician_private_write_admin ON musician_private
  FOR ALL TO authenticated
  USING (organization_id = ANY ((SELECT auth_member_admin_org_ids())::UUID[]))
  WITH CHECK (organization_id = ANY ((SELECT auth_member_admin_org_ids())::UUID[]));

-- Numa migration seguinte, depois que o app passar a usar a tabela nova:
-- ALTER TABLE musicians DROP COLUMN email, DROP COLUMN phone, DROP COLUMN birth_date, DROP COLUMN notes;
```

Pontos de código a ajustar:
- `create_musician`, `merge_musicians_internal`, os RPCs de redeem de convite e claim: gravar em `musician_private`.
- `src/infrastructure/supabase/musician-repository.ts`: `listBirthdaysForOrg` e a ficha do músico fazem join com `musician_private`.
- `database.types.ts`: regenerar.
- **Deploy em dois passos** (expand/contract): primeiro cria a tabela e grava nas duas; depois de o app novo estar em produção, remove as colunas antigas. Isso evita quebrar PWAs desatualizados.

Se o professor precisar do telefone de algum aluno (por exemplo, para avisar sobre a aula), isso vira um RPC explícito que devolve **o contato do responsável**, nunca o do menor, e grava o acesso no log da A3.

### A2. Campo de notas

- No formulário do músico, um `FieldHelp` ("?") com: *"Use para observações musicais e de organização. Não registre informações de saúde, diagnósticos, religião ou situação familiar."*
- Limite de tamanho (ex.: 1000 caracteres).
- Visível só para admin/owner, o que já acontece depois da A1.

### A3. Acesso da plataforma registrado e separado

Hoje `auth_admin_org_ids()` transforma o admin da plataforma em admin de qualquer escola. Para dados pessoais isso é amplo demais para um operador.

- Criar `auth_member_admin_org_ids()`, que **não** inclui o admin da plataforma, e usá-la nas policies de `musician_private`, `musician_guardians` e `musician_consents`.
- Quando o suporte precisar ver esses dados, usar um RPC `platform_read_musician_private(musician_id, reason TEXT)` que exige um motivo e grava em `personal_data_access_log`.

```sql
CREATE TABLE personal_data_access_log (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id UUID NOT NULL,
  musician_id     UUID,
  actor_user_id   UUID NOT NULL,
  action          TEXT NOT NULL,  -- 'platform_read' | 'export' | 'delete_request' | 'contact_reveal' | ...
  reason          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE personal_data_access_log ENABLE ROW LEVEL SECURITY;
-- Sem policies de escrita para clientes: só RPCs SECURITY DEFINER inserem.
-- Admins da org leem o log da própria org.
```

### A4. Auditoria rápida de vazamentos

- [ ] Procurar RPCs `SECURITY DEFINER` que devolvem `full_name`, `phone` ou `email` para membros (ex.: `group_invite_multi_use.sql:396`) e conferir quem pode chamá-los.
- [ ] `get_musician_claim_preview`, que roda só com o token: para menor, devolver apenas o primeiro nome.
- [ ] OG de convites (`src/og/inviteOg.ts`): confirmar que nunca mostra nome de aluno.
- [ ] Edge functions com service role (`invite-signup`, `musician-claim-signup`, `sign-preview-asset`): confirmar que todas checam a organização.

**Testes:** testes de RLS (SQL) com um professor tentando ler `musician_private` de um aluno do próprio grupo, esperando 0 linhas.

---

## Fase B — Faixa etária, responsáveis e consentimento

### B1. Domínio: faixa etária

`src/domain/identity/age-group.ts` (com testes):

```ts
export type AgeGroup = 'child' | 'adolescent' | 'adult';

/** Idade em anos completos na data `today` (fuso da org). */
export function ageGroupAt(birthDateIso: string, todayIso: string): AgeGroup;

/** A data de nascimento vence; sem ela, vale a faixa declarada pelo admin. */
export function effectiveAgeGroup(
  birthDateIso: string | null,
  declared: AgeGroup | null,
  todayIso: string,
): AgeGroup | null;

export function requiresGuardian(group: AgeGroup | null): boolean;          // child | adolescent | null → true
export function requiresGuardianConsent(group: AgeGroup | null): boolean;   // child | null → true
```

Regra conservadora: **sem data e sem faixa declarada, o músico é tratado como criança**. Isso força quem cadastra a responder à pergunta.

### B2. Schema

```sql
CREATE TYPE age_group AS ENUM ('child', 'adolescent', 'adult');
CREATE TYPE guardian_relationship AS ENUM ('mother', 'father', 'legal_guardian', 'other');
CREATE TYPE consent_purpose AS ENUM (
  'registration',      -- cadastro e uso escolar
  'own_account',       -- login próprio do menor
  'audio_recordings'   -- envios de áudio de prática
);
CREATE TYPE consent_method AS ENUM (
  'guardian_in_app',   -- o responsável aceitou no app, por link de e-mail
  'school_record'      -- a escola declara que tem o termo assinado na matrícula
);

ALTER TABLE musicians
  ADD COLUMN declared_age_group age_group,     -- usada quando não há birth_date
  ADD COLUMN guardian_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (guardian_status IN ('not_required', 'pending', 'active', 'revoked'));

CREATE TABLE musician_guardians (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  musician_id     UUID NOT NULL REFERENCES musicians (id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  email           TEXT,
  phone           TEXT,
  relationship    guardian_relationship NOT NULL,
  user_id         UUID REFERENCES profiles (id) ON DELETE SET NULL, -- quando o responsável tem conta
  is_primary      BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX musician_guardians_one_primary
  ON musician_guardians (musician_id) WHERE is_primary;
CREATE INDEX musician_guardians_user_id_idx ON musician_guardians (user_id);

-- Só inserção: revogar é uma nova linha (ou revoked_at via RPC). Nunca UPDATE livre nem DELETE.
CREATE TABLE musician_consents (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  musician_id        UUID REFERENCES musicians (id) ON DELETE SET NULL, -- a prova sobrevive à exclusão
  guardian_id        UUID REFERENCES musician_guardians (id) ON DELETE SET NULL,
  purpose            consent_purpose NOT NULL,
  method             consent_method NOT NULL,
  terms_version      TEXT NOT NULL,          -- ex.: '2026-12-v1'
  granted_by_user_id UUID REFERENCES profiles (id) ON DELETE SET NULL,
  granted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at         TIMESTAMPTZ,
  evidence           JSONB NOT NULL DEFAULT '{}'  -- hash do IP, user agent, id do e-mail enviado
);
CREATE INDEX musician_consents_musician_idx ON musician_consents (musician_id, purpose);
```

Função para policies e RPCs:

```sql
CREATE FUNCTION musician_has_consent(p_musician_id UUID, p_purpose consent_purpose)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM musician_consents
    WHERE musician_id = p_musician_id AND purpose = p_purpose AND revoked_at IS NULL
  );
$$;
```

### B3. RLS

| Tabela | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| `musician_guardians` | admin da org (sem plataforma); o próprio responsável (`user_id = auth.uid()`) | admin da org; o responsável edita o próprio contato |
| `musician_consents` | admin da org; o responsável dos próprios menores | **nenhuma** direta: só RPCs `grant_consent` / `revoke_consent` |
| `musicians` (adicional) | + responsável vinculado lê a linha do menor | sem mudança |
| `musician_private` (adicional) | + responsável vinculado | sem mudança |

### B4. Aplicação e infraestrutura

- Ports: `GuardianRepository`, `ConsentRepository` em `src/application/ports/`.
- Use cases em `src/application/identity/`: `addGuardian`, `grantConsent`, `revokeConsent`, `getMusicianPrivacyStatus` (devolve faixa, responsáveis e consentimentos que faltam).
- Constante `CURRENT_TERMS_VERSION` em `src/domain/identity/terms.ts`. Mudar a versão faz a UI pedir novo aceite.

---

## Fase C — DPA da organização e cadastro manual de menor

### C1. Aceite do DPA

```sql
CREATE TABLE organization_dpa_acceptances (
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  terms_version   TEXT NOT NULL,
  accepted_by     UUID NOT NULL REFERENCES profiles (id),
  accepted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, terms_version)
);
```

- O owner aceita em Configurações → Privacidade (cartão preenchido com o termo resumido, o link para o texto completo e o botão "Aceitar").
- `create_musician` passa a falhar com `dpa_required` quando o cadastro é de menor e a org não tem aceite vigente. A tela mostra o motivo com um botão que leva direto ao aceite (o botão de cadastro nunca some).

### C2. Formulário "Novo músico"

1. Pergunta obrigatória: **data de nascimento** ou, sem ela, a faixa: *Criança (até 11) / Adolescente (12–17) / Adulto*.
2. Se for menor, aparece a seção **Responsável** (nome, parentesco, e-mail e/ou telefone), obrigatória.
3. Para menor, os campos de contato do aluno ficam ocultos (criança) ou opcionais (adolescente).
4. Seção **Consentimento** (criança, ou adolescente com áudio):
   - **"Enviar pedido ao responsável"** (padrão): dispara o e-mail da Fase D e o status fica `pending`.
   - **"A escola já tem o termo assinado"**: checkbox de declaração mais referência opcional (ex.: nº da matrícula). Grava `method = 'school_record'` com o admin em `granted_by_user_id`.
5. Selo na lista de músicos: "Menor", e "Consentimento pendente" quando for o caso.

### C3. Regras enquanto o consentimento está pendente

- O aluno pode ser atribuído a grupos e eventos (a escola precisa organizar a aula).
- **Não** é possível gerar claim link nem conta própria (`ensure_musician_claim_token` falha com `guardian_consent_required`).
- **Não** é possível enviar áudio de prática (policy de INSERT em `practice_submissions` e no storage checa `musician_has_consent(..., 'audio_recordings')` quando o músico é menor).

---

## Fase D — Convite e claim link conscientes da idade

### D1. Autocadastro por convite de grupo (`invite-signup` + `accept-group-invite.ts`)

Fluxo novo:

1. Primeira tela: **data de nascimento** (só ela).
2. **18 anos ou mais**: o fluxo atual segue sem mudanças.
3. **12 a 17 anos**: o fluxo atual, mais um passo obrigatório "Dados do responsável" (nome e e-mail). O telefone do aluno passa a ser opcional. A conta é criada e o responsável recebe um e-mail informativo com o link para a área dele (Fase E). O áudio só é liberado depois do consentimento.
4. **Menos de 12 anos**: **não cria conta**. A tela pede o e-mail do responsável e explica: *"Para alunos com menos de 12 anos, quem faz o cadastro é o responsável. Enviamos um link para ele."* Fica um `musician` com `guardian_status = 'pending'` e um token de consentimento. O responsável abre o link, confere os dados, aceita (gera `musician_consents`) e cria a conta dele. A criança acessa pela conta do responsável (ver D3).

Ajustes em `src/domain/identity/rules.ts`: `phone` deixa de ser obrigatório para menores e entram as regras novas `guardianEmail` e `guardianName`.

### D2. Token de consentimento do responsável

Segue o mesmo padrão do `musician_claim_token`: hash em uma tabela, token em outra sem policies, expiração de 14 dias.

```sql
CREATE TABLE guardian_consent_tokens (
  token_hash  TEXT PRIMARY KEY,
  guardian_id UUID NOT NULL REFERENCES musician_guardians (id) ON DELETE CASCADE,
  purposes    consent_purpose[] NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);
```

- Nova edge function `guardian-consent` (GET: preview com o nome da escola e o primeiro nome do aluno; POST: aceita as finalidades marcadas e cria ou vincula a conta do responsável).
- O e-mail reaproveita a infraestrutura de envio do `request-password-recovery` e o rate-limit de `_shared/rate-limit.ts`.
- Cada finalidade é um checkbox separado: cadastro é obrigatório para usar o serviço; áudio é opcional (art. 14 §4: não condicionar o serviço a dados além do necessário).

### D3. Como a criança usa o app

Decisão de produto (ver Decisões em aberto, item 1). Recomendação:
- **Criança**: sem login próprio. O responsável entra com a conta dele e alterna para o perfil do aluno ("Ver como Ana") para partituras, agenda e envio de prática. Tecnicamente, o responsável recebe acesso de leitura às mesmas linhas que o músico veria, por meio de uma função `auth_acting_musician_ids()` que inclui os menores vinculados.
- **Adolescente**: login próprio, com o responsável vinculado e com acesso de leitura.

### D4. Claim link para menor

- `ensure_musician_claim_token` para menor: o link vai para o **responsável principal**, e a tela do claim pede o aceite dos termos antes de criar a conta.
- O preview do claim mostra só o primeiro nome.

---

## Fase E — Área do responsável

Rota `/responsavel` (ou uma aba em Perfil quando o usuário tem menores vinculados):

- Lista de menores vinculados, cada um em um cartão preenchido com a escola, os grupos e o status dos consentimentos.
- **Ver dados**: tudo o que a escola tem do aluno (`musician_private`, atribuições, eventos, envios).
- **Exportar** (portabilidade e acesso, art. 18): RPC `export_musician_data(musician_id)` que devolve JSON. Os arquivos de áudio vão como URLs assinadas de curta duração. Grava no log.
- **Revogar consentimento** por finalidade. Revogar `audio_recordings` apaga os envios de áudio existentes (com aviso). Revogar `registration` vira um pedido de exclusão.
- **Pedir exclusão**: cria `data_subject_requests` (tipo, status, prazo) e notifica os admins da org. O admin executa, porque a escola é a controladora e pode ter obrigação de guardar algo. Prazo de referência: 15 dias (art. 19, II).

```sql
CREATE TABLE data_subject_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  musician_id     UUID REFERENCES musicians (id) ON DELETE SET NULL,
  requested_by    UUID NOT NULL REFERENCES profiles (id),
  kind            TEXT NOT NULL CHECK (kind IN ('access', 'deletion', 'correction')),
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'rejected')),
  resolution_note TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at     TIMESTAMPTZ
);
```

Do lado do admin, um cartão "Pedidos de privacidade" no painel da org com os pedidos abertos e o prazo.

---

## Fase F — Retenção, auditoria e transição de idade

Jobs agendados (Supabase `pg_cron` ou Vercel Schedules chamando uma edge function):

| Job | Frequência | Ação |
|---|---|---|
| Retenção de áudio | diária | Apaga do storage os envios de prática de **menores** com mais de N dias após o fim da tarefa (sugestão: 180). A org pode reduzir esse prazo, mas não aumentar. |
| Alunos inativos | mensal | Músico sem atribuição nem acesso há mais de 12 meses: avisa o admin. Depois de mais 30 dias, anonimiza (`full_name` → "Ex-aluno #123", apaga `musician_private` e os responsáveis). O histórico de execuções continua. |
| Transição de idade | diária | Quem fez 12: avisa o admin e o responsável ("pode ter login próprio"). Quem fez 18: desvincula os responsáveis, `guardian_status = 'not_required'`, e avisa o aluno. |
| Tokens expirados | diária | Limpa `guardian_consent_tokens` vencidos. |

Auditoria (triggers que gravam em `personal_data_access_log`): alterações em `musician_private`, `musician_guardians` e `musician_consents`, além de exportações, exclusões e leituras feitas pela plataforma.

Exclusão de músico pelo admin: confirmar que os objetos de storage (áudios, anotações) também são apagados. Hoje o `ON DELETE CASCADE` apaga as linhas, mas não os arquivos no bucket.

---

## Fase G — Documentos (fora do código, mas bloqueiam a Fase D)

- [ ] **DPA / termo de tratamento** para organizações (versão `2026-12-v1`).
- [ ] **Política de privacidade** pública (`/privacidade`) com uma seção para responsáveis.
- [ ] **Versão para alunos**: uma página curta, em linguagem simples, com ilustração (art. 14 §6).
- [ ] **Termo de consentimento do responsável**, um parágrafo por finalidade.
- [ ] **RIPD**: dados de menores são critério de alto risco (Res. CD/ANPD 2/2022).
- [ ] **Plano de resposta a incidente**: quem avalia, quem comunica, modelo de comunicação. O prazo é de 3 dias úteis (Res. CD/ANPD 15/2024).
- [ ] **Canal do encarregado** publicado (e-mail `privacidade@…`).
- [ ] Regra no `DEVELOPMENT.md`: **nenhum SDK de analytics, pixel ou rastreador de terceiros** em telas do app.

---

## Decisões em aberto

1. **Login da criança**: (a) só pela conta do responsável, como recomendado; (b) conta própria criada pelo responsável; (c) conta própria com aprovação. A opção (a) é a mais simples e segura, mas complica quando o responsável não usa o app.
2. **Consentimento declarado pela escola** (`school_record`): aceitar ou não. Aceitar facilita a adoção (a escola já coleta na matrícula), mas a prova fica com a escola. Recomendação: aceitar, com a declaração registrada em nome do admin.
3. **Prazo de retenção do áudio**: 180 dias é uma sugestão.
4. **Faixa sem data de nascimento**: pedir sempre a data ou aceitar só a faixa. Pedir só a faixa é mais mínimo; pedir a data permite a transição automática de idade.

---

## Ordem sugerida de PRs

1. `A1 + A2`: `musician_private` (passo expand), FieldHelp nas notas, testes de RLS de professor.
2. `A3 + A4`: `auth_member_admin_org_ids`, log de acesso, correções encontradas na auditoria.
3. `A1` (passo contract): remover colunas antigas de `musicians`.
4. `B`: domínio de faixa etária, schema de responsáveis e consentimentos, RLS, ports e use cases.
5. `C`: aceite do DPA e formulário de cadastro de menor.
6. `D1 + D2`: convite consciente de idade, edge function `guardian-consent`, e-mail.
7. `D3 + D4`: acesso via responsável e claim de menor.
8. `E`: área do responsável e pedidos de titular.
9. `F`: jobs de retenção e transição, auditoria por trigger, limpeza de storage.
