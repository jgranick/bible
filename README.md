# Bible

Scripture as a repository: original words, a uniform rendering of each word, and
interpreted readings on top, in plain files where every line is one decision, so
`git blame` and `git diff` answer "who decided this, when, and why".

All 66 books are imported: the Hebrew and Aramaic Old Testament and the Greek New
Testament, with the Berean Standard Bible as the baseline English translation.

## Layers

| Layer | Path | One line is | Edited by |
|---|---|---|---|
| Base text | `text/<lang>/<book>/<chapter>.tsv` | one Greek word or Hebrew morpheme, as the source gives it plus patches | the importer only |
| Added words | `variants/tr/<book>/<chapter>.tsv` | one word the Textus Receptus has and our Greek text lacks | `tools/textus.py` only |
| Greek paragraphs | `paragraphs/sblgnt.tsv` | one paragraph of the SBL edition: the token of ours it begins at | `tools/paragraphs.py` only |
| Titles | `titles/grc.tsv`, `titles/hbo.tsv` | one word of the title over a book, as a token (`jhn.0.0.1`): its lemma and form, and whether that grammar is from our text or given ("ours"). Greek: the SBL edition's titles (ΚΑΤΑ ΙΩΑΝΝΗΝ). Hebrew: the words of our text named in `titles/hbo.names.tsv` | `tools/titles.py` only |
| Hebrew book names | `titles/hbo.names.tsv` | one Hebrew book: its traditional name (בְּרֵאשִׁית), the tokens of our text that are its words, the numeral custom adds, and the form of a name the text does not have (תְּהִלִּים) | you |
| Translations' titles | `translations/<name>/titles.tsv` | one book: the title that translation prints over it | the importer only |
| Patches | `patches/<lang>.tsv` | one correction to the source edition | you |
| Lexicon | `lexicon/<lang>.tsv` | your uniform rendering of one lemma | you |
| Forms | `forms/<lang>.tsv` | the tag printed for one grammatical form | you |
| Overrides | `overrides/<lang>/<book>/<chapter>.tsv` | one occurrence that departs from the lexicon | you |
| Translations | `translations/<name>/<book>/<chapter>.tsv` | one verse of a readable translation | you (except `bsb` and `kjv`, kept pristine) |
| Verse numbering | `versification/eng.tsv` | one English verse paired with one original verse | you |
| Dictionaries | `dictionaries/<name>.<lang>.tsv` | one entry of a public dictionary, by Strong's number | `tools/dictionaries.py` only |
| Literal | `build/<view>/...` | generated: text × lexicon × forms + overrides | nobody (git-ignored) |

Two words are used strictly. A **rendering** is mechanical: what the build compiles from
the text, lexicon and forms, with no word chosen by hand for a particular verse. A
**translation** is hand-written English, such as the Berean Standard Bible. Both are
interpretation: the rendering's choices (each gloss, each tag, the edition itself) are
made once per word and can be traced; a translation's are made per verse and cannot.

`lang` is `grc` (Greek) or `hbo` (Hebrew). Book directories are numbered, e.g. `43-jhn`.

### Base text

```
id          text    after  lemma   strong  morph
jhn.1.1.5   λόγος   ,      λόγος   G3056   N-NSM
```

- `morph` is the Robinson code for Greek and the Open Scriptures code for Hebrew, whose
  first letter is the language: `H` Hebrew, `A` Aramaic.

- `id` is `book.chapter.verse.word`; Hebrew adds `.morpheme`, since prefixes such as
  "in", "the" and "and" are separate tokens. A trailing `h` marks an article implied by
  the vowels but not written (its `text` is empty).
- `after` is what follows the token: blank for a space, `+` when the next morpheme is
  joined to it, otherwise the punctuation.
- Hebrew rows also carry `lxx` and `lxx_strong`: the Septuagint word that translates
  this Hebrew word, with its Greek Strong's number.

### Words another edition adds

Our Greek text is the SBL edition. The King James Version was made from the Textus
Receptus, which has words, sentences and fifteen whole verses the SBL edition leaves out
(Matthew 17:21, Acts 8:37, the sentence of the three in heaven in 1 John 5:7). They are in
`variants/tr/`, one word per line:

```
id            at            text      after  lemma     strong  morph
1jn.5.7.t1    1jn.5.7.5     ἕν               ἐν        G1722   PREP
mat.17.21.t1                Τοῦτο            οὗτος     G3778   D-NSN
```

`at` is the token of ours the word follows; blank is the start of the verse, or a verse
our text does not have. The build sets these words in at their places and glosses them from
the same lexicon and forms. Every printed view marks them, `⟦in⟧ ⟦the⟧ ⟦heaven⟧`, and the
reader draws them faded. They never change our text: its words are glossed, ordered and
punctuated as if the added words were absent, and `tools/check.py` still compares `text/`
alone with its source.

What is taken is narrow on purpose: a word Scrivener's Textus Receptus has, the SBL
edition lacks, and the source counts as changing a translation. Not taken: differences of
spelling or word order, a word the Textus Receptus has in place of another, what the SBL
edition has and the Textus Receptus lacks, 108 words in verses the two number
differently (the doxology of Romans among them), and the notes that stand after the
letters ("to the Colossians, written from Rome through Tychicus"), which are an editor's
and not part of the letter. A passage the source counts as absent from the SBL edition
but which our text has (John 7:53 to 8:11, the long ending of Mark) is ours already and
is not added again.

### Patches

