#!/usr/bin/env python3
"""The reading view: the plain view with its words put in English order, by rule.

    tools/reading.py                 # write build/reading/... for every chapter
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
    possessive adjective    "the love the my"         -> "my love"
    adjective, no article   "fruit more"              -> "more fruit"
    article and participle  "the me hating"           -> "the hating me"
    object before its verb  "my father hates"         -> "hates my father"
    phrase before its verb  "not in me abide"         -> "not abide in me"
    subject after its verb  "says him Yeshua"         -> "Yeshua says him"
    "be" after its predicate "my father the farmer is" -> "my father is the farmer"

Hebrew joins small words onto the next one, and the plain view shows each join with a
hyphen ("and-in-heart-your"). The reading view prints every part as a word of its own
and then applies the Hebrew rules:

    attached pronoun        "heart your"              -> "your heart"
    adjective after noun    "the luminary the great"  -> "the great luminary"
    "this" after noun       "the day the this"        -> "this day"
    subject after its verb  "and say God"             -> "and God say"
    name after other verbs  "create God"              -> "God create"
    Aramaic attached "the"  "king the"                -> "the king"

The Hebrew text has no punctuation. Its accents mark where the reading tradition
pauses, and the reading view prints "/" at the main pause of each verse (atnah; in
Psalms, Job and Proverbs also ole). A pause is not a clause boundary ("in beginning
create God / the heavens and the land"), so it is not printed as punctuation. It is
the tradition's division, not the consonants': the plain view does not print it.

The rules look at neighbouring words (in Greek, between two punctuation marks). They
are not a parse.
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
COMPARING = {"ὡς", "ὥσπερ", "καθώς", "ὡσεί", "καθάπερ"}   # "as the branch": not the verb's subject
PREDICATE_ADJ = {"πᾶς", "ἅπας", "ὅλος", "μόνος"}  # stand outside the noun phrase in Greek too


class Word:
    def __init__(self, token, gloss):
        self.token, self.gloss = token, gloss
        self.lemma = unicodedata.normalize("NFC", token["lemma"])
        self.cls = token["morph"].split("-")[0]
        m = build.FEATURES.search(token["morph"])
        self.case, self.number, self.gender = m.groups()[:3] if m else (None, None, None)
        if self.cls == "S":             # "S-1SDSF": the owner's person and number come first
            self.case, self.number, self.gender = token["morph"][-3:]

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


def bare_adjectives(seg):
    """An adjective straight after a noun that has no article, agreeing with it:
    "fruit more" -> "more fruit". Not in the nominative, where the adjective may be
    what is said of the noun ("blessed [is] man"); not where the adjective has words
    of its own after it ("man full of-trust"); not for "all", "whole" and "alone"."""
    i = 0
    while i + 1 < len(seg):
        noun, adj = seg[i], seg[i + 1]
        prev = seg[i - 1] if i else None
        nxt = seg[i + 2] if i + 2 < len(seg) else None
        if (noun.cls == "N" and adj.cls == "A" and noun.case in ("G", "D", "A")
                and noun.gender and adj.gender and noun.agrees(adj)
                and not noun.lemma[:1].isupper() and adj.lemma not in PREDICATE_ADJ
                and not (prev is not None and prev.cls in ("T", "A", "N", "D", "S")
                         and prev.agrees(noun))
                and not (nxt is not None and nxt.cls in ("T", "N", "A", "P", "D", "S", "V")
                         and nxt.case in ("G", "D"))
                and not (nxt is not None and nxt.cls in ("N", "A") and nxt.agrees(noun))):
            if noun.gloss.startswith("of-") and not adj.gloss.startswith("of-"):
                noun.gloss = noun.gloss[3:]
                adj.gloss = "of-" + adj.gloss
            seg[i], seg[i + 1] = adj, noun
            i += 1
        i += 1


def possessive_adjectives(seg):
    """ "The love the my" -> "my love": the possessive adjective (ἐμός, σός, ἡμέτερος,
    ὑμέτερος) after its noun with the article repeated. English "my" already says
    "the", so both articles drop."""
    i = 0
    while i + 3 < len(seg):
        art, noun, art2, mine = seg[i:i + 4]
        if (art.cls == "T" and noun.cls == "N" and art.agrees(noun) and art2.cls == "T"
                and art2.agrees(noun) and mine.cls == "S" and mine.agrees(noun)):
            if art.gloss.startswith("of-") and not mine.gloss.startswith("of-"):
                mine.gloss = "of-" + mine.gloss
            seg[i:i + 4] = [mine, noun]
        i += 1


def participle(w):
    return w.cls == "V" and w.case is not None


def bracketed_participles(seg):
    """Greek puts what belongs to a participle between it and its article: "the me
    hating" -> "the hating me". The participle moves next to the article. Only where
    the words between are pronouns, adverbs or a preposition with its pronoun, so that
    none of them could be what the article belongs to, or a noun that does not agree
    with the article ("the fruit bringing" -> "the bringing fruit")."""
    for i, art in enumerate(seg):
        if art.cls != "T":
            continue
        k = i + 1
        while k < len(seg) and k <= i + 4 and (
                seg[k].cls in ("P", "ADV", "PREP", "PRT-N", "PRT", "N", "A", "T")
                and not participle(seg[k]) and not seg[k].agrees(art)):
            k += 1
        if i + 1 < k < len(seg) and participle(seg[k]) and seg[k].agrees(art):
            seg.insert(i + 1, seg.pop(k))


def objects(seg):
    """An object before its verb moves after it: "my father hates" -> "hates my father".
    Only in a clause whose one verb is finite (a participle or infinitive could own
    the object), where an accusative phrase stands straight before the verb, and the
    verb is not "be" or "become". Not for a neuter, whose form does not tell object
    from subject."""
    edges = [-1] + [i for i, w in enumerate(seg) if w.cls in ("CONJ", "COND", "R")] + [len(seg)]
    for lo, hi in zip(edges, edges[1:]):
        lo += 1
        verbs = [i for i in range(lo, hi) if seg[i].cls == "V"]
        if len(verbs) != 1 or not seg[verbs[0]].finite() or seg[verbs[0]].lemma in LINKING:
            continue
        v = verbs[0]
        end = v - 1 if v > lo and seg[v - 1].token["morph"] == "PRT-N" else v
        s = end
        while s > lo and seg[s - 1].cls in ("T", "N", "A", "P", "D", "S") and (
                seg[s - 1].case == "A"
                or seg[s - 1].case == "G"):
            s -= 1                                # "the commandments of-my father" whole
        if s == end or seg[s].case != "A" or (s > lo and seg[s - 1].cls == "PREP"):
            continue                              # nothing there, or a preposition's phrase
        if any(w.gender == "N" and w.case == "A" and w.cls != "P" for w in seg[s:end]):
            continue                              # a neuter looks the same as subject and object
        if any(seg[i].case == "A" for i in range(v + 1, hi)):
            continue                              # a second accusative after the verb
        phrase = seg[s:end]
        del seg[s:end]
        at = v + 1 - len(phrase)
        seg[at:at] = phrase


def preposition_phrases(seg):
    """A preposition's phrase straight before the verb that ends its clause moves after
    it: "not in me abide" -> "not abide in me". Only in a clause with one verb, where
    every word between the preposition and the verb is a noun, article, adjective or
    pronoun, so the words keep their order and only the verb moves."""
    edges = [-1] + [i for i, w in enumerate(seg) if w.cls in ("CONJ", "COND", "R")] + [len(seg)]
    for n, (lo, hi) in enumerate(zip(edges, edges[1:])):
        lo += 1
        verbs = [i for i in range(lo, hi) if seg[i].cls == "V"]
        if len(verbs) != 1 or verbs[0] != hi - 1 or not seg[verbs[0]].finite():
            continue
        v = verbs[0]
        s = v
        while s > lo and seg[s - 1].cls in ("T", "N", "A", "P", "D", "S", "F") \
                and seg[s - 1].case in ("G", "D", "A"):
            s -= 1
        if s == v or s == lo or seg[s - 1].cls != "PREP":
            continue
        s -= 1
        if s == lo and lo > 0 and seg[lo - 1].cls == "CONJ" and not any(
                w.cls == "V" for w in seg[edges[n - 1] + 1 if n else 0:lo - 1]):
            continue                              # "through X and through Y": "and" joins phrases
        seg.insert(s, seg.pop(v))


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
    for its last finite verb, in the third person, where every nominative word in
    the clause belongs to one phrase that follows that verb and agrees with it in
    number. Not for "be" and "become", where a nominative may be the predicate."""
    edges = [-1] + [i for i, w in enumerate(seg) if w.cls in ("CONJ", "COND", "R")] + [len(seg)]
    for lo, hi in zip(edges, edges[1:]):          # a move stays inside its clause
        subject_of(seg, lo + 1, hi)


