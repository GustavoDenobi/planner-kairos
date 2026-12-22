import { FieldHelp } from '@kairos/ui/FieldHelp';
import { HelpArrow, HelpDemoItem, HelpDemoList, HelpStep, HelpText } from '@kairos/ui/HelpDemo';

export function TapTempoHelp() {
  return (
    <FieldHelp demo label="Descobrir o andamento">
      <HelpDemoList>
        <HelpDemoItem
          title="Toque no ritmo"
          demo={
            <>
              {[0, 1, 2, 3].map((tap) => (
                <HelpStep key={tap} at={tap} kind="pulse">
                  <circle cx={21 + tap * 26} cy="30" r="9" className="fill-primary" />
                </HelpStep>
              ))}
              <HelpStep at={4}>
                <HelpText x={60} y={62} size={14}>
                  ♩ = 96
                </HelpText>
              </HelpStep>
            </>
          }
        >
          Toque no botão várias vezes, junto com a música, e o andamento se ajusta sozinho.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function BeatsPerMeasureHelp() {
  return (
    <FieldHelp demo label="Tempos por compasso">
      <HelpDemoList>
        {[3, 4].map((beats) => (
          <HelpDemoItem
            key={beats}
            title={`${beats} tempos`}
            demo={Array.from({ length: beats }, (_, beat) => {
              const x = 60 + (beat - (beats - 1) / 2) * 27;
              return (
                <g key={beat}>
                  <HelpStep at={beat} kind="pulse">
                    <circle
                      cx={x}
                      cy="36"
                      r={beat === 0 ? 13 : 8}
                      className={beat === 0 ? 'fill-metronome-downbeat' : 'fill-primary'}
                    />
                  </HelpStep>
                  <HelpText x={x} y={64}>
                    {beat + 1}
                  </HelpText>
                </g>
              );
            })}
          >
            {beats === 3 ? 'Como numa valsa: forte, fraco, fraco.' : 'O mais comum: o primeiro soa mais forte.'}
          </HelpDemoItem>
        ))}
        <p className="text-muted">Com 1, todos soam iguais.</p>
      </HelpDemoList>
    </FieldHelp>
  );
}

export function TranspositionHelp() {
  return (
    <FieldHelp demo label="Transposição">
      <HelpDemoList note="Para instrumentos como clarinete, trompete, trompa e saxofone. Nos outros, deixe sem transposição.">
        <HelpDemoItem
          title="Clarinete em Si♭"
          demo={
            <>
              <HelpText x={27} y={20} size={7} className="fill-muted">
                soa
              </HelpText>
              <circle cx="27" cy="43" r="14" className="fill-surface stroke-muted/60" />
              <HelpText x={27} y={43.5} size={11}>
                Dó
              </HelpText>
              <HelpArrow x={50} y={43} length={18} />
              <HelpText x={93} y={20} size={7} className="fill-muted">
                aparece
              </HelpText>
              <HelpStep at={1}>
                <circle cx="93" cy="43" r="14" className="fill-primary" />
                <HelpText x={93} y={43.5} size={11} className="fill-white">
                  Ré
                </HelpText>
              </HelpStep>
            </>
          }
        >
          O afinador mostra a nota escrita na sua partitura, e não a que soa.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
