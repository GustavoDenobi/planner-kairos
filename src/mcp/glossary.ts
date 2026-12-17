/** Texto curto repetido nas descrições das ferramentas que falam de formação. */
export const ENSEMBLE_TERMS_SHORT =
  'Formação = o conjunto (orquestra, coral, turma). Naipe = grupo de PESSOAS dentro da formação ' +
  '(metais, sopranos). Parte = o que se toca ou canta (trombone, soprano). Divisão = cadeira na ' +
  'partitura (trombone 1, 2, 3). Na orquestra naipe ≠ parte ("madeiras" ≠ "flauta"); no coral ' +
  'costumam coincidir.';

export const GLOSSARY_MARKDOWN = `# Glossário do Planner Musical

O Planner Musical organiza orquestras, corais, bandas e escolas de música. Termos usados nas respostas:

## Pessoas e música

| Termo | O que é | Exemplos |
|---|---|---|
| **Formação** (group) | O conjunto que ensaia e se apresenta | Orquestra titular, Coral juvenil, Turma de violino |
| **Naipe** (section) | Grupo de **pessoas** dentro de uma formação | Cordas, Metais, Sopranos |
| **Parte** (part) | O que se toca ou canta | Violino, Trombone, Soprano |
| **Divisão** (part division) | A cadeira na partitura, dentro de uma parte | Trombone 1, 2, 3 |
| **Músico** | Pessoa cadastrada na organização | — |
| **Atribuição** | Um músico numa formação, com naipe, parte e papel musical | — |

Na orquestra, naipe e parte são coisas diferentes ("madeiras" é naipe, "flauta" é parte). No coral costumam coincidir ("sopranos" / "soprano").

## Papéis

- **Papel de acesso** (no sistema): owner, admin ou member. Só owner e admin usam este conector.
- **Papel musical** (na formação): member (músico), section_lead (chefe de naipe), conductor (regente/maestro), teacher (professor).

## Repertório

- **Obra / peça**: uma música do acervo, com categoria, temas, compositor e arquivos.
- **Arquivo**: partitura (PDF) ou áudio da obra, ligado às partes que o usam.
- **Sumário**: marcações dentro de um arquivo (movimentos, números, trechos) com página inicial e final.
- **Execução**: item de programa marcado como *tocado* em um evento não cancelado.

## Agenda

- **Evento**: ensaio, apresentação, aula ou especial, com data, local, formações e músicos convidados.
- **Programa**: a lista de obras de um evento, em ordem; cada item pode apontar um trecho do sumário.
- **Ausência**: músico marcado como ausente num evento. Quem não foi marcado é contado como presente.

## O que este conector não mostra

Telefone, e-mail, data de nascimento e observações dos músicos; tarefas e gravações de estudo dos alunos; os arquivos de partitura e áudio; membros, convites, plano e cobrança. O conector só lê: não cria, altera nem apaga nada.
`;
