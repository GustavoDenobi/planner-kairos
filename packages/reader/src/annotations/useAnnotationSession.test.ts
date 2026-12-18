import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScoreAnnotation } from "../format";
import {
  useAnnotationSession,
  type AnnotationStore,
  type ScoreAnnotationUpdate,
} from "./useAnnotationSession";

type Input = Omit<ScoreAnnotation, "id">;

const stroke = (x: number) => ({
  points: [
    { x, y: 0.1 },
    { x: x + 0.1, y: 0.2 },
  ],
  strokeWidth: 0.002,
});

function input(x = 0.1): Input {
  return {
    pageNumber: 1,
    layer: "personal",
    type: "stroke",
    geometry: stroke(x),
    color: "#000",
  };
}

function saved(id: string, x = 0.1): ScoreAnnotation {
  return { id, ...input(x) };
}

function createStore() {
  let nextId = 1;
  const store = {
    createMany: vi.fn(async (inputs: Input[]) =>
      inputs.map((item) => ({ ...item, id: `saved-${nextId++}` })),
    ),
    update: vi.fn(
      async (id: string, change: ScoreAnnotationUpdate) =>
        ({ ...saved(id), ...change }) as ScoreAnnotation,
    ),
    delete: vi.fn(async () => {}),
  } satisfies AnnotationStore<ScoreAnnotation, Input>;
  return store;
}

function setup(
  annotations: ScoreAnnotation[] = [],
  store = createStore(),
  canPersist = true,
) {
  const hook = renderHook(
    (props: { annotations: ScoreAnnotation[] }) =>
      useAnnotationSession<ScoreAnnotation, Input>({
        annotations: props.annotations,
        canPersist,
        store,
        createDraft: (item) => ({ ...item, id: `draft-${crypto.randomUUID()}` }),
        toCreateInput: (draft) => {
          const { id, ...rest } = draft;
          void id;
          return rest;
        },
        autoSaveDelayMs: 1000,
      }),
    { initialProps: { annotations } },
  );
  return { ...hook, store };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useAnnotationSession", () => {
  it("salva rascunhos sozinho depois da pausa", async () => {
    const { result, store } = setup();

    act(() => {
      result.current.addDraft(input());
    });
    expect(result.current.displayAnnotations).toHaveLength(1);
    expect(result.current.saveStatus).toBe("pending");
    expect(store.createMany).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(store.createMany).toHaveBeenCalledTimes(1);
    expect(result.current.draftAnnotations).toHaveLength(0);
    expect(result.current.saveStatus).toBe("saved");
  });

  it("não cria rascunho sem permissão de gravar", () => {
    const { result } = setup([], createStore(), false);
    let id: string | undefined = "x";
    act(() => {
      id = result.current.addDraft(input());
    });
    expect(id).toBeUndefined();
    expect(result.current.displayAnnotations).toHaveLength(0);
  });

  it("esconde a anotação apagada e a exclui ao salvar", async () => {
    const { result, store } = setup([saved("a1")]);

    act(() => {
      result.current.erase("a1");
    });
    expect(result.current.displayAnnotations).toHaveLength(0);

    await act(async () => {
      await result.current.persist();
    });
    expect(store.delete).toHaveBeenCalledWith("a1");
  });

  it("desfaz criação, exclusão e alteração", () => {
    const { result } = setup([saved("a1", 0.1)]);

    act(() => {
      result.current.addDraft(input(0.5));
    });
    expect(result.current.displayAnnotations).toHaveLength(2);
    act(() => {
      result.current.undo();
    });
    expect(result.current.displayAnnotations).toHaveLength(1);

    act(() => {
      result.current.erase("a1");
    });
    expect(result.current.displayAnnotations).toHaveLength(0);
    act(() => {
      result.current.undo();
    });
    expect(result.current.displayAnnotations).toHaveLength(1);

    const before = result.current.displayAnnotations[0]!;
    let after: ScoreAnnotation | null = null;
    act(() => {
      after = result.current.applyUpdate("a1", { color: "#f00" });
    });
    act(() => {
      result.current.recordUpdate(before, after!);
    });
    expect(result.current.displayAnnotations[0]!.color).toBe("#f00");
    expect(result.current.hasUnsavedChanges).toBe(true);
    act(() => {
      result.current.undo();
    });
    expect(result.current.displayAnnotations[0]!.color).toBe("#000");
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.canUndo).toBe(false);
  });

  it("desfazer depois de salvo apaga a anotação criada", async () => {
    const { result, store, rerender } = setup();

    act(() => {
      result.current.addDraft(input());
    });
    await act(async () => {
      await result.current.persist();
    });
    const created = await store.createMany.mock.results[0]!.value;
    rerender({ annotations: created });

    act(() => {
      result.current.undo();
    });
    await act(async () => {
      await result.current.persist();
    });
    expect(store.delete).toHaveBeenCalledWith(created[0].id);
  });

  it("mantém os rascunhos e marca erro quando a gravação falha", async () => {
    const store = createStore();
    store.createMany.mockResolvedValueOnce(null as unknown as ScoreAnnotation[]);
    const { result } = setup([], store);

    act(() => {
      result.current.addDraft(input());
    });
    let ok = true;
    await act(async () => {
      ok = await result.current.persist();
    });

    expect(ok).toBe(false);
    expect(result.current.saveStatus).toBe("error");
    expect(result.current.draftAnnotations).toHaveLength(1);
  });

  it("finish grava tudo, informa o progresso e limpa a sessão", async () => {
    const { result, store } = setup([saved("a1")]);
    const progress = vi.fn();

    act(() => {
      result.current.addDraft(input());
      result.current.erase("a1");
    });
    let ok = false;
    await act(async () => {
      ok = await result.current.finish(progress);
    });

    expect(ok).toBe(true);
    expect(store.delete).toHaveBeenCalledWith("a1");
    expect(store.createMany).toHaveBeenCalledTimes(1);
    expect(progress).toHaveBeenCalledWith({ completed: 2, total: 2 });
    expect(progress).toHaveBeenLastCalledWith(null);
    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.canUndo).toBe(false);
  });

  it("flush roda os editores abertos antes de salvar", async () => {
    const { result, store } = setup();
    const editorFlush = vi.fn(() => {
      result.current.addDraft(input());
    });

    act(() => {
      result.current.registerEditorFlush(editorFlush);
    });
    await act(async () => {
      result.current.flush();
      await vi.runOnlyPendingTimersAsync();
    });

    expect(editorFlush).toHaveBeenCalled();
    expect(store.createMany).toHaveBeenCalledTimes(1);
  });

  it("salva o pendente ao desmontar", async () => {
    const { result, store, unmount } = setup();
    act(() => {
      result.current.addDraft(input());
    });
    unmount();
    await vi.runOnlyPendingTimersAsync();
    expect(store.createMany).toHaveBeenCalledTimes(1);
  });
});
