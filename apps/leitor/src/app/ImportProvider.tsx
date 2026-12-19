import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toast } from '@kairos/ui/Toast';
import type { ImportResult } from '../data/repertoire';
import { importMessage } from '../pages/import-message';
import { ImportModal } from '../pages/ImportModal';
import { listenForIncomingFiles } from '../platform/incoming-files';
import { ImportContext } from './import-context';

type Batch = { id: string; files: File[] };

/** Importação de arquivos escolhidos no app ou recebidos de outros ("Compartilhar com"). */
export function ImportProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  // Em fila: outro app pode mandar arquivos com a janela já aberta.
  const [queue, setQueue] = useState<Batch[]>([]);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const startImport = useCallback((files: File[]) => {
    if (files.length > 0) {
      setQueue((current) => [...current, { id: crypto.randomUUID(), files }]);
    }
  }, []);

  useEffect(
    () =>
      listenForIncomingFiles(({ files, failed }) => {
        startImport(files);
        if (failed > 0) {
          setMessage(
            failed === 1
              ? 'Não foi possível abrir um arquivo recebido.'
              : `Não foi possível abrir ${failed} arquivos recebidos.`,
          );
        }
      }),
    [startImport],
  );

  const closeCurrent = () => setQueue((current) => current.slice(1));

  function finish(results: ImportResult[]) {
    closeCurrent();
    setVersion((current) => current + 1);
    setMessage(importMessage(results));
    const pieceIds = new Set(results.flatMap((result) => (result.ok ? [result.pieceId] : [])));
    if (pieceIds.size === 1) {
      navigate(`/repertorio/${[...pieceIds][0]}`);
    } else if (pieceIds.size > 1) {
      navigate('/repertorio');
    }
  }

  const value = useMemo(() => ({ startImport, version }), [startImport, version]);
  const batch = queue[0];

  return (
    <ImportContext.Provider value={value}>
      {children}
      {batch ? (
        <ImportModal key={batch.id} files={batch.files} onClose={closeCurrent} onFinish={finish} />
      ) : null}
      <Toast message={message} onDismiss={() => setMessage(null)} />
    </ImportContext.Provider>
  );
}
