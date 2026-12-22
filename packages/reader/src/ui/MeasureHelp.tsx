import { FieldHelp } from "@kairos/ui/FieldHelp";
import {
  HelpArrow,
  HelpDemoItem,
  HelpDemoList,
  HelpSheet,
  HelpStep,
  HelpText,
} from "@kairos/ui/HelpDemo";

/** Fila de compassos numerados; `order` é a sequência em que a leitura passa por eles. */
function MeasuresDemo({
  labels,
  order,
  jump,
  end,
}: {
  labels: string[];
  order: number[];
  /** Arco do salto: do fim de um compasso ao começo de outro. */
  jump: { from: number; to: number; label: string };
  /** Compasso em que a música acaba. */
  end?: number;
}) {
  const width = 104 / labels.length;
  const x = (index: number) => 8 + index * width;
  const from = x(jump.from) + width - 3;
  const to = x(jump.to) + 4;
  return (
    <>
      {labels.map((label, index) => (
        <g key={index}>
          <rect x={x(index)} y="38" width={width} height="22" className="fill-surface stroke-muted/60" />
          <HelpText x={x(index) + width / 2} y={49.5}>
            {label}
          </HelpText>
          {index === end ? (
            <HelpText x={x(index) + width / 2} y={70} size={7}>
              Fine
            </HelpText>
          ) : null}
        </g>
      ))}
      {order.map((measure, step) => (
        <HelpStep key={step} at={step} kind="flash">
          <rect x={x(measure)} y="38" width={width} height="22" className="fill-primary/40" />
        </HelpStep>
      ))}
      <path
        d={`M${from} 35C${from} 16 ${to} 16 ${to} 34m-3-4l3 4 4-3`}
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary"
      />
      <HelpText x={(from + to) / 2} y={12} size={7}>
        {jump.label}
      </HelpText>
    </>
  );
}

