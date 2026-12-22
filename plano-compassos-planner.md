# Plano: compassos e leitura linha a linha no Planner

Levar ao Planner o que o commit `55166b3` deu ao Leitor Musical: leitura linha a linha, compassos numerados, ajuste à mão, saltos e avanço automático com o metrônomo. O código passa a ser um só para os dois apps.

## Situação atual

| Parte | Onde está | No Planner |
|---|---|---|
| Detecção de sistemas e barras, numeração, ordem de execução | `packages/reader/src/render` | Disponível, sem uso |
| Modo linha a linha, zoom da linha, editor de compassos | `packages/reader/src/ui` e `viewport` | Desligado (`lineModeAvailable`) |
| Barra reorganizada, painel de modo de leitura, BPM digitável, fim do acento duplo | `packages/reader` e `packages/tools` | **Já chegou** pelo código compartilhado |
| Avanço automático, compasso tocando, botões de salto, escolha da passada, configurações | `apps/leitor/src/reader` | Falta |
| A lógica que liga tudo (mapa, saltos, ponto de partida) | Dentro de `ScoreView.tsx` | Falta |
| Ajustes salvos | `localStorage` do Leitor, por arquivo | Falta: precisa de servidor, permissão e cópia offline |

A maior parte do trabalho está em salvar e compartilhar os ajustes, não na tela.

## Decisões

1. **O ajuste é da partitura, não da pessoa.** (Confirmado em 22/12/2026.) Quem pode editar o sumário ajusta os compassos, e todos que abrem o arquivo recebem o resultado. É a mesma regra do banco (`can_manage_piece_file_toc_entries`): owner, admin, professor do grupo e chefe de naipe da parte.
2. **Preferências são de cada um**, no aparelho: modo de leitura, linhas por toque e antecipação do avanço.
3. **Cada PDF tem os seus compassos.** Copiar andamentos e saltos de uma parte para outra fica para depois.
4. **O avanço nunca troca de obra.** No fim da peça o metrônomo para, também no setlist.
5. **Sem permissão de editar, tudo funciona menos o ajuste.** O botão Compassos só aparece para quem pode ajustar.

---

## Etapa 1: um código só (feita em 22/12/2026)

Nada muda para quem usa os apps.

- Criar `packages/reader/src/measures` e mover para lá `useAutoAdvance`, `AutoAdvanceProgress`, `MeasureLayer`, `JumpButtons`, `JumpPickBar`, `PassChoiceModal` e `LineReadingSettingsModal`.
- Tirar de `ScoreView.tsx` a lógica de compassos e pôr num hook, `useMeasureReading`. Ele recebe o leitor, o metrônomo, o sumário e onde salvar; devolve o que vai em cada slot.
- O pacote do leitor não depende do de ferramentas. O hook declara só o que precisa do metrônomo (tempos, BPM, parar, ouvir cada tempo), sem importar `@kairos/tools`.
- Transformar `useSystemLayout` em funções puras sobre um documento de ajustes, com o armazenamento injetado. O Leitor continua no `localStorage` nesta etapa.
- Separar a sequência do avanço (contagem, antecipação, troca de compasso, fim) numa função pura. Hoje ela não tem teste.
- **Corrigir junto:** quando a partitura muda o andamento, o avanço grava esse BPM como preferência do usuário. Deve valer só enquanto toca.
- Corrigido também: ao preparar os tempos do compasso seguinte, o avanço alongava o compasso atual quando ele não tinha tempos marcados. E fechar o metrônomo pela barra de ferramentas agora para o som.

**Pronto quando:** o Leitor se comporta igual, `ScoreView.tsx` só monta as peças e há testes do avanço com repetição, casas, anacruse, pausa de vários compassos e antecipação.

## Etapa 2: leitura no Planner (feita em 22/12/2026)

- Em `PdfViewer.tsx`: ligar o modo linha a linha, criar o metrônomo no leitor e passá-lo à `MetronomeBar`, e montar as peças da etapa 1. Vale para a obra e para o setlist, que usam o mesmo componente.
- Preferências: `loadPdfReaderPreferences` descarta campos que não conhece. Sem incluir `lineByLine` e `lineStep` na leitura e no adaptador, o modo se perderia ao reabrir.
- **Liberação gradual:** páginas bloqueadas contam na numeração, mas o avanço para antes delas e nenhum salto leva até elas.
- **Setlist:** "D.C." parte do item do sumário que está na tela, então respeita o trecho aberto.
- Separar "pode ler linha a linha" de "pode ajustar": hoje a mesma opção liga as duas coisas.

