import type { Language, ViewName } from '@bible/data';
import { getStorageJSONOr, setStorageJSON } from '@flighthq/preferences';

import type { ReaderHost } from './host.ts';

export interface Settings {
  view: ViewName;
  /** The translation shown; empty for the first the data offers. */
  translation: string;
  /** Word keys shown in the original language wherever they occur. */
  originals: Record<Language, string[]>;
  /** How such a word is shown: as written, or in Latin letters. */
  script: 'original' | 'translit';
  /** Show the translation under each verse of the reading and plain views. */
  parallel: boolean;
  /** Draw in red the words an editor marks as words of Jesus. Off unless asked for. */
  redLetters: boolean;
  /** Show the gloss under each word of the interlinear view; off leaves the original alone. */
  glosses: boolean;
  /**
   * Which way the Hebrew words run while their glosses are shown: left to right, so the
   * glosses read as English does, or right to left as Hebrew is written. Each word's own
   * letters always run right to left, and so does the text with the glosses hidden.
   */
  hebrewOrder: 'ltr' | 'rtl';
  /** How verses are set: one per line with its number, running text with small numbers, or running text with none. */
  verses: 'lines' | 'inline' | 'none';
  theme: 'auto' | 'light' | 'dark';
  /** Reading text size in pixels. */
  size: number;
  /** The last place read, as a verse id ("jhn.15"). */
  last: string;
}

const KEY = 'bible.reader.settings';

export function defaultSettings(): Settings {
  return {
    view: 'reading',
    translation: '',
    originals: { grc: [], hbo: [] },
    script: 'original',
    parallel: false,
    redLetters: false,
    glosses: true,
    hebrewOrder: 'ltr',
    verses: 'lines',
    theme: 'auto',
    size: 19,
    last: 'jhn.1',
  };
}

/** Saved settings laid over the defaults, so a setting added later has a value. */
export function loadSettings(host: Readonly<ReaderHost>): Settings {
  const settings = defaultSettings();
  if (!host.preferences) return settings;
  const saved = getStorageJSONOr<Partial<Settings>>(host.preferences, KEY, {}).value;
  if (!saved || typeof saved !== 'object') return settings;
  if (saved.view === 'reading' || saved.view === 'interlinear' || saved.view === 'translation') settings.view = saved.view;
  // The plain and original views became the one interlinear view.
  else if (['plain', 'original'].includes(String(saved.view))) settings.view = 'interlinear';
  if (typeof saved.translation === 'string') settings.translation = saved.translation;
  if (typeof saved.glosses === 'boolean') settings.glosses = saved.glosses;
  if (saved.hebrewOrder === 'ltr' || saved.hebrewOrder === 'rtl') settings.hebrewOrder = saved.hebrewOrder;
  if (saved.script === 'original' || saved.script === 'translit') settings.script = saved.script;
  if (saved.theme === 'auto' || saved.theme === 'light' || saved.theme === 'dark') settings.theme = saved.theme;
  if (typeof saved.parallel === 'boolean') settings.parallel = saved.parallel;
  if (typeof saved.redLetters === 'boolean') settings.redLetters = saved.redLetters;
  if (saved.verses === 'lines' || saved.verses === 'inline' || saved.verses === 'none') settings.verses = saved.verses;
  if (typeof saved.size === 'number' && saved.size >= 12 && saved.size <= 40) settings.size = saved.size;
  if (typeof saved.last === 'string') settings.last = saved.last;
  for (const lang of ['grc', 'hbo'] as const) {
    const keys = saved.originals?.[lang];
    if (Array.isArray(keys)) settings.originals[lang] = keys.filter((k) => typeof k === 'string');
  }
  return settings;
}

export function saveSettings(host: Readonly<ReaderHost>, settings: Readonly<Settings>): void {
  if (host.preferences) setStorageJSON(host.preferences, KEY, settings);
}

export function isOriginal(settings: Readonly<Settings>, lang: Language, key: string): boolean {
  return settings.originals[lang].includes(key);
}

export function toggleOriginal(settings: Settings, lang: Language, key: string): boolean {
  const keys = settings.originals[lang];
  const at = keys.indexOf(key);
  if (at >= 0) keys.splice(at, 1);
  else keys.push(key);
  return at < 0;
}
