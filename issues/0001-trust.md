# 0001: The *pistis* family is glossed "trust"

Status: applied to the Greek lexicon. Open questions below.

## The problem

English translations render one Greek word family with words that look unrelated:
"faith" (noun), "believe" (verb), "faithful" (adjective), "unbelief". A reader cannot see
that they are the same word. "Believe" also suggests holding an opinion to be true, which
is narrower than the Greek.

## Decision

One English stem for the whole family:

| Greek | Uses | Was | Now |
|---|---|---|---|
| πίστις *pistis* | 242 | faith | trust |
| πιστεύω *pisteuō* | 241 | believe | trust |
| πιστός *pistos* | 67 | faithful | trustworthy |
| ἄπιστος *apistos* | 23 | unbelieving | untrusting |
| ἀπιστία *apistia* | 11 | unbelief | distrust |
| ἀπιστέω *apisteō* | 8 | not believe | distrust |
| ὀλιγόπιστος *oligopistos* | 5 | of little faith | little-trusting |
| ὀλιγοπιστία *oligopistia* | 1 | little faith | little-trust |

The noun and the verb share "trust" on purpose; the form tags tell them apart.

## Evidence

From the Septuagint equivalents recorded on the Hebrew tokens (`tools/build.py where G4100`,
`G4102`, `G4103`):

- *pisteuō* translates אָמַן *aman* in 31 of its 33 aligned uses. *Aman* is the root of
  "amen": to be firm, to rely on.
- *pistis* translates אֱמוּנָה *emunah* (steadiness, faithfulness) in 16 of 25, and אֱמֶת
  *emet* in 5 more.
- *pistos* translates forms of *aman* in 27 of 36.

The family is about reliability and relying. It names both sides of the relation: the one
who trusts and the one who can be trusted. "Trust" and "trustworthy" carry both; "believe"
carries neither.

## What does not support it

- The saying about becoming like a child (Matthew 18:3, Mark 10:15) does not contain
  *pistis* or *pisteuō*. The nearest use is Matthew 18:6, "these little ones who *pisteuō*
  into me". The gloss does not rest on the child passage.
- James 2:19, "the demons also *pisteuō*, and shudder", uses the verb for accepting that
  something is so. Under the uniform gloss it reads "the demons also trust". This is left
  as it is, without an override.

## Open questions

- *pistos* sometimes means "trusting" (of a person who trusts) where "trustworthy" reads
  oddly. Left uniform for now.
- πιστόομαι *pistoomai* (1 use, seed "firmly believed") and πιστικός *pistikos* (2 uses,
  seed "pure", of nard; its derivation is disputed) are not yet changed.
- Hebrew is untouched. אָמַן *aman* still has the seed "believe", and Hebrew already has
  another root glossed "trust" (בָּטַח *batach*), so setting *aman* to "trust" would make
  two Hebrew roots share one English word.
- There is no `family` column yet, so the data does not itself record that these eight
  lemmas belong together. That needs an open source for Greek and Hebrew roots.
