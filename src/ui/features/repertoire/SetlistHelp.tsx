import { FieldHelp } from '@kairos/ui/FieldHelp';
import {
  HelpArrow,
  HelpDemoItem,
  HelpDemoList,
  HelpSheet,
  HelpStep,
  HelpText,
} from '@kairos/ui/HelpDemo';

const LIT = 'fill-primary/20 stroke-primary';

function ListBox({ x, title }: { x: number; title: string }) {
  return (
    <>
      <rect x={x} y="8" width="44" height="68" rx="5" className="fill-surface stroke-muted/60" />
      <HelpText x={x + 22} y={16} size={6}>
        {title}
      </HelpText>
    </>
  );
}

function ListRow({ x, row, className = 'fill-primary/25' }: { x: number; row: number; className?: string }) {
  return <rect x={x + 6} y={24 + row * 16} width="32" height="11" rx="3" className={className} />;
}

/** Da programação do evento ao setlist. */
export function SetlistFromProgramHelp() {
  return (
    <FieldHelp demo label="Partituras do setlist">
      <HelpDemoList note="O setlist é uma cópia: o que mudar depois na programação não entra nele sozinho.">
        <HelpDemoItem
          title="Da programação para o leitor"
          demo={
            <>
              <ListBox x={6} title="Programação" />
              <ListBox x={70} title="Setlist" />
              <HelpArrow x={53} y={44} length={13} />
              {[0, 1, 2].map((row) => (
                <g key={row}>
                  <ListRow x={6} row={row} />
                  <HelpStep at={1 + row * 0.6} kind="move" fromX={-64}>
                    <ListRow x={70} row={row} className="fill-primary" />
                  </HelpStep>
                </g>
              ))}
            </>
          }
        >
          As obras entram na mesma ordem, com os trechos e as observações. Tire as que não vai usar
          e, se houver mais de uma partitura, escolha a sua.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Acrescentar ao setlist e, junto, à programação do evento. */
export function SetlistProgramSyncHelp() {
  return (
    <FieldHelp demo label="Também adicionar à programação">
      <HelpDemoList>
        <HelpDemoItem
          title="Nos dois lugares"
          demo={
            <>
              <ListBox x={6} title="Setlist" />
              <ListBox x={70} title="Programação" />
              {[0, 1].map((row) => (
                <g key={row}>
                  <ListRow x={6} row={row} />
                  <ListRow x={70} row={row} />
                </g>
              ))}
              <HelpStep at={1}>
                <ListRow x={6} row={2} className="fill-primary" />
              </HelpStep>
              <HelpStep at={2}>
                <ListRow x={70} row={2} className="fill-primary" />
              </HelpStep>
            </>
          }
        >
          Marcado, a obra entra no seu setlist e na programação que todos do evento veem.
          Desmarcado, só no seu setlist.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}

/** Como o setlist se comporta no leitor. */
export function SetlistReadingHelp() {
  return (
    <FieldHelp demo label="Partituras do setlist no leitor">
      <HelpDemoList>
        <HelpDemoItem
          title="Trecho"
          demo={[1, 2, 3, 4].map((page, index) => (
            <g key={page}>
              <HelpSheet x={7 + index * 28} y={24} height={36} label={String(page)} />
              {page === 3 ? (
                <HelpStep at={1}>
                  <HelpSheet x={7 + index * 28} y={24} height={36} label="3" className={LIT} />
                  <HelpText x={18 + index * 28} y={14} size={7} className="fill-primary">
                    abre aqui
                  </HelpText>
                </HelpStep>
              ) : null}
            </g>
          ))}
        >
          Diz onde a partitura abre. As outras páginas continuam à mão.
        </HelpDemoItem>
        <HelpDemoItem
          title="Trocar de obra"
          demo={
            <>
              <rect x="20" y="8" width="80" height="68" rx="5" className="fill-surface stroke-muted/60" />
              <rect x="20" y="8" width="80" height="15" rx="5" className="fill-border" />
              <HelpArrow x={82} y={15.5} length={11} />
              <HelpStep at={1} kind="pulse">
                <circle cx="88" cy="15.5" r="8" className="fill-primary/50" />
              </HelpStep>
              <HelpText x={56} y={49}>
                Obra 1
              </HelpText>
              <HelpStep at={2}>
                <rect x="24" y="27" width="72" height="45" className="fill-surface" />
                <HelpText x={56} y={49} className="fill-primary">
                  Obra 2
                </HelpText>
              </HelpStep>
            </>
          }
        >
          Use a barra de cima do leitor. Chegar ao fim de um trecho não troca de obra sozinho.
        </HelpDemoItem>
      </HelpDemoList>
    </FieldHelp>
  );
}
