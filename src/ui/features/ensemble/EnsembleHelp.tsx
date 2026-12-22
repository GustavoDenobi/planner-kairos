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

const partItem = (
  <HelpDemoItem
    title="Parte"
    demo={
      <>
        <HelpPerson x={26} y={34} className="fill-primary" />
        <HelpText x={26} y={62} size={7}>
          Flauta
        </HelpText>
        <HelpArrow x={43} y={42} />
        <HelpStep at={1} kind="move" fromX={26}>
          <HelpSheet x={66} y={22} width={30} height={38} label="Flauta" className="fill-primary/20 stroke-primary" />
        </HelpStep>
      </>
    }
  >
    O instrumento ou a voz: flauta, violino, soprano. É por ela que cada músico recebe a partitura
    certa.
  </HelpDemoItem>
);

const sectionItem = (
  <HelpDemoItem
    title="Naipe"
    demo={
      <>
        <HelpStep at={2}>
          <rect x="10" y="16" width="100" height="54" rx="10" className="fill-primary/15 stroke-primary" />
          <HelpText x={60} y={25}>
            Madeiras
          </HelpText>
        </HelpStep>
        {['Flauta', 'Oboé', 'Fagote'].map((name, index) => (
          <HelpStep key={name} at={index * 0.4} kind="move" fromY={index === 1 ? 10 : -10}>
            <HelpPerson x={28 + index * 32} y={39} />
            <HelpText x={28 + index * 32} y={62} size={7}>
              {name}
            </HelpText>
          </HelpStep>
        ))}
      </>
    }
  >
    Um conjunto de pessoas do grupo, que pode juntar várias partes. O chefe de naipe anota para
    todos eles.
  </HelpDemoItem>
);

const divisionItem = (
  <HelpDemoItem
    title="Divisão"
    demo={
      <>
        <HelpText x={60} y={12}>
          Trombone
        </HelpText>
        {[1, 2, 3].map((number) => (
          <HelpStep key={number} at={number * 0.5} kind="move" fromX={(2 - number) * 34}>
            <HelpSheet
              x={15 + (number - 1) * 34}
              y={26}
              height={36}
              label={String(number)}
              className="fill-surface stroke-primary"
            />
          </HelpStep>
        ))}
      </>
    }
  >
    Quando a mesma parte tem mais de uma partitura: Trombone 1, 2 e 3. Não crie “Trombone 1” como
    parte.
  </HelpDemoItem>
);

/** Partes e divisões, na tela que cadastra as duas. */
export function PartsHelp() {
  return (
    <FieldHelp demo label="Partes e divisões">
      <HelpDemoList>
        {partItem}
        {divisionItem}
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Naipe × parte: a dúvida comum ao montar o grupo. */
export function SectionHelp({ label = 'Naipe e parte' }: { label?: string }) {
  return (
    <FieldHelp demo label={label}>
      <HelpDemoList note="Com um naipe escolhido, só aparecem as partes marcadas nele.">
        {sectionItem}
        {partItem}
      </HelpDemoList>
    </FieldHelp>
  );
}

export function EnsembleRoleHelp() {
  return (
    <FieldHelp demo label="Papel">
      <HelpDemoList note="O papel vale só neste grupo: a mesma pessoa pode ser integrante em um e professor em outro.">
        <HelpDemoItem
          title="Integrante"
          demo={
            <>
              <HelpPerson x={30} y={36} className="fill-primary" />
              <HelpArrow x={48} y={43} />
              <HelpStep at={1}>
                <HelpSheet x={74} y={24} height={36} className="fill-surface stroke-primary" />
              </HelpStep>
            </>
          }
        >
          Vê a agenda e as partituras dele.
        </HelpDemoItem>
        <HelpDemoItem
          title="Chefe de naipe"
          demo={
            <>
              <HelpPerson x={22} y={36} className="fill-primary" />
              <HelpArrow x={38} y={43} />
              {[0, 1, 2].map((index) => (
                <g key={index}>
                  <HelpSheet x={58 + index * 20} y={29} width={16} height={26} />
                  <HelpStep at={1 + index * 0.5}>
                    <path
                      d={`M${61 + index * 20} 45q5 -9 10 0`}
                      fill="none"
                      strokeWidth="2"
                      strokeLinecap="round"
                      className="stroke-primary"
                    />
                  </HelpStep>
                </g>
              ))}
            </>
          }
        >
          Faz anotações que o naipe inteiro vê. Precisa de um naipe escolhido.
        </HelpDemoItem>
        <HelpDemoItem
          title="Professor e regente"
          demo={
            <>
              <HelpPerson x={22} y={36} className="fill-primary" />
              <HelpArrow x={38} y={43} />
              {['Agenda', 'Tarefas', 'Anotações'].map((name, index) => (
                <HelpStep key={name} at={1 + index}>
                  <rect x="60" y={16 + index * 19} width="52" height="15" rx="4" className="fill-primary" />
                  <HelpText x={86} y={24 + index * 19} className="fill-white">
                    {name}
                  </HelpText>
                </HelpStep>
              ))}
            </>
          }
        >
          Também criam eventos, passam tarefas de estudo e anotam para o grupo.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function MergeMusicianHelp() {
  return (
    <FieldHelp demo label="Mesclar músico">
      <HelpDemoList note="Use quando a mesma pessoa foi cadastrada duas vezes.">
        <HelpDemoItem
          title="Dois viram um"
          demo={
            <>
              <rect x="66" y="16" width="46" height="52" rx="5" className="fill-surface stroke-primary" />
              <HelpPerson x={89} y={29} className="fill-primary" />
              <HelpText x={89} y={52} size={7}>
                Coral
              </HelpText>
              <HelpStep kind="out" at={2.2}>
                <rect x="8" y="16" width="46" height="52" rx="5" className="fill-surface stroke-muted/60" />
                <HelpPerson x={31} y={29} />
              </HelpStep>
              <HelpStep kind="move" at={1} fromX={-58} fromY={-5}>
                <HelpText x={89} y={61} size={7}>
                  Orquestra
                </HelpText>
              </HelpStep>
              <HelpStep at={2.5}>
                <HelpCheck x={110} y={17} />
              </HelpStep>
            </>
          }
        >
          As atribuições deste cadastro passam para o outro, e este é removido.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
