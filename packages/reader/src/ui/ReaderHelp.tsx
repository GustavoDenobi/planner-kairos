import { useId, type ReactNode } from "react";
import { FieldHelp } from "@kairos/ui/FieldHelp";
import type { ReaderReadingMode } from "./useScoreReader";

/** Área da "tela" dentro do desenho. */
const SCREEN = { x: 8, y: 8, width: 104, height: 134 };

/** Uma pauta com algumas notas; o desenho varia com o índice, para se notar a troca. */
function Staff({ y, index }: { y: number; index: number }) {
  const notes = [0, 1, 2, 3, 4, 5].map((note) => ({
    x: 25 + note * 14,
    y: y + 2 + ((note * (index + 2) + index * 3) % 5) * 3,
  }));
  return (
    <g>
      {[0, 1, 2, 3, 4].map((line) => (
        <path key={line} d={`M16 ${y + line * 4}H104`} stroke="#71717a" strokeWidth="0.7" />
      ))}
      {[16, 60, 104].map((x) => (
        <path key={x} d={`M${x} ${y}v16`} stroke="#3f3f46" strokeWidth="1" />
      ))}
      {notes.map((note) => (
        <g key={note.x}>
          <ellipse cx={note.x} cy={note.y} rx="2.6" ry="2" fill="#18181b" />
          <path d={`M${note.x + 2.3} ${note.y}v-10`} stroke="#18181b" strokeWidth="0.9" />
        </g>
      ))}
    </g>
  );
}

function PageNumber({ y, children }: { y: number; children: ReactNode }) {
  return (
    <text x="60" y={y} textAnchor="middle" fontSize="9" fontWeight="600" fill="#71717a">
      {children}
    </text>
  );
}

const staffs = (count: number, top: number, gap: number, from = 0) =>
  Array.from({ length: count }, (_, index) => (
    <Staff key={index} y={top + index * gap} index={from + index} />
  ));

/** A tela do aparelho; os movimentos, em laço, estão em `reader.css`. */
function DemoScreen({ children, finger }: { children: ReactNode; finger?: string }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 120 150" className="h-auto w-24 shrink-0" aria-hidden="true">
      <clipPath id={clip}>
        <rect {...SCREEN} rx="4" />
      </clipPath>
      <rect x="2" y="2" width="116" height="146" rx="9" fill="#52525b" />
      <rect {...SCREEN} rx="4" fill="#fff" />
      <g clipPath={`url(#${clip})`}>{children}</g>
      {finger ? (
        <g className={finger}>
          <circle r="10" className="fill-primary/35" />
          <circle r="6" className="fill-primary" />
        </g>
      ) : null}
    </svg>
  );
}

const MODE_DEMO: Record<ReaderReadingMode, ReactNode> = {
  horizontal: (
    <g className="reading-demo-pages">
      {[0, 1].map((page) => (
        <g key={page} transform={`translate(${page * SCREEN.width} 0)`}>
          <PageNumber y={19}>Página {page + 1}</PageNumber>
          {staffs(3, 36, 36, page * 3)}
          <path d="M112 8v134" stroke="#d4d4d8" strokeWidth="1" />
        </g>
      ))}
    </g>
  ),
  vertical: (
    <g className="reading-demo-scroll">
      <PageNumber y={19}>Página 1</PageNumber>
      {staffs(4, 34, 32)}
      <path d="M8 156H112" stroke="#d4d4d8" strokeWidth="1" />
      <PageNumber y={168}>Página 2</PageNumber>
      {staffs(4, 183, 32, 4)}
    </g>
  ),
  lines: (
    <>
      {/* A linha a tocar fica sempre no topo. */}
      <rect x="8" y="8" width="104" height="38" className="fill-primary/25" />
      <g className="reading-demo-lines">{staffs(6, 20, 40)}</g>
    </>
  ),
};

const MODE_TEXT: Record<ReaderReadingMode, { title: string; text: string }> = {
  horizontal: {
    title: "Página a página",
    text: "Uma página por vez. Deslize para o lado para virar.",
  },
  vertical: {
    title: "Rolagem contínua",
    text: "Uma página embaixo da outra. Role à vontade e pare onde quiser.",
  },
  lines: {
    title: "Linha a linha",
    text: "Um deslize curto para cima traz a próxima linha para o topo. Com a rolagem automática, o metrônomo faz isso por você.",
  },
};

