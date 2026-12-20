import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudyRecordingRecord } from '@kairos/tools/recording-types';

/** Abre a partitura em que a gravação foi feita, na página em que ela começou. */
export function useOpenRecordingScore(): (recording: StudyRecordingRecord) => void {
  const navigate = useNavigate();
  return useCallback(
    ({ pieceFileId, startPage }) =>
      navigate(`/partitura/${pieceFileId}${startPage ? `?pagina=${startPage}` : ''}`),
    [navigate],
  );
}
