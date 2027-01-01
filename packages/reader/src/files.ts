import type { Book } from '@bible/data';

import { emptyPersonal } from './personal.ts';
import type { Personal } from './personal.ts';

/**
 * What a reader has added, as files in the repository's own formats: tab-separated, one
 * decision to a line, stably sorted. The tree can be laid over a clone of the repository.
 *
 *   personal/known.grc.tsv, known.hbo.tsv   key            a word the reader knows
 *   personal/kept.tsv                       id, list, added  a kept verse; list "" is the bookmarks
 *   personal/notes.tsv                      id, note       a note on a verse (\n for a line break)
 *   translations/mine/<book>/<chapter>.tsv  id, text       the reader's translation of a verse
 *
 * Every id is a verse of the original's numbering, not the English.
 */
export interface TextFile {
  readonly path: string;
  readonly text: string;
}

const NAME = 'mine';

function escapeCell(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, ' ');
}

function unescapeCell(text: string): string {
  return text.replace(/\\(\\|n)/g, (_, c: string) => (c === 'n' ? '\n' : '\\'));
}

/** Verse ids in the order of the books, then chapter and verse. */
export function verseOrder(books: readonly Book[]): (a: string, b: string) => number {
  const place = new Map(books.map((book, index) => [book.code, index]));
  const parts = (id: string): [number, number, number] => {
    const [book = '', chapter = '0', verse = '0'] = id.split('.');
    return [place.get(book) ?? 999, Number(chapter), Number(verse)];
  };
  return (a, b) => {
    const [x, y] = [parts(a), parts(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [header, ...rows].map((row) => row.join('\t')).join('\n') + '\n';
}

export function personalFiles(personal: Readonly<Personal>, books: readonly Book[]): TextFile[] {
  const order = verseOrder(books);
  const files: TextFile[] = [];
  for (const lang of ['grc', 'hbo'] as const) {
    if (personal.known[lang].length) files.push({ path: `personal/known.${lang}.tsv`, text: table(['key'], [...personal.known[lang]].sort().map((key) => [key])) });
  }
  if (personal.kept.length) {
    const kept = [...personal.kept].sort((a, b) => a.list.localeCompare(b.list) || order(a.id, b.id));
    files.push({ path: 'personal/kept.tsv', text: table(['id', 'list', 'added'], kept.map((k) => [k.id, escapeCell(k.list), k.added])) });
  }
  const notes = Object.keys(personal.notes).sort(order);
  if (notes.length) files.push({ path: 'personal/notes.tsv', text: table(['id', 'note'], notes.map((id) => [id, escapeCell(personal.notes[id] ?? '')])) });
  const chapters = new Map<string, string[][]>();
  for (const id of Object.keys(personal.translation).sort(order)) {
    const [code = '', chapter = ''] = id.split('.');
    const book = books.find((b) => b.code === code);
    if (!book) continue;
    const path = `translations/${NAME}/${book.dir}/${chapter.padStart(3, '0')}.tsv`;
    let rows = chapters.get(path);
    if (!rows) chapters.set(path, (rows = []));
    rows.push([id, escapeCell(personal.translation[id] ?? '')]);
  }
  for (const [path, rows] of chapters) files.push({ path, text: table(['id', 'text'], rows) });
  return files;
}

function rowsOf(text: string): string[][] {
  return text
    .split('\n')
    .slice(1)
    .filter((line) => line !== '')
    .map((line) => line.split('\t'));
}

/** Reads such files back. A file it does not know is passed over. */
export function readPersonalFiles(files: readonly TextFile[]): Personal {
  const personal = emptyPersonal();
  for (const { path, text } of files) {
    const known = /(?:^|\/)personal\/known\.(grc|hbo)\.tsv$/.exec(path);
    if (known) {
      const lang = known[1] === 'grc' ? 'grc' : 'hbo';
      for (const [key] of rowsOf(text)) if (key) personal.known[lang].push(key);
    } else if (/(?:^|\/)personal\/kept\.tsv$/.test(path)) {
      for (const [id, list = '', added = ''] of rowsOf(text)) if (id) personal.kept.push({ id, list: unescapeCell(list), added });
    } else if (/(?:^|\/)personal\/notes\.tsv$/.test(path)) {
      for (const [id, note = ''] of rowsOf(text)) if (id && note) personal.notes[id] = unescapeCell(note);
    } else if (/(?:^|\/)translations\/[^/]+\/[^/]+\/\d+\.tsv$/.test(path)) {
      for (const [id, verse = ''] of rowsOf(text)) if (id && verse) personal.translation[id] = unescapeCell(verse);
    }
  }
  return personal;
}

/** Lays what was read over what is there: a word, a kept verse, a note or a verse read in is added or replaces its like. */
export function mergePersonal(into: Personal, from: Readonly<Personal>): void {
  for (const lang of ['grc', 'hbo'] as const) into.known[lang] = [...new Set([...into.known[lang], ...from.known[lang]])];
  for (const kept of from.kept) if (!into.kept.some((k) => k.id === kept.id && k.list === kept.list)) into.kept.push({ ...kept });
  Object.assign(into.notes, from.notes);
  Object.assign(into.translation, from.translation);
}

// ---------------------------------------------------------------- a zip of text files

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** The files as one zip archive, stored without compression: every tool opens it, and none is needed to write it. */
export function zipFiles(files: readonly TextFile[]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.path);
    const data = encoder.encode(file.text);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, part) => n + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The text files of a zip archive, whether stored or deflated (as most tools write them). */
export async function unzipFiles(bytes: Uint8Array): Promise<TextFile[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('not a zip archive');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files: TextFile[] = [];
  for (let n = 0; n < count && view.getUint32(at, true) === 0x02014b50; n++) {
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + packed);
    if (path.endsWith('/') || (method !== 0 && method !== 8)) continue;
    files.push({ path, text: decoder.decode(method === 8 ? await inflate(data) : data) });
  }
  return files;
}
