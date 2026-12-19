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

  it("com um trecho, a virada sai pelas bordas dele, mas só na navegação lateral", async () => {
    const onPastEdge = vi.fn();
    const pageRange = { start: 1, end: 1 };
    await renderReader({ onPastEdge, pageRange });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("1");
    expect(onPastEdge).toHaveBeenCalledWith("next");
    cleanup();

    // Sem outro item para onde ir, o trecho não prende o leitor.
    await renderReader({ pageRange });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(page()).toBe("2");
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

  it("grava a preferência ao mudar o modo de navegação", async () => {
    await renderReader();
    fireEvent.click(screen.getByLabelText("Usar navegação vertical"));
    expect(memoryPreferences.save).toHaveBeenCalledWith({
      navigation: "vertical",
    });
    expect(screen.getByLabelText("Usar navegação lateral")).toBeTruthy();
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
