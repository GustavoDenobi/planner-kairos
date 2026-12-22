import { useCallback } from 'react';
import type { SaveMeasureLayout } from '@kairos/reader/measures';
import { useOffline } from '@/ui/app/AppServicesContext';

/** Salva os compassos desta partitura para todos que a acessam; sem conexão, vai depois. */
export function useMeasureLayoutSaver(
  organizationId: string | null | undefined,
  pieceFileId: string | null | undefined,
): SaveMeasureLayout {
  const offline = useOffline();
  return useCallback(
    async (previous, next) => {
      if (!organizationId || !pieceFileId) {
        return null;
      }
      const result = await offline.saveMeasureLayoutChange(
        organizationId,
        pieceFileId,
        previous,
        next,
      );
      if (result.ok) {
        return null;
      }
      if (result.error === 'forbidden') {
        return {
          message: 'Você não tem permissão para ajustar os compassos desta partitura. A mudança foi desfeita.',
          restored: await offline.getMeasureLayoutForReading(organizationId, pieceFileId),
        };
      }
      return {
        message: 'Não foi possível guardar o ajuste neste aparelho. Ele vale só até fechar a partitura.',
        restored: null,
      };
    },
    [offline, organizationId, pieceFileId],
  );
}
