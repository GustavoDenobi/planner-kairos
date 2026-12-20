type FieldValue = string | boolean | string[];

/** `base`: os dados como estavam quando cada campo foi preenchido. */
export type FormDraft<F> = { form: F; base: F };

export function newFormDraft<F>(form: F): FormDraft<F> {
  return { form, base: form };
}

function sameField(a: unknown, b: unknown): boolean {
  return Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((id) => b.includes(id))
    : a === b;
}

function fieldsOf<F extends Record<keyof F, FieldValue>>(form: F): (keyof F)[] {
  return Object.keys(form) as (keyof F)[];
}

export function isFormDirty<F extends Record<keyof F, FieldValue>>(
  { form, base }: FormDraft<F>,
  fields: readonly (keyof F)[] = fieldsOf(form),
): boolean {
  return fields.some((field) => !sameField(form[field], base[field]));
}

/**
 * Traz os dados atuais para o formulário sem mexer no que a pessoa alterou. `conflicts`:
 * campos que ela e outra pessoa mudaram, cada uma de um jeito.
 */
export function mergeFormDraft<F extends Record<keyof F, FieldValue>>(
  { form, base }: FormDraft<F>,
  next: F,
): { draft: FormDraft<F>; conflicts: (keyof F)[] } {
  const merged = { form: { ...form }, base: { ...base } };
  const conflicts: (keyof F)[] = [];
  for (const field of fieldsOf(form)) {
    if (sameField(form[field], base[field])) {
      merged.form[field] = next[field];
      merged.base[field] = next[field];
    } else if (sameField(form[field], next[field])) {
      merged.base[field] = next[field];
    } else if (!sameField(base[field], next[field])) {
      conflicts.push(field);
    }
  }
  return { draft: merged, conflicts };
}

/** Depois de salvar `fields`: vale o que ficou gravado, menos onde a pessoa já digitou de novo. */
export function commitFormDraft<F extends Record<keyof F, FieldValue>>(
  draft: FormDraft<F>,
  fields: readonly (keyof F)[],
  submitted: F,
  saved: F,
): FormDraft<F> {
  const next = { form: { ...draft.form }, base: { ...draft.base } };
  for (const field of fields) {
    next.base[field] = saved[field];
    if (sameField(draft.form[field], submitted[field])) {
      next.form[field] = saved[field];
    }
  }
  return next;
}
