import { FieldHelp } from '@kairos/ui/FieldHelp';
import {
  HelpArrow,
  HelpCheck,
  HelpDemoItem,
  HelpDemoList,
  HelpStep,
  HelpText,
} from '@kairos/ui/HelpDemo';
import { programItemStatusLabel } from '@/ui/features/agenda/agenda-labels';

/** Marcar a obra no evento é o que alimenta o histórico e os relatórios. */
export function ExecutionHelp({ label }: { label: string }) {
  return (
    <FieldHelp demo label={label}>
      <HelpDemoList note="Obra sem marcação e evento cancelado não contam.">
        <HelpDemoItem
          title={`“${programItemStatusLabel('performed')}” conta`}
          demo={
            <>
              {[0, 1, 2].map((row) => (
                <g key={row}>
                  <rect x="8" y={16 + row * 19} width="46" height="14" rx="3" className="fill-surface stroke-border" />
                  <path d={`M14 ${23 + row * 19}h22`} strokeWidth="2" className="stroke-muted/60" />
                  {row < 2 ? (
                    <HelpStep at={1 + row}>
                      <HelpCheck x={46} y={23 + row * 19} />
                    </HelpStep>
                  ) : null}
                </g>
              ))}
              <HelpArrow x={60} y={43} length={12} />
              <path d="M80 70h32" className="stroke-muted/60" />
              {[0, 1].map((bar) => (
                <HelpStep key={bar} at={1.5 + bar}>
                  <rect x="88" y={52 - bar * 18} width="16" height="18" className="fill-primary" />
                </HelpStep>
              ))}
            </>
          }
        >
          Depois do evento, marque na programação o que foi tocado. É isso que entra no histórico e
          nos relatórios.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Esquecidas × nunca tocadas. */
export function ForgottenPiecesHelp({ label, months }: { label: string; months?: number }) {
  const line = (
    <>
      <path d="M8 44h104" strokeWidth="1.6" className="stroke-muted/60" />
      <HelpText x={104} y={66} size={7} className="fill-muted">
        hoje
      </HelpText>
      <circle cx="108" cy="44" r="2.6" className="fill-text" />
    </>
  );
  return (
    <FieldHelp demo label={label}>
      <HelpDemoList note="As duas listas olham todo o histórico, e não só o período. Com filtro de grupo ou de tipo de evento, vale só o que foi tocado ali.">
        <HelpDemoItem
          title="Esquecidas"
          demo={
            <>
              {line}
              <HelpStep at={0.5}>
                <HelpCheck x={24} y={44} />
              </HelpStep>
              <HelpStep at={1.5}>
                <rect x="34" y="37" width="70" height="14" rx="4" className="fill-accent/30" />
                <HelpText x={69} y={27} size={7}>
                  {months ? `${months} meses ou mais` : 'muito tempo'}
                </HelpText>
              </HelpStep>
            </>
          }
        >
          Já foram tocadas, mas não nos últimos meses do limite escolhido.
        </HelpDemoItem>
        <HelpDemoItem
          title="Nunca tocadas"
          demo={
            <>
              {line}
              <HelpStep at={1}>
                <HelpText x={56} y={27} size={7}>
                  nenhuma marcação
                </HelpText>
              </HelpStep>
            </>
          }
        >
          Estão no acervo sem nenhuma execução registrada.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
