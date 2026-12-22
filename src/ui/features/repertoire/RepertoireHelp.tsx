import type { ReactNode } from 'react';
import {
  pieceFileOrganizationDescription,
  pieceFileOrganizationLabel,
} from '@/domain/repertoire';
import { AI_ANALYSIS_COST_NOTE } from '@/ui/features/repertoire/ai-suggestion-labels';
import { FieldHelp } from '@kairos/ui/FieldHelp';
import {
  HelpArrow,
  HelpCheck,
  HelpDemoItem,
  HelpDemoList,
  HelpLock,
  HelpPerson,
  HelpSheet,
  HelpStep,
  HelpText,
} from '@kairos/ui/HelpDemo';

const LIT = 'fill-primary/20 stroke-primary';

/** Uma marca numa camada: acende quem a enxerga. */
function LayerDemo({ color, viewers }: { color: string; viewers: number[] }) {
  return (
    <>
      <HelpSheet x={10} y={16} width={36} height={50} />
      <HelpStep at={0.5}>
        <path
          d="M15 42q12 -20 25 -4"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          stroke={color}
        />
      </HelpStep>
      {[0, 1, 2].map((person) => (
        <g key={person}>
          <HelpPerson x={62 + person * 21} y={36} className="fill-border" />
          {viewers.includes(person) ? (
            <HelpStep at={1.5 + viewers.indexOf(person) * 0.4}>
              <g fill={color}>
                <HelpPerson x={62 + person * 21} y={36} className="" />
              </g>
            </HelpStep>
          ) : null}
        </g>
      ))}
      <HelpText x={62} y={62} size={7} className="fill-muted">
        você
      </HelpText>
    </>
  );
}

