# Plano: offline first

O app sempre abre com o que está salvo no aparelho, na hora. Depois tenta falar com o servidor e, se algo mudou, atualiza a tela sem atrapalhar quem está usando.

Vale para o Planner Musical (PWA e app nativo). O Leitor Musical já guarda tudo no aparelho e fica fora.

## Decisões já tomadas (dezembro de 2026)

- O indicador de conexão é um **círculo colorido**, sem ícone de nuvem.
- A conexão é detectada por um **ping** simples, não pelo "online" do navegador.
- **O que não tira nada do lugar entra sozinho; o que tira espera o usuário.**

## Situação atual

- `navigator.onLine` decide quase tudo, por `isBrowserOnline()` e `useOnlineStatus()`, em mais de 30 arquivos. Em Wi-Fi sem internet ele responde "online".
- Em modo avião o app já abre na hora (commit `fe18de0`). Em Wi-Fi sem internet, com o login vencido, ele espera uns 25 s e cai na tela de login.
- Há cópia local de identidade, setlists, partituras, agenda (da semana atual até 90 dias à frente), músicos e grupos. Anotações, sumário e atalhos têm fila de envio.
- As telas escolhem **ou** servidor **ou** cópia. Com conexão, a cópia só aparece se a consulta falhar.
- A cópia da agenda só é refeita quando o período guardado muda (`useAutoCacheAgenda`). Uma alteração feita no meio do dia pode não chegar à cópia.

---

## Etapa 1: conexão e abertura

### 1.1 Estado único de conexão

Um serviço fora do React, com um hook para as telas. Três estados:

| Estado | Quando |
|---|---|
| `connecting` | Ao abrir, e enquanto um ping está em andamento depois de uma queda |
| `online` | O servidor respondeu ao ping ou a qualquer chamada |
| `offline` | O navegador diz que não há rede, ou o servidor não respondeu |

`isBrowserOnline()` e `useOnlineStatus()` passam a ler esse serviço. Assim as telas atuais ganham a detecção correta sem serem reescritas de uma vez. Em `connecting`, os dois respondem "offline": a tela usa a cópia e não espera a rede.

### 1.2 Ping

- Vai ao Supabase (`/auth/v1/health`), onde estão os dados, e não ao site.
- Confere o conteúdo da resposta, não só o status.
- Limite de 4 s. Sem cache.
- **Quando roda:** ao abrir, ao voltar para o app, nos eventos `online`/`offline` do navegador e quando uma chamada falha por rede.
- **Offline:** tenta de novo em 5 s, 15 s, 30 s e depois a cada 60 s, só com o app visível.
- **Online:** não há ping periódico. Um `fetch` próprio no cliente do Supabase avisa o serviço: resposta recebida confirma a conexão; falha de rede dispara um ping.
- Uma falha isolada não derruba o estado. Só o ping que falha em seguida muda para `offline`, para o círculo não piscar em rede instável.

### 1.3 Abertura

1. Espera o ping por até 0,5 s: com rede boa o app já abre conectado, sem trocar a tela logo depois. Passado esse tempo, lê a cópia de identidade e abre o app. (Rever na Etapa 2, quando as telas mostrarem a cópia primeiro.)
2. Em segundo plano: ping, sessão, termos e organizações.
3. Só vai para o login se não houver cópia ou se o servidor **recusar** a sessão. Falta de resposta nunca desloga.

Pontos de atenção:

- `AuthGateway.getSession()` hoje devolve `null` tanto para sessão recusada quanto para falha de rede. Precisa distinguir os dois casos, e `onAuthStateChange` também.
- A cópia de identidade só vale se for do mesmo usuário da sessão guardada. Sair da conta continua apagando tudo.
- Aceite de termos pendente aparece quando a resposta chega, mas nunca por cima de uma partitura aberta: espera a saída do leitor.
- Links de convite, login e conexão de IA continuam exigindo o servidor.

### 1.4 Indicador

Círculo preenchido de uns 10 px, com área de toque normal (44 px no celular).

| Estado | Cor | Movimento |
|---|---|---|
| Conectado | Verde | Parado |
| Conectando | Âmbar | Pulsa devagar (parado com "reduzir movimento") |
| Sem conexão | Cinza | Parado |

- **Celular:** no cabeçalho, ao lado do sino (`MobileHeader`).
- **Desktop:** na barra lateral, junto do usuário, aberta ou recolhida (`Sidebar`).
- **Leitor:** junto com a barra superior, no lugar do `OfflineIndicator`.
- **Ao tocar:** painel com o estado por escrito, a última sincronização, quantas alterações faltam enviar e o botão "Tentar agora". O estado também vai no `aria-label`, porque só a cor não basta.