**Pronto quando:** com a detecção automática, dá para ler e avançar com o metrônomo na obra, no setlist e em tela cheia, com anotações, gravador e áudio funcionando como antes.

Esta etapa fica em `dev`. Publicar só com a 3, porque uma detecção errada ainda não teria como ser corrigida.

## Etapa 3: salvar e compartilhar (feita em 22/12/2026; a migração ainda não foi para produção)

### Banco

Tabela `piece_file_measure_layouts`, uma linha por arquivo: organização, arquivo, `layout` (JSON), `revision`, quem alterou e quando. O JSON guarda divisões, barras, mudanças por compasso e saltos, com número de versão do formato.

Uma linha por arquivo, e não por compasso, porque os saltos ligam páginas diferentes e tudo precisa mudar junto. Leitura para quem acessa o arquivo; escrita pela regra do sumário.

### Página ajustada fica congelada

Os ajustes apontam para "página, sistema, compasso", e essa posição vem da detecção. Se o detector melhorar, ou se dois aparelhos rodarem versões diferentes, um salto pode cair no compasso errado.

Por isso, ao salvar qualquer ajuste numa página, gravam-se também **todas as divisões e barras dela**. O mesmo vale para a página de destino de um salto. Páginas sem ajuste continuam automáticas.

### Offline e conflito

- Cópia no aparelho (Dexie, versão 13) e fila de envio, como o sumário. A fila guarda só o último estado de cada arquivo.
- Incluir no download de setlist para uso offline, na sincronização e na limpeza ao sair da conta.
- O envio leva a `revision` de partida. Se outra pessoa salvou antes, o app busca a versão nova, reaplica as páginas alteradas aqui e envia de novo. Na mesma página, vale o último envio.
- Com a partitura aberta, uma versão nova não entra sozinha: aparece ao reabrir, como no plano offline.

### Tela

- Ligar o `SystemBandsEditor` com a permissão, na obra e no setlist.
- Criar ou tirar item do sumário pelo editor só na obra. O leitor do setlist não edita sumário hoje. **Atenção:** tirar um item também afeta lições liberadas, tarefas e programas ligados a ele; pedir confirmação.
- Falha ao salvar aparece para o usuário.

**Pronto quando:** um professor ajusta num aparelho e o aluno vê em outro; o ajuste feito offline é enviado ao reconectar; o aluno não consegue gravar nem direto pela API (teste SQL de permissão, como os de `supabase/tests`).

## Etapa 4: Leitor Musical com armazenamento definitivo (feita em 22/12/2026)

- Levar os ajustes do `localStorage` para o SQLite, no mesmo formato, e incluí-los no backup.
- Importar uma vez o que já foi ajustado no aparelho.

Não bloqueia o Planner, mas convém fazer antes de mais gente usar o Leitor: hoje o sistema pode apagar os ajustes, e o backup não os leva.

---

## Etapa 5: processamento sob demanda (feita em 22/12/2026)

Nada é analisado sozinho. O leitor só procura sistemas e barras quando o usuário pede.

- **Quando pede:** ao escolher "Linha a linha", ligar o avanço automático ou abrir Compassos num arquivo ainda não processado. Uma janela mostra o progresso; Cancelar descarta tudo e volta. No fim, mensagem de sucesso com OK.
- **Onde fica:** no mesmo registro dos ajustes (`layout.systems`), em números inteiros. Vale a mesma permissão, cópia offline e backup, sem tabela nova. O método Suzuki de 25 páginas ocupa 6 KB.
- **Quem processa no Planner:** quem já edita o sumário (admin, regente ou professor do grupo, chefe de naipe). Os outros usam o mapa pronto; se ele não existe, veem um aviso.
- **Reprocessar:** só a página, no botão do topo dela em Compassos (descarta os ajustes dela), ou o arquivo todo, na engrenagem (mantém as páginas ajustadas, salvo se o usuário desmarcar).
- **Gravação:** automática depois de uma pausa (5 s no Planner, 0,8 s no Leitor), e na hora ao mudar de página, concluir, sair ou esconder o app.

---

## Etapa 6: páginas ignoradas (feita em 22/12/2026)

Antes de processar um arquivo com mais de 3 páginas, o usuário desmarca as que não têm música.

