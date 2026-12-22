// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type * as pdfjs from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScoreAnnotation } from "../format";
import { groupAnnotationsByPage } from "./group-annotations";
import { ScoreReader, type ScoreReaderProps } from "./ScoreReader";
import { useScoreReader, type UseScoreReaderOptions } from "./useScoreReader";

vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: {}, getDocument: vi.fn() }));

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function fakePdf(numPages: number): pdfjs.PDFDocumentProxy {
  const page = {
    cleanup: () => true,
    getViewport: ({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
    }),
    render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
  };
  return {
    numPages,
    getPage: () => Promise.resolve(page),
  } as unknown as pdfjs.PDFDocumentProxy;
}

type Draft = Omit<ScoreAnnotation, "id">;
type Options = UseScoreReaderOptions<ScoreAnnotation, Draft>;

const always = () => true;
const completeDraft: Options["completeDraft"] = (base) => ({
  ...base,
  layer: "personal",
});
const createDraft: Options["createDraft"] = (input) => ({
  ...input,
  id: "draft-1",
});
const toCreateInput: Options["toCreateInput"] = (draft) => draft;
const store: Options["store"] = {
  createMany: () => Promise.resolve([]),
  update: () => Promise.resolve(null),
  delete: () => Promise.resolve(),
};
const noAnnotations: ScoreAnnotation[] = [];
const memoryPreferences = {
  load: () => ({
    colorMode: "light" as const,
    navigation: "horizontal" as const,
    detectContent: false,
  }),
  save: vi.fn(),
};

/** Leitor só com o pacote: sem camadas, setlist nem nada do Planner. */
function StandaloneReader({
  options,
  ...props
}: Omit<ScoreReaderProps<ScoreAnnotation>, "reader"> & {
  options: Partial<Options>;
}) {
  const reader = useScoreReader<ScoreAnnotation, Draft>({
    url: "",
    annotations: noAnnotations,
    canAnnotate: true,
    store,
    completeDraft,
    createDraft,
    toCreateInput,
    canErase: always,
    isVisible: always,
    preferences: memoryPreferences,
    ...options,
  });
  return (
    <>
      <output data-testid="page">{reader.currentPage}</output>
      <ScoreReader reader={reader} {...props} />
    </>
  );
}

async function renderReader(
  options: Partial<Options> = {},
  props: Omit<ScoreReaderProps<ScoreAnnotation>, "reader"> = {},
) {
  const preloadedPdf = fakePdf(2);
  render(<StandaloneReader options={{ preloadedPdf, ...options }} {...props} />);
  await act(async () => {});
}

const page = () => screen.getByTestId("page").textContent;