def subject_of(seg, lo, hi):
    verbs = [i for i in range(lo, hi) if seg[i].finite()]
    if not verbs:
        return
    v = verbs[-1]                                 # "when they-dined says Yeshua": the last
    verb = seg[v]
    if verb.finite()[0] != "3" or verb.lemma in LINKING:
        return
    nominative = [i for i in range(lo, hi) if seg[i].case == "N"]
    if not nominative or nominative[0] < v or seg[nominative[0]].cls not in ("T", "N"):
        return
    s = nominative[0]
    if s > lo and seg[s - 1].lemma in COMPARING:
        return                                    # "was-thrown outside as the branch"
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


# ---------------------------------------------------------------- Hebrew and Aramaic

HEBREW = "hbo"
FROM = {"H4480", "H4480a", "H4480b"}        # "from" after an adjective compares: "good from gold"
YHWH = "H3068"
HOSTS = "H6635"                             # "YHWH hosts": the two stay together
NOT = {"H3808", "H0408"}
PAUSE = {"\u0591", "\u05ab"}                # atnah, and ole (the larger pause in Psalms, Job, Proverbs)


class HWord:
    def __init__(self, token, gloss):
        self.token, self.gloss = token, gloss
        self.m = token["morph"][1:]
        self.hebrew = token["morph"][:1] == "H"
        self.word = token["id"].rsplit(".", 1)[0]
        self.strong = token["strong"]
        self.hidden = gloss.startswith(build.HIDDEN)

    def nominal(self):
        return self.m[:1] in ("N", "A") and len(self.m) >= 5

    def agrees(self, other):
        """Same gender and number (dual counts as plural; "both" matches either)."""
        g, o = self.gender(), other.gender()
        plural = lambda x: x.number() in ("p", "d")
        return (g == o or g in "bc" or o in "bc") and plural(self) == plural(other)

    def gender(self):                   # a pronoun's code has one more letter before it
        return self.m[3:4] if self.m[:1] == "P" else self.m[2:3]

    def number(self):
        return self.m[4:5] if self.m[:1] == "P" else self.m[3:4]


