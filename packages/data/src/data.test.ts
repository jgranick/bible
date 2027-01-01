import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  concordanceShard,
  createLibrary,
  foldSearchText,
  formatReference,
  loadBooks,
  loadChapter,
  loadConcordance,
  loadDictionary,
  loadDictionarySources,
  loadLexicon,
  parseReference,
  parseVerseId,
  searchLexicon,
  stepChapter,
} from './index.ts';
import type { DataSource } from './index.ts';

// The tests read the real export, so they also check that the Python and TypeScript sides agree.
const root = fileURLToPath(new URL('../../../build/app/', import.meta.url));
const source: DataSource = {
  json: async (path) => JSON.parse(readFileSync(root + path, 'utf8')),
  text: async (path) => readFileSync(root + path, 'utf8'),
};

describe('references', () => {
  it('parses what a person types', async () => {
    const books = await loadBooks(createLibrary(source));
    expect(parseReference('john 3:16', books)).toEqual({ book: 'jhn', chapter: 3, verse: 16 });
    expect(parseReference('jhn 3.16', books)).toEqual({ book: 'jhn', chapter: 3, verse: 16 });
    expect(parseReference('1 cor 13', books)).toEqual({ book: '1co', chapter: 13, verse: 0 });
    expect(parseReference('psalms 23', books)).toEqual({ book: 'psa', chapter: 23, verse: 0 });
    expect(parseReference('gen', books)).toEqual({ book: 'gen', chapter: 1, verse: 0 });
    // A book is found by the name the text gives it as well as by the English one.
    expect(parseReference('james 2:17', books)).toEqual({ book: 'jas', chapter: 2, verse: 17 });
    expect(parseReference('jacob 2:17', books)).toEqual({ book: 'jas', chapter: 2, verse: 17 });
    expect(parseReference('judah 1', books)).toEqual({ book: 'jud', chapter: 1, verse: 0 });
    expect(parseReference('judg 1', books)).toEqual({ book: 'jdg', chapter: 1, verse: 0 });
    expect(parseReference('john 99', books)).toBeNull();
    expect(parseReference('jo 1', books)).toBeNull();
    expect(parseReference('account', books)).toBeNull();
  });

  it('formats and steps', async () => {
    const books = await loadBooks(createLibrary(source));
    expect(formatReference({ book: 'jhn', chapter: 15, verse: 1 }, books)).toBe('John 15:1');
    expect(parseVerseId('gen.1.3')).toEqual({ book: 'gen', chapter: 1, verse: 3 });
    expect(stepChapter({ book: 'mal', chapter: 3, verse: 0 }, 1, books)).toEqual({ book: 'mat', chapter: 1, verse: 0 });
    expect(stepChapter({ book: 'gen', chapter: 1, verse: 0 }, -1, books)).toBeNull();
  });
});

describe('the export', () => {
  it('links every view word to a token of its verse', async () => {
    const library = createLibrary(source);
    const books = await loadBooks(library);
    for (const code of ['gen', 'jhn']) {
      const book = books.find((b) => b.code === code)!;
      const chapter = await loadChapter(library, book, 1);
      for (const verse of chapter.verses) {
        for (const [, token] of [...verse.plain, ...verse.reading]) {
          expect(token).toBeGreaterThanOrEqual(-1);
          expect(token).toBeLessThan(verse.tokens.length);
        }
      }
    }
  });

  it('finds a word by gloss, transliteration and lemma, and its verses', async () => {
    const library = createLibrary(source);
    const greek = await loadLexicon(library, 'grc');
    expect(searchLexicon(greek, 'account')[0]?.entry.key).toBe('λόγος');
    expect(searchLexicon(greek, 'logos')[0]?.entry.key).toBe('λόγος');
    expect(searchLexicon(greek, 'λογος')[0]?.entry.key).toBe('λόγος');
    const verses = await loadConcordance(library, 'grc', 'λόγος');
    expect(verses).toContain('jhn.1.1');
    expect(concordanceShard('λόγος')).toBeLessThan(64);
    const said = await loadDictionary(library, 'grc', 'λόγος');
    const sources = await loadDictionarySources(library);
    expect(said.map((e) => e.source)).toEqual(['strong', 'dodson', 'abbott-smith']);
    expect(said.every((e) => sources[e.source]?.credit)).toBe(true);
    // Our text does not split "son" where Brown, Driver and Briggs do: both parts are shown.
    expect((await loadDictionary(library, 'hbo', 'H1121')).filter((e) => e.source === 'bdb').map((e) => e.id)).toEqual(['H1121a', 'H1121b']);
    expect(foldSearchText('בָּרָא')).toBe('ברא');
  });
});
