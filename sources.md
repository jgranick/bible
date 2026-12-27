# Sources

Raw downloads live in `raw/` (git-ignored). `tools/import.py` converts them into the
repository layout. Fetched 2026-12-27.

| Path in `raw/` | What | License | Pinned at |
|---|---|---|---|
| `grc/macula-greek-SBLGNT.tsv` | SBL Greek New Testament with lemmas, morphology, glosses | CC BY 4.0 | [Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek) `8423afe`, file `SBLGNT/tsv/macula-greek-SBLGNT.tsv`, sha256 `7f71504f…` |
| `hbo/macula-hebrew.tsv` | Westminster Leningrad Codex, split into morphemes, with lemmas, morphology, glosses and the Septuagint equivalent of each word | CC BY 4.0 | [Clear-Bible/macula-hebrew](https://github.com/Clear-Bible/macula-hebrew) `47db250`, file `WLC/tsv/macula-hebrew.tsv` (Git LFS), sha256 `965cb059…` |
| `bsb/bsb.txt` | Berean Standard Bible | Public domain | <https://bereanbible.com/bsb.txt>, sha256 `2ac3af1d…` |

## Required attribution

- MACULA Greek Linguistic Datasets, available at https://github.com/Clear-Bible/macula-greek/
- MACULA Hebrew Linguistic Datasets, available at https://github.com/Clear-Bible/macula-hebrew/

Macula in turn builds on the SBLGNT (Logos Bible Software / SBL), the Westminster
Leningrad Codex, the Open Scriptures Hebrew Bible (CC BY 4.0), the Groves Center
Westminster Hebrew Syntax (CC BY 4.0), the Berean Interlinear (public domain) and
Cherith Analytics glosses (CC BY 4.0).

## Deliberately not imported

Macula's semantic-domain columns (`domain`, `ln`, `sdbh`, `lexdomain`, …) come from
United Bible Societies data marked "used with permission", not openly licensed. The
importer leaves them out.

## Verse numbering

`versification/eng.tsv` was derived here, not imported: by lining up the verses of the
Berean Standard Bible against the original-language tokens book by book, with the known
places where one side joins two verses. The standard mapping published at
https://github.com/nida-institute/versification is CC BY-SA 4.0 (share-alike), so it was
not copied; it was used only as a cross-check, and agrees with every pair it lists.