/** Camadas de anotação do leitor: quem vê o que é escrito em cada uma. */
export function AnnotationLayersHelp() {
  return (
    <FieldHelp demo label="Camadas de anotação">
      <HelpDemoList note="As camadas ficam por cima da partitura, e o PDF não muda. A caixa marcada mostra a camada; o lápis escreve nela.">
        <HelpDemoItem title="Pessoal" demo={<LayerDemo color="#466be5" viewers={[0]} />}>
          Só você vê.
        </HelpDemoItem>
        <HelpDemoItem title="Do naipe" demo={<LayerDemo color="#16a34a" viewers={[0, 1, 2]} />}>
          O chefe de naipe escreve e todo o naipe vê.
        </HelpDemoItem>
        <HelpDemoItem title="Personalizada" demo={<LayerDemo color="#ea580c" viewers={[0, 2]} />}>
          Professores e regentes escolhem quem vê: uma turma ou só alguns alunos.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

const ACCESS_PARTS = ['Fl', 'Vl', 'Tb'];

function AccessDemo({ open }: { open: number[] }) {
  return (
    <>
      <HelpPerson x={18} y={34} className="fill-primary" />
      <HelpText x={18} y={60} size={7}>
        Violino
      </HelpText>
      {ACCESS_PARTS.map((part, index) => {
        const x = 38 + index * 27;
        return (
          <g key={part}>
            <HelpSheet x={x} y={24} height={36} label={part} />
            {open.includes(index) ? (
              <HelpStep at={1 + open.indexOf(index) * 0.5}>
                <HelpSheet x={x} y={24} height={36} label={part} className={LIT} />
                <HelpCheck x={x + 20} y={24} />
              </HelpStep>
            ) : (
              <HelpLock x={x + 20} y={25} />
            )}
          </g>
        );
      })}
    </>
  );
}

function OverrideDemo() {
  return (
    <>
      <rect x="10" y="30" width="44" height="26" rx="5" className="fill-surface stroke-muted/60" />
      <HelpText x={32} y={39} size={7}>
        Regra do
      </HelpText>
      <HelpText x={32} y={48} size={7}>
        grupo
      </HelpText>
      <HelpStep at={1} kind="move" fromX={56}>
        <rect x="10" y="30" width="44" height="26" rx="5" className="fill-primary" />
        <HelpText x={32} y={39} size={7} className="fill-white">
          Regra da
        </HelpText>
        <HelpText x={32} y={48} size={7} className="fill-white">
          obra
        </HelpText>
      </HelpStep>
      <HelpText x={32} y={20} size={7} className="fill-muted">
        vale
      </HelpText>
    </>
  );
}

const overrideItem = (
  <HelpDemoItem title="Regra da obra" demo={<OverrideDemo />}>
    Uma obra pode ter regra própria. Ela só toma o lugar da regra do grupo se o grupo permitir.
  </HelpDemoItem>
);

/** Quem abre quais arquivos: na ficha do grupo e na da obra. */
export function FileAccessHelp({ label }: { label: string }) {
  return (
    <FieldHelp demo label={label}>
      <HelpDemoList>
        <HelpDemoItem title="Apenas partes próprias" demo={<AccessDemo open={[1]} />}>
          Cada músico abre só os arquivos ligados à parte que toca.
        </HelpDemoItem>
        <HelpDemoItem title="Todas" demo={<AccessDemo open={[0, 1, 2]} />}>
          Todos abrem os arquivos de todas as partes.
        </HelpDemoItem>
        {overrideItem}
      </HelpDemoList>
    </FieldHelp>
  );
}

const lessonSourceItem = (
  <HelpDemoItem
    title="O que é uma lição"
    demo={
      <>
        <HelpSheet x={12} y={16} width={34} height={52} />
        <HelpArrow x={52} y={42} />
        {[1, 2, 3].map((lesson) => (
          <HelpStep key={lesson} at={lesson * 0.6}>
            <path d={`M10 ${16 + (lesson - 1) * 18}h38`} strokeWidth="1.8" className="stroke-primary" />
            <rect x="74" y={13 + (lesson - 1) * 20} width="38" height="16" rx="4" className="fill-primary" />
            <HelpText x={93} y={21.5 + (lesson - 1) * 20} className="fill-white">
              Lição {lesson}
            </HelpText>
          </HelpStep>
        ))}
      </>
    }
  >
    Com sumário, cada entrada dele é uma lição. Sem sumário, a partitura inteira é uma lição só.
  </HelpDemoItem>
);

export function LessonSourcesHelp() {
  return (
    <FieldHelp demo label="De onde vêm as lições">
      <HelpDemoList note="Use “Dividir em lições” para marcar no PDF onde cada uma começa. A ordem e o nome das partituras mudam na aba Arquivos.">
        {lessonSourceItem}
      </HelpDemoList>
    </FieldHelp>
  );
}

export function GradualReleaseHelp() {
  return (
    <FieldHelp demo label="Liberação gradual de lições">
      <HelpDemoList note="Quem pode abrir cada lição é definido na aba Liberações da obra.">
        <HelpDemoItem
          title="Uma de cada vez"
          demo={[1, 2, 3, 4].map((lesson) => {
            const x = 7 + (lesson - 1) * 28;
            return (
              <g key={lesson}>
                <HelpSheet x={x} y={20} height={34} label={String(lesson)} />
                {lesson < 4 ? (
                  <>
                    <HelpStep at={lesson}>
                      <HelpSheet x={x} y={20} height={34} label={String(lesson)} className={LIT} />
                      <HelpCheck x={x + 11} y={64} />
                    </HelpStep>
                    <HelpStep at={lesson} kind="out">
                      <HelpLock x={x + 11} y={66} />
                    </HelpStep>
                  </>
                ) : (
                  <HelpLock x={x + 11} y={66} />
                )}
              </g>
            );
          })}
        >
          O aluno só abre as lições que o professor já liberou, para ele ou para o grupo dele.
        </HelpDemoItem>
        {lessonSourceItem}
      </HelpDemoList>
    </FieldHelp>
  );
}

const SPLIT_PARTS = [
  { label: 'Fl', color: '#466be5' },
  { label: 'Vl', color: '#16a34a' },
  { label: 'Tb', color: '#ea580c' },
];

/** Um PDF com várias partes vira um arquivo por parte. */
export function PartSplitHelp() {
  return (
    <FieldHelp demo label="Sugerir partes com IA">
      <HelpDemoList note={AI_ANALYSIS_COST_NOTE}>
        <HelpDemoItem
          title="De um PDF para vários"
          demo={
            <>
              <rect x="8" y="12" width="26" height="60" rx="3" className="fill-surface stroke-muted/60" />
              <HelpArrow x={42} y={42} />
              {SPLIT_PARTS.map((part, index) => (
                <HelpStep key={part.label} at={1 + index * 0.6} kind="move" fromX={-56}>
                  <rect
                    x="67"
                    y={15 + index * 19}
                    width="20"
                    height="16"
                    rx="2"
                    fill={part.color}
                  />
                  <HelpText x={77} y={23.5 + index * 19} className="fill-white">
                    {part.label}
                  </HelpText>
                </HelpStep>
              ))}
              {SPLIT_PARTS.map((part, index) => (
                <HelpStep key={part.label} at={2.5 + index * 0.6}>
                  <circle cx="102" cy={20 + index * 19} r="3.4" fill={part.color} />
                  <path d={`M96 ${31 + index * 19}a6 6 0 0 1 12 0z`} fill={part.color} />
                </HelpStep>
              ))}
            </>
          }
        >
          A IA identifica onde começa cada parte e de qual instrumento ou voz ela é. Nada é criado
          antes de você revisar.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

const ORGANIZATION_DEMO: Record<'single' | 'distributed' | 'sequential', ReactNode> = {
  single: <HelpSheet x={45} y={20} width={30} height={42} className={LIT} />,
  distributed: ACCESS_PARTS.map((part, index) => (
    <HelpStep key={part} at={index * 0.5} kind="move" fromX={(1 - index) * 34}>
      <HelpSheet x={15 + index * 34} y={24} height={36} label={part} className="fill-surface stroke-primary" />
    </HelpStep>
  )),
  sequential: [1, 2, 3].map((lesson) => (
    <g key={lesson}>
      <HelpStep at={lesson}>
        <HelpSheet
          x={8 + (lesson - 1) * 41}
          y={24}
          height={36}
          label={String(lesson)}
          className="fill-surface stroke-primary"
        />
      </HelpStep>
      {lesson < 3 ? <HelpArrow x={33 + (lesson - 1) * 41} y={42} length={12} /> : null}
    </g>
  )),
};

export function FileOrganizationHelp() {
  return (
    <FieldHelp demo label="Organização dos arquivos">
      <HelpDemoList>
        {(['single', 'distributed', 'sequential'] as const).map((mode) => (
          <HelpDemoItem
            key={mode}
            title={pieceFileOrganizationLabel(mode)}
            demo={ORGANIZATION_DEMO[mode]}
          >
            {pieceFileOrganizationDescription(mode)}
          </HelpDemoItem>
        ))}
      </HelpDemoList>
    </FieldHelp>
  );
}

function ExcerptDemo({ lit }: { lit: number[] }) {
  return [0, 1, 2, 3].map((page) => (
    <g key={page}>
      <HelpSheet x={7 + page * 28} y={24} height={36} label={String(page + 1)} />
      {lit.includes(page) ? (
        <HelpStep at={1 + lit.indexOf(page) * 0.4}>
          <HelpSheet x={7 + page * 28} y={24} height={36} label={String(page + 1)} className={LIT} />
        </HelpStep>
      ) : null}
    </g>
  ));
}

/** Escopo do trecho, na programação do evento e na tarefa de estudo. */
export function ExcerptScopeHelp() {
  return (
    <FieldHelp demo label="Escopo">
      <HelpDemoList>
        <HelpDemoItem title="Completo" demo={<ExcerptDemo lit={[0, 1, 2, 3]} />}>
          A partitura inteira.
        </HelpDemoItem>
        <HelpDemoItem
          title="Selecionar do sumário"
          demo={
            <>
              {[0, 1, 2].map((line) => (
                <g key={line}>
                  <rect x="8" y={18 + line * 17} width="44" height="13" rx="3" className="fill-surface stroke-border" />
                  {line === 1 ? (
                    <HelpStep at={0.5}>
                      <rect x="8" y="35" width="44" height="13" rx="3" className="fill-primary/25 stroke-primary" />
                    </HelpStep>
                  ) : null}
                  <HelpText x={30} y={25 + line * 17} size={7}>
                    Lição {line + 1}
                  </HelpText>
                </g>
              ))}
              <HelpArrow x={57} y={42} length={12} />
              <HelpStep at={1.5}>
                <HelpSheet x={78} y={22} width={28} height={38} label="3" className={LIT} />
              </HelpStep>
            </>
          }
        >
          Uma lição ou movimento já marcado. Só aparece quando a partitura tem sumário.
        </HelpDemoItem>
        <HelpDemoItem title="Selecionar páginas" demo={<ExcerptDemo lit={[1, 2]} />}>
          De uma página até outra, como da 2 à 3.
        </HelpDemoItem>
        <HelpDemoItem
          title="Selecionar compassos"
          demo={
            <>
              <HelpStep at={1}>
                <rect x="34" y="22" width="78" height="16" rx="2" className="fill-primary/25" />
              </HelpStep>
              {[30, 54].map((y) => (
                <g key={y} className="stroke-muted">
                  <path d={`M8 ${y - 6}H112M8 ${y}H112M8 ${y + 6}H112`} strokeWidth="0.8" />
                  <path
                    d={`M8 ${y - 6}v12M34 ${y - 6}v12M60 ${y - 6}v12M86 ${y - 6}v12M112 ${y - 6}v12`}
                    strokeWidth="1.2"
                  />
                </g>
              ))}
            </>
          }
        >
          De um compasso até outro, como do 2 ao 4. A partitura abre neles, com o trecho marcado.
          Precisa ter os compassos processados no leitor.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
