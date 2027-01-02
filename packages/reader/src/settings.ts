import type { Language, ViewName } from '@bible/data';
import { getStorageJSONOr, setStorageJSON } from '@flighthq/preferences';

import type { ReaderHost } from './host.ts';

/** The panel's width beside the page: as it comes, and the least and most it may be dragged to. */
export const PANEL_DEFAULT = 380;
export const PANEL_MIN = 300;
export const PANEL_MAX = 760;

export interface Settings {
  /**
   * What the reader is doing: reading, where the page holds the text and nothing else, or
   * studying, where every verse has its number and every word opens.
   */
  mode: 'read' | 'study';
  view: ViewName;
  /** The view a word's places are listed in, chosen apart from the view being read. */
  placesView: ViewName;
  /** The translation shown; empty for the first the data offers. */
  translation: string;
  /** Word keys shown in the original language wherever they occur. */
  originals: Record<Language, string[]>;
  /** Words the lexicon has shown in the original that this reader turned back to English. */
  glossed: Record<Language, string[]>;
  /** How such a word is shown: as written, or in Latin letters. */
  script: 'original' | 'translit';
  /**
   * A second text set beside the first while studying, verse against verse (under it on a
   * narrow page): 'none', a view, a translation's name, or 'mine' to write one's own there.
   */
  beside: string;
  /** Draw in red the words an editor marks as words of Jesus. Off unless asked for. */
  redLetters: boolean;
  /**
   * Show the punctuation, which is an editor's (the SBL edition's in Greek, the pauses of the
   * accents in Hebrew), and with it a capital on the word that begins a sentence.
   */
  punctuation: boolean;
  /** Turn pages, as a book does, instead of scrolling a chapter. */
  paging: boolean;
  /**
   * The glosses of the interlinear view: under every word, under the rarer words only (the
   * way a reader's edition helps), or under none, which leaves the original alone.
   */
  glosses: 'all' | 'rare' | 'none';
  /** With glosses under the rarer words only: a word used fewer times than this gets one. */
  rareBelow: number;
  /**
   * Which way the Hebrew words run while their glosses are shown: right to left as Hebrew
   * is written, or left to right, so the glosses read as English does. Each word's own
   * letters always run right to left, and so does the text with the glosses hidden.
   */
  hebrewOrder: 'ltr' | 'rtl';
  /**
   * How verses are set in each view: one per line with its number, running text with small
   * numbers, or running text with none.
   */
  verses: Record<ViewName, VerseLayout>;
  theme: 'auto' | 'light' | 'dark';
  /** Reading text size in pixels. */
  size: number;
  /** The last place read, as a verse id ("jhn.15"). */
  last: string;
  /**
   * The reader's places: each a bookmark that moves. The one being read from follows the
   * page as it is turned; the others stay where they were left, to be gone back to.
   */
  places: ReadingPlace[];
  /** The few words on how a page being read is handled have been shown: they are shown once. */
  hinted: boolean;
  /** Two pages side by side while reading, where the window is wide enough for both. */
  spread: boolean;
  /** How wide the panel stands beside the page, in pixels, where it stands beside it. */
  panelWidth: number;
  /** The place being read from (its id), or empty when the page was come to some other way. */
  place: string;
  /** Which defaults these settings were saved under (see DEFAULTS). */
  defaults: number;
}

/**
 * Raised when a default changes, so settings saved under the old default take the new one
 * instead of keeping the old as if it had been chosen. 2: Hebrew runs right to left under
 * its glosses too, and the translation is running text.
 */
const DEFAULTS = 2;

export interface ReadingPlace {
  readonly id: string;
  /** A verse id ("psa.23.4"): the verse at the top of the page. */
  at: string;
  /** When it was last read from, in milliseconds. */
  when: number;
}

export type VerseLayout = 'lines' | 'inline' | 'none';

const LAYOUTS: readonly unknown[] = ['lines', 'inline', 'none'];

const KEY = 'bible.reader.settings';

export function defaultSettings(): Settings {
  return {
    mode: 'read',
    // The original with its helps first: what the other two views are steps away from.
    view: 'interlinear',
    translation: '',
    originals: { grc: [], hbo: [] },
    glossed: { grc: [], hbo: [] },
    script: 'original',
    beside: 'none',
    redLetters: false,
    punctuation: true,
    paging: false,
    glosses: 'all',
    rareBelow: 50,
    hebrewOrder: 'rtl',
    // Reading and the translation run on as prose does, in the text's paragraphs; where
    // words are studied one by one, each verse keeps its own line.
    verses: { reading: 'inline', interlinear: 'lines', translation: 'inline' },
    theme: 'auto',
    size: 19,
    last: 'jhn.1',
    places: [],
    hinted: false,
    spread: true,
    panelWidth: PANEL_DEFAULT,
    placesView: 'reading',
    place: '',
    defaults: DEFAULTS,
  };
}

