/**
 * ZIP sem compressão (PDF e áudio já são comprimidos). Escrito e lido em partes,
 * para um acervo grande não precisar caber na memória, e aberto por qualquer
 * programa no computador. Sem ZIP64: até 4 GB.
 */

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_RECORD_BYTES = 22;
const MAX_COMMENT_BYTES = 0xffff;
const ZIP_VERSION = 20;
const UTF8_NAMES = 0x0800;
const CRC_CHUNK_BYTES = 4 * 1024 * 1024;

export const ZIP_MAX_BYTES = 0xffffffff;
export const ZIP_MAX_ENTRIES = 0xffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  }
  return value;
});

async function crc32(blob: Blob): Promise<number> {
  let crc = 0xffffffff;
  for (let start = 0; start < blob.size; start += CRC_CHUNK_BYTES) {
    const bytes = new Uint8Array(await blob.slice(start, start + CRC_CHUNK_BYTES).arrayBuffer());
    for (let index = 0; index < bytes.length; index += 1) {
      crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[index]!) & 0xff]!;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; day: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** Recebe os pedaços do arquivo, na ordem. */
export type ZipSink = (chunk: Blob) => Promise<void>;

export function createZipWriter(write: ZipSink, date = new Date()) {
  const { time, day } = dosDateTime(date);
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  async function append(parts: BlobPart[]) {
    const chunk = new Blob(parts);
    if (offset + chunk.size > ZIP_MAX_BYTES) {
      throw new Error('zip_too_large');
    }
    await write(chunk);
    offset += chunk.size;
  }

  return {
    async add(name: string, data: Blob): Promise<void> {
      if (central.length >= ZIP_MAX_ENTRIES) {
        throw new Error('zip_too_large');
      }
      const encodedName = new TextEncoder().encode(name);
      const crc = await crc32(data);

      const local = new DataView(new ArrayBuffer(LOCAL_HEADER_BYTES));
      local.setUint32(0, LOCAL_HEADER, true);
      local.setUint16(4, ZIP_VERSION, true);
      local.setUint16(6, UTF8_NAMES, true);
      local.setUint16(10, time, true);
      local.setUint16(12, day, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.size, true);
      local.setUint32(22, data.size, true);
      local.setUint16(26, encodedName.length, true);

      const entry = new Uint8Array(CENTRAL_HEADER_BYTES + encodedName.length);
      const view = new DataView(entry.buffer);
      view.setUint32(0, CENTRAL_HEADER, true);
      view.setUint16(4, ZIP_VERSION, true);
      view.setUint16(6, ZIP_VERSION, true);
      view.setUint16(8, UTF8_NAMES, true);
      view.setUint16(12, time, true);
      view.setUint16(14, day, true);
      view.setUint32(16, crc, true);
      view.setUint32(20, data.size, true);
      view.setUint32(24, data.size, true);
      view.setUint16(28, encodedName.length, true);
      view.setUint32(42, offset, true);
      entry.set(encodedName, CENTRAL_HEADER_BYTES);

      await append([local.buffer, encodedName, data]);
      central.push(entry);
    },

    async finish(): Promise<void> {
      const start = offset;
      const size = central.reduce((total, entry) => total + entry.length, 0);
      const end = new DataView(new ArrayBuffer(END_RECORD_BYTES));
      end.setUint32(0, END_RECORD, true);
      end.setUint16(8, central.length, true);
      end.setUint16(10, central.length, true);
      end.setUint32(12, size, true);
      end.setUint32(16, start, true);
      await append([...central, end.buffer]);
    },
  };
}

export type ZipEntry = {
  size: number;
  /** Rejeita se o conteúdo estiver corrompido. */
  read: () => Promise<Blob>;
};

const viewOf = async (blob: Blob) => new DataView(await blob.arrayBuffer());

/** Lê o índice; o conteúdo de cada item só é lido quando pedido. */
export async function readStoredZip(file: Blob): Promise<Map<string, ZipEntry>> {
  const invalid = () => new Error('zip_invalid');
  const tailStart = Math.max(0, file.size - END_RECORD_BYTES - MAX_COMMENT_BYTES);
  const tail = await viewOf(file.slice(tailStart));
  let end = tail.byteLength - END_RECORD_BYTES;
  while (end >= 0 && tail.getUint32(end, true) !== END_RECORD) {
    end -= 1;
  }
  if (end < 0) {
    throw invalid();
  }

  const count = tail.getUint16(end + 10, true);
  const centralSize = tail.getUint32(end + 12, true);
  const centralStart = tail.getUint32(end + 16, true);
  if (centralStart + centralSize > tailStart + end) {
    throw invalid();
  }
  const central = await viewOf(file.slice(centralStart, centralStart + centralSize));

  const entries = new Map<string, ZipEntry>();
  let position = 0;
  for (let index = 0; index < count; index += 1) {
    if (
      position + CENTRAL_HEADER_BYTES > central.byteLength ||
      central.getUint32(position, true) !== CENTRAL_HEADER ||
      central.getUint16(position + 10, true) !== 0
    ) {
      throw invalid();
    }
    const crc = central.getUint32(position + 16, true);
    const size = central.getUint32(position + 24, true);
    const nameLength = central.getUint16(position + 28, true);
    const extraLength =
      central.getUint16(position + 30, true) + central.getUint16(position + 32, true);
    const headerStart = central.getUint32(position + 42, true);
    const nameStart = position + CENTRAL_HEADER_BYTES;
    if (nameStart + nameLength > central.byteLength) {
      throw invalid();
    }
    const name = new TextDecoder().decode(new Uint8Array(central.buffer, nameStart, nameLength));
    entries.set(name, {
      size,
      read: async () => {
        const header = await viewOf(file.slice(headerStart, headerStart + LOCAL_HEADER_BYTES));
        if (
          header.byteLength !== LOCAL_HEADER_BYTES ||
          header.getUint32(0, true) !== LOCAL_HEADER
        ) {
          throw invalid();
        }
        const start =
          headerStart +
          LOCAL_HEADER_BYTES +
          header.getUint16(26, true) +
          header.getUint16(28, true);
        const data = file.slice(start, start + size);
        if (data.size !== size || (await crc32(data)) !== crc) {
          throw invalid();
        }
        return data;
      },
    });
    position = nameStart + nameLength + extraLength;
  }
  return entries;
}
