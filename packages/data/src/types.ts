/** The shapes tools/export.py writes to build/app/. */

export type Language = 'grc' | 'hbo';

/** The views a chapter can be read in. */
export type ViewName = 'reading' | 'plain' | 'original' | 'translation';

export interface Book {
  /** "jhn" */
  readonly code: string;
  /** "43-jhn" */
  readonly dir: string;
  /** "John" */
  readonly name: string;
  readonly lang: Language;
  /** Verses in each chapter, first chapter first. */
  readonly chapters: readonly number[];
}

/** [text as written, word key, grammar code, gloss with its form tags, what follows it in the source] */
export type Token = readonly [text: string, key: string, morph: string, full: string, after: string];

/** [gloss, index of its token in the verse or -1, the text that follows it] */
export type ViewWord = readonly [gloss: string, token: number, after: string];

export interface Verse {
  readonly n: number;
  readonly tokens: readonly Token[];
  readonly plain: readonly ViewWord[];
  readonly reading: readonly ViewWord[];
  /** The translation's verses that cover this one: [English verse id, text]. */
  readonly bsb: readonly (readonly [id: string, text: string])[];
}

export interface Chapter {
  readonly book: string;
  readonly chapter: number;
  readonly lang: Language;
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
