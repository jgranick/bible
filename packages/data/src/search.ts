import type { LexiconEntry } from './types.ts';

export interface LexiconMatch {
  readonly entry: LexiconEntry;
  /** Lower is better. */
  readonly rank: number;
}

/** Strips accents, vowel points and case so "logos" finds "λόγος" by transliteration and "λογος" finds it too. */
export function foldSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05c7]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Words whose gloss, lemma, transliteration or Strong's number matches the query. An exact
 * match ranks before a word that begins with the query, then one that contains it; within a
 * rank the commoner word comes first.
 */
export function searchLexicon(entries: readonly LexiconEntry[], query: string, limit = 30): LexiconMatch[] {
  const want = foldSearchText(query);
  if (!want) return [];
  const out: LexiconMatch[] = [];
  for (const entry of entries) {
    let rank = 9;
    for (const field of [entry.gloss, entry.lemma, entry.translit, entry.strong, entry.key]) {
      const have = foldSearchText(field);
      if (!have) continue;
      if (have === want) rank = Math.min(rank, 0);
      else if (have.startsWith(want)) rank = Math.min(rank, 1);
      else if (have.split(/[-\s]/).includes(want)) rank = Math.min(rank, 1);
      else if (want.length >= 3 && have.includes(want)) rank = Math.min(rank, 2);
    }
    if (rank < 9) out.push({ entry, rank });
  }
  out.sort((a, b) => a.rank - b.rank || b.entry.count - a.entry.count);
  return out.slice(0, limit);
}