- **Seleção:** miniaturas desenhadas só quando aparecem, "Ignorar até a N", "Ignorar da N em diante" e, se o Sumário começa depois da página 1, "Ignorar páginas 1 a N (antes do Sumário)".
- **Onde fica:** `layout.systems[página] = null`. Página ignorada não tem linhas nem compassos, e a leitura passa por ela normalmente.
- **Depois:** em Compassos, o menu da linha tem "Ignorar esta página" e o topo da página mostra "Página N ignorada · Processar". Reprocessar o arquivo abre a seleção como ficou.
- **Para depois, se fizer falta:** sugestão das páginas por IA junto com a do Sumário, só no Planner.

## Etapa 7: barra do metrônomo e ajudas animadas (feita em 22/12/2026)

- **Barra do metrônomo:** só play, andamento e "Rolagem automática" (switch, "?" e engrenagem). Andamento, tempos por compasso e toque no ritmo ficam numa janela, com nome em cada campo; a página Ferramentas mostra o mesmo painel aberto.
- **Barra do afinador:** mesmo padrão: um botão com a referência e a transposição abre a janela "Afinador" (`TunerSettings`, também aberta em Ferramentas); o ponteiro tem a faixa do afinado e diz quanto subir ou descer.
- **Nome:** o que era "Avanço: manual/auto" agora se chama "Rolagem automática". A engrenagem dela tem a antecipação e o ponto de início; a da leitura linha a linha tem as linhas por toque e o reprocessamento.
- **Ajudas:** "?" padrão (`FieldHelp`) com animação nos modos de leitura, em "Detectar conteúdo" e na rolagem automática (`ReaderHelp.tsx`).

## Etapa 8: barra do leitor (feita em 22/12/2026)

- **Sumário na barra de cima**, ao lado do modo de leitura; o separador saiu. Anotando, o Sumário fica na barra de páginas, porque a de cima vira a de ferramentas.
- **Engrenagem e Compassos dentro do "Linha a linha"**, no mesmo bloco (slot `lineReading`), porque os dois só valem nesse modo.
- **Ajuste de compassos:** divisórias e barras tracejadas, com 2 px; a barra vai de uma divisória à outra. O arrastar e o menu da linha ficam lado a lado e seguem a borda da tela (`sticky`). O zoom do ajuste também cabe a pauta mais larga.
- **Envio dos compassos:** se o servidor perdeu o registro do arquivo, a cópia do aparelho é enviada como nova.
- **Atalhos de navegação saíram dos dois apps:** os saltos dos compassos fazem o mesmo. Os dados continuam no banco, porque programas e setlists antigos podem apontar para um atalho como trecho; esses continuam abrindo no lugar certo.

---

## Ordem de publicação

Cada etapa em commit próprio, com testes e conferência no navegador. Na 3, a migração vai antes do app. Uma versão antiga do Planner ignora a tabela nova.

## Riscos

- **Métodos e grades longas:** o processamento passa por todas as páginas uma vez, com progresso e cancelamento. Falta medir num tablet com um método de mais de 200 páginas.
- **Partituras escaneadas ou tortas:** a detecção erra mais, e páginas só de texto podem ganhar linhas e compassos que não existem. Separar umas dez partituras reais do acervo e conferir antes de publicar.
- **Setlist troca de obra recriando o leitor:** o metrônomo para na troca. Mantido assim.
- **Arquivo substituído por outro upload:** é outro arquivo e começa sem ajustes, como já acontece com o sumário.

## Fora deste plano

- Copiar compassos entre partes da mesma obra.
- Ajuste pessoal por músico.
- Usar número de compasso em tarefas, anotações e programa ("do 12 ao 28"). Passa a ser possível depois da etapa 3.

## Etapa 9 — Trechos por compasso (2026-12-22)

- Programação do evento e tarefa ganharam o escopo "Selecionar compassos" (de/até), dentro do item do Sumário quando a partitura tem um. No método com lições em lista, cada lição marcada pode ser limitada a compassos.
- Grava os números dos compassos e as páginas deles: a liberação de lições continua valendo, e o trecho abre na página se os compassos forem apagados. Item do Sumário apagado: fica só a página.
- O leitor abre na linha do primeiro compasso, marca o trecho e a rolagem automática começa nele. O setlist gerado do evento leva os compassos; o editor de setlist mostra e preserva.
- Migração `20261222150000_excerpt_measures.sql`: precisa ir para produção **antes** da publicação (as leituras já pedem as colunas novas).
- Fica para depois: escolher compassos no editor de setlist e tocando na partitura.
