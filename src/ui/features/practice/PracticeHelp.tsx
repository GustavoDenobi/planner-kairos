import { FieldHelp } from '@kairos/ui/FieldHelp';
import {
  HelpCheck,
  HelpDemoItem,
  HelpDemoList,
  HelpStep,
  HelpText,
} from '@kairos/ui/HelpDemo';

const WEEK = ['S', 'T', 'Q', 'Q', 'S'];

function WeekDemo({ deliveries, deadline }: { deliveries: number[]; deadline?: number }) {
  return WEEK.map((day, index) => {
    const x = 6 + index * 22;
    return (
      <g key={index}>
        <HelpText x={x + 10} y={18} className="fill-muted">
          {day}
        </HelpText>
        <rect
          x={x}
          y="26"
          width="20"
          height="26"
          rx="3"
          className={index === deadline ? 'fill-accent/25 stroke-accent' : 'fill-surface stroke-border'}
        />
        {deliveries.includes(index) ? (
          <HelpStep at={deliveries.indexOf(index) + 1}>
            <HelpCheck x={x + 10} y={39} />
          </HelpStep>
        ) : null}
        {index === deadline ? (
          <HelpText x={x + 10} y={62} size={7}>
            prazo
          </HelpText>
        ) : null}
      </g>
    );
  });
}

/** Entrega única × diária. */
export function PracticeCadenceHelp() {
  return (
    <FieldHelp demo label="Entrega">
      <HelpDemoList>
        <HelpDemoItem title="Uma vez" demo={<WeekDemo deliveries={[2]} deadline={4} />}>
          O aluno estuda no ritmo dele e envia a gravação até o prazo.
        </HelpDemoItem>
        <HelpDemoItem title="Diário" demo={<WeekDemo deliveries={[0, 1, 2, 3, 4]} />}>
          O aluno envia uma gravação em cada dia que você marcar, do primeiro ao último.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
