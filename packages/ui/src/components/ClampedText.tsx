import { useLayoutEffect, useRef, useState } from 'react';

type ClampedTextProps = {
  text: string;
  className?: string;
};

/**
 * Texto longo que começa recolhido em poucas linhas, com "Ler tudo" para abrir.
 * O botão só aparece quando o texto realmente passa do limite.
 */
export function ClampedText({ text, className = '' }: ClampedTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <div>
      <p ref={ref} className={`whitespace-pre-wrap ${expanded ? '' : 'line-clamp-3'} ${className}`}>
        {text}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-0.5 text-xs font-medium text-primary hover:underline"
        >
          {expanded ? 'Ler menos' : 'Ler tudo'}
        </button>
      )}
    </div>
  );
}
