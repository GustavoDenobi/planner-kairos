import type { CSSProperties, ComponentType } from "react";
import {
  IconMoon,
  IconScroll,
  IconSun,
  IconSunDim,
} from "@/ui/components/icons";

export type PdfColorMode = "light" | "dim" | "sepia" | "dark";

export const PDF_COLOR_MODES: readonly PdfColorMode[] = [
  "light",
  "dim",
  "sepia",
  "dark",
];

export function isPdfColorMode(value: unknown): value is PdfColorMode {
  return (
    typeof value === "string" &&
    (PDF_COLOR_MODES as readonly string[]).includes(value)
  );
}

type ModeMeta = {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  /** Cor do papel (o branco da página) nesse modo. */
  paper: string;
};

export const PDF_COLOR_MODE_META: Record<PdfColorMode, ModeMeta> = {
  light: { label: "Claro", Icon: IconSun, paper: "#ffffff" },
  dim: { label: "Esmaecido", Icon: IconSunDim, paper: "#c7c7c7" },
  sepia: { label: "Sépia", Icon: IconScroll, paper: "#f1e4c8" },
  dark: { label: "Escuro", Icon: IconMoon, paper: "#000000" },
};

/**
 * Mapeia linearmente cada canal: preto → `ink`, branco → `paper`.
 * Valores em 0–1 por canal (r, g, b).
 */
export const TONE_MAPS: Partial<
  Record<
    PdfColorMode,
    { ink: [number, number, number]; paper: [number, number, number] }
  >
> = {
  dim: { ink: [0, 0, 0], paper: [0.78, 0.78, 0.78] },
  sepia: { ink: [0.23, 0.15, 0.09], paper: [0.945, 0.894, 0.784] },
};

export const pdfColorFilterId = (mode: PdfColorMode) =>
  `pdf-color-mode-${mode}`;

/** Estilo de filtro para a página renderizada (canvas). Escuro usa a classe `invert`. */
export function pdfPageFilterStyle(
  mode: PdfColorMode,
): CSSProperties | undefined {
  return TONE_MAPS[mode]
    ? { filter: `url(#${pdfColorFilterId(mode)})` }
    : undefined;
}
