# Planner Musical na Play Store

Conferido em 19/12/2026. As regras da loja mudam: confira as páginas do Google ligadas abaixo antes de enviar.

## 1. Antes de a conta sair

- [ ] **Login com Google no app.** No Supabase de produção, em Authentication → URL Configuration → Redirect URLs, adicione:
  `com.d9digital.plannermusical://auth/callback`
  Sem isso, depois do Google a pessoa cai no site, não no app.
- [ ] **Chave de envio.** Num terminal, na raiz do projeto, rode `npm run android:keystore` e escolha a senha. Guarde `android/planner-upload.jks` e a senha também fora deste computador.
- [ ] **Teste no tablet.** `npm run android:apk` gera `android/app/build/outputs/apk/debug/app-debug.apk`. Copie para o tablet, abra e permita a instalação. O roteiro de teste está no item 6.
- [ ] **Completar a política de privacidade.** Ver "Riscos de reprovação".
- [ ] **Conta para o revisor do Google.** O app exige login. Crie em produção um usuário só para isso, numa organização de demonstração, sem dados de alunos reais.
- [ ] **Capturas de tela** (celular e tablet), da organização de demonstração.

## 2. Tipo de conta

Contas **pessoais** criadas depois de 13/11/2023 precisam fazer um teste fechado com pelo menos **12 testadores inscritos por 14 dias seguidos** antes de publicar ([regra do Google](https://support.google.com/googleplay/android-developer/answer/14151465)). Fontes não oficiais dizem que contas de **organização** são dispensadas, mas pedem um número D-U-N-S, que pode demorar. Confirme no Play Console antes de escolher.

Se a conta for pessoal, já combine com 12 pessoas que usem Android.

## 3. Arquivos e comandos

| O quê | Onde |
|---|---|
| Ícone 512 × 512 | `play-store/icone-512.png` |
| Banner 1024 × 500 | `play-store/banner-1024x500.png` |
| Pacote da loja (AAB) | `npm run android:release` → `android/app/build/outputs/bundle/release/app-release.aab` |
| Regerar ícones a partir do logo | `npm run android:assets` |

O build usa `.env.native.local` (fora do Git), com o endereço e a chave pública de produção. O pacote mira o Android 16 (API 36), [exigido desde 31/08/2026](https://support.google.com/googleplay/android-developer/answer/11926878).

**A cada envio:** aumente `versionCode` (1, 2, 3…) e ajuste `versionName` em `android/app/build.gradle`.

## 4. Textos da ficha

**Nome:** Planner Musical

**Descrição curta:**
> Repertório, agenda e partituras da sua orquestra, banda, coral ou escola.

**Descrição completa:**
> O Planner Musical reúne o dia a dia do seu grupo: repertório, agenda, músicos e partituras.
>
> PARA QUEM TOCA
> • Leitor de partituras em PDF feito para tablet, com anotações, setlists e modo tela cheia
> • Partituras baixadas no aparelho, para ler sem internet
> • Metrônomo, afinador, gravador e cronômetro de estudo
> • Agenda de ensaios, apresentações e aulas, com o programa de cada evento
>
> PARA QUEM ORGANIZA
> • Repertório com partes e áudios, separado por categoria e tema
> • Cadastro de músicos, grupos, naipes e partes
> • Tarefas de estudo com entrega dos alunos
> • Controle e empréstimo de instrumentos
>
> Para usar, sua organização precisa ter uma conta no Planner Musical ou você precisa receber um convite.

**Categoria:** Música e áudio. **Site:** https://planner.d9digital.com
**Política de privacidade:** https://planner.d9digital.com/privacidade
**Exclusão de conta:** https://planner.d9digital.com/excluir-conta

## 5. Formulário de segurança dos dados (rascunho)

Baseado no que o app faz hoje. Revise antes de enviar: a declaração é de responsabilidade do titular da conta.

| Dado | Coletado | Para quê |
|---|---|---|
| Nome, e-mail, telefone | Sim | Conta e funcionamento do app |
| Outros dados pessoais (nascimento, CPF) | Sim, quando a organização informa | Funcionamento do app |
| Fotos (instrumentos, imagem da organização) | Sim, opcional | Funcionamento do app |
| Gravações de voz ou som | Sim, só quando o aluno entrega uma tarefa | Funcionamento do app |
| Arquivos e documentos (partituras) | Sim | Funcionamento do app |
| Localização, contatos, publicidade, análise de uso | Não | — |

- Dados criptografados em trânsito: **sim**. A pessoa pode pedir exclusão: **sim**.
- O som do afinador e as gravações de estudo não entregues ficam no aparelho.
- Permissão de microfone: usada no afinador e no gravador, pedida só ao abrir um deles.
- Anúncios: **não**.

## 6. Teste no tablet

1. Entrar com e-mail e senha e, depois do ajuste no Supabase, com Google.
2. Abrir uma partitura grande, anotar com a caneta, sair e voltar.
3. Baixar partituras, ligar o modo avião, fechar e reabrir o app.
4. Afinador e gravador com instrumento de verdade.
5. Compartilhar, baixar e imprimir uma partitura.
6. Girar o tablet e usar o botão voltar em várias telas.

## 7. Riscos de reprovação

- **Cobrança (resolvido).** Fica só no site: o app não mostra valor, chave Pix nem convite para contratar. Mantenha assim em telas novas (`useDevice().isNative`). O painel `/admin`, só do operador da plataforma, continua com a área de cobrança.
- **Política de privacidade incompleta.** Ela não cita as gravações de áudio entregues em tarefas, as fotos nem o uso do microfone. O formulário da loja e a política precisam dizer a mesma coisa.
- **Menores de idade.** Os alunos podem ser crianças. Declarar público infantil ativa as regras de Famílias da loja; não declarar, tendo crianças entre os usuários, também é problema. Decida junto com `plano-protecao-menores.md`, com orientação jurídica.

## 8. Fica para depois da publicação

- **Notificações no app da loja.** Dependem do Firebase. Até lá, o app avisa que elas chegam em breve; no PWA já funcionam.
- **Convites abrindo direto no app.** Dependem da impressão digital da chave que o Google gera ao criar o app no Play Console. Até lá, abrem no navegador.
