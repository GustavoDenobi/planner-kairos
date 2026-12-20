/** Um item como aparece na tela: onde está (`slot` + ordem na lista) e o que mostra. */
export type ViewEntry = {
  key: string;
  /** Grupo visual do item (ex.: o dia, na agenda). */
  slot: string;
  /** Só o que o usuário vê. Links temporários e datas de controle ficam fora. */
  content: unknown;
};

export type ViewChanges = {
  /** `inPlace`: só textos mudaram; `layout`: algum item entrou, saiu ou mudou de lugar. */
  kind: 'same' | 'inPlace' | 'layout';
  /** Itens novos ou alterados, na ordem da tela. */
  changedKeys: string[];
};

/** JSON com chaves em ordem fixa: a cópia do aparelho e a resposta podem montar o objeto de formas diferentes. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)),
        )
      : item,
  );
}

export function sameContent(a: unknown, b: unknown): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

export function compareViews(current: ViewEntry[], next: ViewEntry[]): ViewChanges {
  const before = new Map(current.map((entry) => [entry.key, entry]));
  const changedKeys = next
    .filter((entry) => {
      const previous = before.get(entry.key);
      return (
        !previous ||
        previous.slot !== entry.slot ||
        !sameContent(previous.content, entry.content)
      );
    })
    .map((entry) => entry.key);

  const sameLayout =
    current.length === next.length &&
    current.every((entry, index) => entry.key === next[index].key && entry.slot === next[index].slot);

  if (!sameLayout) {
    return { kind: 'layout', changedKeys };
  }
  return { kind: changedKeys.length > 0 ? 'inPlace' : 'same', changedKeys };
}
