#!/usr/bin/env python3
"""The reading view: the plain view with its words put in English order, by rule.

    tools/reading.py                 # write build/reading/... for every Greek chapter
    tools/reading.py show jhn.15.1   # the plain and the reading line for one verse

It is made from the plain view's own words and is never stored. A rule here may move a
word or drop a marker that English does not use. It may never put one word for
another: every gloss is the plain view's gloss, so a word that is the same in two
verses of the plain view is the same in the reading view.

Each rule fires only on a pattern the forms settle, and leaves the plain order alone
everywhere else:

    second-position words   "the for yoke"            -> "for the yoke"
    article before a name   "the Yeshua"              -> "Yeshua"
    possessive pronoun      "the father of-me"        -> "my father"
    repeated-article adj.   "the vine the genuine"    -> "the genuine vine"
    subject after its verb  "says him Yeshua"         -> "Yeshua says him"
    "be" after its predicate "my father the farmer is" -> "my father is the farmer"

The rules look at neighbouring words between two punctuation marks. They are not a
parse. Greek only: the Hebrew plain view joins its words differently and has no
reading view yet.
"""
import collections
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
import english  # noqa: E402

LANG = "grc"
SECOND_POSITION = {"δέ", "γάρ", "μέν", "οὖν"}     # cannot stand first in their clause
PERSONAL = {"ἐγώ", "σύ", "αὐτός"}
COPULA = {"εἰμί"}
LINKING = {"εἰμί", "γίνομαι", "ὑπάρχω"}           # a nominative after these may be a predicate


class Word:
    def __init__(self, token, gloss):
        self.token, self.gloss = token, gloss
        self.lemma = unicodedata.normalize("NFC", token["lemma"])
        self.cls = token["morph"].split("-")[0]
        m = build.FEATURES.search(token["morph"])
        self.case, self.number, self.gender = m.groups()[:3] if m else (None, None, None)

    def agrees(self, other):
        return (self.case and self.case == other.case and self.number == other.number
                and (not self.gender or not other.gender or self.gender == other.gender))

    def finite(self):
        """Person and number ("3S") of a finite verb, else ''."""
        parts = self.token["morph"].split("-")
        if self.cls == "V" and len(parts) > 2 and parts[2][:1].isdigit():
            return parts[2][:2]
        return ""


def load_names():
    """Lemmas the article drops before: a capitalized noun that is never plural in the
    text (a person or a place), unless forms/grc.tsv lists it under article-kept (a
    title, "the Anointed")."""
    forms = build.load_forms(LANG)
    seen = collections.defaultdict(set)
    for lang, path in build.chapter_files():
        if lang != LANG:
            continue
        for t in build.read_tsv(path):
            if t["morph"].startswith("N-") and t["lemma"][:1].isupper():
                m = build.FEATURES.search(t["morph"])
                seen[unicodedata.normalize("NFC", t["lemma"])].add(m.group(2) if m else "?")
    return {lemma for lemma, numbers in seen.items()
            if numbers == {"S"} and ("article-kept", lemma) not in forms}


def second_position(seg):
    """γάρ, δέ, μέν and οὖν never begin a clause in Greek; English puts them first.
    Moves one before the word it follows, before that word's article, and before a
    preposition that governs it."""
    for i, w in enumerate(seg):
        if w.lemma not in SECOND_POSITION or i == 0:
            continue
        j = i - 1
        if seg[j].cls == "CONJ" or seg[j].lemma in SECOND_POSITION:
            continue
        if j > 0 and seg[j - 1].cls == "T" and seg[j - 1].agrees(seg[j]):
            j -= 1
        if j > 0 and seg[j - 1].cls == "PREP" and seg[j].cls != "PREP":
            j -= 1
        seg.insert(j, seg.pop(i))


