# 0028: how the Hebrew verb stems print in the plain view

## Decision

The stem of a Hebrew verb is a form in the text, and the plain view was ignoring it, so
some verbs read as their opposite. The build now prints:

| Stem | Printed | Example |
|---|---|---|
| niphal (passive or reflexive) | `get-` and a past participle | "get-pressed", "and-they-get-blessed in-you" |
| piel, hiphil of a gloss that names a state | `make-` | "he-make-sick", "to-make-holy-his" |
| pual, hophal of such a gloss | `be-made-` | |
| pual, hophal and the other passives | `be-` and a past participle | "he-be-taken" |

A verb whose gloss already gives the niphal's sense is listed in `forms/hbo.tsv` under
`niphal-as-is`. A verb that needs its own word for a stem has a line in
`lexicon/hbo.byform.tsv`, and the rules above leave that word alone.

The owner approved `make-` for the causative stem. Extending it to the piel, and
`get-` for the niphal, are Claude's and are open.

## Evidence

- Isaiah 53:7 printed "press and-he afflicting", as if he pressed and afflicted. Both
  verbs are niphal.
- Isaiah 53:10 printed "he-be-sick" for a hiphil whose subject is the LORD.
- Exodus 20:8 printed "to-be-holy-his" for the piel, "to make it holy".

## What the prefixes do not settle, and where they lean

- **get-** says passive or reflexive, which is what the niphal leaves open (Genesis
  12:3). It is colloquial English.
- **make-** leans toward bringing the state about. The same forms are used where the
  state is declared: the priest's "and-make-clean-him" (Leviticus 13:6) is a ruling,
  and Deuteronomy 25:1 "and-they-make-righteous the-righteous" is a verdict. Isaiah
  53:11 "he-make-righteous righteous servant-my to-the-many" is the same form, and
  whether it declares or makes is a reading. Exodus 23:7 has it with a negative: "for
  not-I-make-righteous wicked".
- In a few verbs the causative stem does not cause the state in another but acts it
  out ("keep silent", "do harm"). These have their own lines: be-silent, be-quiet,
  do-evil. חָזַק in the hiphil also means to take hold, and prints "make-strong" there.

## Causing an action (added)

Genesis 8:20 printed "and-ascend ascents" for the hiphil, "make ascents ascend". The
verbs whose hiphil makes another do what the gloss says are now listed under
`hiphil-make` in `forms/hbo.tsv`: come, return, come-out, ascend, descend, come-near,
approach, stand-up, stand, pass, fall, go, sit, wander, ride, and also die, bear, know,
see, hear, eat, reign, live, perish. So "I-make-come-out-you from-land-of Egypt"
(Exodus 20:2), "I make-die and-I-live" (Deuteronomy 32:39).

- The list is by hand and is not complete. An unlisted verb still prints its hiphil
  like the simple stem.
- "make-bear" is said of a father (Genesis 5:3). It is what the form says.
- "live" in Deuteronomy 32:39 and 1 Samuel 2:6 is the piel ("make live"), which the
  rule does not reach: only the hiphil is listed.
- סוּר "remove" and יָרַשׁ "possess" are not listed: their glosses need review first.