Corrections to the source editions are a layer, not an overwrite, so every departure
from the published data is visible and has a reason.

```
where                      set                        note
lemma=ἑαυτοῦ strong=G0848  lemma=αὐτός strong=G0846   plain "them" filed under the reflexive
```

`where` selects tokens by column values (one token with `id=...`, or every token with
the given values); `set` gives the corrected values. The importer applies them, so
`text/` holds the patched result. `tools/check.py` confirms that source plus patches
equals `text/`, and fails on a patch that no longer matches anything.

### Lexicon

```
lemma   translit  render  gloss
γέεννα   Gehenna   keep   hell
```

`render` is `gloss` (print the gloss), `keep` (leave the word symbolic and print
`translit`) or `original` (the reader app shows the word as written, in its own letters,
until a reader turns that off; the printed views print the gloss). Greek is keyed by lemma, Hebrew by extended Strong's number (which
separates homographs). Glosses and transliterations are seeds, taken from the most
common gloss in the source data; they are yours to change. Re-running the importer
adds lines for new lemmas and never touches existing ones.

#### Glosses that depend on form

Some words take a different English word depending on a grammatical form that is in the
text. `lexicon/grc.byform.tsv` has one line per form:

```
lemma  case  number  gender  gloss
κατά   A                     down-along
κατά   G                     down-on
ἐγώ    N     S               I
ἐγώ          P               us
```

For a Greek verb the form may be its voice. `lexicon/grc.byvoice.tsv` has one line per
verb and voice letter of the grammar code (`lemma`, `voice`, `gloss`, `note`), for a
verb whose middle says something its active does not: κόπτω is "cut", and in the
middle "cut-self" (to beat oneself in grief).

For Hebrew and Aramaic the form is the verb stem. `lexicon/hbo.byform.tsv` has one line
per word and stem, and its gloss is inflected like any other:

```
strong  stem  gloss
H0539   h     hold-firm      (the lexicon gloss, used for the other stems, is "be-firm")
H3513   p     give-weight
```

A blank field matches anything, and the most specific matching line wins. Where no line
matches, the plain lexicon gloss is used.

- For a pronoun the form is its own case, number and gender.
- For a preposition the case is the one it governs. The build takes that from the first
  case-bearing word among the next four in the verse. That is a heuristic, not a parse.

### Forms

```
slot   code   tag    meaning
type   w      NARR   wayyiqtol: next step in a narrative chain
```

The literal layer never chooses an English tense. It prints the gloss followed by the
form of the original word, as tagged here: `said.NARR.3ms`, `be.JUSS.3ms`,
`hovering.piel.PTCP`, `God.pl`, `sins.gen.pl`. Verbs get stem or voice, form, and
person/gender/number; nouns, adjectives and pronouns get their Greek case (nominative is
unmarked) and a number tag when plural or dual. A blank tag prints
nothing. Choosing "creates" or "created" belongs in a translation.

Greek middle and passive share one form in the present, imperfect, perfect and
pluperfect. The source labels each such verb middle or passive by interpretation; the
rendering prints `mp` for all of them, and distinguishes `mid` from `pass` only in the
aorist and future, where the forms differ.

The build writes three views of the literal layer, from most to least detail. Nothing
is lost by hiding: every view is regenerated from the same data.

```
full     and-say.NARR.3ms God.pl be.JUSS.3ms light and-be.NARR.3ms-light
forms    and-say.NARR God be.JUSS light and-be.NARR-light
plain    and-say God be light and-be-light
```

The Greek plain view says in English what the form says, wherever that is mechanical
(`tools/english.py`).

```
full     you-all.pl friend.pl me.gen be.PRES.2p
plain    you-all friends of-me you-all-are
```

- **Nouns.** A plural noun prints an English plural. Adjectives do not, except glosses
  that are nouns in English ("Jew", "friend"), which `forms/eng.tsv` lists.
- **Subject.** A verb is prefixed with the subject its ending names: `I-`, `you-`, `we-`,
  `you-all-`, `they-`. A third person singular ending says there is a subject, one
  person or thing, without saying which; it prints `(he/she/it)-`, and working out who
  is meant is left to the reader. The prefixes are lines in `forms/grc.tsv` under
  `subject`. A prefix is left off where the subject is stated in the same stretch
  between punctuation ("I am", "the father loved").