/** Voltas e saltos: como dizer ao leitor o que a partitura manda repetir. */
export function JumpsHelp() {
  return (
    <FieldHelp demo label="Voltas e saltos">
      <HelpDemoList note="O salto acontece ao terminar o compasso, na vez escolhida. Serve também para D.S. e Coda.">
        <HelpDemoItem
          title="Ritornello"
          demo={
            <MeasuresDemo
              labels={["1", "2", "3"]}
              order={[0, 1, 0, 1, 2]}
              jump={{ from: 1, to: 0, label: "1ª vez" }}
            />
          }
        >
          No compasso que repete, salto na 1ª vez para onde a repetição começa.
        </HelpDemoItem>
        <HelpDemoItem
          title="Casas 1 e 2"
          demo={
            <MeasuresDemo
              labels={["1", "casa 1", "casa 2"]}
              order={[0, 1, 0, 2]}
              jump={{ from: 0, to: 2, label: "2ª vez" }}
            />
          }
        >
          Além da volta no fim da casa 1, salto na 2ª vez do compasso anterior para a casa 2.
        </HelpDemoItem>
        <HelpDemoItem
          title="D.C. al Fine"
          demo={
            <MeasuresDemo
              labels={["1", "2", "3"]}
              order={[0, 1, 2, 0, 1]}
              jump={{ from: 2, to: 0, label: "1ª vez" }}
              end={1}
            />
          }
        >
          No último, salto na 1ª vez para o início. No Fine, salto na 2ª vez para “Fim”.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Tempos e andamento valem dali em diante, até a próxima mudança. */
export function MeasureInheritHelp({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <FieldHelp demo label={label}>
      <HelpDemoList>
        <HelpDemoItem
          title="Vale dali em diante"
          demo={[0, 1, 2, 3].map((index) => (
            <g key={index}>
              <rect x={8 + index * 26} y="30" width="26" height="24" className="fill-surface stroke-muted/60" />
              {index === 0 ? (
                <HelpText x={21} y={42.5}>
                  {before}
                </HelpText>
              ) : (
                <HelpStep at={index}>
                  <rect
                    x={8 + index * 26}
                    y="30"
                    width="26"
                    height="24"
                    className={index === 1 ? "fill-primary" : "fill-primary/25"}
                  />
                  <HelpText
                    x={21 + index * 26}
                    y={42.5}
                    className={index === 1 ? "fill-white" : "fill-text"}
                  >
                    {after}
                  </HelpText>
                </HelpStep>
              )}
            </g>
          ))}
        >
          Marque só no compasso em que muda. Os seguintes acompanham, até a próxima mudança.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function PickupHelp() {
  return (
    <FieldHelp demo label="Anacruse">
      <HelpDemoList>
        <HelpDemoItem
          title="O compasso 0"
          demo={[0, 1, 2].map((number) => {
            const x = number === 0 ? 8 : 26 + (number - 1) * 43;
            const width = number === 0 ? 18 : 43;
            return (
              <g key={number}>
                <rect x={x} y="28" width={width} height="26" className="fill-surface stroke-muted/60" />
                {(number === 0 ? [0] : [0, 1, 2, 3]).map((note) => (
                  <circle key={note} cx={x + 8 + note * 9} cy="41" r="2.6" className="fill-muted" />
                ))}
                <HelpStep at={number + 1}>
                  <HelpText x={x + width / 2} y={66} size={10} className="fill-primary">
                    {number}
                  </HelpText>
                </HelpStep>
              </g>
            );
          })}
        >
          Notas antes do primeiro compasso completo. Contam como 0, e o compasso 1 é o seguinte.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function LongRestHelp() {
  return (
    <FieldHelp demo label="Pausa de vários compassos">
      <HelpDemoList>
        <HelpDemoItem
          title="Um desenho, vários compassos"
          demo={
            <>
              <rect x="30" y="12" width="60" height="24" className="fill-surface stroke-muted/60" />
              <path d="M40 27h40M40 22v10M80 22v10" strokeWidth="3" className="stroke-text" />
              <HelpText x={60} y={19}>
                4
              </HelpText>
              {[5, 6, 7, 8].map((number, index) => (
                <HelpStep key={number} at={index + 1}>
                  <rect x={10 + index * 25} y="48" width="25" height="20" className="fill-primary/20 stroke-primary" />
                  <HelpText x={22.5 + index * 25} y={58.5}>
                    {number}
                  </HelpText>
                </HelpStep>
              ))}
            </>
          }
        >
          Digite o número impresso em cima da pausa. Cada um conta como um compasso inteiro.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

const LINES = [0, 1, 2, 3];

function LinesDemo({ step }: { step: number }) {
  return (
    <>
      {LINES.map((line) => (
        <g key={line}>
          <rect x="14" y={9 + line * 17} width="92" height="14" rx="2" className="fill-surface stroke-border" />
          <path d={`M20 ${16 + line * 17}h80`} className="stroke-muted/60" />
        </g>
      ))}
      <HelpStep kind="move" at={1} fromY={-17 * step}>
        <rect
          x="14"
          y={9 + step * 17}
          width="92"
          height="14"
          rx="2"
          className="fill-primary/30 stroke-primary"
        />
      </HelpStep>
    </>
  );
}

export function LineStepHelp() {
  return (
    <FieldHelp demo label="Linhas por toque">
      <HelpDemoList note="Vale para cada deslize e para cada toque no pedal.">
        <HelpDemoItem title="1 linha" demo={<LinesDemo step={1} />}>
          Passa para a linha seguinte.
        </HelpDemoItem>
        <HelpDemoItem title="2 linhas" demo={<LinesDemo step={2} />}>
          Pula de duas em duas, para quem lê mais adiante.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function LeadBeatsHelp() {
  return (
    <FieldHelp demo label="Passar a linha antes do fim">
      <HelpDemoList note="Se a próxima linha já aparece inteira na tela, isto não vale: a tela espera ela começar e rola devagar enquanto ela toca.">
        <HelpDemoItem
          title="Com 2 tempos"
          demo={
            <>
              {[1, 2, 3, 4].map((beat, index) => (
                <g key={beat}>
                  <rect x={12 + index * 25} y="14" width="21" height="22" rx="3" className="fill-surface stroke-border" />
                  <HelpStep at={index} kind="flash">
                    <rect x={12 + index * 25} y="14" width="21" height="22" rx="3" className="fill-primary/40" />
                  </HelpStep>
                  <HelpText x={22.5 + index * 25} y={25.5}>
                    {beat}
                  </HelpText>
                </g>
              ))}
              <HelpStep at={2}>
                <rect x="12" y="48" width="96" height="22" rx="3" className="fill-primary" />
                <HelpText x={60} y={59.5} className="fill-white">
                  próxima linha
                </HelpText>
              </HelpStep>
            </>
          }
        >
          A próxima linha aparece quando ainda faltam 2 tempos, para você ler adiante.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Um sistema de quatro compassos; `highlight` acende um de cada vez. */
function PlayingDemo({ highlight }: { highlight: boolean }) {
  return (
    <>
      {[0, 1, 2, 3].map((measure) => (
        <g key={measure}>
          <rect x={10 + measure * 25} y="28" width="25" height="24" className="fill-surface stroke-border" />
          {highlight ? (
            <HelpStep at={measure} kind="flash">
              <rect x={10 + measure * 25} y="28" width="25" height="24" className="fill-primary/30" />
            </HelpStep>
          ) : null}
          <HelpText x={22.5 + measure * 25} y={40.5}>
            {measure + 1}
          </HelpText>
        </g>
      ))}
    </>
  );
}

export function PlayingHighlightHelp() {
  return (
    <FieldHelp demo label="Destacar o compasso atual">
      <HelpDemoList note="A tela passa as linhas sozinha nos dois casos.">
        <HelpDemoItem title="Ligado" demo={<PlayingDemo highlight />}>
          O compasso que está tocando fica pintado na partitura.
        </HelpDemoItem>
        <HelpDemoItem title="Desligado" demo={<PlayingDemo highlight={false} />}>
          A partitura fica limpa, sem nada pintado enquanto você lê.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Toca até o compasso 3 e pausa; `next` é o compasso em que recomeça. */
function PauseDemo({ next }: { next: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((measure) => (
        <g key={measure}>
          <rect x={10 + measure * 25} y="22" width="25" height="24" className="fill-surface stroke-border" />
          {measure < 3 ? (
            <HelpStep at={measure} kind="flash">
              <rect x={10 + measure * 25} y="22" width="25" height="24" className="fill-primary/30" />
            </HelpStep>
          ) : null}
          <HelpText x={22.5 + measure * 25} y={34.5}>
            {measure + 1}
          </HelpText>
        </g>
      ))}
      <HelpStep at={3}>
        <path d="M70 52v9M75 52v9" strokeWidth="2.5" className="stroke-muted" />
      </HelpStep>
      <HelpStep at={4}>
        <rect
          x={10 + next * 25}
          y="22"
          width="25"
          height="24"
          strokeWidth="2"
          className="fill-primary/30 stroke-primary"
        />
        <path d={`M${19.5 + next * 25} 66l7 4.5-7 4.5z`} className="fill-primary" />
      </HelpStep>
    </>
  );
}

export function PauseBehaviorHelp() {
  return (
    <FieldHelp demo label="Ao pausar">
      <HelpDemoList note="Nos dois casos, o metrônomo conta um compasso antes de recomeçar.">
        <HelpDemoItem title="Voltar ao começo" demo={<PauseDemo next={0} />}>
          Recomeça do compasso que você escolheu ou, sem escolha, do início da peça.
        </HelpDemoItem>
        <HelpDemoItem title="Ficar onde parou" demo={<PauseDemo next={2} />}>
          Continua do compasso em que pausou. Para voltar ao início, toque no × ao lado de “Do
          compasso”.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

const TOC_ROWS = ["I", "II", "III"];

/** O que é o sumário e como a ordem funciona. */
export function TocHelp() {
  return (
    <FieldHelp demo label="Sumário">
      <HelpDemoList>
        <HelpDemoItem
          title="Um atalho para cada parte"
          demo={
            <>
              {TOC_ROWS.map((row, index) => (
                <g key={row}>
                  <rect x="8" y={16 + index * 18} width="40" height="14" rx="3" className="fill-surface stroke-border" />
                  {index === 1 ? (
                    <HelpStep at={0.5}>
                      <rect x="8" y="34" width="40" height="14" rx="3" className="fill-primary/30 stroke-primary" />
                    </HelpStep>
                  ) : null}
                  <HelpText x={28} y={23.5 + index * 18}>
                    {row}
                  </HelpText>
                </g>
              ))}
              <HelpArrow x={54} y={41} />
              <HelpStep at={1.5}>
                <HelpSheet
                  x={78}
                  y={20}
                  width={30}
                  height={42}
                  label="p. 5"
                  className="fill-primary/20 stroke-primary"
                />
              </HelpStep>
            </>
          }
        >
          Movimentos, lições ou músicas de um caderno. Quem lê toca no nome e vai direto à página.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function TocPositionHelp() {
  return (
    <FieldHelp demo label="Página inicial">
      <HelpDemoList>
        <HelpDemoItem
          title="Só a página"
          demo={
            <>
              <HelpSheet x={42} y={10} width={36} height={64} />
              <HelpStep at={1}>
                <rect x="38" y="8" width="44" height="14" rx="3" className="fill-primary/30 stroke-primary" />
              </HelpStep>
            </>
          }
        >
          O leitor abre no topo dela.
        </HelpDemoItem>
        <HelpDemoItem
          title="Com posição"
          demo={
            <>
              <HelpSheet x={42} y={10} width={36} height={64} />
              <HelpStep at={1} kind="move" fromX={26} fromY={18}>
                <circle cx="48" cy="46" r="8" className="fill-primary/30" />
                <circle cx="48" cy="46" r="4" className="fill-primary" />
              </HelpStep>
            </>
          }
        >
          Para quando a música começa no meio da página: toque em “Definir posição” e depois no
          ponto da partitura.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function TocSuggestHelp() {
  return (
    <FieldHelp demo label="Sugerir lições com IA">
      <HelpDemoList note="Nada é salvo antes de você revisar e confirmar.">
        <HelpDemoItem
          title="A IA encontra os começos"
          demo={["capa", "1", "", "2"].map((lesson, index) => {
            const x = 7 + index * 28;
            const starts = lesson === "1" || lesson === "2";
            return (
              <g key={index}>
                <HelpSheet x={x} y={20} height={36} />
                {starts ? (
                  <HelpStep at={index}>
                    <rect x={x - 1} y="17" width="24" height="13" rx="3" className="fill-primary" />
                    <HelpText x={x + 11} y={24} size={7} className="fill-white">
                      Lição {lesson}
                    </HelpText>
                  </HelpStep>
                ) : lesson ? (
                  <HelpText x={x + 11} y={66} size={7} className="fill-muted">
                    {lesson}
                  </HelpText>
                ) : null}
              </g>
            );
          })}
        >
          Ela lê o PDF e sugere onde cada lição começa, ignorando capa, prefácio e índice.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
