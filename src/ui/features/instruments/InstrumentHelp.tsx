import { FieldHelp } from '@kairos/ui/FieldHelp';
import {
  HelpArrow,
  HelpCheck,
  HelpDemoItem,
  HelpDemoList,
  HelpPerson,
  HelpSheet,
  HelpStep,
  HelpText,
} from '@kairos/ui/HelpDemo';

/** Violino em silhueta; (x, y) é o centro. */
function Violin({ x, y }: { x: number; y: number }) {
  return (
    <g className="fill-accent">
      <circle cx={x} cy={y - 2} r="6" />
      <circle cx={x} cy={y + 7} r="8" />
      <rect x={x - 1.3} y={y - 22} width="2.6" height="18" rx="1" className="fill-text" />
    </g>
  );
}

/** Caminho do empréstimo: do termo à devolução. */
export function LoanFlowHelp() {
  return (
    <FieldHelp demo label="Etapas do empréstimo">
      <HelpDemoList note="Antes do aceite, dá para cancelar. Depois dele, o empréstimo termina com a devolução.">
        <HelpDemoItem
          title="1. Aguardando aceite"
          demo={
            <>
              <Violin x={24} y={42} />
              <HelpSheet x={48} y={24} width={28} height={38} label="Termo" />
              <HelpPerson x={98} y={36} />
              <HelpStep at={1.5}>
                <HelpCheck x={74} y={60} />
              </HelpStep>
            </>
          }
        >
          O instrumento fica reservado até o músico aceitar o termo, pelo app ou no papel.
        </HelpDemoItem>
        <HelpDemoItem
          title="2. Em andamento"
          demo={
            <>
              <HelpPerson x={92} y={36} className="fill-primary" />
              <HelpArrow x={42} y={44} length={18} />
              <HelpStep at={1} kind="move" fromX={-48}>
                <Violin x={72} y={42} />
              </HelpStep>
            </>
          }
        >
          O instrumento está com o músico. O texto aceito e as fotos da entrega ficam guardados.
        </HelpDemoItem>
        <HelpDemoItem
          title="3. Devolvido"
          demo={
            <>
              <HelpPerson x={96} y={36} />
              <HelpStep at={1} kind="move" fromX={46}>
                <Violin x={26} y={42} />
              </HelpStep>
              <HelpStep at={2.5}>
                <HelpText x={34} y={70} className="fill-primary">
                  disponível
                </HelpText>
              </HelpStep>
            </>
          }
        >
          Confira o estado e registre a devolução. Ele volta a ficar disponível ou vai para manutenção.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
