import type { Language, Letter } from './types.ts';

/** One step in sounding a word out: a letter as it is written there, what it is called and how it is said. */
export interface Sounded {
  /** The letter with its marks, as written in the word. */
  readonly text: string;
  /** The letter's name, then the names of the marks on it. */
  readonly names: readonly string[];
  /** Its sound, in Latin letters; empty where it has none of its own. */
  readonly sound: string;
  /** Greek: the syllable its accent marks as stressed. */
  readonly stressed?: boolean;
  /** Why the sound is what it is, where the letter alone would not tell. */
  readonly note?: string;
}

const GREEK_MARKS = /[\u0300-\u036f]/;
const GREEK_ACCENTS = /[\u0300\u0301\u0342]/;
const ROUGH = '\u0314';
const DIAERESIS = '\u0308';

const DAGESH = '\u05bc';
const SHEVA = '\u05b0';
const PATAH = '\u05b7';
const HOLAM = /[\u05b9\u05ba]/;
const HEBREW_VOWEL = /[\u05b0-\u05bb\u05c7]/g;
const HEBREW_MARK = /[\u05b0-\u05bc\u05bf\u05c1\u05c2\u05c7]/;
const SHIN_DOTS = /[\u05c1\u05c2]/;

function table(letters: readonly Letter[]): ReadonlyMap<string, Letter> {
  return new Map(letters.map((letter) => [letter.char.normalize('NFD'), letter]));
}

/** A letter and the marks written on it, in the order they stand in the word. */
function clusters(word: string, isBase: (char: string) => boolean, isMark: (char: string) => boolean): { base: string; marks: string }[] {
  const found: { base: string; marks: string }[] = [];
  for (const char of word.normalize('NFD')) {
    const last = found[found.length - 1];
    if (isBase(char)) found.push({ base: char, marks: '' });
    else if (last && isMark(char)) last.marks += char;
  }
  return found;
}

function soundGreek(word: string, letters: readonly Letter[]): Sounded[] {
  const known = table(letters);
  const parts = clusters(
    word,
    (char) => known.has(char.toLowerCase()) && !GREEK_MARKS.test(char),
    (char) => GREEK_MARKS.test(char),
  );
  const out: Sounded[] = [];
  for (let at = 0; at < parts.length; at += 1) {
    let { base, marks } = parts[at]!;
    let letter = known.get(base.toLowerCase());
    if (!letter) continue;
    // Two vowels said as one: the marks of the pair are written on the second.
    const next = parts[at + 1];
    const pair = next && !marks && !next.marks.includes(DIAERESIS) ? known.get((base + next.base).toLowerCase()) : undefined;
    if (pair && next) {
      letter = pair;
      base += next.base;
      marks = next.marks;
      at += 1;
    }
    const names = [letter.name, ...[...marks].map((mark) => known.get(mark)?.name ?? '').filter(Boolean)];
    let sound = letter.sound;
    let note: string | undefined;
    const after = parts[at + 1]?.base.toLowerCase() ?? '';
    if (letter.char === 'γ' && 'γκξχ'.includes(after) && after) {
      sound = 'n';
      note = 'gamma before ' + after + ' is said n';
    }
    if (marks.includes(ROUGH)) sound = letter.char === 'ρ' ? 'rh' : 'h' + sound;
    out.push({ text: (pair && next ? base[0]! + next.base + marks : base + marks).normalize('NFC'), names, sound, ...(GREEK_ACCENTS.test(marks) ? { stressed: true } : {}), ...(note ? { note } : {}) });
  }
  return out;
}

function soundHebrew(word: string, letters: readonly Letter[], lettersOnly: boolean): Sounded[] {
  const known = table(letters);
  const parts = clusters(
    word,
    (char) => char >= '\u05d0' && char <= '\u05ea',
    (char) => HEBREW_MARK.test(char),
  );
  const vowelsOf = (marks: string): string[] => marks.match(HEBREW_VOWEL) ?? [];
  const out: Sounded[] = [];
  parts.forEach(({ base, marks }, at) => {
    const dot = marks.match(SHIN_DOTS)?.[0] ?? '';
    const letter = known.get(base + dot) ?? known.get(base);
    if (!letter) return;
    if (lettersOnly) {
      out.push({ text: base, names: [letter.name], sound: '' });
      return;
    }
    const last = at === parts.length - 1;
    const before = parts[at - 1];
    const vowels = vowelsOf(marks);
    const dagesh = marks.includes(DAGESH);
    const text = (base + marks).normalize('NFC');
    const vowelNames = vowels.map((mark) => known.get(mark)?.name ?? '').filter(Boolean);
    // Vav as a vowel: with a dot in it and no vowel of its own, u; with a dot over it after a letter that has no vowel, o.
    if (base === 'ו' && dagesh && !vowels.length) {
      out.push({ text, names: [letter.name, 'dagesh'], sound: 'u', note: 'vav with a dot in it is the vowel u' });
      return;
    }
    if (base === 'ו' && vowels.length === 1 && HOLAM.test(vowels[0]!) && before && !vowelsOf(before.marks).length && !dagesh) {
      out.push({ text, names: [letter.name, 'holam'], sound: 'o', note: 'vav with a dot over it is the vowel o' });
      return;
    }
    let sound = dagesh && letter.hard ? letter.hard : letter.sound;
    let note: string | undefined;
    const names = [letter.name, ...(dagesh ? ['dagesh'] : []), ...vowelNames];
    if (base === 'י' && !vowels.length && !dagesh && before && /[\u05b4\u05b5\u05b6]/.test(before.marks)) {
      sound = '';
      note = 'yod after i or e lengthens the vowel and is not sounded';
    } else if (base === 'ה' && last && !vowels.length && !dagesh && parts.length > 1) {
      sound = '';
      note = 'he at the end of a word is not sounded';
    }
    let said = '';
    for (const mark of vowels) {
      if (mark === SHEVA) {
        // Sounded where a word begins, after another sheva, and under a doubled letter; silent elsewhere.
        const vocal = !last && (at === 0 || dagesh || (before ? before.marks.includes(SHEVA) : false));
        said += vocal ? (known.get(mark)?.sound ?? '') : '';
        if (!vocal) note = 'sheva here is silent';
      } else said += known.get(mark)?.sound ?? '';
    }
    // A patah under a last het, ayin or sounded he is said before the letter.
    if (last && parts.length > 1 && vowels.length === 1 && vowels[0] === PATAH && (base === 'ח' || base === 'ע' || (base === 'ה' && dagesh))) {
      out.push({ text, names, sound: said + sound, note: 'a under the last letter is said before it' });
      return;
    }
    out.push({ text, names, sound: sound + said, ...(note ? { note } : {}) });
  });
  return out;
}

/**
 * A word spelled out: each letter as written, its name and its sound, by the rules of the
 * letter table alone. `lettersOnly` names the letters and gives no sounds, for a word whose
 * points are not its own.
 */
export function soundOut(lang: Language, word: string, letters: readonly Letter[], lettersOnly = false): Sounded[] {
  return lang === 'grc' ? soundGreek(word, letters) : soundHebrew(word, letters, lettersOnly);
}
