# 0051: what heads a book

## Decision

A book's first page is headed by a title treated as words: shown in the original over its
glosses in the interlinear, and rendered by the lexicon in the literal view. The name a
book is found by (the list of books, references, search, the bar) stays the English one.

- **Greek:** the title the SBL edition prints over the book (`titles/grc.tsv`, imported).
- **Hebrew:** the name the book is traditionally known by, given in
  `titles/hbo.names.tsv` as words of our own text.
- **Translations:** the title that translation's files print (`translations/<name>/titles.tsv`).

## Why titles are kept apart

No title is part of what was written. The Greek ones are in the oldest copies but are the
copyists' labels: the text of John never names its writer, and Revelation is headed "of
John" while its first words are "Revelation of Jesus Christ". The Hebrew text hands down
no titles at all; its books are referred to by names. So a title is in a layer of its own,
is counted in no word's places, and is shown once, over chapter 1.

## The Hebrew names

| Kind | Books | Rendered |
|---|---|---|
| The book's first words | Genesis בְּרֵאשִׁית, Leviticus וַיִּקְרָא, Proverbs מִשְׁלֵי, Song שִׁיר הַשִּׁירִים, Lamentations אֵיכָה | in-beginning, and-(he/it)-call, proverbs-of, song-of the-songs, how |
| A word of its first verse | Exodus שְׁמוֹת, Numbers בְּמִדְבַּר, Deuteronomy דְּבָרִים, Ecclesiastes קֹהֶלֶת | names-of, in-wilderness-of, words, assembler |
| Whom or what it tells of | Joshua, Judges שֹׁפְטִים, Samuel, Kings מְלָכִים, Chronicles דִּבְרֵי הַיָּמִים, Ruth, Ezra, Nehemiah, Esther, Job, Daniel and the fifteen prophets | the name as the lexicon renders it; judging, kings, words-of the-days |
| Not a form of the text | Psalms תְּהִלִּים | praises |

Each name points at tokens of our text, so its grammar is the text's and nothing is
tagged by hand, with one exception. A name taken from a verse keeps the form it has
there: שְׁמוֹת is "names-of" because in Exodus 1:1 it leans on the next word.

## Where this is weak

- **These are names, not titles.** The great codices do not set them over the books.
  Heading a page with one gives it a standing the tradition did not.
- **Which name.** Several books have more than one: Exodus is also וְאֵלֶּה שְׁמוֹת,
  Numbers also וַיְדַבֵּר, Lamentations also קִינוֹת. The commonest is taken.
- **תְּהִלִּים** is a later plural; the text's own is תְּהִלּוֹת. Its form is given by hand
  in the names file and marked "ours".
- **The numerals.** Samuel, Kings and Chronicles are each one book in the Hebrew
  tradition (as are Ezra and Nehemiah together, and the twelve short prophets). Dividing
  them, and numbering the halves א and ב, follows the Greek and the printed Bibles,
  because our books are divided so.
- **Names the lexicon renders otherwise than English does** now show on the page:
  Joshua is headed as the lexicon renders יְהוֹשֻׁעַ (issue 0050), Hosea as "Hoshea".
- **Greek κατά.** The gospels are headed "down-along John": the lexicon's gloss of κατά
  with an accusative, where English says "according to". Changing it is a change to the
  word everywhere.
- **Young's translation.** The eBible.org files give it the King James titles. They are
  shown as the files have them.

## Open

- Whether a Hebrew book should be headed at all in the interlinear and literal views, or
  only named.

## Found through the titles

- Θεσσαλονικεύς was glossed "Thessalonica", the city's name, though it is the person: a
  seed gloss that was wrong, seen once "toward Thessalonica 1" headed the letter. It is
  now "Thessalonian", as Κορίνθιος is "Corinthian", and Acts 20:4 reads "of-Thessalonians".
