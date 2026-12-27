"""Mechanical English inflection for the plain view: the plural of a noun gloss, the -ing
and past-participle forms of a verb gloss, and the degrees of an adjective gloss.

Regular forms are made by rule. Everything else is in forms/eng.tsv, one line per form:

    kind    base    form
    plural  child   children
    pp      throw   thrown
    ing     die     dying
    cmp     great   greater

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


def degree(gloss, kind):
    """kind is 'cmp' or 'sup'. Only forms listed in forms/eng.tsv are used."""
    return TABLE.get((kind, gloss), gloss)
