# Sources

Raw downloads live in `raw/` (git-ignored). `tools/import.py` converts them into the
repository layout. Fetched 2026-12-27.

| Path in `raw/` | What | License | Pinned at |
|---|---|---|---|
| `grc/macula-greek-SBLGNT.tsv` | SBL Greek New Testament with lemmas, morphology, glosses | CC BY 4.0 | [Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek) `8423afe`, file `SBLGNT/tsv/macula-greek-SBLGNT.tsv`, sha256 `7f71504f…` |
| `hbo/macula-hebrew.tsv` | Westminster Leningrad Codex, split into morphemes, with lemmas, morphology, glosses and the Septuagint equivalent of each word | CC BY 4.0 | [Clear-Bible/macula-hebrew](https://github.com/Clear-Bible/macula-hebrew) `47db250`, file `WLC/tsv/macula-hebrew.tsv` (Git LFS), sha256 `965cb059…` |
| `bsb/bsb.txt` | Berean Standard Bible | Public domain | <https://bereanbible.com/bsb.txt>, sha256 `2ac3af1d…` |
| `kjv/usfm/*.usfm` | King James Version, standardized text of 1769, protocanon, with a Strong's number on most words and words of Jesus marked (both are the publisher's; their origin is not stated in the files) | Public domain (in the United Kingdom, printing is reserved to the Crown's patentees) | <https://ebible.org/Scriptures/eng-kjv2006_usfm.zip>, sha256 of the zip `66d1480f…` (fetched 2026-12-30) |
| `web/usfm/*.usfm` | World English Bible (the edition without the deuterocanon). Its text only: the Strong's numbers and speech marks in the files are not taken | Public domain ("World English Bible" is a trademark of eBible.org; the text is kept unaltered) | <https://ebible.org/Scriptures/engwebp_usfm.zip>, sha256 of the zip `b9d3c346…` (fetched 2026-12-31) |
| `asv/usfm/*.usfm` | American Standard Version, 1901. Its text only, with the words its translators supplied marked | Public domain | <https://ebible.org/Scriptures/eng-asv_usfm.zip>, sha256 of the zip `63ca0576…` (fetched 2026-12-31) |
| `ylt/usfm/*.usfm` | Young's Literal Translation, Robert Young, 1898 | Public domain | <https://ebible.org/Scriptures/engylt_usfm.zip>, sha256 of the zip `702d80d3…` (fetched 2026-12-31) |
| `step/TAGNT-Mat-Jhn.txt`, `step/TAGNT-Act-Rev.txt` | Translators Amalgamated Greek New Testament: every word of the standard Greek editions with the editions that hold it. Read here only for the words Scrivener's Textus Receptus (1894, public domain) has and the SBL edition lacks: their Greek, Strong's number and grammar code. Its English column, which is the Berean "with permission", is not read. | CC BY 4.0 | [STEPBible/STEPBible-Data](https://github.com/STEPBible/STEPBible-Data) `5de0a47`, folder `Translators Amalgamated OT+NT` (fetched 2026-12-30) |
| `sblgnt/xml/*.xml` | The SBL Greek New Testament (Michael W. Holmes, 2010) as its publishers issue it. Read here for where its paragraphs begin (the words are compared with ours to place them and are not taken) and for the title it sets over each book | CC BY 4.0 | [LogosBible/SBLGNT](https://github.com/LogosBible/SBLGNT) `489e959`, folder `data/sblgnt/xml/` without `sblgnt.xml`, sha256 of the files joined in name order `6d19703e…` (fetched 2026-12-30) |
| `strongs/strongsgreek.xml` | Strong's Dictionary of the Greek words (1890), XML by Ulrik Petersen | Public domain | [openscriptures/strongs](https://github.com/openscriptures/strongs) `0acd2f2`, file `greek/StrongsGreekDictionaryXML_1.4/strongsgreek.xml`, sha256 `df928f01…` (fetched 2026-12-30) |
| `hebrewlexicon/HebrewStrong.xml` | Strong's Dictionary of the Hebrew words (1890), corrected | Text public domain; files CC BY 4.0 | [openscriptures/HebrewLexicon](https://github.com/openscriptures/HebrewLexicon) `21c9add`, sha256 `a628f4f8…` (fetched 2026-12-30) |
| `hebrewlexicon/BrownDriverBriggs.xml`, `LexicalIndex.xml` | Brown, Driver and Briggs, Hebrew and English Lexicon (1906), as transcribed so far, and the index from Strong's numbers to its entries | Text public domain; files CC BY 4.0 | same repository and pin, sha256 `2b52658a…`, `8f7a605c…` |
| `dodson/dodson.csv` | John Jeffrey Dodson, Greek-English Lexicon (2010) | Public domain (CC0) | [biblicalhumanities/Dodson-Greek-Lexicon](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon) `74f7035`, sha256 `46951bf8…` (fetched 2026-12-30) |
| `step/TBESG.txt` | Translators Brief lexicon of Extended Strongs for Greek: Abbott-Smith's Manual Greek Lexicon (1922, public domain) edited to Strong's numbers, a few entries supplied from Middle Liddell or by STEPBible | CC BY 4.0 | [STEPBible/STEPBible-Data](https://github.com/STEPBible/STEPBible-Data) `5de0a47`, file `Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt`, sha256 `734a5b64…` (fetched 2026-12-30) |

`tools/textus.py` writes `variants/tr/` from the amalgamated Greek New Testament.

`tools/paragraphs.py` writes `paragraphs/sblgnt.tsv` from the SBL edition's files, and
`tools/titles.py` writes `titles/grc.tsv` from the same files. The Hebrew books' names in
`titles/hbo.names.tsv` are the traditional ones and come from no file: each is given as words
of our own Hebrew text. The title over a book in a translation is that translation's, from
the files listed above.

`tools/dictionaries.py` converts the dictionary files into `dictionaries/`. They are shown
in the reader under their authors' names and decide nothing here: no gloss is taken from them.

## Required attribution

- MACULA Greek Linguistic Datasets, available at https://github.com/Clear-Bible/macula-greek/
- MACULA Hebrew Linguistic Datasets, available at https://github.com/Clear-Bible/macula-hebrew/
- The SBL Greek New Testament, copyright 2010 Society of Biblical Literature and Logos Bible Software, https://github.com/LogosBible/SBLGNT (CC BY 4.0). Changes made here: only the places its paragraphs begin and the titles of its books are kept; the titles' lemmas and grammatical forms are added here.
- Open Scriptures Hebrew Bible Project, Hebrew Lexicon, https://github.com/openscriptures/HebrewLexicon (CC BY 4.0)
- Tyndale House, Cambridge and STEPBible.org, data from https://STEPBible.github.io/STEPBible-Data (CC BY 4.0).
  Changes made here: one line kept per Strong's number (the first), its markup reduced to
  bold, italic and line breaks, scripture reference links flattened to text.

Macula in turn builds on the SBLGNT (Logos Bible Software / SBL), the Westminster
Leningrad Codex, the Open Scriptures Hebrew Bible (CC BY 4.0), the Groves Center
Westminster Hebrew Syntax (CC BY 4.0), the Berean Interlinear (public domain) and
Cherith Analytics glosses (CC BY 4.0).

## Fonts

The reader ships three fonts in `packages/reader/src/fonts/`, each the file its maker
publishes, unmodified, with its license beside it. They are the one exception to "public
domain or CC BY": the SIL Open Font License asks that a changed font keep the license and
drop the reserved name, and that the font not be sold by itself. It does not reach the
text or the app.

| File | What | License | From |
|---|---|---|---|
| `Gentium-Regular.woff2` | Gentium 7.000 (SIL Global), for Greek | SIL Open Font License 1.1, reserved names "Gentium" and "SIL" (`Gentium-OFL.txt`) | <https://software.sil.org/gentium/>, `Gentium-7.000.zip`, file `web/Gentium-Regular.woff2`, sha256 `e8d06bee…` (fetched 2026-12-30) |
| `Literata.woff2`, `Literata-Italic.woff2` | Literata 3.103 (The Literata Project Authors; TypeTogether for Google), for English: the upright and the italic, each holding every weight | SIL Open Font License 1.1, no reserved name (`Literata-OFL.txt`) | <https://github.com/googlefonts/literata>, release `3.103.zip` (sha256 `f7fb973c…`), files `fonts/webfonts/Literata[opsz,wght].woff2` (sha256 `5e506434…`) and `fonts/webfonts/Literata-Italic[opsz,wght].woff2` (sha256 `ddfb5600…`), renamed and otherwise as published (fetched 2027-01-02) |
| `SILEOT.woff` | Ezra SIL 2.51 (SIL International), for Hebrew | SIL Open Font License 1.1, reserved names "SIL" and "Ezra"; its Hebrew layout rules (Ralph Hancock and John Hudson) under the MIT/X11 license (`EzraSIL-Licenses.txt`) | <https://software.sil.org/ezra/>, `EzraSIL-2.51-web.zip`, file `web/SILEOT.woff`, sha256 `c5b6a195…` (fetched 2026-12-30) |

## Deliberately not imported

Macula's semantic-domain columns (`domain`, `ln`, `sdbh`, `lexdomain`, …) come from
United Bible Societies data marked "used with permission", not openly licensed. The
importer leaves them out.
Three dictionary files that looked usable are not:

- STEPBible's brief Hebrew lexicon (TBESH) is "based on Abridged BDB by Online Bible", and
  its own header says "Permission should be gained from Online Bible before these
  definitions are applied in any project".
- The same outline is the `<list>` of each entry in `openscriptures/strongs`
  `hebrew/StrongHebrewG.xml`, so that file is not used either; Strong's Hebrew comes from
  `openscriptures/HebrewLexicon` instead.
- The JSON files in `openscriptures/strongs` are marked CC BY-SA (share-alike). The XML
  they were made from is public domain, and that is what is imported.

## Verse numbering

`versification/eng.tsv` was derived here, not imported: by lining up the verses of the
Berean Standard Bible against the original-language tokens book by book, with the known
places where one side joins two verses. The standard mapping published at
https://github.com/nida-institute/versification is CC BY-SA 4.0 (share-alike), so it was
not copied; it was used only as a cross-check, and agrees with every pair it lists.