def name_articles(seg, names):
    """Greek puts the article before a name; English does not. An article after another
    name begins a description of that person ("Judah the Iscariot") and stays."""
    i = 0
    while i + 1 < len(seg):
        art, name = seg[i], seg[i + 1]
        prev = seg[i - 1] if i else None
        described = (prev is not None and prev.cls == "N" and prev.lemma[:1].isupper()
                     and not (prev.case and prev.case != art.case))
        if (art.cls == "T" and name.cls == "N" and name.lemma in names
                and art.agrees(name) and not described):
            if art.gloss.startswith("of-") and not name.gloss.startswith("of-"):
                name.gloss = "of-" + name.gloss
            del seg[i]
        i += 1


def possessives(seg):
    """A genitive personal pronoun straight after a noun that has the article: "the father
    of-me" -> "my father" (the noun may be an adjective used as one, "the friends").
    Without the article the plain order stays, since English
    "my" would add definiteness the Greek does not have."""
    i = 1
    while i < len(seg):
        w, noun = seg[i], seg[i - 1]
        form = english.TABLE.get(("possessive", w.gloss[3:])) if w.gloss.startswith("of-") else None
        if form and w.cls == "P" and w.case == "G" and w.lemma in PERSONAL and noun.cls in ("N", "A"):
            k = i - 1
            while (noun.cls == "N" and k > 0 and seg[k - 1].cls == "A"
                   and seg[k - 1].agrees(noun)):
                k -= 1
            if k > 0 and seg[k - 1].cls == "T" and seg[k - 1].agrees(noun):
                art = seg[k - 1]
                art.gloss = ("of-" if art.gloss.startswith("of-") else "") + form
                del seg[i]
                continue
        i += 1


def attributives(seg):
    """An adjective after its noun with the article repeated can only describe that noun:
    "the vine the genuine" -> "the genuine vine"."""
    i = 0
    while i + 3 < len(seg):
        k = i + 1
        while k < len(seg) and seg[k].cls == "A" and seg[k].agrees(seg[i]):
            k += 1
        if (seg[i].cls == "T" and k + 2 < len(seg) and seg[k].cls == "N"
                and seg[i].agrees(seg[k]) and seg[k + 1].cls == "T"
                and seg[k + 1].agrees(seg[k]) and seg[k + 2].cls == "A"
                and seg[k + 2].agrees(seg[k])
                and not (k + 3 < len(seg) and seg[k + 3].cls == "N"
                         and seg[k + 3].agrees(seg[k]))):
            adjective = seg.pop(k + 2)
            del seg[k + 1]
            seg.insert(k, adjective)
        i += 1


def phrase_end(seg, s):
    """Index of the last word of the nominative phrase that starts at s, or None: a
    pronoun; a name or bare noun; or an article with its adjectives and noun (or, with
    no noun, its one adjective: "the old")."""
    w = seg[s]
    if w.case != "N":
        return None
    if w.cls in ("P", "D") or w.cls == "N":
        return s
    if w.cls != "T":
        return None
    e = s + 1
    while e < len(seg) and seg[e].cls == "A" and seg[e].agrees(w):
        e += 1
    if e < len(seg) and seg[e].cls == "N" and seg[e].agrees(w):
        return e
    return s + 1 if e > s + 1 else None


def subjects(seg):
    """A stated subject after its verb moves before it: "says him Yeshua" -> "Yeshua says
    him". A clause here is the words between two conjunctions or relative words. Only
    where the clause has one finite verb, in the third person, and every nominative
    word in it belongs to one phrase that follows the verb and agrees with it in
    number. Not for "be" and "become", where a nominative may be the predicate."""
    edges = [-1] + [i for i, w in enumerate(seg) if w.cls in ("CONJ", "COND", "R")] + [len(seg)]
    for lo, hi in zip(edges, edges[1:]):          # a move stays inside its clause
        subject_of(seg, lo + 1, hi)