def load_persons():
    """Names that may be moved as the subject of a narrative verb. A name has no gender
    or kind in the data, and a place after a verb of motion is where one goes ("and
    descend Joppa"). So a name counts only where the text itself shows a person: it
    never takes the ending "-ward", and it either stands before "son-of"/"daughter-of"
    somewhere or follows a narrative verb in the third person singular at least twice."""
    ward, after, child = set(), collections.Counter(), set()
    for lang, path in build.chapter_files():
        if lang != HEBREW:
            continue
        prev = None
        tokens = list(build.read_tsv(path))
        for i, t in enumerate(tokens):
            m = t["morph"][1:]
            nxt = tokens[i + 1] if i + 1 < len(tokens) else None
            if m[:2] == "Np":
                if nxt and nxt["morph"][1:3] == "Sd":
                    ward.add(t["strong"])
                if nxt and nxt["morph"][1:3] == "Nc" and nxt["morph"][4:6] == "sc" \
                        and nxt["strong"][:5] in ("H1121", "H1323"):
                    child.add(t["strong"])
                if prev and prev[:1] == "V" and prev[2:3] == "w" and prev[3:4] == "3" \
                        and prev[5:6] == "s":
                    after[t["strong"]] += 1
            prev = m
    return {s for s in set(after) | child if s not in ward and (s in child or after[s] >= 2)}