/** Saved settings laid over the defaults, so a setting added later has a value. */
export function loadSettings(host: Readonly<ReaderHost>): Settings {
  const settings = defaultSettings();
  if (!host.preferences) return settings;
  const saved = getStorageJSONOr<Partial<Settings>>(host.preferences, KEY, {}).value;
  if (!saved || typeof saved !== 'object') return settings;
  if (saved.mode === 'read' || saved.mode === 'study') settings.mode = saved.mode;
  if (saved.view === 'reading' || saved.view === 'interlinear' || saved.view === 'translation') settings.view = saved.view;
  // The plain and original views became the one interlinear view.
  else if (['plain', 'original'].includes(String(saved.view))) settings.view = 'interlinear';
  if (typeof saved.translation === 'string') settings.translation = saved.translation;
  const glosses: unknown = saved.glosses;
  // Once only shown or hidden.
  if (typeof glosses === 'boolean') settings.glosses = glosses ? 'all' : 'none';
  else if (glosses === 'all' || glosses === 'rare' || glosses === 'none') settings.glosses = glosses;
  if (typeof saved.rareBelow === 'number' && saved.rareBelow > 0) settings.rareBelow = saved.rareBelow;
  const current = saved.defaults === DEFAULTS;
  if (current && (saved.hebrewOrder === 'ltr' || saved.hebrewOrder === 'rtl')) settings.hebrewOrder = saved.hebrewOrder;
  if (saved.script === 'original' || saved.script === 'translit') settings.script = saved.script;
  if (saved.theme === 'auto' || saved.theme === 'light' || saved.theme === 'dark') settings.theme = saved.theme;
  // Once a view or "the translation under each verse": now any one text, named.
  const old = saved as { parallel?: unknown };
  const named = typeof saved.translation === 'string' && saved.translation ? saved.translation : 'bsb';
  if (typeof saved.beside === 'string' && saved.beside) settings.beside = saved.beside === 'translation' ? named : saved.beside;
  if (old.parallel === true && settings.beside === 'none') settings.beside = named;
  if (typeof saved.redLetters === 'boolean') settings.redLetters = saved.redLetters;
  if (typeof saved.punctuation === 'boolean') settings.punctuation = saved.punctuation;
  if (typeof saved.paging === 'boolean') settings.paging = saved.paging;
  // Once one choice for every view. One that was made (not the old default) is kept for all.
  const verses: unknown = saved.verses;
  if (typeof verses === 'string') {
    if (verses === 'inline' || verses === 'none') settings.verses = { reading: verses, interlinear: verses, translation: verses };
  } else if (verses && typeof verses === 'object') {
    for (const view of ['reading', 'interlinear', 'translation'] as const) {
      const layout = (verses as Record<string, unknown>)[view];
      if (LAYOUTS.includes(layout) && (current || view !== 'translation')) settings.verses[view] = layout as VerseLayout;
    }
  }
  if (typeof saved.size === 'number' && saved.size >= 12 && saved.size <= 40) settings.size = saved.size;
  if (typeof saved.last === 'string') settings.last = saved.last;
  // Once one place to a book, by book; each is a place still.
  if (typeof saved.hinted === 'boolean') settings.hinted = saved.hinted;
  if (typeof saved.spread === 'boolean') settings.spread = saved.spread;
  if (typeof saved.panelWidth === 'number' && saved.panelWidth >= PANEL_MIN && saved.panelWidth <= PANEL_MAX) settings.panelWidth = Math.round(saved.panelWidth);
  if (saved.placesView === 'reading' || saved.placesView === 'interlinear' || saved.placesView === 'translation') settings.placesView = saved.placesView;
  const places: unknown = saved.places;
  if (places && typeof places === 'object') {
    for (const [key, place] of Object.entries(places as Record<string, Partial<ReadingPlace> | null>)) {
      if (place && typeof place.at === 'string' && typeof place.when === 'number') settings.places.push({ id: typeof place.id === 'string' ? place.id : key, at: place.at, when: place.when });
    }
  }
  if (typeof saved.place === 'string' && settings.places.some((place) => place.id === saved.place)) settings.place = saved.place;
  for (const lang of ['grc', 'hbo'] as const) {
    const keys = saved.originals?.[lang];
    if (Array.isArray(keys)) settings.originals[lang] = keys.filter((k) => typeof k === 'string');
    const off = saved.glossed?.[lang];
    if (Array.isArray(off)) settings.glossed[lang] = off.filter((k) => typeof k === 'string');
  }
  return settings;
}

export function saveSettings(host: Readonly<ReaderHost>, settings: Readonly<Settings>): void {
  if (host.preferences) setStorageJSON(host.preferences, KEY, settings);
}

/** The words the lexicon has shown in the original; the data's choice, set once it is loaded. */
let standing: Readonly<Partial<Record<Language, readonly string[]>>> = {};

export function setStandingOriginals(words: Readonly<Partial<Record<Language, readonly string[]>>>): void {
  standing = words;
}

/** Every word now shown in the original: the lexicon's, less those turned off, and the reader's own. */
export function keptOriginals(settings: Readonly<Settings>, lang: Language): string[] {
  const off = settings.glossed[lang];
  const mine = settings.originals[lang];
  return [...(standing[lang] ?? []).filter((key) => !off.includes(key) && !mine.includes(key)), ...mine];
}

export function isOriginal(settings: Readonly<Settings>, lang: Language, key: string): boolean {
  if (settings.originals[lang].includes(key)) return true;
  return (standing[lang]?.includes(key) ?? false) && !settings.glossed[lang].includes(key);
}

export function toggleOriginal(settings: Settings, lang: Language, key: string): boolean {
  const on = isOriginal(settings, lang, key);
  const flip = (keys: string[], want: boolean): void => {
    const at = keys.indexOf(key);
    if (want && at < 0) keys.push(key);
    else if (!want && at >= 0) keys.splice(at, 1);
  };
  if (standing[lang]?.includes(key)) {
    flip(settings.glossed[lang], on);
    flip(settings.originals[lang], false);
  } else flip(settings.originals[lang], !on);
  return !on;
}
