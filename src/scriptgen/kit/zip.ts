// A minimal zip writer (stored, no compression) so the app can hand out the Claude skill as one file without a library. Plain code, runs under node.

export type ZipEntry = { path: string; text: string };

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  return table;
})();

export const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const u16 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff];
const u32 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

/** The entries as one zip file. The names are UTF-8 (flag bit 11) and the date is fixed so the same input gives the same bytes. */
export const zipOf = (entries: ZipEntry[]): Uint8Array => {
  const encoder = new TextEncoder();
  const parts: number[][] = [];
  const central: number[][] = [];
  let offset = 0;
  const dosTime = 0;
  const dosDate = (46 << 9) | (1 << 5) | 1; // 2026-01-01
  for (const entry of entries) {
    const name = encoder.encode(entry.path.replace(/\\/g, '/'));
    const data = encoder.encode(entry.text);
    const crc = crc32(data);
    const local = [...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dosTime), ...u16(dosDate), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name];
    parts.push(local, Array.from(data));
    central.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(dosTime), ...u16(dosDate), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]);
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((sum, row) => sum + row.length, 0);
  const end = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(entries.length), ...u16(entries.length), ...u32(centralSize), ...u32(offset), ...u16(0)];
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((sum, row) => sum + row.length, 0));
  let at = 0;
  for (const row of all) { out.set(row, at); at += row.length; }
  return out;
};

/** Reads a stored zip back (for the test and for a quick check of a download): the entries with their text and whether the stored CRC matches. */
export const unzipStored = (bytes: Uint8Array): Array<{ path: string; text: string; crcOk: boolean }> => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const out: Array<{ path: string; text: string; crcOk: boolean }> = [];
  let at = 0;
  while (at + 30 <= bytes.length && view.getUint32(at, true) === 0x04034b50) {
    const crc = view.getUint32(at + 14, true);
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + 30, at + 30 + nameLength));
    const data = bytes.subarray(at + 30 + nameLength + extraLength, at + 30 + nameLength + extraLength + size);
    out.push({ path: name, text: decoder.decode(data), crcOk: crc32(data) === crc });
    at += 30 + nameLength + extraLength + size;
  }
  return out;
};