def noun_phrase(seg, i, forms, persons):
    """A definite noun phrase starting at i, in the Hebrew order: (end, head) or None.
    A name; an article and its noun; a noun in the construct state before either;
    each with the adjectives and "this" that follow it with the article. Not a noun
    with an attached pronoun: as an object it often has no object marker ("and give
    her wages")."""
    if i >= len(seg):
        return None
    w = seg[i]
    if w.m[:2] == "Np":
        return (i + 1, w) if w.strong in persons else None
    if w.m[:2] == "Td" and i + 1 < len(seg) and seg[i + 1].m[:2] == "Nc" \
            and seg[i + 1].m[4:5] == "a":
        head, e = seg[i + 1], i + 2
    elif w.m[:2] == "Nc" and w.m[4:5] == "c" and not (
            i + 1 < len(seg) and seg[i + 1].word == w.word):
        rest = noun_phrase(seg, i + 1, forms, persons | {seg[i + 1].strong}
                           if i + 1 < len(seg) else persons)
        return (rest[0], w) if rest else None
    elif w.m[:2] == "Nc" and ("definite-alone", w.strong) in forms and not (
            i + 1 < len(seg) and seg[i + 1].word == w.word):
        return i + 1, w
    else:
        return None
    while e + 1 < len(seg) and seg[e].m[:2] == "Td" and seg[e + 1].hebrew \
            and (seg[e + 1].m[:1] == "A" or seg[e + 1].m[:2] == "Pd") \
            and seg[e + 1].agrees(head):
        e += 2
    return e, head