- **Tense.** An indicative verb prints the English tense of its Greek tense: present
  "abides", imperfect "was-abiding", aorist "abided", future "will-abide", perfect
  "has-abided", pluperfect "had-abided". Greek marks time only in the indicative, so a
  subjunctive, imperative, infinitive or participle prints none ("in-order-that fruit
  more bring"). The aorist views an event as a whole and is not always past; printing
  it as a simple past is the one place this view leans on the usual case.
- **Passive.** A form that can only be passive prints a form of "be" and a past
  participle ("was-thrown", "be-thrown"). Where middle and passive are one form the
  gloss stays bare, tense and all ("write" for "it is written"), because English cannot
  say it without choosing. A passive form the source calls deponent prints as active.
- **Participles** print `-ing`, or the past participle when the form can only be passive.
- **Genitive.** "of-" is printed before a genitive phrase that no preposition governs:
  "the father of-me", "the kingdom of-the heavens", "greater of-this". Phrases are
  found from neighbouring words, not from a parse; where that cannot tell, nothing is
  printed ("gospel Jesus Christ"). The dative gets no word: it is "to", "for", "in" or
  "by", and the form does not say which.
- **Degree.** A comparative or superlative prints its English form where `forms/eng.tsv`
  gives one ("greater"). The full view tags these `cmp` and `sup`.
- A word glossed `*` (the particle ἄν) is left out, and a gloss ending in `?` or `!`
  is never inflected.

`forms/eng.tsv` holds the English forms that a rule cannot make: irregular plurals,
pasts and participles, names that are plural in Greek and must not change
("Jerusalem"), and every comparative. Lexicon glosses are therefore singular nouns and
bare verbs. `forms/grc.tsv` lists, under `perfect-as-present`, a verb whose perfect is a
present in sense (οἶδα).

The full and forms views stay tenseless and carry the tags.

The Hebrew and Aramaic plain view is inflected the same way, with these differences:

```
full     and-say.NARR.3ms God.pl toward-Moses be.IPFV.1cs that be.IPFV.1cs
plain    and-say God toward-Moses I-be that I-be
```

- **No tense.** These verb forms do not mark time, so none is printed.
- **Subject.** The ending gives gender, so the prefixes are `I-`, `you-`, `(he/it)-`,
  `(she/it)-`, `they-` and so on; Hebrew has no neuter, and a masculine or feminine
  verb is also what a thing takes (`forms/hbo.tsv`, under `subject`). A command has none. The prefix
  is left off where a noun or pronoun without a preposition stands in the word before
  or after the verb; an unmarked object there is taken for the subject.
- **Passive.** `be-` and a past participle in the stems that can only be passive (pual,
  hophal and their kin). The niphal is passive or reflexive, and the form does not say which: it
  prints `get-` and a past participle ("get-hidden"), which says either. Verbs whose
  gloss already gives the niphal's sense ("fight", "swear", "remain") are listed in
  `forms/hbo.tsv` under `niphal-as-is`.
- **Causing a state.** A gloss that names a state ("be-sick", "be-holy") prints `make-`
  in the stems that cause it (piel, hiphil) and `be-made-` in their passives:
  "make-sick", "be-made-holy". Whether the state is brought about or only declared
  ("make-clean" of a priest's ruling) the form does not say, and "make-" leans to the
  first. A word that needs its own gloss for a stem has a line in
  `lexicon/hbo.byform.tsv`.
- **Causing an action.** A verb listed under `hiphil-make` in `forms/hbo.tsv` prints
  `make-` in the hiphil and `be-made-` in the hophal: "make-ascend", "make-come-out",
  "make-die", "be-made-die". The list is kept by hand, because many verbs use this
  stem for the plain sense of their gloss ("tell", "throw", "strike") and some for an
  inner sense ("understand", "add"). A verb not listed prints the hiphil like the
  simple stem.
- **"All" with a pronoun** prints "all-of-us", "all-of-them", not "all-our": the same
  grammar in the order English needs. Listed under `suffix-as-of` in `forms/hbo.tsv`.
- **Construct.** A word in the construct state prints `-of`: "breath-of God",
  "on-presence-of the-waters".
- **Plural.** Words that are plural in form and singular in sense are listed in
  `forms/hbo.tsv` under `plural-as-singular` and print singular ("God", "presence",
   The dual of "nose" prints
  "nostrils" (`forms/eng.tsv`). "All" takes no `-of` (`construct-bare`).
- **Attached pronouns** are glossed from their form in every view: on a noun, adjective,
  participle or infinitive the possessor ("wife-(his/its)"), on a finite verb, a preposition
  or the object marker the object ("on-(him/it)"). The directional ending is
  "-ward".
- **The object marker** אֵת has the gloss `*obj` and is left out of the plain view, like
  any gloss that begins with `*`.

### Overrides

Same header for every file: `id`, `gloss`, `note`. Use the note for the reason or an
issue reference. An override replaces the word, not the grammar: form tags still print.

### Translations

`translations/bsb` is the Berean Standard Bible as published, and `translations/kjv` the
King James Version (1769 text), where `[was]` marks a word its translators supplied (its
italics) and `¶` the start of one of its paragraphs. Neither is edited. The King James
files have a third column, `strong`: the words its source tags with a Strong's number, as
`start-end=number` over the characters of `text` (`7-16=H7225`). The tagging is the
source's, is not complete, and in the New Testament follows the Greek text the King James
was made from, which is not ours. A fourth column, `wj`, lists as `start-end` over the
same characters what the source marks as words of Jesus. That marking is its editors'
judgment of who is speaking (it marks John 3:16-21, where others end the speech at 3:15);
no manuscript marks it.

`translations/web` (World English Bible), `translations/asv` (American Standard Version,
1901, with its supplied words in brackets; its "[Selah" is printed so) and
`translations/ylt` (Young's Literal Translation, 1898) are taken from the same publisher's
files, their text only. Those files also tag words with Strong's numbers, but the tags
were attached by machine and too often name another word ("his" as πᾶς), so they are not
kept and these translations' words do not open ours. Footnotes and cross-references are
left out of every translation. Where one translation numbers a passage otherwise than the
rest, `versification/<translation>.tsv` says so: the World English Bible sets the
doxology of Romans at 14:24-26, which our Greek text, like the SBL edition, does not have.

To start your own
translation, copy it to a new directory (say `translations/main`) and commit the copy
unchanged first, so every later blame line is your own change.

### Verse numbering

Token ids use the numbering of the original-language editions. English translations use
English numbering, which differs in about 2,000 verses: chapter breaks fall in different
places, Psalm titles are their own verse in Hebrew, and some verses in English Bibles are
not in our Greek edition.

```
eng        orig
gen.31.55  gen.32.1
psa.3.1    psa.3.1
psa.3.1    psa.3.2
mat.17.21
```

A verse listed nowhere has the same number in both. Several lines for one verse mean it
spans several on the other side. A blank `orig` means the English verse has no text in
our original edition. `tools/build.py show` takes original numbering and labels a
translation line with its English id when that differs.

### The reading view

`tools/reading.py` writes `build/reading/`, a fourth view made from the plain view's
own words. It puts words in English order by rule and drops
markers English does not use. It may move a word or drop one; it never puts one word
for another, so a word that is the same in two verses of the plain view is the same
in the reading view.

```
plain    I am the vine the genuine, and the father of-me the farmer is;
reading  I am the genuine vine, and my father is the farmer;
```

Each rule fires only on a pattern the forms settle, and leaves the plain order alone
everywhere else. Greek:

| Rule | Plain | Reading |
|---|---|---|
| γάρ, δέ, μέν, οὖν cannot begin a clause in Greek | the for yoke | for the yoke |
| The article before a name | the Yeshua | Yeshua |
| A genitive personal pronoun after a noun that has the article | the father of-me | my father |
| An adjective after its noun with the article repeated | the vine the genuine | the genuine vine |
| A possessive adjective after its noun with the article repeated | the love the my | my love |
| An adjective straight after a noun with no article, outside the nominative | fruit more | more fruit |
| What belongs to a participle, between it and its article | the me hating | the hating me |
| A noun that does not agree with the article, between it and its participle | the fruit bringing | the bringing fruit |
| A stated subject after its verb | says him Yeshua | Yeshua says him |
| An object straight before its verb | my father hates | hates my father |
| A preposition's phrase straight before the verb that ends its clause | not in me abide | not abide in me |
| "Be" after its predicate | my father the farmer is | my father is the farmer |

Hebrew joins small words onto the next one, and the plain view shows each join with a
hyphen. The reading view prints each part as a word of its own ("and-in-heart-your"
becomes "and in your heart"; the ending "-ward" stays joined), then applies:

```
plain    and-form YHWH God the-human dust from-the-ground and-blow in-nostrils-(his/its) breathing-of life and-be the-human to-soul living
reading  and YHWH God form the human dust from the ground and blow in (his/its) nostrils breathing-of life and the human be to living soul
```

| Rule | Plain | Reading |
|---|---|---|
| A pronoun attached to a noun | heart-your | your heart |
| An adjective after its noun, agreeing in gender, number and definiteness | the-luminary the-great | the great luminary |
| "This" with the article after its noun | the-day the-this | this day |
| The subject after a narrative verb (wayyiqtol) | and-say God | and God say |
| A name or "God" as subject after another finite verb | create God | God create |
| Aramaic "the", attached after its noun | king-the | the king |
| The main pause of the verse (the accent atnah; in Psalms, Job and Proverbs also ole) | | / |

The Hebrew text has no punctuation. The "/" is where the reading tradition's accents
pause, which is not always a clause boundary ("in beginning create God / the heavens
and the land"), so it is not printed as a comma or semicolon. It is the tradition's
division, not the consonants', and the plain view does not print it. The rules above
do not move a word across it.

Known limits:

- The rules look at neighbouring words (in Greek, between two punctuation marks); they are not a
  parse. Where a pattern is not met exactly, the plain order stays, so a verse can be
  half tidied.
- A name is a capitalized noun that is never plural in the text. A title that fits
  that test keeps its article by a line in `forms/grc.tsv` (`article-kept`).
- The possessive forms ("my", "you-all's") are `possessive` lines in `forms/eng.tsv`.
- A subject moves only to the last finite verb of its clause ("when they-dined says
  Yeshua"), where every nominative word in the clause is in the one phrase after it, and never around "be" or "become", where a nominative may be
  the predicate ("God was the account" stays as it stands).
- A nominative phrase after "as" or "just-as" is not moved as the subject ("was-thrown
  outside as the branch").
- An adjective with no article moves before its noun only outside the nominative
  (where it may be what is said of the noun), and not where it has words of its own
  after it ("full of-trust") or is "all", "whole" or "alone". Where the noun carried
  "of-", the adjective now carries it ("of-many waters").
- A preposition's phrase moves only where the clause has one verb, the verb ends it,
  and nothing but nouns, articles, adjectives and pronouns stand between. Not where
  "and" joins it to another phrase ("through the endurance and through the
  encouragement ... we-have").
- Still in the plain order: an object before an infinitive ("not can fruit bring"),
  since an accusative there may be the infinitive's subject; a genitive pronoun before
  its noun ("abide of-him in the love"), since some verbs take a genitive object; and
  a dative, which the plain view prints with no "to" ("I-have-spoken you-all").
- An object moves only in a clause whose one verb is finite, since a participle or
  infinitive could own it, and never a neuter, whose form does not tell object from
  subject.
- Hebrew: a subject moves only after the narrative verb form, in the third person,
  where a definite phrase with no preposition or object marker follows and agrees
  with the verb. In narrative a definite object has the object marker, so the phrase
  is the subject; a definite object written without the marker would be moved by
  mistake.
- Hebrew: after the other finite verb forms, which poetry uses and where the object
  marker is often left off ("stir-up the sea" is not the sea stirring), only a name
  or "God" moves, or any definite phrase after a passive stem, which has no object.
  Not where a second name follows ("fear Job God"). "YHWH God", "YHWH your God",
  "YHWH hosts" and "YHWH God-of Israel" move whole. The subject goes before "not".
  A name that is an unmarked object after such a verb would be moved by mistake.
- Hebrew: a name has no gender or kind in the data, and a place after a verb is where
  one goes ("and descend Joppa"). A name moves as a subject only where the text shows
  a person: it never takes "-ward", and it stands before "son-of" somewhere or
  follows a narrative verb at least twice. Rare names stay where they are.
- Hebrew: a subject stays where "and" with another noun follows it, or a noun with an
  attached pronoun ("Sarai his wife" or "Jonah his wages"): the forms do not say
  where the subject ends.
- Hebrew: an adjective stays after its noun where it could describe the word before
  ("breath-of God bad"), where "from" follows it (a comparison), and where noun and
  adjective differ in definiteness (a statement: "the light good"). A pronoun on a
  participle or infinitive stays, since it may be subject or object.
- Hebrew: a noun and adjective with no article, side by side and agreeing, are read
  as one phrase ("soul living" as "living soul"). They could rarely be a statement.
- Hebrew has no verb "be" in such statements and the reading view adds none.

### Issues

`issues/NNNN-name.md` records one translation question: the decision, the evidence for
and against it, and what remains open. A commit that changes the lexicon for an issue
names it, so blame on a gloss leads to the reasoning.

### Dictionaries

`dictionaries/` holds public dictionaries as their authors wrote them, one entry per line:

| File | Columns |
|---|---|
| `strong.grc.tsv`, `strong.hbo.tsv` | `strong`, `lemma`, `translit`, `derivation`, `definition`, `kjv` (the King James renderings Strong lists) |
| `bdb.index.hbo.tsv` | `strong` (with the letter where Brown-Driver-Briggs splits a number), `bdb` (its entry), `lemma`, `class`, `short` |
| `bdb.hbo.tsv` | `bdb`, `entry` |
| `dodson.grc.tsv` | `strong`, `brief`, `longer` |
| `abbott-smith.grc.tsv` | `strong`, `lemma`, `gloss`, `entry` |

Entry text marks `**bold**` and `*italic*` and writes a line break as a backslash and
"n". A dictionary is evidence to weigh, cited by name in an issue file like any other
source. It is not a layer of the rendering: the build never reads it, and the reader
shows it apart from the gloss. Sources and licenses are in [sources.md](sources.md).

## Tools

```
tools/import.py GEN.1 JHN.1     # import chapters (or a book: ROM; or --all)
tools/build.py                  # write build/full, build/forms, build/plain
tools/build.py show jhn.1.1     # every layer for one verse
tools/reading.py                # write build/reading: the plain view in English order
tools/reading.py show jhn.15.1  # the plain and the reading line for one verse
tools/build.py where G0026      # every token matching a lemma, Strong's number,
                                # or Septuagint equivalent
tools/check.py                  # rebuild the original text from text/ and compare to raw/;
                                # confirm every translation verse maps onto the original
tools/textus.py                 # re-import variants/tr from raw/ (only when the source changes)
tools/paragraphs.py             # re-import paragraphs/ from raw/ (only when the source changes)
tools/titles.py                 # re-import titles/ from raw/ (only when the source changes)
tools/dictionaries.py           # re-import dictionaries/ from raw/ (only when a source changes)
tools/export.py                 # write build/app: the views as data for the reader app
```

Python 3 standard library only. Raw sources and their licenses are in
[sources.md](sources.md).

## The reader app

A reader for the web, the desktop and phones, in TypeScript. It reads `build/app/`, which
`tools/export.py` compiles from the same layers as the other views: nothing the app shows
is stored anywhere else, and the app makes no translation decision.

```
npm install
npm run data        # tools/build.py, tools/reading.py, tools/export.py
npm run dev         # the reader in a browser
npm run build       # apps/reader/dist, with the data beside it
npm test            # vitest; the data tests read build/app/
npm run typecheck
```

| Path | What it is |
|---|---|
| `packages/data` | The shapes of `build/app/`, loading, reference parsing ("john 3:16"), word search. No DOM. |
| `packages/reader` | The interface: HTML text, so selection, copying, screen readers and right-to-left Hebrew are the browser's own. |
| `apps/reader` | The app: one web build, and the shells that wrap it (Tauri for the desktop, Capacitor for iOS and Android). |

What the reader does:

- **Reading and studying.** The reader opens for reading: the text alone in pages, in a
  line of about sixty-five letters, with no verse or chapter numbers, the chapters of a
  book following one another on the same page with an ornament between them (a chapter
  is fetched as the page nears it, and chapters left well behind are taken away without
  moving a line). The page has a margin over and under it. At rest the upper one names
  the book and the lower says how far through it the page is. A tap on the middle of the
  page puts the controls in those margins, never over the text: above, the
  Read / Study switch, the way to anywhere, the verses on the page, the view and the
  settings; below, the reader's places. Each verse's number shows over its first word for as long. The
  edges turn the page. The place is kept to the verse, so the reader opens on the page
  it was left at.
- **Said once.** A first visit opens John 1 in the interlinear view, with three lines
  over the foot of the page on how it is handled (hold a word, tap the middle, tap an
  edge) and a link to the guide. They go at the first press or key and are not shown again.
- **With a mouse.** A mouse can point before it presses, so a click on a word opens it
  with no holding, the pointer at the top of the window calls up the bar, and at an edge
  the arrow that turns the page shows. The three lines say this where there is a mouse.
- **Two pages on a wide window.** Where there is room for two full lines side by side
  the page being read is a spread, as a book lies open, and a turn moves by both. What
  is opened then lies over the page not being looked at, unless the window has room for
  it beside both. "Side by side" under Aa sets it back to one. Known
  limit: after a window is resized a chapter gone back into may begin on the right.
- **A link to a verse opens in Study.** An address that names a verse, when it is not
  the reader's own place, opens that chapter in Study with the verse marked. The
  window's title names the place ("John 15:2 · Reader"), for bookmarks and history.
- **A word opens beside the page.** A word held down, or a verse number pressed while
  the numbers show, opens in the panel without the page being set again: on a wide
  window the text moves over as one block, on a narrow one the panel is a sheet and the
  page rises so the word is above it. No line breaks anew. While the panel is open a
  tap opens the next word; a tap off the words, or Escape, closes it.
- **The panel's width is the reader's.** Where the panel stands beside the page, its edge
  can be dragged (or moved with the arrow keys) between 300 and 760 pixels, and a
  double-click puts it back to 380. The width is kept with the settings. It never costs the
  page its layout: the panel is no wider than leaves the page a full line, and where it
  lies over the page (a sheet, or over one of two pages) it has no edge to drag.
- **Study is a turn aside.** "Study" (in the switch at the start of the bar, and in the panel) opens
  that place with every verse numbered and every word opening, as described below, with
  the panel still open. It is entered at a point: the word or verse open in the panel,
  else the verse heading the page, stands at the height in the window it stood at, and
  the rest is set around it. "Read", in the same switch, goes back to the very page left, while a verse of
  it is still in sight. The two fade into one another where the browser can.
- **One way to anywhere.** The place named in the bar (and the magnifying glass) opens
  a sheet headed by a box for a reference or a word, then the reader's places, then the
  books and chapters. Where the bar has room (studying, on a wide screen) the box is in
  the bar too. Where it has no room for the three views, one button names the view
  shown and opens the choice, with the glosses or the translation under it.
- **Places.** A place is a bookmark that moves: "+" at the foot of a page being read
  (shown when its middle is tapped) keeps the page as one, and from then on it follows
  the page as it is turned, into the next book too. Several can be kept (one in Genesis,
  one in John, two in the Psalms); each is a button at the foot of the page and a line at
  the top of the book picker, and the keys 1 to 9 go to them in order. Going to a place
  makes it the one read from. Looking a verse up leaves every place where it was, and
  turning pages from there moves none of them; "Move … here" then brings the place last
  read from to the page shown. The book picker puts them in another order or forgets
  one. They are kept on the device with the other settings.
- **A verse gone to heads its page.** A reference, a place gone back to, and the page
  the reader was last on all open with that verse's first line at the top of a page; the
  page before it ends short, as at a chapter's end.
- **Interlinear, reading and translation views** of a chapter, switched from the bar, in
  that order: from nearest the original to furthest.
  The interlinear view is the Greek or Hebrew text with the plain rendering under each
  word. A switch beside the chapter heading (or the G key) chooses between "All" (the gloss
  under every word), "Rare" (a gloss under the rarer words only, as a reader's edition
  gives: Settings says how rare, and a word marked "I know this word" in its panel gets
  none), and "Off" (the original alone). Hebrew runs right to left as written, with the glosses or without;
  Settings can run the words left to right while the glosses show, so the glosses read
  as English does (each word's letters still run right to left).
- **Reading with no connection.** On the web a service worker (`apps/reader/public/sw.js`)
  keeps every file the first time it is fetched, and the chapter after the one being read
  is fetched ahead. Settings can keep a whole book, or the whole text, at once. The page
  itself is asked of the network first, so a new version is taken when there is one; a
  newer build's copy of a file replaces the older, and with no connection the older is
  used. The desktop and mobile builds carry the whole text and need none of this.
- **Installable from the browser.** The web app has a manifest and icons, so a phone or
  desktop browser can add it to the home screen or install it; with what it has kept it
  then opens with no connection.
- **The desktop app is built by a workflow run by hand** (`.github/workflows/desktop.yml`,
  Linux, macOS and Windows; the installers are artifacts of the run). Building it on a
  Linux machine needs the system packages that workflow installs.
- **A file that will not load** is asked for once more; a chapter that still fails says
  why (no connection, not there, a server error, damaged) and offers to try again.
- **A second text beside the first.** While studying, "Beside" by the chapter heading
  sets any other text against the one shown, verse against verse: the interlinear, the
  literal view, any translation, or "Mine", which puts a box there to write each verse
  in. A narrow page sets the second under the first instead.
- **What a reader adds is kept apart**, on the device under `bible.personal.*`: the words
  marked as known, kept verses (bookmarks and named lists), a note on a verse, and the
  reader's own translation. A list opens as a page of its verses in full, in the order of
  the books and in the view chosen there, each with its note. A verse's panel keeps it, notes it and takes its translation;
  "Mine" beside any text (or chosen on the Translation view, under each verse's literal
  line) is a box to write it in, with a button to begin from the literal line's words;
  read as a translation, it shows what has been written. The page "Yours" (from
  Settings) lists all of it and saves it as a zip of files in this repository's formats,
  or reads such a zip in:

  ```
  personal/known.grc.tsv, known.hbo.tsv   key
  personal/kept.tsv                       id, list, added     (list "" is the bookmarks)
  personal/notes.tsv                      id, note            (\n for a line break)
  translations/mine/<book>/<chapter>.tsv  id, text
  ```

  Every id is a verse of the original's numbering, not the English: a translation
  written here follows the text it was written from. The build does not yet read
  `translations/mine/`.
- **How to read this**: `guide.md`, shown in the reader from Settings and under each
  chapter, explains the views and marks to a first-time reader.
- **A choice of translation.** On the Translation view a small switch beside the chapter
  heading changes between the translations (`BSB`, `KJV`); the choice is kept. A verse's
  panel shows every translation, the one in use first. A King James word tagged with a
  Strong's number is a word like any other: selecting it opens the word of that verse with
  the same number (the first such word at the first such token, and so on), and selecting
  a word in any view marks its King James counterparts. A tagged word the verse does not
  hold in our text is underlined with dots and leads to that word's page if our text has
  it anywhere. These links are a way in, never evidence for a gloss. The translations offered and their
  order come from `TRANSLATIONS` in `tools/export.py`.
- **Verses three ways** (Settings), chosen for each view: one per line with its number,
  running text with small numbers, or running text with no numbers, as the original is
  written. Reading and the translation start as running text, in the text's paragraphs;
  the interlinear starts with a verse per line. A selected word's
  reference still opens its verse.
- **Any word in its original.** Select a word, then "Show in Greek everywhere" (or Hebrew):
  every place that word stands shows it as written, or in Latin letters ("Logos"), in
  both mechanical views. The choice is kept per word.
- **A word's detail**: as written, its lemma and Strong's number, the uniform gloss, its
  grammatical form in words, the glosses that depend on a form
  (`lexicon/*.byform.tsv`, `grc.byvoice.tsv`), and the issue files that name it.
- **Dictionaries**, under a word's detail: what Strong, Brown-Driver-Briggs (Hebrew),
  Dodson and Abbott-Smith (Greek) say of it, each under its own name with its credit.
  They are their authors' accounts and no gloss here is taken from them. They are looked
  up by Strong's number: where a dictionary splits a number our text does not ("son",
  H1121a and H1121b), every part is shown, and the Brown-Driver-Briggs transcription is
  unfinished at its source, so some entries are brief.
- **Words only the Textus Receptus has** are drawn faded between ⟦ ⟧ in every view, and a verse made
  of them is a faded line. A word's detail names the edition. King James words that had
  no counterpart in our text link to them.
- **Words of Jesus in red**, off unless turned on in the settings. The marking is the
  King James source's, an editor's judgment, and the setting says so. Our own words take
  the marking of the King James words linked to them by Strong's number; a word with no
  link takes that of the linked word before it.
- **The Septuagint on a word's page.** A Hebrew word lists the Greek words the source
  says the Septuagint puts for it, and a Greek word the Hebrew words it is put for, each
  with our gloss, the number of places, and a link. The pairing is the source's and does
  not cover every place.
- **The translation is chosen from a list** that opens from a button beside the chapter heading, at the foot of a
  page being read, or under the view's name on a narrow screen: the published ones in
  the order `tools/export.py` lists them, then the reader's own. The King James
  paragraph marks are not shown; its verses are set in the text's own paragraphs.
- **Pages or scrolling, while studying.** With "Pages" chosen in the settings a chapter is set in pages
  that turn with the arrow keys, Page Up and Page Down, the space bar, the wheel, a swipe
  or the buttons under the page; past its last page comes the next chapter. The page
  keeps its verse when the window changes size.
- **The Hebrew text's paragraphs.** A verse that follows one of the text's own breaks (פ
  open, ס closed) begins a paragraph, in lines and in running text.
- **Verse set as verse.** Psalms, Proverbs and the speeches of Job (3:2 to 42:6) are
  pointed with accents of their own, the text's one mark of poetry. There each verse is
  set as lines, ended where those accents pause (the "/" of the reading view, which is
  not printed there), later lines set in; in running text each such verse still begins a
  line. The songs and oracles of other books are accented as prose and are set as prose.
- **The SBL edition's Greek paragraphs.** Greek manuscripts hand down no agreed
  paragraphs, so the New Testament's are the SBL edition's, an editor's judgment, kept in
  `paragraphs/sblgnt.tsv` apart from the text and credited under each chapter. Thirty-four
  begin inside a verse; those show in running text only.
- **A book's title.** Over a book's first chapter stands its title, as words like any
  others: in the interlinear the original over its glosses (ΚΑΤΑ ΙΩΑΝΝΗΝ, "down-along
  John"), in the literal view the book's name with the glosses under it as a smaller line,
  each word opening as a word of the text does.
  Greek titles are the SBL edition's. The Hebrew text hands down none, so a Hebrew book is
  headed by the name it is traditionally known by, which `titles/hbo.names.tsv` gives as
  words of our own text: most are the book's first words (בְּרֵאשִׁית, "in-beginning";
  שְׁמוֹת, "names-of") or the name of the one it tells of. A translation is headed by the
  title its own files print ("The Good News According to John"), or the book's English
  name where they have none (the Berean) and for one's own translation. Known limit: the
  eBible.org files of Young's translation carry the King James titles, and they are shown
  as the files have them. A title is a label of tradition and not text: it is counted in
  no word's places, and the margin, the bar and the list of books keep the name a book is
  found by. Eleven title
  words never stand in our text in the title's form; their grammar is given by the
  importer and marked "ours", as is תְּהִלִּים (Psalms), a plural the text never uses. The
  numeral after a title (Α, Β, Γ; א, ב) prints as 1, 2, 3.
- **Letters and sounds.** `letters/grc.tsv` and `letters/hbo.tsv` give each letter, pair
  of vowels and mark its name and its sound (a mark is written `U+05B0`). A word opened
  while reading is spelled out by them under itself, letter by letter, and the Letters page
  shows the tables a part at a time: one language, one kind of letter. Greek is said the classroom way and Hebrew as spoken now, and
  each table says so; the name יהוה is spelled and not sounded. The Greek table's `older`
  column is the sound of the first century where that differs (καί as "ke"), a
  reconstruction the page can show in place of the classroom sound. See issue 0052.
- **Punctuation can be hidden.** The stops, commas and question marks of the Greek are the
  SBL edition's, and the pause printed in Hebrew ("/") is read from the accents: an editor's
  and a tradition's, not the writers'. They are shown, and in the literal view the word after
  a stop takes a capital, which only repeats what the stop says. **Aa** hides the marks and
  the capitals together in the interlinear and literal views; a translation keeps its own.
  A question word's gloss keeps its own mark ("what?"), which is the word and not punctuation.
- **Fonts.** English is set in Literata, Greek in Gentium and Hebrew in Ezra SIL, shipped
  with the reader so a page reads the same on every device (see `sources.md` for their license).
- **Supplied pronouns set apart.** Where the form leaves the reader a choice,
  "(he/she/it)-lifts", the choice is drawn small and dimmed without its brackets, with a dot between
  the pronouns ("he·she·it-lifts"), upright because the verb's ending marks the person.
  The data keeps the brackets and slashes.
- **Every place a word stands** (the concordance), by book, each verse shown with
  the word marked, in a view chosen by the list and kept apart from the view being read
  (the literal line unless another is chosen; a translation does not mark the word).
  The dictionaries stand closed over the list. The places can be narrowed to one grammatical form
  of the word (said in words, with its count) and to the verses another word of the same
  language stands in too.
- **A verse's detail** (select its number): all three views, the original, and each
  token with its form tags; copy and share.
- **Search**: a reference ("ps 23", "1 cor 13:4") or a word by its gloss, lemma,
  transliteration or Strong's number.

The app uses [Flight](https://github.com/flighthq/flight) for what differs between
hosts: saved settings (`@flighthq/preferences`), the clipboard, the share sheet, and the
platform's name, each as a host capability from `@flighthq/host-web`, `host-tauri` or
`host-capacitor`. `packages/reader/src/host.ts` names the four it needs; `apps/reader/src/hosts/`
supplies them per shell. The text itself is HTML, not a Flight scene.

```
npm run dev:tauri -w @bible/app-reader        # desktop, needs Rust and the WebKitGTK headers on Linux
npm run build:capacitor -w @bible/app-reader  # then: npx cap add android (or ios), npx cap run android
```

`build/app/` layout (a word in a view is `[gloss, token index, text after it]`):

| File | Contents |
|---|---|
| `books.json` | The books, their language, and the verses in each chapter; under `written`, the name the text itself renders where that differs from the English name ("Jacob" for James), from `AS_WRITTEN` in `tools/books.py`. |
| `ch/<book>/<chapter>.json` | Per verse: tokens `[text, word key, grammar code, gloss with form tags, what follows it in the source]` (and `"tr"` after that for a word only the Textus Receptus has), the plain and reading views as words that point at their token, and under `tr`, by translation, its verses that cover it as `[English verse id, text]`, with `[start, end, Strong's number, token index or -1]` for each tagged word where the translation has them and then `[start, end]` for each run it marks as words of Jesus; and under `wj` the tokens of the verse that take that marking. |
| `lexicon.<lang>.json` | Per word: lemma, transliteration, gloss, Strong's number, count, form-dependent glosses, issue files that name it. and under `lxx` the other testament's words the Septuagint pairs it with as `[key, lemma, places]`. |
| `conc/<lang>/<nn>.json` | Every verse a word stands in, in 64 files chosen by word key. |
| `form/<lang>/<nn>.json` | For each grammatical form of a word, which of those verses hold it, as numbers into the word's list. |
| `dict/<lang>/<nn>.json` | What the dictionaries in `dictionaries/` say of a word, in 64 files chosen by word key. |
| `dictionaries.json` | The name and credit of each dictionary. |
| `translations.json` | The name, short name and credit of each translation, in the order offered. |
| `morph.json` | Each grammar code in words, from `forms/`. |
| `issues.json`, `issues/*.md` | The issue files. |
| `sources.md` | A copy of [sources.md](sources.md), shown as the app's "Sources and licenses" page. |

## Known limits

- Verb glosses have been reduced to bare forms ("create", "say", "be") by a mechanical
  pass over the first word of each gloss. Inflection deeper inside a multi-word gloss
  ("previously committed") is untouched, and the source's own glitches remain
  ("cause ~ tobe born again").
- Greek case is shown in the full view only. Hebrew construct state ("of") is in the
  `morph` column but not yet rendered.
- The Greek source encodes accents two ways; John 7:53–8:11 uses older code points, so
  50 lemmas there are spelled differently at the byte level. `text/` keeps the source
  spelling and the lexicon is keyed by the normalized form.
- The Hebrew source marks about 830 word boundaries as joined, with no space between
  the words (Psalm 23:1, after "David", for example). `text/` keeps this as the source
  gives it, so the round-trip check holds; the build puts the space back.
- Syntax trees (clause and phrase structure) exist in Macula but are not imported yet.
- The Septuagint is present only as the per-word equivalents on Hebrew tokens, not as
  its own text.
