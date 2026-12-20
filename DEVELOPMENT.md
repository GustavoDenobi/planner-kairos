# Planner Kairós — desenvolvimento

Gestão de repertório e agenda para orquestras — MVP em desenvolvimento.

## Stack

- React + TypeScript + Vite
- Tailwind CSS v4
- Supabase (Auth, PostgreSQL, RLS, Storage, Edge Functions)
- Arquitetura em camadas: `domain` → `application` → `infrastructure` / `ui`

## Documentação do projeto

- [`project-overview.md`](project-overview.md) — visão do produto
- [`project-structure.md`](project-structure.md) — camadas e pastas
- [`project-models.md`](project-models.md) — entidades e invariantes
- [`implementation-plan.md`](implementation-plan.md) — fases de implementação

## Setup local

### Pré-requisitos

- Node.js 22+
- Docker (para Supabase local)

### Instalação

```bash
npm install
cp .env.example .env.local
```

### Supabase local

```bash
npx supabase start
npx supabase db reset   # migrations + seed
```

Copie `API URL` e `anon key` do output de `supabase start` para `.env.local`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`SUPABASE_SERVICE_ROLE_KEY` fica só no servidor (Vercel e middleware local de Open Graph). Não use o prefixo `VITE_`.

### SMTP (recuperação de senha)

As Edge Functions `request-password-recovery` e `confirm-password-recovery` usam SMTP configurado. Para desenvolvimento local, use Mailpit/Mailhog ou outro servidor SMTP de teste:

```bash
# Exemplo com secrets locais (supabase/.env ou supabase secrets set)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=noreply@kairos.local
SMTP_SECURE=false
```

### Desenvolvimento

```bash
npm run dev
```

App disponível em `http://localhost:5173`.

### Scripts

| Script | Descrição |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run typecheck` | Verificação de tipos |
| `npm run lint` | ESLint |
| `npm run test` | Testes (Vitest) |
| `npm run deps:check` | Regras de dependência entre camadas |
| `npm run supabase:types` | Regenera tipos TypeScript do schema local |

## Leitor Musical (`apps/leitor`)

App independente para o músico individual. Plano em `plano-leitor-musical.md`. Não usa Supabase.

- `npm run leitor:dev`: roda no navegador (porta 5174). Banco e arquivos ficam no IndexedDB, só para desenvolver.
- `npm run typecheck -w @kairos/leitor`: tipos (o `npm run build` do Planner não inclui este app). Testes, lint e `deps:check` da raiz já o cobrem.
- `npm run leitor:sync`: gera o pacote e copia para o projeto Android em `apps/leitor/android`.

APK de teste, com **JDK 21** (o Gradle do projeto não roda no JDK 25 que vem no Android Studio atual):

```powershell
cd apps/leitor/android
$env:JAVA_HOME = "<pasta do JDK 21>"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew assembleDebug
```

O arquivo sai em `apps/leitor/android/app/build/outputs/apk/debug/app-debug.apk`.

## App Android

Precisa do Android Studio, de um Java 21 (Settings → Build Tools → Gradle → Download JDK) e de `.env.native.local` com `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `VITE_APP_URL` de produção.

| Script | Descrição |
|---|---|
| `npm run android:apk` | APK para instalar direto no aparelho |
| `npm run android:release` | Pacote assinado da Play Store (AAB) |
| `npm run android:keystore` | Cria a chave de envio (uma vez só) |
| `npm run android:assets` | Regera ícones, tela de abertura e imagens da loja |

O passo a passo da publicação está em [`play-store/README.md`](play-store/README.md).

## Seed de desenvolvimento

Após `npx supabase db reset`:

| Item | Valor |
|---|---|
| Organização | Orquestra Kairós (`slug: kairos`) |
| Formações | Orquestra, Big Band, Coral |
| Admin | `admin@kairos.local` / `kairos-admin` (também **platform admin** — painel em `/admin`) |

## Fluxo de teste manual (Fase 1)

1. Login com admin → `/orgs` → entrar em Kairós
2. Menu **Convites** → gerar link para Big Band → copiar URL
3. Abrir link em aba anônima → criar conta de músico → redireciona para `/kairos/agenda`
4. Segundo uso do mesmo link deve falhar
5. **Recuperar senha** em `/login/recuperar-senha` → OTP por e-mail (SMTP)
6. Trocar tema → recarregar → preferência persiste no perfil
7. Admin: upload/remover imagem da org no seletor `/orgs`
8. Platform admin: `/admin/organizacoes` — gerenciar orgs, usuários e planos

