# 0008: Greek prepositions each get their own word

Status: applied. Two are weak; see below.

## The problem

Several prepositions shared one English word: "to" (two), "from" (three), "with" (two),
"before" (seven), "in", "by", "without". Different Greek words printed the same English.

## Decisions

Each preposition takes the word for its basic spatial sense. Extended senses (cause,
agent, standard, time) are left for the reader to derive from the image, with the case
of the following noun shown in the full view.

| Greek | Uses | Was | Now |
|---|---|---|---|
| ἐν *en* | 2737 | in | in |
| εἰς *eis* | 1759 | to | into |
| ἐκ *ek* | 913 | from | out-of |
| ἐπί *epi* | 887 | on | upon |
| πρός *pros* | 698 | to | toward |
| διά *dia* | 666 | through | through |
| ἀπό *apo* | 645 | from | from |
| μετά *meta* | 470 | with | with |
| κατά *kata* | 470 | according to | down |
| περί *peri* | 332 | about | about |
| ὑπό *hypo* | 221 | by | under |
| παρά *para* | 193 | from | beside |
| ὑπέρ *hyper* | 150 | (issue 0002) | over |
| σύν *syn* | 129 | with | together-with |
| ἐνώπιον *enōpion* | 94 | before | in-sight-of |
| πρό *pro* | 47 | before | before |
| ἔμπροσθεν *emprosthen* | 44 | before | in-front-of |
| ἀντί *anti* | 22 | (issue 0002) | in-place-of |
| ἕνεκεν, ἕνεκα, εἵνεκεν | 26 | because of, on account of | for-sake-of |
| ἀνά *ana* | 13 | each | up |
| χάριν *charin* | 9 | on account of | for-grace-of |
| χωρίς *chōris* | 41 | without | apart-from |
| ἐναντίον, ἔναντι | 7 | before | facing |
| κατέναντι, ἀπέναντι, κατενώπιον | 15 | before, ahead of | down-facing, over-against, down-in-sight-of |
| ἄτερ *ater* | 2 | no | lacking |

Adverbs moved to make room: κάτω "downward", ὑποκάτω "underneath", ἐπάνω "on-top-of",
ὡσεί "as-if".

## How the extended senses come out

- *hypo* with a genitive marks the one by whom something is done: "baptized under him".
- *kata* with an accusative is "down along", hence in line with: "down flesh", "the
  gospel down Matthew". With a genitive it is "down on", hence against.
- *para* with a genitive is "from beside", with a dative "beside", with an accusative
  "alongside" and so beyond or contrary to.
- *dia* with an accusative is "through" in the sense of on account of.
- *eis* after "trust" is "trust into him" (John 3:16).
- *pros* in John 1:1 is "the account was toward the God".

## Prepositions that change with case

*kata* means "in line with" before an accusative and "against" before a genitive. These
are opposite relations, and no single English phrase covered both: "in-line-with"
reversed the genitive uses, and "down-along" did not fit them. Greek marks the difference
in every instance by the case, so the unit glossed is the preposition with its case (lines in `lexicon/grc.byform.tsv`). The
choice is made by a form in the text, not by reading the verse.

| Form | Uses | Gloss |
|---|---|---|
| *kata* + accusative | 386 | down-along |
| *kata* + genitive | 75 | down-on |
| *meta* + genitive | 365 | with |
| *meta* + accusative | 104 | after |

- "Down-along": following the course of something. "Down-along the scriptures",
  "down-along flesh", "down-along day", "down-along city and village".
- "Down-on": "the flesh longs down-on the Spirit", "put you under oath down-on the living
  God", "rushed down-on the steep bank".
- The plain glosses "down" and "with" remain as the fallback where the build cannot tell
  the case (9 uses of *kata*).

## Where this is weak

- The governed case is found by looking at the next few words, not by parsing the
  sentence. It is right in the great majority of places and will occasionally be wrong.
- *apo* keeps plain "from", which does not distinguish it by image from *ek* "out-of" as
  sharply as "away-from" would.
- Other prepositions also shift with case (*dia*, *hypo*, *para*, *peri*, *epi*). Their
  single glosses were judged general enough and have no case lines.

## Open

- πρίν, πρότερος and προϋπάρχω also print "before".
- Two other rare words print "opposite"; three print "under"-like words.