def hebrew_subjects(seg, tokens, index, forms, persons):
    """The subject of a narrative verb stands after it: "and say God" -> "and God say".
    For the verb form that continues a story, in the third person, where the next
    words are a definite noun phrase with no preposition or object marker, agreeing
    with the verb in gender and number. In narrative a definite object has the object
    marker, so such a phrase is the subject. For the other finite forms, which poetry
    uses and where the marker is often left off, only a name or "God" moves, or any
    definite phrase after a passive stem (which has no object), and only where no
    second such phrase follows it. Left alone where "and" and another noun
    follow, or a noun with an attached pronoun ("Sarai his wife" or "Jonah his
    wages"), since the forms do not say where the subject ends."""
    v = 0
    while v < len(seg):
        verb = seg[v]
        v += 1
        m = verb.m
        if not (verb.hebrew and m[:1] == "V" and m[2:3] in ("w", "p", "i", "q", "j")
                and m[3:4] == "3" and build.hebrew_stated(tokens, index[id(verb.token)])):
            continue
        narrative = m[2:3] == "w"
        j = v
        while j < len(seg) and seg[j].word == verb.word:      # a pronoun on the verb
            j += 1
        found = noun_phrase(seg, j, forms, persons)
        if not found:
            continue
        e, head = found
        named = head.m[:2] == "Np" or ("definite-alone", head.strong) in forms
        if not narrative and not named and m[1:2] not in "NPH":
            continue                              # "stir-up the sea": may be the object
        if head.m[:2] == "Nc":
            singular = (head.m[3:4] == "s" or ("plural-as-singular", head.strong) in forms)
            if (m[5:6] == "s") != singular or not (
                    m[4:5] == head.m[2:3] or head.m[2:3] in "bc" or m[4:5] == "c"):
                continue
        elif m[5:6] != "s":
            continue
        blocked = False
        while True:                                            # "YHWH God", "David the king"
            suffixed = e + 1 < len(seg) and seg[e + 1].m[:2] == "Sp" \
                and seg[e + 1].word == seg[e].word
            if (head.strong == YHWH and e < len(seg) and seg[e].m[:2] == "Nc"
                    and (seg[e].m[4:5] != "c" or suffixed)
                    and (("definite-alone", seg[e].strong) in forms
                         or (seg[e].strong == HOSTS and not suffixed))):
                e += 1                            # "YHWH God", "YHWH God-your", "YHWH hosts"
                while e < len(seg) and seg[e].m[:2] == "Sp" and seg[e].word == seg[e - 1].word:
                    e += 1
                continue
            more = noun_phrase(seg, e, forms, persons)
            if not more:
                break
            if not narrative and not (
                    head.strong == YHWH and ("definite-alone", more[1].strong) in forms):
                blocked = True                    # "fear Job God": the second may be the object
                break
            e = more[0]
        if blocked:
            continue
        if e < len(seg) and seg[e].m[:1] == "C" and e + 1 < len(seg) \
                and seg[e + 1].m[:1] in ("N", "T", "P"):
            continue
        if e + 1 < len(seg) and seg[e].m[:1] == "N" and seg[e + 1].m[:2] == "Sp" \
                and seg[e + 1].word == seg[e].word:
            continue
        phrase = seg[j:e]
        del seg[j:e]
        at = v - 1
        if at > 0 and seg[at - 1].strong in NOT and seg[at - 1].word != verb.word:
            at -= 1                               # "not reckon YHWH" -> "YHWH not reckon"
        seg[at:at] = phrase
        v = at + len(phrase) + 1


def hebrew_phrases(seg):
    """Inside one noun phrase: an attached pronoun moves before its noun ("heart your"
    -> "your heart"); an adjective that follows its noun and agrees with it in gender,
    number and definiteness moves before it, and its repeated article drops ("the
    luminary the great" -> "the great luminary"); "this" with the article moves first
    and both articles drop ("the day the this" -> "this day"). Aramaic attaches "the"
    after its noun; it moves before."""
    i = 0
    while i < len(seg):
        n = seg[i]
        if not (n.m[:1] == "N" and n.m[:2] != "Np") and not (n.m[:1] == "A" and n.hebrew):
            i += 1
            continue
        if not n.hebrew:
            if i + 1 < len(seg) and seg[i + 1].word == n.word and not seg[i + 1].hidden \
                    and (seg[i + 1].m[:2] == "Td" or (
                        seg[i + 1].m[:2] == "Sp" and n.m[:1] == "N"
                        and not seg[i + 1].gloss.startswith("of-"))):
                seg.insert(i, seg.pop(i + 1))
                i += 1
            i += 1
            continue
        art = i > 0 and seg[i - 1].m[:2] == "Td" and not seg[i - 1].hidden
        e = i + 1
        suffix = (e < len(seg) and seg[e].m[:2] == "Sp" and seg[e].word == n.word
                  and not seg[e].gloss.startswith("of-") and not seg[e].hidden)
        if suffix:
            e += 1
        adjectives, this = [], []
        chained = (i - art > 0 and seg[i - art - 1].m[:1] == "N" and seg[i - art - 1].nominal()
                   and seg[i - art - 1].m[4:5] == "c")
        while n.m[:1] == "N" and n.m[4:5] == "a" or (n.m[:1] == "N" and suffix):
            definite = art or suffix
            k = e + 1 if definite else e
            if k >= len(seg) or (definite and seg[e].m[:2] != "Td"):
                break
            a = seg[k]
            if not (a.hebrew and a.agrees(n) and a.word != n.word):
                break
            if chained and a.agrees(seg[i - art - 1]):
                break                             # could describe the word before: left open
            if a.m[:2] == "Pd" and art:
                this.append(a)
            elif a.m[:1] == "A" and a.m[4:5] == "a" and not (
                    k + 1 < len(seg) and (seg[k + 1].strong in FROM
                                          or seg[k + 1].word == a.word)):
                adjectives.append(a)
            else:
                break
            e = k + 1
        start = i - art
        front = ([] if this and art else [seg[i - 1]] if art else []) + this
        if suffix:
            front.append(seg[i + 1])
        new = front + adjectives + [n]
        seg[start:e] = new
        i = start + len(new)


