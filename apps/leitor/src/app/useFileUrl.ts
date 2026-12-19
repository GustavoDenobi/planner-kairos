import { useEffect, useState } from 'react';
import type { PieceFile } from '../data/repertoire';
import { useLibrary } from './library-context';

/** Endereço temporário para tocar um arquivo do app; some quando o arquivo muda. */
export function useFileUrl(file: PieceFile | null): { url: string | null; failed: boolean } {
  const { repertoire } = useLibrary();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!file) {
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    repertoire.readFile(file).then(
      (data) => {
        if (!cancelled) {
          objectUrl = URL.createObjectURL(data);
          setUrl(objectUrl);
        }
      },
      (error: unknown) => {
        console.error('Falha ao abrir o arquivo', error);
        if (!cancelled) {
          setFailed(true);
        }
      },
    );
    return () => {
      cancelled = true;
      setUrl(null);
      setFailed(false);
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [file, repertoire]);

  return { url, failed };
}
