// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FieldHelp } from './FieldHelp';
import { HelpDemoItem, HelpDemoList, HelpSheet, HelpStep } from './HelpDemo';

afterEach(cleanup);

describe('FieldHelp com demonstração', () => {
  it('abre no toque sem marcar o campo ao redor, e fecha com Esc', () => {
    render(
      <label>
        <input type="checkbox" />
        <FieldHelp demo label="Naipe">
          <HelpDemoList>
            <HelpDemoItem
              title="Conjunto"
              demo={
                <HelpStep at={2}>
                  <HelpSheet x={0} y={0} />
                </HelpStep>
              }
            >
              Explicação
            </HelpDemoItem>
          </HelpDemoList>
        </FieldHelp>
      </label>,
    );
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ajuda: Naipe' }));
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.textContent).toContain('Explicação');
    // O desenho é decorativo: quem usa leitor de tela recebe só o texto.
    expect(tooltip.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
