# Agent guide

Scripture stored as layered plain-text data, so that `git blame` and `git diff` show who
decided what, when, and why. Read [README.md](README.md) for the file formats and
[sources.md](sources.md) for sources and licenses before changing anything.

## Layers and who may edit them

| Path | Rule |
|---|---|
| `text/` | Written by `tools/import.py` only. Never hand-edit; fix the importer and re-import. |
| `variants/tr/` | Written by `tools/textus.py` only: the words the Textus Receptus adds to our Greek text, each after the token of ours it follows. Never hand-edit. |
| `paragraphs/` | Written by `tools/paragraphs.py` only: where the SBL edition begins its Greek paragraphs, an editor's layout. Never hand-edit. |
| `titles/` | Written by `tools/titles.py` only: the title over each book, one line per word, in the shape of `text/`: the SBL edition's for Greek, and for Hebrew the words of our text that `titles/hbo.names.tsv` names. A label of tradition, not text. Never hand-edit. |
| `titles/hbo.names.tsv` | One line per Hebrew book: the name it is traditionally known by, as the tokens of our text that are its words. The owner's. |
| `patches/` | One line per correction to a source edition, with the reason. The only way to change what is in `text/`. |
| `lexicon/` | One line per lemma: the uniform rendering of that word. These are the owner's translation decisions. |
| `lexicon/<lang>.byform.tsv` | One line per word and grammatical form (Greek: case, number, gender; Hebrew: verb stem), where English needs a different word for the form. |
| `lexicon/grc.byvoice.tsv` | One line per Greek verb and voice, where the middle says something the active does not. |
| `forms/` | One line per grammatical form: the tag it prints as. |
| `forms/eng.tsv` | One line per English form a rule cannot make (irregular plural or participle, comparative, a name that does not pluralize). |
| `overrides/` | One line per occurrence that departs from the lexicon. |
| `letters/` | One line per letter or mark: its name and the sound it is read aloud with. A way of saying the words, stated as one (issue 0052); it touches no gloss. |
| `issues/` | One file per translation question: the decision, the evidence for and against, and what is still open. |
| `versification/` | One line per verse pair where English and original numbering differ; `<translation>.tsv` where one translation numbers a passage otherwise than the rest. |
| `dictionaries/` | Written by `tools/dictionaries.py` only, from public dictionaries. Other people's accounts of a word, shown under their names. Never hand-edit, and never take a gloss from them. |
| `translations/bsb/`, `kjv/`, `web/`, `asv/`, `ylt/` | Published translations (Berean Standard, King James, World English, American Standard, Young's Literal), as published, with `titles.tsv`: the title each sets over a book, where its files have one. Written by `tools/import.py` only. Never edit. |
| `translations/<other>/` | Hand-written translations, one verse per line. |
| `build/`, `raw/` | Git-ignored. `build/` is generated; `raw/` holds source downloads. |
| `packages/`, `apps/` | The reader app (TypeScript, npm workspaces). It shows what `tools/export.py` compiles into `build/app/` and decides nothing: a word, gloss or note it shows comes from the layers above. |

## Principles

- **"Rendering" means mechanical.** A rendering is compiled from the data by the build. A
  translation is hand-written English. Do not use one word for the other.

- **One line, one decision.** Keep every stored file line-oriented and stably sorted, so a
  change touches only the lines it means to. Do not reflow, re-sort or reformat files.
- **Data layers never choose an English tense.** Verb glosses in the lexicon are bare forms
  ("create", not "created") and noun glosses are singular ("disciple"). Grammar is
  carried by the form tags. The plain view is inflected by the build from the form
  (plurals, subjects, passives). Tense is printed only for Greek indicatives, because
  only there does the form mark time; Hebrew forms do not, and print none in any view.
- **The reading view moves words; it never changes them.** `tools/reading.py` may
  reorder the plain view's words and drop a marker English does not use, by a rule the
  forms settle. Word choice stays in the lexicon, so every link between verses that
  the plain view shows is still there.
- **Nothing is lost by hiding.** Views with less detail are generated from the same data.
  Do not store a derived view, and do not drop source information to make output tidier.
- **Ambiguity stays ambiguous.** Where the original leaves something open (what a phrase
  attaches to, whom a pronoun refers to, middle or passive where the forms are the same),
  the rendering leaves it open. Use a source's analysis only for what the grammar itself
  settles; anything else it supplies is interpretation and is labelled as such.
- **Mechanize what the form settles; show the reader what it does not.** Whatever the
  grammar decides, the build prints by rule. Where the form leaves a choice to the
  reader, the rendering prints the choice instead of making it: "(he/it)-" for a
  masculine verb with no subject beside it, "get-" for a stem that is passive or
  reflexive. A decision that had to be made anyway (a gloss, a prefix that leans one
  way) is recorded in `issues/` with what it leans toward.
- **One form, one gloss.** A gloss may depend on a grammatical form that is in the text
  (a preposition and the case it governs, a pronoun's number and case; in `lexicon/grc.byform.tsv`), never on a reading
  of the verse.
- **One gloss per word, chosen for generality.** A gloss is the word general enough that
  every use of the original word is a kind of it ("visit" for a verb used of both blessing
  and harm). The kind is left to the reader. Do not pick the commonest sense, and do not
  propose a gloss by counting how translations render it.
- **Hebrew first, then the Septuagint, then Greek.** A Hebrew word's gloss is chosen
  from its own uses in the Hebrew text, never from the Greek word the Septuagint put
  for it. The Septuagint is evidence in the other direction: where it steadily renders
  a Hebrew word with one Greek word, that weighs toward giving the Greek word the
  Hebrew word's gloss.
- **An honest English word before a distinct one.** Two original words should not share
  a gloss, but that matters less than each having the English word that is true of it.
  Where the honest word is the same for both (οὐ and μή are both "not"), let them
  share it, and say so in the issue file.
- **Plain English before etymology.** Where a plain English word covers every use of the
  original, use it ("enter", "hand-over"), even if it hides how the original word is
  built. A gloss assembled from the word's parts ("come-out") is the fallback.
- **Word choices belong to the owner.** Do not change which English word a lemma maps to,
  set a word to `keep`, or add overrides unless asked. Mechanical fixes (removing
  inflection from a seed gloss) are fine; say what you changed.
- **Interpretation stays visible and separate.** Etymologies, symbolic readings and
  theological conclusions do not go into the uniform gloss unprompted. Say plainly when a
  claim is contested or is a folk etymology.
- **Open sources only.** Public domain or CC BY. No share-alike, non-commercial or
  "used with permission" data (this is why Macula's semantic-domain columns are not
  imported). Record every source, pin and license in `sources.md`. The one exception is
  fonts: the reader may ship a font under the SIL Open Font License, as its maker
  publishes it and unmodified. A font draws the data and never becomes part of it.

## Working here

```
tools/import.py GEN.1 JHN.1     # import chapters, a book (ROM), or --all
tools/build.py                  # write build/full, build/forms, build/plain
tools/build.py show gen.1.3     # every layer for one verse (original numbering)
tools/reading.py                # write build/reading: the plain view in English order
tools/check.py                  # round-trip against raw/ and verse-map coverage
tools/build.py where G0026      # tokens by lemma, Strong's number or Septuagint equivalent
tools/textus.py                 # re-import variants/tr from raw/ (only when the source changes)
tools/paragraphs.py             # re-import paragraphs/ from raw/ (only when the source changes)
tools/titles.py                 # re-import titles/ from raw/ (only when the source changes)
tools/dictionaries.py           # re-import dictionaries/ from raw/ (only when a source changes)
tools/export.py                 # write build/app: the views as data for the reader app
npm run data && npm run dev     # compile everything and open the reader
npm test && npm run typecheck   # after any change under packages/ or apps/
```

- Python 3, standard library only. Run with `python3 -I` when reading files under `raw/`.
- The app uses npm (not pnpm or yarn), plain TypeScript with no UI framework, and
  `@flighthq/*` packages for anything that differs between web, desktop and mobile.
  Change the shape of `build/app/` in `tools/export.py` and `packages/data/src/types.ts`
  together.
- Rebuild and read the output for an affected verse after any change to `lexicon/`,
  `forms/`, `overrides/` or the tools.
- The importer adds lexicon lines for new lemmas and never overwrites existing ones. Keep
  it that way.
- Update `README.md` when a format or a known limit changes.

## Commits

- A single line. No body, no co-author or other attribution trailer.
- Keep mechanical changes (imports, tool changes) in separate commits from translation
  decisions (lexicon, overrides, translations), so blame on a decision points at a commit
  that explains it.
- Commit and push only when asked.
