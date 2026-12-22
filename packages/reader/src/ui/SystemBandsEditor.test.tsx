// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SystemBandsEditor } from "./SystemBandsEditor";

afterEach(cleanup);

const band = (top: number, bottom: number) => ({
  top,
  bottom,
  staffTop: top + 0.1,
  staffBottom: bottom - 0.1,
});

function renderEditor() {
  const onChange = vi.fn();
  render(
    <SystemBandsEditor
      bands={[band(0, 0.5), band(0.5, 1)]}
      isManual={false}
      onChange={onChange}
      onReset={vi.fn()}
      barsFor={() => [0.5]}
      onBarsChange={vi.fn()}
    />,
  );
  return onChange;
}

/** O jsdom ignora `pointer-events` herdado: confere quem o liga ou desliga primeiro. */
function receivesPointer(element: Element) {
  const owner = element.closest(".pointer-events-auto, .pointer-events-none");
  return owner?.classList.contains("pointer-events-auto") ?? true;
}

describe("SystemBandsEditor", () => {
  it("deixa tocar em todos os controles", () => {
    renderEditor();
    fireEvent.click(screen.getByLabelText("Opções da linha 2"));
    const blocked = screen
      .getAllByRole("button")
      .filter((button) => !receivesPointer(button))
      .map((button) => button.getAttribute("aria-label"));
    expect(blocked).toEqual([]);
  });

  it("junta a linha com a de cima pelo menu", () => {
    const onChange = renderEditor();
    fireEvent.click(screen.getByLabelText("Opções da linha 2"));
    fireEvent.click(screen.getByLabelText("Remover a divisão acima da linha 2"));
    expect(onChange).toHaveBeenCalledWith([0, 1]);
  });
});
