/** Lado maior da foto guardada. Basta para ver arranhões e caber no PDF sem pesar na cota. */
export const PHOTO_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

export type PreparedPhoto = { jpeg: Blob; width: number; height: number };

export class UnsupportedImageError extends Error {
  constructor() {
    super('unsupported_image');
  }
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Respeita a orientação EXIF das fotos de celular.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Cai para <img> (navegadores sem suporte ao formato via createImageBitmap).
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new UnsupportedImageError();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reduz a imagem para no máximo PHOTO_MAX_SIDE e converte em JPEG. */
export async function prepareInstrumentPhoto(file: Blob): Promise<PreparedPhoto> {
  const source = await decode(file);
  const sourceWidth = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sourceHeight = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!sourceWidth || !sourceHeight) {
    throw new UnsupportedImageError();
  }

  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(sourceWidth, sourceHeight));
  const width = Math.round(sourceWidth * scale);
  const height = Math.round(sourceHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new UnsupportedImageError();
  }
  // Fundo branco para PNG com transparência.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  if ('close' in source) {
    source.close();
  }

  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
  );
  if (!jpeg) {
    throw new UnsupportedImageError();
  }
  return { jpeg, width, height };
}