A faixa "Sem conexão" (`OfflineBanner`) sai do layout. As telas sem cópia mantêm a mensagem própria.

### Pronto quando

- Com token vencido, o app abre pela cópia em menos de 1 s nos três casos: modo avião, rede que recusa e rede que não responde.
- Ninguém vai para o login por falta de rede, e sessão revogada ainda leva ao login.
- O círculo volta a verde sozinho quando a internet retorna, e a fila de anotações é enviada.

---

## Etapa 2: telas com cópia primeiro

### 2.1 Peça única

Um hook compartilhado (nome provisório `useLocalFirst`) usado por todas as telas:

1. Lê a cópia e mostra.
2. Com conexão, faz a consulta normal.
3. Compara.
4. Salva a resposta na cópia.
5. Aplica ou avisa.

Cada tela informa: como ler, como buscar, como salvar, a chave de cada item e o que é mudança importante. Sem cópia, mostra o carregamento de hoje.

### 2.2 Como saber se mudou

- A comparação é por item (`id`) e por conteúdo. `updated_at` sozinho não serve: mudar o programa de um evento pode não mexer na data do evento.
- Os dois lados precisam ter o mesmo filtro e período. Na agenda, compara-se a lista **já filtrada** que a tela mostraria.
- Ficam fora: links temporários de arquivos e horários de sincronização.
- O resultado é: igual, ou a lista do que entrou, saiu, mudou de posição ou teve campos alterados.
- Resposta atrasada de um filtro anterior é descartada.
- Alteração local ainda na fila vence a resposta do servidor até ser enviada.

### 2.3 Como avisar

| Situação | O que acontece |
|---|---|
| Nada mudou | Nada na tela; só atualiza o horário da sincronização |
| Texto mudou no mesmo lugar | Troca na hora, com destaque suave de 2 s |
| Itens entraram, saíram ou mudaram de ordem | Aviso flutuante no topo: "Agenda atualizada · Mostrar" |
| Usuário ainda não tocou nem rolou a tela | Aplica direto, sem aviso |
| Formulário aberto | Não mexe no que foi digitado; avisa antes de salvar se o original mudou |
| Partitura aberta | Nunca troca durante a leitura; avisa ao sair ou quando a barra aparecer |
| Item aberto foi excluído | Mantém na tela, com "Este evento foi removido" e o botão de voltar |

Regras do aviso:

- É preenchido e flutua sobre o conteúdo, sem empurrar nada.
- Só existe um por vez; novas mudanças atualizam o mesmo.
- Não bloqueia e não some sozinho. Quem ignorar recebe os dados novos ao sair da tela e voltar.
- "Mostrar" aplica tudo, preserva a posição de rolagem e destaca o que mudou.
- Quando há mudança importante, o aviso diz qual: "Ensaio de hoje: 19h → 20h". Na agenda, são importantes horário, local e cancelamento de eventos dos próximos 7 dias.
- Alteração feita pelo próprio usuário neste aparelho não gera aviso.

### 2.4 Ordem das telas

1. **Agenda.** É onde um dado velho causa mais problema. Serve de piloto: as outras só começam depois da aprovação no uso real.
2. Detalhe do evento.
3. Setlists e edição de setlist.
4. Músicos e grupos.

### Pronto quando (por tela)

- Mostra a cópia sem passar por "Carregando…".
- Resposta igual não causa nenhuma mudança visível.
- Cada linha da tabela 2.3 que se aplica à tela tem teste.
- Depois de uma atualização, a cópia local tem os dados novos.

---

## Fora deste plano

- **Edição offline** de eventos, setlists e cadastros: traz conflito entre aparelhos e pede decisão própria. Continua offline só o que já funciona assim (anotações, sumário e atalhos).
- **Início, repertório, tarefas e instrumentos offline:** hoje não têm cópia. Avaliar depois da Etapa 2.
- **Atualização em tempo real** com a tela aberta: a consulta acontece ao abrir a tela, ao voltar para o app e ao reconectar.

## Riscos

- **Acesso revogado:** quem sai de uma organização ainda vê os dados salvos até o aparelho se conectar. Já é assim hoje. Ao reconectar, a cópia daquela organização deve ser apagada.
- **Dado velho com cara de novo:** por isso o painel do círculo mostra o horário da última sincronização.
- **Etapa 1 mexe no login:** publicar separada da Etapa 2 e testar em aparelho real antes.
- **Duas fontes durante a transição:** telas ainda não migradas seguem o modelo atual, já com a detecção nova.

## Em aberto

1. Na agenda, quais outras mudanças merecem ser ditas por extenso (programa, traje, observações)?
2. O círculo verde fica sempre visível ou some depois de conectado? Proposta: sempre visível, para o lugar dele ser conhecido.
