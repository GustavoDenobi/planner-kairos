import type { RecurrenceEditScope } from '@/domain/agenda';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import { HelpDemoItem, HelpDemoList, HelpStep, HelpText } from '@kairos/ui/HelpDemo';

const DAYS = [0, 1, 2, 3, 4];
/** O evento aberto é o terceiro da fila. */
const CURRENT = 2;

function SeriesDemo({ scope }: { scope: RecurrenceEditScope }) {
  const affected = (day: number) => (scope === 'this' ? day === CURRENT : day >= CURRENT);
  return (
    <>
      <path d="M8 42h104" strokeWidth="1.5" className="stroke-border" />
      {DAYS.map((day) => {
        const x = 7 + day * 22;
        return (
          <g key={day}>
            <rect x={x} y="32" width="18" height="20" rx="3" className="fill-surface stroke-muted/60" />
            <path d={`M${x} 38h18`} className="stroke-muted/60" />
            {affected(day) ? (
              <HelpStep at={1 + day - CURRENT}>
                <rect x={x} y="32" width="18" height="20" rx="3" className="fill-primary" />
              </HelpStep>
            ) : null}
          </g>
        );
      })}
      <path d={`M${7 + CURRENT * 22 + 9} 28l-4-6h8z`} className="fill-text" />
      <HelpText x={7 + CURRENT * 22 + 9} y={15}>
        este
      </HelpText>
      <HelpText x={18} y={64} size={7} className="fill-muted">
        passado
      </HelpText>
      <HelpText x={100} y={64} size={7} className="fill-muted">
        futuro
      </HelpText>
    </>
  );
}

const SCOPE_TEXT: Record<RecurrenceEditScope, { title: string; text: string }> = {
  this: { title: 'Só este evento', text: 'Os outros eventos da série ficam como estão.' },
  following: {
    title: 'Este e os futuros',
    text: 'Vale deste em diante. O que já passou não muda.',
  },
  all_future: {
    title: 'Toda a série (futuros)',
    text: 'Também vale deste em diante, sem dividir a série em duas.',
  },
};

/** Alcance de uma mudança em evento recorrente: quais datas da fila são atingidas. */
export function RecurrenceScopeHelp({
  scopes,
  splitsSeries,
}: {
  scopes: readonly RecurrenceEditScope[];
  /** Ao salvar, "este e os futuros" cria outra série; ao cancelar ou excluir, não. */
  splitsSeries: boolean;
}) {
  // Sem a divisão da série, as duas últimas opções atingem as mesmas datas.
  const shown = splitsSeries ? scopes : scopes.filter((scope) => scope !== 'all_future');
  return (
    <FieldHelp demo label="O que cada opção atinge">
      <HelpDemoList note="Em azul, os eventos atingidos.">
        {shown.map((scope) => (
          <HelpDemoItem
            key={scope}
            demo={<SeriesDemo scope={scope} />}
            title={SCOPE_TEXT[scope].title}
          >
            {SCOPE_TEXT[scope].text}
          </HelpDemoItem>
        ))}
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Folhinha de 7 colunas; as casas marcadas acendem uma a uma. */
function CalendarDemo({
  marked,
  counted = [],
  firstColumn = 0,
  numbers = false,
}: {
  /** Casas marcadas (linha × 7 + coluna). */
  marked: number[];
  /** Casas só contadas no caminho até a marcada: acendem mais claras. */
  counted?: number[];
  /** Coluna do dia 1. */
  firstColumn?: number;
  numbers?: boolean;
}) {
  return (
    <>
      {Array.from({ length: 28 }, (_, cell) => {
        const x = 7 + (cell % 7) * 15.4;
        const y = 9 + Math.floor(cell / 7) * 17;
        const day = cell - firstColumn + 1;
        const order = [...counted, ...marked].indexOf(cell);
        const isCounted = counted.includes(cell);
        return day < 1 ? null : (
          <g key={cell}>
            <rect x={x} y={y} width="13" height="14" rx="2" className="fill-surface stroke-border" />
            {numbers ? (
              <HelpText x={x + 6.5} y={y + 7.5} size={7} className="fill-muted">
                {day}
              </HelpText>
            ) : null}
            {order >= 0 ? (
              <HelpStep at={order + 1}>
                <rect
                  x={x}
                  y={y}
                  width="13"
                  height="14"
                  rx="2"
                  className={isCounted ? 'fill-primary/25' : 'fill-primary'}
                />
                {numbers && !isCounted ? (
                  <HelpText x={x + 6.5} y={y + 7.5} size={7} className="fill-white">
                    {day}
                  </HelpText>
                ) : null}
              </HelpStep>
            ) : null}
          </g>
        );
      })}
    </>
  );
}

export function RecurrenceIntervalHelp({ frequency }: { frequency: 'weekly' | 'monthly' }) {
  return (
    <FieldHelp demo label="Intervalo">
      <HelpDemoList>
        {frequency === 'weekly' ? (
          <>
            <HelpDemoItem demo={<CalendarDemo marked={[2, 9, 16, 23]} />} title="Intervalo 1">
              Toda semana, nos dias escolhidos.
            </HelpDemoItem>
            <HelpDemoItem demo={<CalendarDemo marked={[2, 16]} />} title="Intervalo 2">
              Uma semana sim, outra não.
            </HelpDemoItem>
          </>
        ) : (
          <p>Com 1, repete todo mês. Com 2, um mês sim e outro não. Com 3, a cada trimestre.</p>
        )}
      </HelpDemoList>
    </FieldHelp>
  );
}

export function RecurrenceMonthlyModeHelp() {
  return (
    <FieldHelp demo label="Modo mensal">
      <HelpDemoList>
        <HelpDemoItem
          demo={<CalendarDemo numbers firstColumn={3} marked={[17]} />}
          title="Dia do mês"
        >
          Sempre no mesmo número, como todo dia 15, caia no dia da semana que cair.
        </HelpDemoItem>
        <HelpDemoItem
          demo={<CalendarDemo numbers counted={[2]} marked={[9]} />}
          title="Enésimo dia da semana"
        >
          Conta as semanas: 1ª terça, 2ª terça… Escolha 2ª e terça para repetir sempre na segunda
          terça do mês.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