## Verificação após o deploy de segurança

Aplique as migrations de claim, plano e rate limit junto com o app e as Edge Functions. Deixe `20261027200000_private_org_assets_bucket.sql` por último, depois que o app novo e `SUPABASE_SERVICE_ROLE_KEY` na Vercel já estiverem no ar. Os arquivos no storage não são movidos nem apagados.

1. Partitura: quem não tem audiência não baixa o arquivo; quem tem baixa por URL assinada. A URL pública antiga (`/storage/v1/object/public/org-assets/.../pieces/...`) não abre mais.
2. Logo da organização aparece no convite, no cadastro de músico e no preview do WhatsApp (`/convite/:token`).
3. `get_musician_claim_preview` com UUID não retorna dados. O link novo é `/reivindicar/{token}`. `/musico/{uuid}` mostra link inválido. Admins precisam copiar o link de novo.
4. Um usuário de uma organização não consegue chamar `get_org_plan_usage` de outra.
5. Depois de várias tentativas de confirmar o código de senha, a recuperação fica bloqueada por alguns minutos.

## Avisos no celular (Web Push)

Os avisos internos (`notifications`) viram notificação no aparelho de quem ativou em **Avisos → Receber avisos neste aparelho**. O caminho é: gatilho no banco → `pg_net` → Edge Function `send-push` → serviço de push do navegador. Só funciona no build (`npm run build`), porque o service worker não existe no `npm run dev`.

**Chaves.** Rode `node scripts/generate-vapid-keys.mjs`. Ele só imprime os valores, não grava nada. Use um par para o local e **outro** para produção.

**Produção:**

1. Na Vercel: `VITE_VAPID_PUBLIC_KEY`. Depois, faça um novo deploy do app.
2. Na função: `npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=https://planner.d9digital.com PUSH_DISPATCH_SECRET=…`
3. Publique a função: `npx supabase functions deploy send-push`. Ela já está com `verify_jwt = false` no `config.toml`, porque autentica pelo cabeçalho `x-push-secret`.
4. No SQL Editor, cadastre os dois segredos no Vault:
   ```sql
   SELECT vault.create_secret('https://<ref>.supabase.co/functions/v1/send-push', 'push_dispatch_url');
   SELECT vault.create_secret('<mesmo PUSH_DISPATCH_SECRET>', 'push_dispatch_secret');
   ```
   Sem esses dois segredos, o gatilho não faz nada: os avisos continuam no sino, mas sem push.

**Local:**

- Coloque `VITE_VAPID_PUBLIC_KEY` no `.env.local` e as quatro variáveis da função em `supabase/functions/.env`. Os dois arquivos ficam fora do Git.
- No Vault, a URL é `http://supabase_kong_planner-kairos:8000/functions/v1/send-push`.
- No Windows, `supabase functions serve` pode falhar ao copiar o runtime para o container. Nesse caso, rode a função direto na imagem `edge-runtime`, na rede `supabase_network_planner-kairos`, e aponte `push_dispatch_url` para ela.

**iPhone:** só recebe com o app adicionado à tela de início (iOS 16.4+). O card explica isso a quem abre pelo Safari.

## Decisões

| Tema | Decisão |
|---|---|
| Paleta | Indigo + amber + zinc (`src/ui/theme/tokens.ts`) |
| E-mail | SMTP configurado (Edge Functions) |
| Aceite de convite | RPC Postgres (`redeem_group_invite`) após Auth signup |
| Supabase | Local via CLI; migrations em `supabase/migrations/` |

## Fase atual

**Fase 1 — IdentityAccess** concluída:

- Login, logout, guard de sessão
- Seletor de organizações com imagem ou iniciais
- Convites por formação (admin) e aceite público
- Recuperação de senha via OTP próprio (SMTP)
- Tema claro/escuro persistido no perfil
- Migrations: identity + ensemble mínimo + RLS + RPCs + storage branding

**Próximo passo:** Fase 2 — Ensemble (CRUD de músicos, partes, formações).
