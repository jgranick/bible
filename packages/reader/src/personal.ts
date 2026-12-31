import type { Language } from '@bible/data';
import { getStorageJSONOr, getStorageKeys, removeStorageItem, setStorageJSON } from '@flighthq/preferences';

import type { ReaderHost } from './host.ts';

/**
 * What a reader adds of their own: the words they know, the verses they keep, their notes and
 * their own translation. It is kept on the device, apart from the settings, and written out in
 * the repository's own file formats (see personalFiles), so that it can be read, compared and
 * kept under version control like every other layer.
 */
export interface Personal {
  /** Words the reader knows, by language: no gloss is shown for them among the rarer-word helps. */
  known: Record<Language, string[]>;
  /** Kept verses, each in a list. The list named "" is the bookmarks. */
  kept: Kept[];
  /** A note on a verse, by verse id. */
  notes: Record<string, string>;
  /** The reader's own translation, by verse id of the original. */
  translation: Record<string, string>;
}

export interface Kept {
  /** A verse id ("jhn.15.13"). */
  id: string;
  /** The list it is kept in; "" is the bookmarks. */
  list: string;
  /** The day it was kept, as YYYY-MM-DD. */
  added: string;
}

const PREFIX = 'bible.personal.';

/** The translation is kept a book to a key, so that no one stored value grows without bound. */
const TRANSLATION = PREFIX + 'translation.';

export function emptyPersonal(): Personal {
  return { known: { grc: [], hbo: [] }, kept: [], notes: {}, translation: {} };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function record(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (value && typeof value === 'object') {
    for (const [key, text] of Object.entries(value)) if (typeof text === 'string' && text) out[key] = text;
  }
  return out;
}

export function loadPersonal(host: Readonly<ReaderHost>): Personal {
  const personal = emptyPersonal();
  const store = host.preferences;
  if (!store) return personal;
  const known = getStorageJSONOr<Partial<Record<Language, unknown>>>(store, PREFIX + 'known', {}).value;
  personal.known = { grc: strings(known?.grc), hbo: strings(known?.hbo) };
  const kept: unknown = getStorageJSONOr<unknown>(store, PREFIX + 'kept', []).value;
  if (Array.isArray(kept)) {
    for (const item of kept as Partial<Kept>[]) {
      if (item && typeof item.id === 'string') personal.kept.push({ id: item.id, list: typeof item.list === 'string' ? item.list : '', added: typeof item.added === 'string' ? item.added : '' });
    }
  }
  personal.notes = record(getStorageJSONOr<unknown>(store, PREFIX + 'notes', {}).value);
  const keys = getStorageKeys(store);
  for (const key of keys.value ?? []) {
    if (key.startsWith(TRANSLATION)) Object.assign(personal.translation, record(getStorageJSONOr<unknown>(store, key, {}).value));
  }
  return personal;
}

export function saveKnown(host: Readonly<ReaderHost>, personal: Readonly<Personal>): void {
  if (host.preferences) setStorageJSON(host.preferences, PREFIX + 'known', personal.known);
}

export function saveKept(host: Readonly<ReaderHost>, personal: Readonly<Personal>): void {
  if (host.preferences) setStorageJSON(host.preferences, PREFIX + 'kept', personal.kept);
}

export function saveNotes(host: Readonly<ReaderHost>, personal: Readonly<Personal>): void {
  if (host.preferences) setStorageJSON(host.preferences, PREFIX + 'notes', personal.notes);
}

/** Saves the reader's translation of one book ("jhn"). */
export function saveTranslation(host: Readonly<ReaderHost>, personal: Readonly<Personal>, book: string): void {
  if (!host.preferences) return;
  const verses: Record<string, string> = {};
  for (const [id, text] of Object.entries(personal.translation)) if (id.startsWith(book + '.')) verses[id] = text;
  if (Object.keys(verses).length) setStorageJSON(host.preferences, TRANSLATION + book, verses);
  else removeStorageItem(host.preferences, TRANSLATION + book);
}

/** Saves everything, as after an import. */
export function savePersonal(host: Readonly<ReaderHost>, personal: Readonly<Personal>): void {
  saveKnown(host, personal);
  saveKept(host, personal);
  saveNotes(host, personal);
  const store = host.preferences;
  if (!store) return;
  const keys = getStorageKeys(store);
  for (const key of keys.value ?? []) if (key.startsWith(TRANSLATION)) removeStorageItem(store, key);
  for (const book of new Set(Object.keys(personal.translation).map((id) => id.split('.')[0] ?? ''))) saveTranslation(host, personal, book);
}

export function isKnown(personal: Readonly<Personal>, lang: Language, key: string): boolean {
  return personal.known[lang].includes(key);
}

/** Marks a word known or not; returns whether it is known now. */
export function toggleKnown(personal: Personal, lang: Language, key: string): boolean {
  const list = personal.known[lang];
  const at = list.indexOf(key);
  if (at >= 0) list.splice(at, 1);
  else list.push(key);
  return at < 0;
}
