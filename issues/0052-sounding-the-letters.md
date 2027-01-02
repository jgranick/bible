# 0052: how the letters are said

## Decision

`letters/grc.tsv` and `letters/hbo.tsv` give each letter and mark a name and a sound, so
that a reader can say a word aloud from its own letters. The reader app spells an opened
word out by these tables and shows them whole on its Letters page.

- **Greek** is said the classroom way (Erasmian): one sound to a letter, η and ω long,
  the rough breathing an h, the accent as stress. The sounds are the Latin letters
  `tools/import.py` already writes a Greek word in, so the two never disagree.
- **Hebrew** is said as it is spoken now: ב, כ and פ soft (v, kh, f) without a dot and
  hard (b, k, p) with one; ו as v; א and ע silent.

## Why these

They are the ways most first grammars teach, and each lets a reader sound a word from
its letters alone, which is the purpose. Neither is offered as how the writers spoke.

## What it leans toward, and what is not claimed

- **Greek.** By the time the New Testament was written several of these vowels were said
  alike (ει as ι, αι as ε, ω as ο, οι as υ), and β and γ were no longer stops. The
  classroom way keeps apart what the spelling keeps apart. The table's `older` column
  gives the first-century sound where it differs, and the Letters page shows it beside
  the classroom one; a word is still spelled out by the classroom sounds. That column
  is a reconstruction from the misspellings of papyri and inscriptions. Its outline is
  agreed; the dates are not, least of all for δ (d or dh), for θ, φ and χ (left as the
  classroom has them) and for the rough breathing, which was being lost.
- **Hebrew.** The vowel points and accents are the Masoretes' (7th to 10th century), a
  record of how the text was then read, laid on consonants far older. Ancient Hebrew said
  ו as w (David was Dawid), kept ע and ח as sounds of the throat, and told ט, צ and ק
  from ת, ס and כּ; spoken Hebrew now does not.
- **Sheva** is sounded or silent and the points do not say which. The rule used is the
  simple one: sounded where a word begins, after another sheva and under a doubled
  letter; silent elsewhere. It will be wrong in places.
- **Qamats** is a, though in a few words it is o (כָּל), which our text does not mark.
- **The name.** יהוה is pointed with the vowels of another word read in its place. Its
  letters are named and no sound is given for it.
- **Stress** is shown for Greek, where the accent marks it. For Hebrew it is not shown:
  the accents mark it, but several stand before or after the syllable they belong to.

## Open

- Whether vav should be shown as w, with the ancient sounds throughout, or the choice
  offered to the reader as a setting.
- The names and sounds are the common ones of the grammars and are copied from no source.
