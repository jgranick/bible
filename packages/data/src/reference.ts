import type { Book, Reference } from './types.ts';

/** "jhn.15.1" or "jhn.15" -> a reference, or null. */
export function parseVerseId(id: string): Reference | null {
  const [book, chapter, verse] = id.split('.');
  if (!book || !chapter || !/^\d+$/.test(chapter)) return null;
  return { book, chapter: Number(chapter), verse: verse && /^\d+$/.test(verse) ? Number(verse) : 0 };
}

export function formatVerseId(ref: Readonly<Reference>): string {
  return ref.verse > 0 ? `${ref.book}.${ref.chapter}.${ref.verse}` : `${ref.book}.${ref.chapter}`;
}

/** "John 15:1", or "John 15" for a whole chapter. */
export function formatReference(ref: Readonly<Reference>, books: readonly Book[]): string {
  const book = books.find((b) => b.code === ref.book);
  const name = book ? book.name : ref.book;
  return ref.verse > 0 ? `${name} ${ref.chapter}:${ref.verse}` : `${name} ${ref.chapter}`;
}

function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * What a person types for a reference: "john 3:16", "jhn 3.16", "1 cor 13", "ps 23", "gen".
 * A book is matched by its code, its name, or an unambiguous beginning of its name. Returns
 * null where no book matches or the chapter is not in the book.
 */
export function parseReference(input: string, books: readonly Book[]): Reference | null {
  const m = /^\s*((?:[1-3]\s*)?[a-z][a-z .]*?)\s*(?:(\d+)(?:\s*[:.,\s]\s*(\d+))?)?\s*$/i.exec(input);
  if (!m || !m[1]) return null;
  const want = squash(m[1]);
  if (want.length < 2) return null;
  let book = books.find((b) => b.code === want || squash(b.name) === want || (b.written !== undefined && squash(b.written) === want));
  if (!book) {
    const starts = books.filter((b) => squash(b.name).startsWith(want) || (b.written !== undefined && squash(b.written).startsWith(want)));
    // "ps" and "psalms" for "Psalm"; "jo" is ambiguous and matches nothing.
    if (starts.length === 1) book = starts[0];
    else book = books.find((b) => want.startsWith(squash(b.name)) && want.length - squash(b.name).length <= 1);
  }
  if (!book) return null;
  const chapter = m[2] ? Number(m[2]) : 1;
  const verses = book.chapters[chapter - 1];
  if (verses === undefined) return null;
  const verse = m[3] ? Number(m[3]) : 0;
  if (verse > verses) return null;
  return { book: book.code, chapter, verse };
}

/** The chapter before or after, across book boundaries; null at either end. */
export function stepChapter(ref: Readonly<Reference>, step: -1 | 1, books: readonly Book[]): Reference | null {
  const at = books.findIndex((b) => b.code === ref.book);
  const book = books[at];
  if (!book) return null;
  const chapter = ref.chapter + step;
  if (chapter >= 1 && chapter <= book.chapters.length) return { book: book.code, chapter, verse: 0 };
  const next = books[at + step];
  if (!next) return null;
  return { book: next.code, chapter: step > 0 ? 1 : next.chapters.length, verse: 0 };
}
