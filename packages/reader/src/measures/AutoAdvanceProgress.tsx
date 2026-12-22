import { useLayoutEffect, useRef, useState } from 'react';
import type { AutoAdvanceProgressState } from './useAutoAdvance';

/** Linha fina colada na borda de baixo da barra do metrônomo. */
export function AutoAdvanceProgress({ progress }: { progress: AutoAdvanceProgressState }) {
  const [shown, setShown] = useState({ width: 0, durationMs: 0 });
  const keyRef = useRef(progress.key);
  useLayoutEffect(() => {
    if (keyRef.current !== progress.key) {
      // Sistema novo: zera sem animação e anima a partir daí no quadro seguinte.
      keyRef.current = progress.key;
      setShown({ width: 0, durationMs: 0 });
      const frame = requestAnimationFrame(() =>
        setShown({ width: progress.value, durationMs: progress.durationMs }),
      );
      return () => cancelAnimationFrame(frame);
    }
    setShown({ width: progress.value, durationMs: progress.durationMs });
  }, [progress]);

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 -bottom-px h-1 ${
        progress.countIn ? 'bg-muted/25' : 'bg-primary/20'
      }`}
      aria-hidden
    >
      <div
        className={`h-full rounded-r-full ${progress.countIn ? 'bg-muted' : 'bg-primary'}`}
        style={{
          width: `${shown.width * 100}%`,
          transition: `width ${shown.durationMs}ms linear`,
        }}
      />
    </div>
  );
}
