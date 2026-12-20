import { getNativeFiles } from './native-files';

function clickDownloadLink(href: string, filename?: string) {
  const link = document.createElement('a');
  link.href = href;
  if (filename) {
    link.download = filename;
  }
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}

export async function downloadFromUrl(url: string, filename?: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Download failed');
  }

  await downloadBlob(await response.blob(), filename);
}

export async function downloadBlob(blob: Blob, filename?: string): Promise<void> {
  const nativeFiles = getNativeFiles();
  if (nativeFiles) {
    await nativeFiles.save(new File([blob], filename ?? 'arquivo', { type: blob.type }));
    return;
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    clickDownloadLink(objectUrl, filename);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