def hebrew_verses(path, lexicon, persons):
    return {v: text_of(items) for v, items in hebrew_items(path, lexicon, persons).items()}


def text_of(items):
    """The line the reading view prints, from its (gloss, token, joined) items."""
    out = ""
    for gloss, token, joined in items:
        gloss = build.mark_added(token, gloss)
        out += gloss if joined or not out else " " + gloss
    return out.strip()


def hebrew_items(path, lexicon, persons):
    """Each verse as a list of (gloss, token, joined): the token the word came from (None
    for the pause mark) and whether it joins the word before with no space."""
    overrides = build.load_overrides(HEBREW, path)
    forms = build.load_forms(HEBREW)
    tokens = list(build.read_tsv(path))
    index = {id(t): i for i, t in enumerate(tokens)}
    pairs = build.glossed(tokens, HEBREW, lexicon, overrides, forms, "plain",
                          build.load_form_glosses(HEBREW))
    verses = collections.OrderedDict()
    for t, gloss in pairs:
        verses.setdefault(".".join(t["id"].split(".")[:3]), []).append(HWord(t, gloss))
    out = collections.OrderedDict()
    for verse, words in verses.items():
        halves, pause = [[]], None                # the verse, cut after each pausing word
        for w in words:
            if pause and w.word != pause:
                halves.append([])
                pause = None
            halves[-1].append(w)
            if w.hebrew and PAUSE & set(w.token["text"]):
                pause = w.word
        items = []
        for seg in halves:
            hebrew_subjects(seg, tokens, index, forms, persons)
            hebrew_phrases(seg)
            parts = []
            for w in seg:
                if w.hidden:
                    continue
                if w.m[:2] == "Sd" and parts:     # "-ward" is an ending, not a word
                    parts.append(("-" + w.gloss, w.token, True))
                else:
                    parts.append((w.gloss, w.token, False))
            if parts:
                if items:
                    items.append(("/", None, False))
                items += parts
        out[verse] = items
    return out


def reading_verses(path, lexicon, names):
    return {v: text_of(items) for v, items in greek_items(path, lexicon, names).items()}


