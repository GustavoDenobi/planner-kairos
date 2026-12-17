import { useLayoutEffect, useRef, useState } from 'react';
import type { MusicalSymbol } from '@/domain/repertoire';
import {
  MUSICAL_SYMBOLS,
  MUSICAL_SYMBOL_CATEGORIES,
  MUSICAL_SYMBOL_CATEGORY_LABELS,
  isSmuflPrivateUseCharacter,
  musicalSymbolRowsForCategory,
} from '@/domain/repertoire';
import {
  ANNOTATION_SMUFL_FONT_FAMILY,
  SMUFL_GLYPH_FONT_FAMILY,
} from '@/ui/features/repertoire/annotation-text-metrics';
import { useEnsureSmuflFont } from '@/ui/features/repertoire/useEnsureSmuflFont';

const GLYPH_MEASURE_PX = 64;
const GLYPH_BUTTON_PX = 36;
const GLYPH_TARGET_INK_PX = 20;
const STACCATO_TARGET_INK_PX = 8;

function glyphTargetInkPx(char: string): number {
  const codePoint = char.codePointAt(0);
  if (codePoint === 0xe4a2 || codePoint === 0xe4a3) {
    return STACCATO_TARGET_INK_PX;
  }
  return GLYPH_TARGET_INK_PX;
}

type MusicalSymbolPanelProps = {
  onInsert: (char: string) => void;
  /** Painel principal da ferramenta de símbolos: mais altura. */
  prominent?: boolean;
};

function CenteredSmuflGlyph({ char }: { char: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    const size = canvas.parentElement?.clientWidth || GLYPH_BUTTON_PX;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, size, size);
    context.font = `${GLYPH_MEASURE_PX}px "${ANNOTATION_SMUFL_FONT_FAMILY}"`;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillStyle = getComputedStyle(canvas).color;

    const metrics = context.measureText(char);
    const inkWidth = Math.max(
      (metrics.actualBoundingBoxLeft ?? 0) + (metrics.actualBoundingBoxRight ?? 0),
      metrics.width,
      1,
    );
    const inkHeight = Math.max(
      (metrics.actualBoundingBoxAscent ?? 0) + (metrics.actualBoundingBoxDescent ?? 0),
      1,
    );
    const centerX =
      ((metrics.actualBoundingBoxRight ?? 0) - (metrics.actualBoundingBoxLeft ?? 0)) / 2;
    const centerY =
      ((metrics.actualBoundingBoxDescent ?? 0) - (metrics.actualBoundingBoxAscent ?? 0)) / 2;
    const scale =
      (size * (glyphTargetInkPx(char) / GLYPH_BUTTON_PX)) / Math.max(inkWidth, inkHeight);

    context.translate(size / 2, size / 2);
    context.scale(scale, scale);
    context.translate(-centerX, -centerY);
    context.fillText(char, 0, 0);
  }, [char]);

  return <canvas ref={canvasRef} className="pointer-events-none" aria-hidden="true" />;
}

const RECENT_SYMBOLS_STORAGE_KEY = 'planner.musical-symbols.recent';
const RECENT_SYMBOLS_LIMIT = 8;

function readRecentSymbolIds(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_SYMBOLS_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function rememberRecentSymbol(id: string) {
  try {
    const next = [id, ...readRecentSymbolIds().filter((current) => current !== id)].slice(
      0,
      RECENT_SYMBOLS_LIMIT,
    );
    window.localStorage.setItem(RECENT_SYMBOLS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Sem armazenamento local: os recentes só não são lembrados.
  }
}

export function MusicalSymbolPanel({ onInsert, prominent = false }: MusicalSymbolPanelProps) {
  const smuflFontReady = useEnsureSmuflFont();
  // Lidos ao abrir e mantidos fixos enquanto o painel está aberto, para os botões
  // não mudarem de lugar sob o dedo; o próximo uso já mostra a ordem nova.
  const [recentSymbols] = useState<MusicalSymbol[]>(() =>
    readRecentSymbolIds()
      .map((id) => MUSICAL_SYMBOLS.find((symbol) => symbol.id === id))
      .filter((symbol): symbol is MusicalSymbol => symbol != null),
  );

  function handleInsert(symbol: MusicalSymbol) {
    rememberRecentSymbol(symbol.id);
    onInsert(symbol.char);
  }

  function renderSymbolButton(symbol: MusicalSymbol) {
    const isSmufl = isSmuflPrivateUseCharacter(symbol.char);
    const showFallback = isSmufl && !smuflFontReady;
    const centerGlyph =
      isSmufl &&
      smuflFontReady &&
      (symbol.category === 'articulation' || symbol.category === 'strings');
    return (
      <button
        key={symbol.id}
        type="button"
        role="option"
        aria-label={symbol.label}
        title={symbol.label}
        onClick={() => handleInsert(symbol)}
        className={`inline-flex items-center justify-center rounded-lg border border-border text-text hover:bg-primary/10 ${
          centerGlyph
            ? 'h-9 w-9 overflow-hidden p-0 leading-none'
            : isSmufl && smuflFontReady
              ? 'min-h-9 min-w-9 px-2 leading-none'
              : 'min-w-9 px-2 py-1 text-sm'
        }`}
        style={
          isSmufl && smuflFontReady && !centerGlyph
            ? { fontFamily: SMUFL_GLYPH_FONT_FAMILY, fontSize: '1.25rem' }
            : undefined
        }
      >
        {showFallback ? (
          symbol.label
        ) : centerGlyph ? (
          <CenteredSmuflGlyph char={symbol.char} />
        ) : (
          symbol.char
        )}
      </button>
    );
  }

  return (
    <div
      role="listbox"
      aria-label="Símbolos musicais"
      className={`musical-symbol-glyph overflow-x-hidden overflow-y-auto ${
        prominent ? 'max-h-64' : 'max-h-40 border-t border-border pt-1'
      }`}
      aria-busy={!smuflFontReady}
    >
      {recentSymbols.length > 0 ? (
        <div className="mb-2">
          <p className="mb-1 px-1 text-xs font-medium text-muted">Recentes</p>
          <div className="flex flex-wrap gap-1">{recentSymbols.map(renderSymbolButton)}</div>
        </div>
      ) : null}
      {MUSICAL_SYMBOL_CATEGORIES.map((category) => (
        <div key={category} className="mb-2 last:mb-0">
          <p className="mb-1 px-1 text-xs font-medium text-muted">
            {MUSICAL_SYMBOL_CATEGORY_LABELS[category]}
          </p>
          <div className="flex flex-col gap-1">
            {musicalSymbolRowsForCategory(category).map((row) => (
              <div key={row[0]?.id} className="flex flex-wrap gap-1">
                {row.map(renderSymbolButton)}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
