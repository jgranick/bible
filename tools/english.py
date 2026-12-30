"""Mechanical English inflection for the plain view: the plural of a noun gloss, the -ing
and past-participle forms of a verb gloss, and the degrees of an adjective gloss.

Regular forms are made by rule. Everything else is in forms/eng.tsv, one line per form:

    kind    base    form
    plural  child   children
    pp      throw   thrown
    ing     die     dying
    cmp     great   greater
    past    throw   threw
    third   can     can

A `plural` line whose form equals its base marks a word that does not change (a name
that is plural in Greek, a mass noun). `cmp` and `sup` are never made by rule: an
adjective prints its bare gloss unless a line gives the form, because many Greek
adjectives are comparative or superlative in themselves ("first", "better").
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Second members of a compound gloss that are not its head: "judgment-against", "letting-go".
PARTICLES = set("""about after against along aloud apart around aside away back before
    behind beside down forth from in into of off on out over through to together toward
    under up upon with go""".split())
PREFIXES = ("fore", "over", "under", "with", "mis", "out", "up", "re", "be")
VOWELS = "aeiou"


def load():
    table = {}
    path = ROOT / "forms" / "eng.tsv"
    with open(path, encoding="utf-8") as f:
        next(f)
        for line in f:
            kind, base, form = line.rstrip("\n").split("\t")
            table[kind, base] = form
    return table


TABLE = load()


def _fixed(gloss):
    return not gloss or gloss[-1] in "?!*" or "~" in gloss or "\u2019" in gloss


def _pieces(gloss):
    return re.split(r"([- ])", gloss)


def _plural_word(w):
    if ("plural", w) in TABLE:
        return TABLE["plural", w]
    if re.search(r"(s|x|z|ch|sh)$", w):
        return w + "es"
    if re.search(r"[^aeiou]y$", w):
        return w[:-1] + "ies"
    return w + "s"


def plural(gloss):
    if ("plural", gloss) in TABLE:
        return TABLE["plural", gloss]
    if _fixed(gloss):
        return gloss
    p = _pieces(gloss)
    i = len(p) - 1
    while i >= 2 and p[i] in PARTICLES:
        i -= 2
    p[i] = _plural_word(p[i])
    return "".join(p)


def _doubles(w):
    return (("double", w) in TABLE
            or re.fullmatch(r"[^aeiou]*[aeiou][bdgklmnprt]", w) is not None)


def _irregular(kind, w):
    if (kind, w) in TABLE:
        return TABLE[kind, w]
    for pre in PREFIXES:
        if w.startswith(pre) and (kind, w[len(pre):]) in TABLE and len(w) > len(pre) + 1:
            return pre + TABLE[kind, w[len(pre):]]
    return None


def _pp_word(w):
    form = _irregular("pp", w)
    if form:
        return form
    if w.endswith("e"):
        return w + "d"
    if re.search(r"[^aeiou]y$", w):
        return w[:-1] + "ied"
    if _doubles(w):
        return w + w[-1] + "ed"
    return w + "ed"


def _ing_word(w):
    form = _irregular("ing", w)
    if form:
        return form
    # A gloss that is already an "-ing" word ("suckling", "growing") stays as it is. A verb
    # whose own stem ends so has no vowel before it ("bring", "sing", "sling").
    if re.search(r"[aeiouy].*ing$", w):
        return w
    if w.endswith("ie"):
        return w[:-2] + "ying"
    if w.endswith("e") and not re.search(r"(ee|oe|ye)$", w) and w != "be":
        return w[:-1] + "ing"
    if _doubles(w):
        return w + w[-1] + "ing"
    return w + "ing"


def _verb(gloss, kind, word_form):
    if (kind, gloss) in TABLE:
        return TABLE[kind, gloss]
    if _fixed(gloss):
        return gloss
    p = _pieces(gloss)
    p[0] = word_form(p[0])
    return "".join(p)


def participle(gloss):
    """Past participle: throw -> thrown, lead-astray -> led-astray."""
    return _verb(gloss, "pp", _pp_word)


def ing(gloss):
    return _verb(gloss, "ing", _ing_word)


def _past_word(w):
    return _irregular("past", w) or _pp_word(w)


def _third_word(w):
    if ("third", w) in TABLE:
        return TABLE["third", w]
    if re.search(r"(s|x|z|ch|sh|o)$", w):
        return w + "es"
    if re.search(r"[^aeiou]y$", w):
        return w[:-1] + "ies"
    return w + "s"


def finite(gloss, tense, pn, passive=False):
    """An indicative verb in English: tense is the Greek tense letter (P present,
    I imperfect, A aorist, F future, R perfect, L pluperfect), pn the person and number
    ("3S"). The subject prefix is added by the caller."""
    if _fixed(gloss):
        return gloss
    be_now = {"1S": "am", "3S": "is"}.get(pn, "are")
    be_past = "was" if pn in ("1S", "3S") else "were"
    have = "has" if pn == "3S" else "have"
    if passive and _pieces(gloss)[0] != "be":      # "be-merciful" is already a state
        pp = participle(gloss)
        return {"A": f"{be_past}-{pp}", "F": f"will-be-{pp}"}.get(tense, "be-" + pp)
    p = _pieces(gloss)
    if p[0] == "be":
        p[0] = {"P": be_now, "I": be_past, "A": be_past, "F": "will-be",
                "R": have + "-been", "L": "had-been"}[tense]
        return "".join(p)
    if tense == "P":
        return _verb(gloss, "third", _third_word) if pn == "3S" else gloss
    if tense == "I":
        if TABLE.get(("third", p[0])) == p[0]:     # "can", "must": no -ing form
            return _verb(gloss, "past", _past_word)
        return f"{be_past}-{ing(gloss)}"
    if tense == "A":
        return _verb(gloss, "past", _past_word)
    if tense == "F":
        return "will-" + gloss
    return ("had-" if tense == "L" else have + "-") + participle(gloss)


def degree(gloss, kind):
    """kind is 'cmp' or 'sup'. Only forms listed in forms/eng.tsv are used."""
    return TABLE.get((kind, gloss), gloss)
