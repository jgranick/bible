import type { Book, Chapter, DictionaryEntry, DictionarySource, IssueRef, Language, LexiconEntry, TranslationSource } from './types.ts';

/** Where the compiled data is read from. The app supplies one; tests supply another. */
export interface DataSource {
  json(path: string): Promise<unknown>;
  text(path: string): Promise<string>;
}

/**
 * Reads build/app/ over HTTP from a base URL ("./data/"). `version` names the build the data
 * belongs to and is sent with every request, so that an app never reads a file its browser kept
 * from an earlier build, whose shape may differ.
 */
export function createFetchDataSource(baseUrl: string, version = ''): DataSource {
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const query = version ? '?v=' + encodeURIComponent(version) : '';
  async function get(path: string): Promise<Response> {
    const response = await fetch(base + path + query);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response;
  }
  return {
    json: async (path) => (await get(path)).json(),
    text: async (path) => (await get(path)).text(),
  };
}

export const CONCORDANCE_SHARDS = 64;

/** The concordance file a word key is in; tools/export.py computes the same number. */
export function concordanceShard(key: string): number {
  let sum = 0;
  for (const char of key) sum += char.codePointAt(0) ?? 0;
  return sum % CONCORDANCE_SHARDS;
}

/** Loads each file once and keeps it. */
export interface Library {
  readonly source: DataSource;
  readonly cache: Map<string, Promise<unknown>>;
}

export function createLibrary(source: DataSource): Library {
  return { source, cache: new Map() };
}

function cached<Value>(library: Library, path: string, kind: 'json' | 'text' = 'json'): Promise<Value> {
  let entry = library.cache.get(path);
  if (!entry) {
    entry = kind === 'json' ? library.source.json(path) : library.source.text(path);
    // A failed load is not kept, so the next call tries again.
    entry.catch(() => library.cache.delete(path));
    library.cache.set(path, entry);
  }
  return entry as Promise<Value>;
}

export function loadBooks(library: Library): Promise<readonly Book[]> {
  return cached(library, 'books.json');
}

export function loadChapter(library: Library, book: Readonly<Book>, chapter: number): Promise<Chapter> {
  return cached(library, `ch/${book.dir}/${String(chapter).padStart(3, '0')}.json`);
}

export function loadLexicon(library: Library, lang: Language): Promise<readonly LexiconEntry[]> {
  return cached(library, `lexicon.${lang}.json`);
}

/** The lexicon as a map from word key to entry. */
export async function loadLexiconIndex(library: Library, lang: Language): Promise<ReadonlyMap<string, LexiconEntry>> {
  const path = `index:${lang}`;
  let entry = library.cache.get(path) as Promise<ReadonlyMap<string, LexiconEntry>> | undefined;
  if (!entry) {
    entry = loadLexicon(library, lang).then((entries) => new Map(entries.map((e) => [e.key, e])));
    library.cache.set(path, entry);
  }
  return entry;
}

/** Every verse id a word stands in, in canonical order. */
export async function loadConcordance(library: Library, lang: Language, key: string): Promise<readonly string[]> {
  const shard = String(concordanceShard(key)).padStart(2, '0');
  const file = await cached<Readonly<Record<string, readonly string[]>>>(library, `conc/${lang}/${shard}.json`);
  return file[key] ?? [];
}

/** What the public dictionaries say of a word, in the order they are shown. */
export async function loadDictionary(library: Library, lang: Language, key: string): Promise<readonly DictionaryEntry[]> {
  const shard = String(concordanceShard(key)).padStart(2, '0');
  const file = await cached<Readonly<Record<string, readonly DictionaryEntry[]>>>(library, `dict/${lang}/${shard}.json`);
  return file[key] ?? [];
}

/** By language, the words the lexicon has shown in the original unless the reader says otherwise. */
export function loadOriginals(library: Library): Promise<Readonly<Partial<Record<Language, readonly string[]>>>> {
  return cached(library, 'originals.json');
}

/** The translations, in the order they are offered; the first is the default. */
export function loadTranslations(library: Library): Promise<Readonly<Record<string, TranslationSource>>> {
  return cached(library, 'translations.json');
}

/** The name and credit of each dictionary. */
export function loadDictionarySources(library: Library): Promise<Readonly<Record<string, DictionarySource>>> {
  return cached(library, 'dictionaries.json');
}

/** What each grammar code means, by language. */
export function loadMorphology(library: Library): Promise<Readonly<Record<Language, Readonly<Record<string, string>>>>> {
  return cached(library, 'morph.json');
}

export function loadIssues(library: Library): Promise<readonly IssueRef[]> {
  return cached(library, 'issues.json');
}

/** sources.md: where the text comes from, and the attribution its licenses require. */
export function loadSourcesText(library: Library): Promise<string> {
  return cached(library, 'sources.md', 'text');
}

export function loadIssueText(library: Library, file: string): Promise<string> {
  return cached(library, `issues/${file}`, 'text');
}
