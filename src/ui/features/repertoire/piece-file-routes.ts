export function piecePdfViewerPath(orgSlug: string, pieceId: string, fileId: string): string {
  return `/${orgSlug}/repertorio/${pieceId}/arquivo/${fileId}`;
}

/** Parâmetro do leitor que abre o editor de sumário ao carregar. */
export const PDF_VIEWER_TOC_EDITOR_PARAM = 'sumario';

export function piecePdfViewerTocEditorPath(
  orgSlug: string,
  pieceId: string,
  fileId: string,
): string {
  return `${piecePdfViewerPath(orgSlug, pieceId, fileId)}?${PDF_VIEWER_TOC_EDITOR_PARAM}=editar`;
}

export function pieceDetailPath(orgSlug: string, pieceId: string): string {
  return `/${orgSlug}/repertorio/${pieceId}`;
}

export function pieceDownloadPath(orgSlug: string, pieceId: string): string {
  return `/${orgSlug}/repertorio/${pieceId}/download`;
}
