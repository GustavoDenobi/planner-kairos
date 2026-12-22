import { toMeasureLayout, type MeasureLayout } from '@kairos/reader/measures/layout';
import type {
  PieceFileMeasureLayoutRepository,
  SharedMeasureLayout,
} from '@/application/ports/piece-file-measure-layout-repository';
import { supabase } from './client';
import type { Json } from './database.types';

const TABLE = 'piece_file_measure_layouts';
/** Versão do formato gravado, para uma mudança futura saber o que está lendo. */
const FORMAT_VERSION = 1;

const UNIQUE_VIOLATION = '23505';
const RLS_VIOLATION = '42501';
/** O gatilho não enxerga o arquivo: quem grava não tem acesso a ele. */
const NO_FILE_ACCESS = 'piece_file_measure_layout_invalid_reference';

const toJson = (layout: MeasureLayout) =>
  ({ version: FORMAT_VERSION, ...layout }) as unknown as Json;

/** Sem sessão o servidor responde como a um visitante: isso não é "sem permissão". */
async function requireSession(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    throw new Error('no_session');
  }
}

export function createPieceFileMeasureLayoutRepository(): PieceFileMeasureLayoutRepository {
  async function get(organizationId: string, pieceFileId: string): Promise<SharedMeasureLayout> {
    await requireSession();
    const { data, error } = await supabase
      .from(TABLE)
      .select('layout, revision')
      .eq('organization_id', organizationId)
      .eq('piece_file_id', pieceFileId)
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    return {
      layout: toMeasureLayout(data?.layout as Partial<MeasureLayout> | undefined),
      revision: data?.revision ?? 0,
    };
  }

  return {
    get,

    async save(organizationId, pieceFileId, layout, baseRevision) {
      await requireSession();

      if (baseRevision === 0) {
        const { data, error } = await supabase
          .from(TABLE)
          .insert({
            organization_id: organizationId,
            piece_file_id: pieceFileId,
            layout: toJson(layout),
          })
          .select('revision')
          .single();
        if (!error) {
          return { status: 'saved', revision: data.revision };
        }
        if (error.code === RLS_VIOLATION || error.message.includes(NO_FILE_ACCESS)) {
          return { status: 'forbidden' };
        }
        if (error.code !== UNIQUE_VIOLATION) {
          throw new Error(error.message);
        }
      } else {
        const { data, error } = await supabase
          .from(TABLE)
          .update({ layout: toJson(layout) })
          .eq('organization_id', organizationId)
          .eq('piece_file_id', pieceFileId)
          .eq('revision', baseRevision)
          .select('revision')
          .maybeSingle();
        if (error) {
          throw new Error(error.message);
        }
        if (data) {
          return { status: 'saved', revision: data.revision };
        }
      }

      // Nada gravado: ou outra pessoa gravou antes, ou falta permissão.
      const current = await get(organizationId, pieceFileId);
      return current.revision === baseRevision
        ? { status: 'forbidden' }
        : { status: 'conflict', current };
    },
  };
}
