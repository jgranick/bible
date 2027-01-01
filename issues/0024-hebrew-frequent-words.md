# 0024: first pass over frequent Hebrew words

## Decision

Made by Claude on the owner's instruction to continue with Hebrew, by the rules of
issues 0016 and 0018, so every line is open to the owner's revision.

### Small words

| Hebrew | Now | Why |
|---|---|---|
| אֵת (H0853), the object marker | `*obj` | It has no English word. The full view shows it; the plain view leaves it out. |
| אֶל (H0413) | toward | So that לְ alone is "to". |
| עַד (H5704) | until | Was sharing with other words for "to". |
| אֵת (H0854) | along-with | So that עִם alone is "with". |

Attached pronouns are glossed from their form and what they are attached to
(`forms/hbo.tsv`), not from the lexicon.

### Verbs whose seed was not a bare verb, or was two words

| Hebrew | Was | Now |
|---|---|---|
| יָשַׁב (H3427) | inhabitant | sit |
| מוֹשָׁב (H4186) | live | seat |
| יָצָא (H3318) | go out | come-out |
| עָלָה (H5927) | go up | ascend |
| יָרַד (H3381) | go down | descend |
| קוּם (H6965) | get up | stand-up |
| יָלַד (H3205) | father | bear |
| חָזַק (H2388) | strong | be-strong |
| קָרַב (H7126) | present | come-near |
| נָגַשׁ (H5066) | come near | approach |
| יָסַף (H3254) | again | add |
| יָכֹל (H3201) | able | can |
| טָמֵא (H2930) | unclean | be-unclean |
| טָהֵר (H2891) | clean | be-clean |
| גָּדַל (H1431) | great | be-great |
| רָעַע (H7489) | evildoer | be-evil |
| קָדַשׁ (H6942) | consecrate | be-holy |
| שִׁיר (H7891) | singer | sing |
| חָנַן (H2603) | gracious | be-gracious |
| מָהַר (H4116) | quickly | hurry |
| נָצַח (H5329) | director | oversee |
| כָּרַת (H3772) | cut off | cut |
| נָטָה (H5186) | stretch out | stretch |
| נָסַע (H5265) | set out | set-out |
| בּוֹשׁ (H0954) | put to shame | be-ashamed |
| יָטַב (H3190) | go well | be-good |
| שָׁפַךְ (H8210) | pour out | pour |
| יָדָה (H3034) | give thanks | thank |
| עָרַךְ (H6186) | draw up | arrange |
| זָעַק (H2199) | cry out | cry-out |
| שָׁבַת (H7673) | put an end | stop |
| לִין (H3885a) | spend the night | lodge |
| שָׁכַם (H7925) | rise early | rise-early |
| זָנָה (H2181) | play the whore | whore |
| תָּעָה (H8582) | lead ~ astray | wander |
| עָרָה (H6168) | tear ~ down | lay-bare |

The verbs of motion follow the Greek words the Septuagint uses for them (issue 0014).

### Frequent verbs that shared an English word

| Hebrew | Was | Now | The other word |
|---|---|---|---|
| נָשָׂא (H5375) | bear | lift | יָלַד "bear"; Greek αἴρω is "lift" |
| סָבַל (H5445) | bear | carry | |
| שָׁחַת (H7843) | destroy | ruin | שָׁמַד "destroy" |
| קָבַץ (H6908) | gather | collect | אָסַף "gather" |
| דָּרַשׁ (H1875) | seek | inquire | בָּקַשׁ "seek" |
| הָפַךְ (H2015) | turn | overturn | פָּנָה "turn" |
| סָפַר (H5608) | tell | recount | נָגַד "tell" |
| תָּפַשׂ (H8610) | capture | grasp | לָכַד "capture" |
| נָצַב (H5324) | stand | station | עָמַד "stand" |
| בָּרַח (H1272) | flee | run-away | נוּס "flee" |
| תָּמַם (H8552) | finish | complete | כָּלָה "finish" |
| נָצַר (H5341) | keep | guard | שָׁמַר "keep" |
| קָטַר (H6999) | burn | make-smoke | שָׂרַף "burn" |
| שָׂכַל (H7919) | understand | have-insight | בִּין "understand" |
| שָׁאַר (H7604) | leave | remain | |
| יָתַר (H3498) | leave | be-left-over | |
| קָלַל (H7043) | curse | slight | אָרַר "curse" |
| רָעָה (H7462) | feed | shepherd | the same verb as H7473 |
| חָשַׁב (H2803) | devise | reckon | |
| נָקָה (H5352) | go unpunished | clear | |

## Evidence worth the owner's eye

- **נָשָׂא "lift".** The verb is used of lifting eyes, a voice, a face, a load, and
  iniquity. "Lift" is the word all of these are a kind of, and it is the gloss of αἴρω,
  so Isaiah 53:12 "miss-of-many he-lift" and John 1:29 "the lifting the miss of-the
  world" now show the same word. Against: where the object is guilt, "lift" can be heard
  as "take away" and "bear" as "carry the weight of"; the Hebrew verb says neither, and
  the reader is left to decide, as Leviticus 16:22 and Exodus 34:7 show.
- **נָקָה "clear".** The seed "go unpunished" put punishment into a word that means to
  be clean or free. Exodus 34:7 now reads "and-clear not he-clear". Against: "clear"
  also says "transparent" in English.
- **קָלַל "slight".** Genesis 12:3 uses two different words, and they now show: "and
  slighting-your I-curse". The simple stem means to be light or small (Genesis 8:8, of
  the waters), which "slight" covers as an adjective and less well as a verb.
- **יָשַׁב "sit".** To sit, to stay, to live in a place. "Dwell" is kept for שָׁכַן.
- **חָשַׁב "reckon".** Greek λογίζομαι is "credit", which is narrower; the two are not
  yet aligned.

## The cry הוֹי

הוֹי (H1945, 51 uses) prints "oh", the owner's choice (2027-01-01); the seed was "woe".
It is a cry, and what kind is left to the reader. "Woe" was true of the laments over a
people (Isaiah 5:8) but false of the call to come ("oh all-thirsty, go to the waters",
Isaiah 55:1), the call to flee (Zechariah 2:10 in Hebrew numbering) and the mourner's
"oh, my brother" (1 Kings 13:30). The Septuagint puts οὐαί for it 28 times and ὦ 12
times.

Not changed: אוֹי (H0188, 24 uses, mostly "woe to me", "woe to us"), אוֹיָה, אַלְלַי and
הִי still print "woe", and so does Greek οὐαί. Whether they follow is the owner's.

## Open

- אָמַן "believe" against the Greek "trust" (issue 0001), חֶסֶד "steadfast-love",
  כָּבֵד "honor" beside כָּבֵד "heavy" and כָּבוֹד "glory": left as seeded for the
  owner.
- About ninety rare seeds still carry a placeholder mark ("drive ~ out").
- The words for error (issue 0023) and the words for anger other than the nose
  (issue 0004) have not been reviewed.
- The plural-in-form words printed singular ("God", "presence", "life", "Lord") are
  listed in `forms/hbo.tsv` and are the owner's to confirm.
