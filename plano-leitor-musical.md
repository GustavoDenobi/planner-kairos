# Leitor Musical: plano

App independente para o músico individual: repertório próprio, partituras, anotações, ferramentas e setlists. Android primeiro, iOS depois. Não troca dados com o Planner, mas precisa parecer o mesmo produto.

## Princípios

1. **Mesma experiência.** O que aparece nos dois apps sai do mesmo código, não de uma cópia. Nomes, ícones, cores e posição dos botões são os do Planner.
2. **Funciona sem internet e sem conta.** Tudo fica no aparelho.
3. **O Planner não para.** Cada extração mantém o Planner funcionando, com testes e conferência no navegador, em commit próprio.

## Estrutura

```
src/                  Planner (fica onde está)
packages/reader/      leitor, com sumário e atalhos (pronto)
packages/ui/          pronto: tema, ícones, Modal, Tabs, Toast, lista ordenável, barras de navegação, moldura do leitor
packages/tools/       pronto: metrônomo, afinador, gravador, cronômetro
apps/leitor/          o app, com projeto Android próprio (fases 2 a 6 prontas)
```

O Planner continua na raiz: movê-lo para `apps/` mexeria no deploy sem ganho agora.

## Telas

| Aba | Conteúdo | Origem |
| --- | --- | --- |
| Repertório | Obras com título, compositor, categoria e arquivos (PDF e áudio); busca e filtros | Visual do Planner, tela nova |
| Setlist | Criar, ordenar e tocar em sequência | Visual do Planner, tela nova; cabeçalho e lista de itens do leitor em `packages/reader` |
| Ferramentas | Metrônomo, afinador, gravador, cronômetro; gravador também na tela da obra | Compartilhado |
| Leitor | Partitura, anotações, sumário, atalhos, ferramentas na barra | Compartilhado |

Saem Agenda, Tarefas, Músicos, Grupos, Partes e Instrumentos, além de permissões, naipes e camadas dirigidas. As telas de repertório e setlist do Planner são presas a organização, partes e eventos; por isso são refeitas menores, com os mesmos componentes visuais.

## Dados

- **Arquivos:** copiados para a pasta privada do app. Abrem offline e não dependem de o original continuar existindo.
- **Cadastro e anotações:** banco SQLite do aparelho. O armazenamento do navegador embutido (usado no cache do Planner) pode ser apagado pelo sistema, sobretudo no iOS. No Planner isso é só cache; aqui seria a única cópia.
- **Importação:** seletor de arquivos do sistema, que já mostra o Google Drive quando o app dele está instalado, sem login próprio. E também "Compartilhar com" e "Abrir com" a partir de outros apps.
- **Backup:** um arquivo único (ZIP comum, até 4 GB) com o banco e os arquivos, salvo onde o usuário escolher. Restaurar substitui o acervo inteiro; se falhar no meio, nada muda. Tabela nova com conteúdo do usuário entra em `BACKUP_TABLES`.

## Fases

1. **Base compartilhada.** Criar `packages/ui` e `packages/tools` e fazer o Planner usá-los. Nada muda para quem usa o Planner.
2. **App no aparelho.** `apps/leitor` com as abas, o tema e o projeto Android. Prova técnica no tablet: importar um PDF, abrir, anotar, reabrir; microfone e compartilhamento.
3. **Repertório.** Obras, vários arquivos, importação em lote, busca, categorias, "Compartilhar com".
4. **Leitor completo.** Sumário e atalhos no pacote, áudio da obra, exportar e compartilhar com anotações.
5. **Setlists.** Criar, ordenar, trecho de páginas, tocar em sequência.
6. **Ferramentas.** Aba própria e gravações ligadas à obra: a tela da obra grava e lista as dela, e a gravação abre a partitura na página em que começou.
7. **Backup e publicação.** Prontos: exportar e importar, ícone e política de privacidade (`npm run leitor:assets` gera os ícones e a página pública a partir do desenho e de `apps/leitor/src/legal/privacidade.md`). O teste fechado na Play Store sai todo gratuito; o premium fica para depois de ouvir os testadores. A ficha, as imagens e o passo a passo estão em `apps/leitor/loja/`. Falta criar a chave de envio, publicar a página da política e enviar o pacote.

## Riscos

- **Recursos de navegador que não existem no app nativo.** Compartilhar, baixar e imprimir usam funções da web; no Android embutido precisam de plugins.
- **Microfone.** O projeto Android atual só declara a permissão de internet. Afinador e gravador precisam da permissão de áudio.
- **Gravar com o app fora da tela.** O Android silencia o microfone de apps em segundo plano. A tela fica ligada durante a gravação, mas sair do app a interrompe ou a deixa muda; resolver exige um serviço nativo.
- **Atraso do áudio e da caneta** variam por aparelho. Medir no tablet já na fase 2.
- **iOS** exige um Mac e conta de desenvolvedor Apple. As escolhas acima já consideram o iOS.

## Decisões

Tomadas em dezembro de 2026:

- **Sem sincronização no início.** Ela virá só na futura versão premium. Até lá, backup por arquivo. O banco local já nasce com IDs únicos e datas de alteração, para a sincronização poder ser acrescentada depois.
- **Nome:** Leitor Musical. ID do app: `com.d9digital.leitormusical` (não pode mudar depois de publicado).

Em aberto, antes da fase 7: o que fica na versão gratuita e o que é premium, e o modelo de cobrança.
