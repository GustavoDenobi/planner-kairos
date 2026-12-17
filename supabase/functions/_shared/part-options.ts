// The organization's parts and divisions, numbered for prompts that ask the AI
// which part a score belongs to.
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export type PartOption = { partId: string; partDivisionId: string | null; label: string };

const MAX_PART_OPTIONS = 400;

/** "1. Flauta", "2. Flauta › 1"... for the prompt. */
export function numberedPartOptions(options: PartOption[]): string {
  return options.length
    ? options.map((option, index) => `${index + 1}. ${option.label}`).join('\n')
    : '(this ensemble has no parts registered: answer 0)';
}

export async function loadPartOptions(
  adminClient: SupabaseClient,
  organizationId: string,
): Promise<PartOption[]> {
  const [{ data: parts, error: partsError }, { data: divisions, error: divisionsError }] =
    await Promise.all([
      adminClient
        .from('parts')
        .select('id, name, sort_order')
        .eq('organization_id', organizationId)
        .order('sort_order')
        .order('name'),
      adminClient
        .from('part_divisions')
        .select('id, part_id, name, sort_order')
        .eq('organization_id', organizationId)
        .order('sort_order')
        .order('name'),
    ]);
  if (partsError || divisionsError) {
    throw new Error('parts_load_failed');
  }

  const options: PartOption[] = [];
  for (const part of parts ?? []) {
    options.push({ partId: part.id, partDivisionId: null, label: part.name });
    for (const division of (divisions ?? []).filter((item) => item.part_id === part.id)) {
      options.push({
        partId: part.id,
        partDivisionId: division.id,
        label: `${part.name} › ${division.name}`,
      });
    }
  }
  return options.slice(0, MAX_PART_OPTIONS);
}