def subject_of(seg, lo, hi):
    verbs = [i for i in range(lo, hi) if seg[i].finite()]
    if len(verbs) != 1:
        return
    v = verbs[0]
    verb = seg[v]
    if verb.finite()[0] != "3" or verb.lemma in LINKING:
        return
    nominative = [i for i in range(lo, hi) if seg[i].case == "N"]
    if not nominative or nominative[0] < v or seg[nominative[0]].cls not in ("T", "N"):
        return
    s = nominative[0]
    e = phrase_end(seg, s)
    if e is None or e >= hi or nominative[-1] > e:
        return
    head = seg[e]
    singular = head.number == "S" or (head.number == "P" and head.gender == "N")
    if (verb.finite() == "3S") != singular and not (verb.finite() == "3P" and head.number == "P"):
        return
    if verb.finite() == "3P" and head.number != "P":
        return
    while (e + 1 < hi and seg[e + 1].case == "G" and seg[e + 1].cls in ("T", "N", "A", "P")
           and (seg[e + 1].gloss.startswith("of-") or seg[e].case == "G")):
        e += 1                                    # "the son of-the human" moves whole
    phrase = seg[s:e + 1]
    del seg[s:e + 1]
    at = v - 1 if v > lo and seg[v - 1].token["morph"] == "PRT-N" else v
    seg[at:at] = phrase


def copulas(seg):
    """"Be" after its predicate moves between subject and predicate: "my father the
    farmer is" -> "my father is the farmer". Only where a run of nominative words stands
    straight before the verb, begins with a subject phrase, and has more after it."""
    for v, verb in enumerate(seg):
        if verb.lemma not in COPULA or not verb.finite():
            continue
        end = v - 1 if v > 0 and seg[v - 1].token["morph"] == "PRT-N" else v
        s = end
        while s > 0 and seg[s - 1].case == "N" and seg[s - 1].cls in ("T", "N", "A", "P", "D"):
            s -= 1
        if s == end:
            continue
        e = phrase_end(seg, s)
        if e is None or e + 1 >= end:
            continue                              # no subject phrase, or nothing after it
        moved = seg[end:v + 1]
        del seg[end:v + 1]
        seg[e + 1:e + 1] = moved
        return


def reading_verses(path, lexicon, names):
    overrides = build.load_overrides(LANG, path)
    forms = build.load_forms(LANG)
    tokens = list(build.read_tsv(path))
    pairs = build.glossed(tokens, LANG, lexicon, overrides, forms, "plain",
                          build.load_form_glosses(LANG))
    verses = collections.OrderedDict()
    for t, gloss in pairs:
        verse = ".".join(t["id"].split(".")[:3])
        segments = verses.setdefault(verse, [[[], ""]])
        punct = "".join(build.PUNCT.get(c, c) for c in t["after"] if c not in build.DROP)
        if not gloss.startswith(build.HIDDEN):
            segments[-1][0].append(Word(t, gloss))
        if punct:
            segments[-1][1] = punct
            segments.append([[], ""])
    out = collections.OrderedDict()
    for verse, segments in verses.items():
        parts = []
        for seg, punct in segments:
            second_position(seg)
            name_articles(seg, names)
            possessives(seg)
            attributives(seg)
            subjects(seg)
            copulas(seg)
            text = " ".join(w.gloss for w in seg)
            if text or punct:
                parts.append(text + punct)
        out[verse] = " ".join(parts).strip()
    return out


def greek_chapters():
    return [path for lang, path in build.chapter_files() if lang == LANG]


def write():
    lexicon, names = build.load_lexicon(LANG), load_names()
    for path in greek_chapters():
        out = build.ROOT / "build" / "reading" / path.parent.name / path.name
        out.parent.mkdir(parents=True, exist_ok=True)
        with open(out, "w", encoding="utf-8") as f:
            for verse, text in reading_verses(path, lexicon, names).items():
                f.write(f"{verse}\t{text}\n")
        print(out.relative_to(build.ROOT))


def show(verse):
    book, ch, _ = verse.split(".")
    for path in greek_chapters():
        if path.parent.name.endswith("-" + book) and int(path.stem) == int(ch):
            lexicon = build.load_lexicon(LANG)
            print(f"{'plain':<8} {build.literal_verses(LANG, path, lexicon, 'plain').get(verse, '')}")
            print(f"{'reading':<8} {reading_verses(path, lexicon, load_names()).get(verse, '')}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        write()
    elif args[0] == "show" and len(args) == 2:
        show(args[1])
    else:
        sys.exit(__doc__)
