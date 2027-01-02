/** The shapes tools/export.py writes to build/app/. */

export type Language = 'grc' | 'hbo';

/** The views a chapter can be read in. */
export type ViewName = 'reading' | 'interlinear' | 'translation';

export interface Book {
  /** "jhn" */
  readonly code: string;
  /** "43-jhn" */
  readonly dir: string;
  /** "John" */
  readonly name: string;
  /** "Jacob" for James: the name as the text renders it, where that differs. It heads the book's own page; finding the book uses `name` and accepts both. */
  readonly written?: string;
  readonly lang: Language;
  /** Verses in each chapter, first chapter first. */
  readonly chapters: readonly number[];
}

/**
 * [text as written, word key, grammar code, gloss with its form tags, what follows it in the
 * source], and for a word our text lacks, the edition that adds it ("tr", the Textus Receptus).
 */
export type Token = readonly [text: string, key: string, morph: string, full: string, after: string, edition?: string];

/** [gloss, index of its token in the verse or -1, the text that follows it] */
export type ViewWord = readonly [gloss: string, token: number, after: string];

/**
 * A word a translation tags with a Strong's number: its characters in the verse's text, the
 * number, and the token of this verse with that number, or -1 where the verse holds none.
 */
export type TaggedWord = readonly [start: number, end: number, strong: string, token: number];

/** [English verse id, text], and the tagged words where the translation has them. */
export type TranslationVerse = readonly [id: string, text: string, words?: readonly TaggedWord[], speech?: readonly (readonly [start: number, end: number])[]];

export interface Verse {
  readonly n: number;
  readonly tokens: readonly Token[];
  readonly plain: readonly ViewWord[];
  readonly reading: readonly ViewWord[];
  /** By translation, its verses that cover this one. */
  readonly tr: Readonly<Record<string, readonly TranslationVerse[]>>;
  /** Tokens an editor marks as words of Jesus (see the translation that has `speech`). */
  readonly wj?: readonly number[];
  /**
   * The verse begins a paragraph. Hebrew: the text's own, after an open break or a closed
   * one. Greek: the SBL edition's, an editor's, always "open".
   */
  readonly par?: 'open' | 'closed';
  /**
   * A verse of the Hebrew poetical books, set as lines: the token each line ends with, but
   * the last. The lines are those of the text's accents (the pauses the reading view marks).
   */
  readonly lines?: readonly number[];
  /** Tokens inside the verse that a paragraph begins at (Greek, the SBL edition's). */
  readonly breaks?: readonly number[];
}

export interface Chapter {
  readonly book: string;
  readonly chapter: number;
  readonly lang: Language;
  /**
   * A book's first chapter: the title its edition sets over the book (Greek: the SBL
   * edition's, ΚΑΤΑ ΙΩΑΝΝΗΝ), as a verse numbered 0, its words glossed by the rules of any
   * others. A label of the copying tradition and no part of the text; it is counted nowhere.
   */
  readonly title?: Verse;
  readonly verses: readonly Verse[];
}

export interface LexiconEntry {
  /** Greek: the lemma. Hebrew: the Strong's number. */
  readonly key: string;
  readonly lemma: string;
  readonly translit: string;
  readonly gloss: string;
  readonly render: string;
  readonly strong: string;
  readonly count: number;
  /** Glosses that depend on a form: [form, gloss, note]. */
  readonly forms: readonly (readonly [form: string, gloss: string, note: string])[];
  /** Issue files that name this word. */
  readonly issues: readonly string[];
  /**
   * Hebrew: the Greek words the Septuagint puts for it. Greek: the Hebrew words it is put
   * for. Each is the other word's key (empty where we have no page for it), its lemma, and
   * the number of places; the commonest first, twelve at most.
   */
  readonly lxx?: readonly (readonly [key: string, lemma: string, places: number])[];
}

/** What one public dictionary says of a word. It is its author's account, not this repository's gloss. */
export interface DictionaryEntry {
  /** The dictionary, a key of the dictionary sources. */
  readonly source: string;
  /** The Strong's number the entry is filed under, which may be a part ("H1121a") of the word's. */
  readonly id: string;
  readonly lemma: string;
  /** Labelled passages; the first has no label. Text marks **bold** and *italic* and breaks lines. */
  readonly parts: readonly (readonly [label: string, text: string])[];
}

export interface DictionarySource {
  readonly name: string;
  readonly credit: string;
}

export interface TranslationSource {
  readonly name: string;
  /** A few letters to switch by ("KJV"). */
  readonly short: string;
  readonly credit: string;
  /** The text brackets the words its translators supplied. */
  readonly supplied?: boolean;
  /** What its marking of words of Jesus is and whose judgment, where it has one. */
  readonly speech?: string;
  /** By book ("jhn"), the title it sets over the book, as published. Where it has none, the book's name stands. */
  readonly titles?: Readonly<Record<string, string>>;
}

/** One line of a letter table: a letter, a pair of vowels said as one, or a mark written on a letter. */
export interface Letter {
  /** The letter, or the mark by itself. */
  readonly char: string;
  readonly kind: 'letter' | 'final' | 'diphthong' | 'vowel' | 'mark';
  readonly name: string;
  /** How it is said, in Latin letters; empty where it has no sound of its own. */
  readonly sound: string;
  /** How it was said at an earlier time the table names, where that differs. */
  readonly older?: string;
  /** Hebrew: how the letter is said with a dot in it, where that differs. */
  readonly hard?: string;
  readonly note?: string;
}

/** A language's letters, and the way of saying them the table follows, which is one way among others. */
export interface LetterTable {
  readonly convention: string;
  readonly letters: readonly Letter[];
  /** A second column of sounds, from an earlier time: what time, and how it is known. */
  readonly older?: { readonly label: string; readonly about: string };
  /** Words, by key, whose points are not their own: why no sound is given for them. */
  readonly unsaid?: Readonly<Record<string, string>>;
}

export interface IssueRef {
  readonly file: string;
  readonly title: string;
}

export interface Reference {
  readonly book: string;
  readonly chapter: number;
  /** 0 where the reference names a whole chapter. */
  readonly verse: number;
}
