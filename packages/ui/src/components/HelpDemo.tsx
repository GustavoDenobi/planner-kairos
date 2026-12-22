import type { CSSProperties, ReactNode } from 'react';

/**
 * Peças das ajudas animadas: vão dentro de um `<FieldHelp demo>` e mostram, em laço, o que o
 * texto explica. Os movimentos estão em `theme.css` (`help-demo-*`). Com movimento reduzido o
 * desenho para no estado final, então ele precisa fazer sentido parado.
 */

/** Uma ou mais explicações, uma embaixo da outra. Em tela baixa, o balão rola em vez de cortar. */
export function HelpDemoList({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="max-h-[calc(100dvh-3rem)] w-72 max-w-full space-y-3 overflow-y-auto py-1">
      {children}
      {note ? <p className="text-muted">{note}</p> : null}
    </div>
  );
}

export function HelpDemoItem({
  demo,
  title,
  children,
}: {
  demo: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 120 84"
        className="h-auto w-28 shrink-0 rounded-lg bg-bg"
        aria-hidden="true"
      >
        {demo}
      </svg>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </div>
  );
}

type HelpStepProps = {
  /** Ordem de entrada na cena: cada passo começa um pouco depois do anterior. */
  at?: number;
  /**
   * `in` aparece e fica; `out` estava e some; `move` chega de (`fromX`, `fromY`);
   * `pulse` só chama a atenção; `flash` acende por um passo e apaga (percurso passo a passo).
   */
  kind?: 'in' | 'out' | 'move' | 'pulse' | 'flash';
  fromX?: number;
  fromY?: number;
  children: ReactNode;
};

/** Um passo da animação. Todos têm a mesma duração, então a cena recomeça em ordem. */
export function HelpStep({ at = 0, kind = 'in', fromX = 0, fromY = 0, children }: HelpStepProps) {
  const style = {
    '--help-at': at,
    '--help-x': `${fromX}px`,
    '--help-y': `${fromY}px`,
  } as CSSProperties;
  return (
    <g className={`help-demo-${kind}`} style={style}>
      {children}
    </g>
  );
}

/** Folha de partitura. `className` pinta a folha; sem ele, fica neutra. */
export function HelpSheet({
  x,
  y,
  width = 22,
  height = 28,
  className = 'fill-surface stroke-muted/60',
  label,
}: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  className?: string;
  label?: string;
}) {
  const lines = Math.floor((height - (label ? 13 : 7)) / 5);
  const top = y + (label ? 14 : 6);
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx="2" strokeWidth="1" className={className} />
      {label ? (
        <text
          x={x + width / 2}
          y={y + 10}
          textAnchor="middle"
          fontSize="8"
          fontWeight="700"
          className="fill-text"
        >
          {label}
        </text>
      ) : null}
      {Array.from({ length: Math.max(0, lines) }, (_, line) => (
        <path
          key={line}
          d={`M${x + 4} ${top + line * 5}h${width - 8}`}
          strokeWidth="1"
          className="stroke-muted/60"
        />
      ))}
    </g>
  );
}

/** Pessoa vista de frente; (x, y) é o centro da cabeça. */
export function HelpPerson({
  x,
  y,
  className = 'fill-muted',
}: {
  x: number;
  y: number;
  className?: string;
}) {
  return (
    <g className={className}>
      <circle cx={x} cy={y} r="4.5" />
      <path d={`M${x - 8} ${y + 15}a8 8.5 0 0 1 16 0z`} />
    </g>
  );
}

/** Sinal de "certo"; (x, y) é o centro. */
export function HelpCheck({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="5.5" className="fill-primary" />
      <path
        d={`M${x - 2.6} ${y}l1.9 2 3.4-3.8`}
        fill="none"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Cadeado fechado; (x, y) é o centro do corpo. */
export function HelpLock({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path
        d={`M${x - 3} ${y - 3}v-3a3 3 0 0 1 6 0v3`}
        fill="none"
        strokeWidth="1.6"
        className="stroke-muted"
      />
      <rect x={x - 5} y={y - 3.5} width="10" height="8" rx="1.5" className="fill-muted" />
    </g>
  );
}

/** Seta; vai de (x, y) até `length` à direita. */
export function HelpArrow({ x, y, length = 14 }: { x: number; y: number; length?: number }) {
  return (
    <path
      d={`M${x} ${y}h${length}m-4-4l4 4-4 4`}
      fill="none"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="stroke-muted"
    />
  );
}

/** Texto curto dentro do desenho, centrado em (x, y). */
export function HelpText({
  x,
  y,
  size = 8,
  className = 'fill-text',
  children,
}: {
  x: number;
  y: number;
  size?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={size}
      fontWeight="600"
      className={className}
    >
      {children}
    </text>
  );
}
