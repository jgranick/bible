# 0009: pronouns take the English form their Greek form calls for

Status: applied.

## The problem

Each pronoun had one gloss whatever its form, so "us" printed as "me" and "them" as
"him". John 1:14 read "dwelt in me"; John 1:12 read "gave him authority" for "gave them".
English "you" also hides whether one person or several is addressed.

## Decision

The person, number, case and gender are in the Greek form, so the English form follows
mechanically (`lexicon/grc.byform.tsv`). Nothing is decided per verse.

| Greek | Forms |
|---|---|
| ἐγώ | I (nominative singular), me, we (nominative plural), us |
| σύ | you (singular), you-all (plural) |
| αὐτός | he, him, she, her, it, they, them |

- "You-all" is not elegant, but the plural outnumbers the singular in the New Testament
  (about 1,830 to 1,060) and English otherwise shows neither.
- The reflexive ἑαυτοῦ is "self" in every form.

## A source correction this depended on

The source filed plain "them" and "her" (αὐτούς, αὐτήν, αὐτάς) under the reflexive
pronoun: 493 tokens. They are refiled under αὐτός by a line in `patches/grc.tsv`.

## What was not done

- A genitive pronoun is still "him", "me", "them", not "his", "my", "their". The genitive
  is not always possession: it follows many prepositions and some verbs ("from him",
  "hear him"). The full view marks it `.gen`.
- αὐτός also means "self" or "the same" depending on its position in the phrase. That is
  not a matter of form and is left alone.
- Noun plurals are not turned into English plurals. The full view marks them `.pl`.
- Hebrew needs none of this: its pronoun suffixes are separate tokens with their own
  lexicon lines.