def greek_items(path, lexicon, names):
    """Each verse as a list of (gloss, token, joined): punctuation is an item of its own
    with no token, joined to the word before it."""
    overrides = build.load_overrides(LANG, path)
    forms = build.load_forms(LANG)
    tokens = build.read_tokens(LANG, path)
    pairs = build.glossed(tokens, LANG, lexicon, overrides, forms, "plain",
                          build.load_form_glosses(LANG))
    verses = collections.OrderedDict()
    pairs = list(pairs)
    # A verse of our text is ordered from its own words alone. The words another edition
    # adds are set in afterwards, each after the word of ours it followed, so they never
    # change the order, the articles or the punctuation of what our text says. A verse
    # that only the other edition has is ordered by the same rules as any other.
    mixed = {".".join(t["id"].split(".")[:3]) for t, _ in pairs if not t.get("edition")}
    extras = collections.defaultdict(list)       # verse -> (our token before it, word, punctuation)
    before = {}
    for t, gloss in pairs:
        verse = ".".join(t["id"].split(".")[:3])
        segments = verses.setdefault(verse, [[[], ""]])
        punct = "".join(build.PUNCT.get(c, c) for c in t["after"] if c not in build.DROP)
        if t.get("edition") and verse in mixed:
            if not gloss.startswith(build.HIDDEN):
                extras[verse].append((list(before.get(verse, [])), t, gloss, punct))
            continue
        before.setdefault(verse, []).append(t)
        if not gloss.startswith(build.HIDDEN):
            segments[-1][0].append(Word(t, gloss))
        if punct:
            segments[-1][1] = punct
            segments.append([[], ""])
    out = collections.OrderedDict()
    for verse, segments in verses.items():
        items = []
        for seg, punct in segments:
            second_position(seg)
            name_articles(seg, names)
            possessives(seg)
            possessive_adjectives(seg)
            attributives(seg)
            bare_adjectives(seg)
            bracketed_participles(seg)
            subjects(seg)
            preposition_phrases(seg)
            objects(seg)
            copulas(seg)
            items += [(w.gloss, w.token, False) for w in seg]
            if punct:
                items.append((punct, None, bool(seg)))
        tail = {}
        for earlier, token, gloss, punct in extras.get(verse, []):
            # After the last, in the order now printed, of the words of ours that came
            # before it, and after any added word already set there; at the start if none.
            shown = [id(tok) for _, tok, _ in items]
            kept = [id(t) for t in earlier if id(t) in shown]
            anchor = max(kept, key=shown.index) if kept else None
            place = shown.index(tail.get(anchor, anchor)) + 1 if tail.get(anchor, anchor) in shown else 0
            if anchor is None and None in tail:
                place = shown.index(tail[None]) + 1
            # Our word's own punctuation stays with it: the added word goes after it.
            while anchor is not None and place < len(items) and items[place][1] is None and tail.get(anchor) is None:
                place += 1
            # So does an added word's: the next added word goes after its punctuation.
            while tail.get(anchor) is not None and place < len(items) and items[place][1] is None:
                place += 1
            new = [(gloss, token, False)] + ([(punct, None, True)] if punct else [])
            items[place:place] = new
            tail[anchor] = id(token)
        out[verse] = items
    return out


class Reader:
    """Loads each language's lexicon and name lists once."""

    def __init__(self):
        self.loaded = {}

    def verses(self, lang, path):
        if lang not in self.loaded:
            self.loaded[lang] = (build.load_lexicon(lang),
                                 load_names() if lang == LANG else load_persons())
        lexicon, names = self.loaded[lang]
        return (reading_verses if lang == LANG else hebrew_verses)(path, lexicon, names)

    def items(self, lang, path):
        self.verses(lang, path) if lang not in self.loaded else None
        lexicon, names = self.loaded[lang]
        return (greek_items if lang == LANG else hebrew_items)(path, lexicon, names)


def write():
    reader = Reader()
    for lang, path in build.chapter_files():
        out = build.ROOT / "build" / "reading" / path.parent.name / path.name
        out.parent.mkdir(parents=True, exist_ok=True)
        with open(out, "w", encoding="utf-8") as f:
            for verse, text in reader.verses(lang, path).items():
                f.write(f"{verse}\t{text}\n")
        print(out.relative_to(build.ROOT))


def show(verse):
    book, ch, _ = verse.split(".")
    for lang, path in build.chapter_files():
        if path.parent.name.endswith("-" + book) and int(path.stem) == int(ch):
            lexicon = build.load_lexicon(lang)
            print(f"{'plain':<8} {build.literal_verses(lang, path, lexicon, 'plain').get(verse, '')}")
            print(f"{'reading':<8} {Reader().verses(lang, path).get(verse, '')}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        write()
    elif args[0] == "show" and len(args) == 2:
        show(args[1])
    else:
        sys.exit(__doc__)
