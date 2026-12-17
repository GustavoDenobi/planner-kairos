import { useEffect, useRef, useState } from "react";
import { IconCheck } from "@/ui/components/icons";
import {
  PDF_COLOR_MODE_META,
  PDF_COLOR_MODES,
  TONE_MAPS,
  pdfColorFilterId,
  type PdfColorMode,
} from "./pdf-color-mode";

/** Definições SVG dos filtros de tom; renderizar uma vez dentro do leitor. */
export function PdfColorModeFilters() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        {Object.entries(TONE_MAPS).map(([mode, map]) => (
          <filter
            key={mode}
            id={pdfColorFilterId(mode as PdfColorMode)}
            colorInterpolationFilters="sRGB"
          >
            <feComponentTransfer>
              {(["R", "G", "B"] as const).map((channel, index) => {
                const ink = map!.ink[index]!;
                const paper = map!.paper[index]!;
                const props = {
                  type: "linear",
                  slope: paper - ink,
                  intercept: ink,
                };
                return channel === "R" ? (
                  <feFuncR key={channel} {...props} />
                ) : channel === "G" ? (
                  <feFuncG key={channel} {...props} />
                ) : (
                  <feFuncB key={channel} {...props} />
                );
              })}
            </feComponentTransfer>
          </filter>
        ))}
      </defs>
    </svg>
  );
}

type Props = {
  value: PdfColorMode;
  onChange: (mode: PdfColorMode) => void;
  buttonClassName: string;
  /** Mostra o nome do modo ao lado do ícone (menu "mais opções" no celular). */
  showLabel?: boolean;
};

export function PdfColorModeDropdown({
  value,
  onChange,
  buttonClassName,
  showLabel = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const current = PDF_COLOR_MODE_META[value];
  const CurrentIcon = current.Icon;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Cores da partitura: ${current.label}`}
        title={`Cores: ${current.label}`}
        className={buttonClassName}
      >
        <CurrentIcon className="h-4 w-4 shrink-0" />
        {showLabel ? `Cores: ${current.label}` : null}
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label="Cores da partitura"
          className="absolute left-1/2 top-full z-30 mt-1 min-w-[10rem] -translate-x-1/2 rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {PDF_COLOR_MODES.map((mode) => {
            const meta = PDF_COLOR_MODE_META[mode];
            const selected = mode === value;
            return (
              <button
                key={mode}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(mode);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-bg ${
                  selected ? "font-medium text-primary" : "text-text"
                }`}
              >
                <meta.Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1">{meta.label}</span>
                {selected ? <IconCheck className="h-4 w-4 shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
