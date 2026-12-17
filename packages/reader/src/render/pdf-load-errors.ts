/** Motivo técnico de um PDF não ter aberto, para mostrar ao músico. */
export type PdfLoadFailureReason =
  | 'network'
  | 'storage_missing'
  | 'pdf_invalid'
  | 'pdf_password'
  | 'browser_unsupported'
  | 'unknown';

/**
 * Recursos que o pdf.js usa logo ao abrir um documento. Sem eles o leitor
 * quebra com um erro genérico; checando antes, dá para dizer ao músico que o
 * problema é o navegador (iOS/Android desatualizado).
 */
export function isPdfReaderSupported(env: {
  Promise?: unknown;
  URL?: unknown;
} = globalThis): boolean {
  const promiseCtor = env.Promise as { withResolvers?: unknown } | undefined;
  const urlCtor = env.URL as { parse?: unknown } | undefined;
  return (
    typeof promiseCtor?.withResolvers === 'function' && typeof urlCtor?.parse === 'function'
  );
}

/** Traduz o erro do pdf.js / da rede num motivo que o músico entenda. */
export function classifyPdfLoadError(error: unknown): PdfLoadFailureReason {
  if (!error || typeof error !== 'object') {
    return 'unknown';
  }

  const { name, message, status, missing } = error as {
    name?: unknown;
    message?: unknown;
    status?: unknown;
    missing?: unknown;
  };
  const text = typeof message === 'string' ? message : '';

  if (name === 'InvalidPDFException') {
    return 'pdf_invalid';
  }
  if (name === 'PasswordException') {
    return 'pdf_password';
  }
  if (name === 'ResponseException' || name === 'MissingPDFException') {
    if (missing === true || status === 404 || name === 'MissingPDFException') {
      return 'storage_missing';
    }
    return 'network';
  }
  if (name === 'TypeError' && /is not a function|is not defined|is not a constructor/i.test(text)) {
    return 'browser_unsupported';
  }
  if (
    name === 'TypeError' ||
    /failed to fetch|networkerror|network error|load failed|err_internet|err_network/i.test(text)
  ) {
    return 'network';
  }
  return 'unknown';
}
