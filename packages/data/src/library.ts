import type { Book, Chapter, DictionaryEntry, DictionarySource, IssueRef, Language, LetterTable, LexiconEntry, TranslationSource } from './types.ts';

/** Where the compiled data is read from. The app supplies one; tests supply another. */
export interface DataSource {
  json(path: string): Promise<unknown>;
  text(path: string): Promise<string>;
  /**
   * Fetches a file and lets it go, where fetching one keeps it for reading with no
   * connection (the web app, through its service worker). Absent where nothing is kept so,
   * or where the data is already on the device.
   */
  keep?(path: string): Promise<void>;
}

/**
 * Reads build/app/ over HTTP from a base URL ("./data/"). `version` names the build the data
 * belongs to and is sent with every request, so that an app never reads a file its browser kept
 * from an earlier build, whose shape may differ.
 */
export function createFetchDataSource(baseUrl: string, version = '', keeps = false): DataSource {
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const query = version ? '?v=' + encodeURIComponent(version) : '';
  async function once(path: string): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(base + path + query);
    } catch {
      throw new LoadError('offline', path);
    }
    if (!response.ok) throw new LoadError(response.status === 404 ? 'missing' : 'server', path, response.status);
    return response;
  }
  // A request that fails for a passing reason (no answer, a server error) is made once more
  // after a moment; a file that is not there is not asked for twice.
  async function get(path: string): Promise<Response> {
    try {
      return await once(path);
    } catch (error) {
      if (error instanceof LoadError && error.kind === 'missing') throw error;
      await new Promise((resolve) => setTimeout(resolve, 700));
      return once(path);
    }
  }
  return {
    json: async (path) => {
      const response = await get(path);
      try {
        return await response.json();
      } catch {
        throw new LoadError('damaged', path);
      }
    },
    text: async (path) => (await get(path)).text(),
    ...(keeps ? { keep: async (path: string) => void (await (await get(path)).arrayBuffer()) } : {}),
  };
}

/** Why a file could not be read: no answer, not there, the server's fault, or not what it should be. */
export class LoadError extends Error {
  readonly kind: 'offline' | 'missing' | 'server' | 'damaged';
  readonly status: number;
  constructor(kind: LoadError['kind'], path: string, status = 0) {
    super(`${path}: ${status || kind}`);
    this.kind = kind;
    this.status = status;
  }
}

/** A load failure in words a reader can act on. */
export function describeLoadError(error: unknown): string {
  if (!(error instanceof LoadError)) return 'Something went wrong while reading it.';
  if (error.kind === 'offline') return 'There was no answer: the connection may be down.';
  if (error.kind === 'missing') return 'Its file is not there. A newer version of the reader may have been published; reloading the page will fetch it.';
  if (error.kind === 'server') return `The server answered with an error (${error.status}).`;
  return 'Its file arrived damaged.';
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

/** Every file a book's text is in. */
export function chapterPaths(book: Readonly<Book>): string[] {
  return book.chapters.map((_, index) => `ch/${book.dir}/${String(index + 1).padStart(3, '0')}.json`);
}

/** Every file of the compiled data that a reader may ask for. */
export function allPaths(books: readonly Book[]): string[] {
  const shards = Array.from({ length: CONCORDANCE_SHARDS }, (_, n) => String(n).padStart(2, '0'));
  return [
    ...['books.json', 'translations.json', 'dictionaries.json', 'originals.json', 'morph.json', 'issues.json', 'sources.md', 'guide.md', 'lexicon.grc.json', 'lexicon.hbo.json'],
    ...books.flatMap(chapterPaths),
    ...(['grc', 'hbo'] as const).flatMap((lang) => ['conc', 'form', 'dict'].flatMap((kind) => shards.map((n) => `${kind}/${lang}/${n}.json`))),
  ];
}

/**
 * Keeps the given files for reading with no connection, a few at a time, telling how many
 * are done. Resolves to how many could not be fetched.
 */
export async function keepPaths(library: Library, paths: readonly string[], progress: (done: number, all: number) => void): Promise<number> {
  const keep = library.source.keep?.bind(library.source);
  if (!keep) return paths.length;
  let next = 0;
  let done = 0;
  let failed = 0;
  const worker = async (): Promise<void> => {
    while (next < paths.length) {
      const path = paths[next++] ?? '';
      await keep(path).catch(() => (failed += 1));
      progress(++done, paths.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return failed;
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

/** For each grammatical form of a word, which of its concordance's verses hold it, as numbers into that list. */
export async function loadWordForms(library: Library, lang: Language, key: string): Promise<Readonly<Record<string, readonly number[]>>> {
  const shard = String(concordanceShard(key)).padStart(2, '0');
  const file = await cached<Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>>(library, `form/${lang}/${shard}.json`);
  return file[key] ?? {};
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

export function loadLetters(library: Library): Promise<Readonly<Record<Language, LetterTable>>> {
  return cached(library, 'letters.json');
}

export function loadIssues(library: Library): Promise<readonly IssueRef[]> {
  return cached(library, 'issues.json');
}

/** sources.md: where the text comes from, and the attribution its licenses require. */
export function loadSourcesText(library: Library): Promise<string> {
  return cached(library, 'sources.md', 'text');
}

/** guide.md: how to read what the reader shows. */
export function loadGuideText(library: Library): Promise<string> {
  return cached(library, 'guide.md', 'text');
}

export function loadIssueText(library: Library, file: string): Promise<string> {
  return cached(library, `issues/${file}`, 'text');
}