/** Numa tela baixa (celular deitado), o balão rola em vez de cortar. */
const HELP_CLASS = "max-h-[calc(100dvh-3rem)] w-72 max-w-full space-y-3 overflow-y-auto py-1";

/** Ajuda dos modos de leitura: mostra, animado, como cada um funciona. */
export function ReadingModesHelp({ modes }: { modes: readonly ReaderReadingMode[] }) {
  return (
    <FieldHelp demo label="Modos de leitura">
      <div className={HELP_CLASS}>
        {modes.map((mode) => (
          <div key={mode} className="flex items-center gap-3">
            <DemoScreen finger={`reading-demo-finger-${mode}`}>{MODE_DEMO[mode]}</DemoScreen>
            <div>
              <p className="text-sm font-semibold">{MODE_TEXT[mode].title}</p>
              <p className="mt-1">{MODE_TEXT[mode].text}</p>
            </div>
          </div>
        ))}
        <p className="text-muted">
          Com teclado ou pedal, as setas mudam de página
          {modes.includes("lines") ? " ou, no linha a linha, de linha" : ""}.
        </p>
      </div>
    </FieldHelp>
  );
}

/** Ajuda da "Rolagem automática": o metrônomo conta e a tela passa as linhas sozinha. */
export function AutoScrollHelp() {
  return (
    <FieldHelp demo label="Rolagem automática">
      <div className={HELP_CLASS}>
        <div className="flex items-center gap-3">
          <DemoScreen>
            <rect x="8" y="8" width="104" height="38" className="fill-primary/25" />
            {/* As linhas se repetem de duas em duas: o laço não dá salto. */}
            <g className="reading-demo-auto">
              {[0, 1, 2, 3, 4, 5].map((line) => (
                <Staff key={line} y={20 + line * 40} index={line % 2} />
              ))}
            </g>
            <rect
              className="reading-demo-auto-cursor fill-primary"
              x="0"
              y="12"
              width="3"
              height="30"
              rx="1.5"
            />
            <g transform="translate(92 122)">
              <circle r="15" className="fill-primary" />
              <path d="M-6 8H6L3 -9H-3Z" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
              <path className="reading-demo-auto-beat" d="M0 5V-10" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          </DemoScreen>
          <div>
            <p className="text-sm font-semibold">Rolagem automática</p>
            <p className="mt-1">
              Aperte o play e toque: o metrônomo conta os compassos e a próxima linha sobe sozinha na
              hora certa.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <DemoScreen finger="reading-demo-start-finger">
            {staffs(3, 24, 42)}
            {/* O compasso tocado acende: é dele que a contagem parte. */}
            <rect
              className="reading-demo-start-measure fill-primary/30 stroke-primary"
              x="60"
              y="60"
              width="44"
              height="28"
              rx="2"
              strokeWidth="1.2"
            />
          </DemoScreen>
          <div>
            <p className="text-sm font-semibold">Onde começa</p>
            <p className="mt-1">
              No início da peça. Para mudar, toque num compasso da partitura com a rolagem ligada e
              o metrônomo parado.
            </p>
          </div>
        </div>
      </div>
    </FieldHelp>
  );
}

/** Ajuda do "Detectar conteúdo": as margens somem e a música cresce. */
export function DetectContentHelp() {
  return (
    <FieldHelp demo label="Detectar conteúdo">
      <div className={`${HELP_CLASS} flex items-center gap-3`}>
        <DemoScreen>
          <g className="reading-demo-crop">
            <g transform="translate(18 30) scale(0.7)">{staffs(4, 6, 34)}</g>
            <rect
              className="reading-demo-crop-box stroke-primary"
              x="26"
              y="30"
              width="68"
              height="90"
              rx="2"
              fill="none"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          </g>
        </DemoScreen>
        <div>
          <p className="text-sm font-semibold">Detectar conteúdo</p>
          <p className="mt-1">
            Encontra onde está a música e esconde as margens em branco, para ela aparecer maior na
            tela. O arquivo não muda, e suas anotações nas margens continuam à vista.
          </p>
        </div>
      </div>
    </FieldHelp>
  );
}
