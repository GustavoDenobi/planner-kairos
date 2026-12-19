/** Conteúdo em base64, sem o prefixo `data:`. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsDataURL(blob);
  });
}

/** Múltiplo de 3: cada pedaço vira base64 sem preenchimento no meio do arquivo. */
export const BASE64_CHUNK_BYTES = 3 * 512 * 1024;

/** O arquivo em pedaços, para não passar um PDF grande inteiro de uma vez ao lado nativo. */
export async function* base64Chunks(
  blob: Blob,
  chunkBytes = BASE64_CHUNK_BYTES,
): AsyncGenerator<string> {
  for (let start = 0; start < blob.size; start += chunkBytes) {
    yield await blobToBase64(blob.slice(start, start + chunkBytes));
  }
}