describe("ScoreReader", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ObserverStub);
    vi.stubGlobal("IntersectionObserver", ObserverStub);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("troca de página pelo teclado e avisa ao passar das pontas", async () => {
    const onPastEdge = vi.fn();
    await renderReader({ onPastEdge });
    expect(page()).toBe("1");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("2");
    expect(onPastEdge).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("2");
    expect(onPastEdge).toHaveBeenCalledWith("next");
  });

  it("não sai do documento enquanto o app usa o toque na página", async () => {
    const onPastEdge = vi.fn();
    await renderReader({ onPastEdge, interactionLocked: true });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("2");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onPastEdge).not.toHaveBeenCalled();
  });

  it("a tecla tratada pelo app não troca de página", async () => {
    await renderReader({ onKeyDown: () => true });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("1");
  });

  it("entra e sai da anotação sem menu de camadas do app", async () => {
    const onAnnotatingChange = vi.fn();
    await renderReader({ onAnnotatingChange });
    fireEvent.click(screen.getByLabelText("Anotar"));
    expect(screen.getByLabelText("Caneta")).toBeTruthy();
    expect(onAnnotatingChange).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("1");
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Voltar"));
    });
    expect(screen.getByLabelText("Anotar")).toBeTruthy();
    expect(onAnnotatingChange).toHaveBeenLastCalledWith(false);
  });

  it("sem permissão não oferece anotação", async () => {
    await renderReader({ canAnnotate: false });
    expect(screen.queryByLabelText("Anotar")).toBeNull();
  });

  it("mostra os slots do app e o bloqueio de páginas", async () => {
    await renderReader(
      {},
      {
        lockedPages: new Set([2]),
        slots: {
          header: <p>cabeçalho</p>,
          layerMenu: <button type="button">camadas</button>,
          pageOverlay: (pageNumber) => <p>marca {pageNumber}</p>,
          lockedPage: <p>bloqueada</p>,
        },
      },
    );
    expect(screen.getByText("cabeçalho")).toBeTruthy();
    expect(screen.getByText("camadas")).toBeTruthy();
    expect(screen.queryByLabelText("Anotar")).toBeNull();
    expect(screen.getByText("marca 1")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await act(async () => {});
    expect(screen.getByText("bloqueada")).toBeTruthy();
    expect(screen.queryByText("marca 2")).toBeNull();
  });

  it("explica os modos de leitura que o documento oferece", async () => {
    await renderReader();
    fireEvent.click(screen.getByLabelText("Modo de leitura: Página a página"));
    fireEvent.click(screen.getByLabelText("Ajuda: Modos de leitura"));
    const help = screen.getByRole("tooltip");
    expect(help.textContent).toContain("Página a página");
    expect(help.textContent).toContain("Rolagem contínua");
    expect(help.querySelectorAll("svg").length).toBe(screen.getAllByRole("radio").length);
  });

  it("põe o Sumário ao lado do modo de leitura, se houver", async () => {
    const onOpenToc = vi.fn();
    await renderReader({}, { onOpenToc });
    const names = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    const mode = names.indexOf("Modo de leitura: Página a página");
    expect(names[mode + 1]).toBe("Sumário");
    fireEvent.click(screen.getByLabelText("Sumário"));
    expect(onOpenToc).toHaveBeenCalled();
  });

  describe("linha a linha", () => {
    const linePreferences = {
      load: () => ({
        ...memoryPreferences.load(),
        navigation: "vertical" as const,
        lineByLine: true,
      }),
      save: vi.fn(),
    };
    const systemMap: Options["systemMap"] = new Map([
      [1, []],
      [2, []],
    ]);
    const lineReading = { onOpenSettings: vi.fn(), saveStatus: "saved" as const };
    const open = async (options: Partial<Options>) => {
      await renderReader(
        { lineModeAvailable: true, systemMap, preferences: linePreferences, ...options },
        { slots: { lineReading } },
      );
      fireEvent.click(screen.getByLabelText("Modo de leitura: Linha a linha"));
    };

    it("tem a engrenagem e os Compassos no bloco dela", async () => {
      await open({ canEditLines: true });
      const block = screen.getByRole("radio", { name: /Linha a linha/ }).parentElement;
      const measures = screen.getByLabelText("Compassos");
      expect(measures.parentElement).toBe(block);
      expect(screen.getByLabelText("Configurar a leitura linha a linha").parentElement).toBe(block);

      fireEvent.click(measures);
      await act(async () => {});
      expect(screen.queryByLabelText("Compassos")).toBeNull();
      fireEvent.click(screen.getByText("Concluir ajuste"));
      await act(async () => {});
      expect(screen.getByLabelText("Compassos")).toBeTruthy();
    });

    it("não oferece Compassos a quem não pode ajustar", async () => {
      await open({ canEditLines: false });
      expect(screen.getByLabelText("Configurar a leitura linha a linha")).toBeTruthy();
      expect(screen.queryByLabelText("Compassos")).toBeNull();
    });

    it("não oferece Compassos nos outros modos", async () => {
      await renderReader({ lineModeAvailable: true, canEditLines: true, systemMap });
      fireEvent.click(screen.getByLabelText("Modo de leitura: Página a página"));
      expect(screen.queryByLabelText("Compassos")).toBeNull();
    });
  });

  it("grava a preferência ao mudar o modo de navegação", async () => {
    await renderReader();
    fireEvent.click(screen.getByLabelText("Modo de leitura: Página a página"));
    fireEvent.click(screen.getByRole("radio", { name: /Rolagem contínua/ }));
    expect(memoryPreferences.save).toHaveBeenCalledWith({
      navigation: "vertical",
    });
    expect(screen.getByLabelText("Modo de leitura: Rolagem contínua")).toBeTruthy();
  });
});

describe("groupAnnotationsByPage", () => {
  const note = (id: string, pageNumber: number): ScoreAnnotation => ({
    id,
    pageNumber,
    layer: "personal",
    type: "note",
    geometry: { x: 0, y: 0, body: "" },
    color: "note",
  });

  it("reaproveita as páginas que não mudaram", () => {
    const a = note("a", 1);
    const b = note("b", 2);
    const before = groupAnnotationsByPage([a, b], new Map());
    const after = groupAnnotationsByPage([a, b, note("c", 2)], before);
    expect(after.get(1)).toBe(before.get(1));
    expect(after.get(2)).toHaveLength(2);
  });
});
