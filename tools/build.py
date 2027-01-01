#!/usr/bin/env python3
"""Fold the layers together.

    tools/build.py                 # write build/{full,forms,plain}/... for every imported chapter
    tools/build.py show jhn.1.1    # print every layer for one verse (original numbering)
    tools/build.py where G0026     # every token whose lexicon key or LXX equivalent matches

The literal layer is never stored: it is  text  x  lexicon  x  forms  (+ overrides).
"""
import collections
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from versification import Map  # noqa: E402
import english  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
JOINERS = {"+", "\u05be"}          # joined morpheme, maqqef
DROP = {"\u05c3", "\u05c0", "\u05e4", "\u05e1",  # sof pasuq, paseq, paragraph marks
        "\u2019"}                                # Greek elision mark: belongs to the spelling
# Greek punctuation in its English equivalent: the Greek question mark looks like a
# semicolon, and the raised dot is a semicolon or colon. (Punctuation is the modern
# editors'; the manuscripts have almost none.)
PUNCT = {"\u037e": "?", ";": "?", "\u00b7": ";", "\u0387": ";"}
HIDDEN = "*"                       # a gloss that starts so is left out of the plain view


def read_tsv(path):
    with open(path, encoding="utf-8") as f:
        header = next(f).rstrip("\n").split("\t")
        for line in f:
            yield dict(zip(header, line.rstrip("\n").split("\t")))


def load_lexicon(lang):
    return {next(iter(r.values())): r for r in read_tsv(ROOT / "lexicon" / f"{lang}.tsv")}


def lex_key(lang, token):
    """Greek is keyed by lemma, normalized because the source encodes accents two ways."""
    return unicodedata.normalize("NFC", token["lemma"]) if lang == "grc" else token["strong"]


ADDED = ("\u27e6", "\u27e7")     # ⟦ ⟧ around a word our text lacks and another edition has


def read_tokens(lang, path):
    """A chapter's tokens, with the words the Textus Receptus adds (variants/tr) set in at
    their places. An added token carries edition "tr"; every view prints it by the same
    rules as any other word and marks it, so it is seen for what it is."""
    tokens = list(read_tsv(path))
    vpath = ROOT / "variants" / "tr" / path.parent.name / path.name
    if lang != "grc" or not vpath.exists():
        return tokens
    verse_of = lambda t: ".".join(t["id"].split(".")[:3])
    tail = {}        # an anchor -> the last word set in after it, so a run keeps its order
    for row in read_tsv(vpath):
        token = dict(row, edition="tr")
        verse = verse_of(token)
        anchor = row["at"] or verse
        ids = [t["id"] for t in tokens]
        if anchor in tail:
            place = ids.index(tail[anchor]) + 1
        elif row["at"]:
            place = ids.index(row["at"]) + 1
        else:
            # The start of the verse, or where the verse would stand if our text lacks it.
            number = int(verse.split(".")[2])
            place = next((i for i, t in enumerate(tokens)
                          if int(verse_of(t).split(".")[2]) >= number), len(tokens))
        tokens.insert(place, token)
        tail[anchor] = token["id"]
    return tokens


def mark_added(token, gloss):
    return ADDED[0] + gloss + ADDED[1] if token is not None and token.get("edition") else gloss


def chapter_files():
    for path in sorted((ROOT / "text").glob("*/*/*.tsv")):
        yield path.parts[-3], path


# Α Β Γ, and א ב, after a title: which of several books of the one name.
NUMERALS = {"\u0391": "1", "\u0392": "2", "\u0393": "3", "\u05d0": "1", "\u05d1": "2"}


def load_titles(lang):
    """Book code ("jhn") -> the tokens of the title over it (titles/<lang>.tsv), if the
    edition our text follows has one. A title is glossed by the rules of any other words;
    a numeral after it has no lemma and prints as its number (NUMERALS)."""
    path = ROOT / "titles" / f"{lang}.tsv"
    titles = collections.OrderedDict()
    for token in (read_tsv(path) if path.exists() else ()):
        titles.setdefault(token["id"].split(".")[0], []).append(token)
    return titles


def load_overrides(lang, path):
    opath = ROOT / "overrides" / lang / path.parent.name / path.name
    return {r["id"]: r["gloss"] for r in read_tsv(opath)} if opath.exists() else {}


def load_forms(lang):
    return {(r["slot"], r["code"]): r["tag"] for r in read_tsv(ROOT / "forms" / f"{lang}.tsv")}


VIEWS = ("full", "forms", "plain")
NOMINALS = set("N A P D R S K C F I X Q".split())   # Robinson classes that inflect for number


def form_tags(lang, morph, forms, view="full"):
    """Grammatical form as tags, per forms/<lang>.tsv. Unknown codes print as ?x.

    full   verb form plus person/gender/number; case, plural/dual and degree on nominals
    forms  verb form only
    plain  no tags (the gloss itself is inflected instead; see inflect)
    """
    if view == "plain":
        return ""
    agree = view == "full"
    def tag(slot, code):
        return forms.get((slot, code), "?" + code)

    tags = []
    if lang == "hbo":
        # OSHB codes, after a language letter (H Hebrew, A Aramaic):
        # V + stem + type + person/gender/number;  N/A + type + gender + number + state
        stem_slot = "stem.arc" if morph[:1] == "A" else "stem"
        morph = morph[1:]
        if morph.startswith("V") and len(morph) >= 3:
            tags = [tag(stem_slot, morph[1]), tag("type", morph[2])]
            rest = morph[3:]
            if not agree:
                pass
            elif morph[2] in "rs":                    # participle: gender, number, state
                tags.append(forms.get(("number", rest[1:2]), ""))
            elif rest[:1].isdigit():
                tags.append(rest[:3])
        elif agree and morph[:1] in "NA" and len(morph) >= 4:
            tags = [forms.get(("number", morph[3]), "")]
    else:
        # Robinson codes: V-<tense><voice><mood>[-<person><number> | -<case><number><gender>]
        parts = morph.split("-")
        if parts[0] == "V" and len(parts) >= 2:
            tvm = parts[1].lstrip("2")
            voice = tvm[1]
            # Middle and passive are one and the same form in the present, imperfect,
            # perfect and pluperfect. The source picks one by interpretation; print
            # what the form itself says.
            if tvm[0] in "PIRL" and voice != "A":
                voice = "E"
            tags = [tag("tense", tvm[0]), tag("mood", tvm[2]), tag("voice", voice)]
            if agree and len(parts) > 2:
                last = parts[2]
                if last[0].isdigit():
                    tags.append(last.lower())
                else:                                 # participle: case, number, gender
                    tags.append(forms.get(("case", last[0]), ""))
                    tags.append(forms.get(("number", last[1:2]), ""))
        elif agree and parts[0] in NOMINALS | {"ADV"} and len(parts) >= 2:
            m = FEATURES.search(morph)
            tags = [forms.get(("case", m.group(1)), ""),
                    forms.get(("number", m.group(2)), "")] if m else []
            tags.append(forms.get(("degree", degree_of(morph)), ""))
    return "".join("." + t for t in tags if t)


FEATURES = re.compile(r"-\d?([NGDAV])([SP])([MFN])?(-\w+)?$")


def degree_of(morph):
    """C (comparative) or S (superlative) on a Greek adjective or adverb, else ''."""
    parts = morph.split("-")
    return parts[-1] if len(parts) > 1 and parts[0] in ("A", "ADV") and parts[-1] in ("C", "S") else ""


def stated_subject(tokens, i):
    """True where the verb at i has its subject stated beside it, so that the plain view
    need not repeat it as a prefix: a nominative pronoun of the verb's own person and
    number ("I am", not "I I-am"), or for a third person any nominative of its number. Looks only
    between the punctuation marks on either side; a heuristic, not a parse."""
    parts = tokens[i]["morph"].split("-")
    if parts[0] != "V" or len(parts) < 3 or not parts[2][:1].isdigit():
        return False
    pn = parts[2][:2]
    if pn == "3S":      # a neuter plural subject takes a singular verb in Greek
        want = re.compile(r"-\d?N(S[MFN]?|PN)(-\w+)?$")
    elif pn == "3P":
        want = re.compile(r"-\d?NP[MFN]?(-\w+)?$")
    else:
        want = re.compile(rf"^P-{pn[0]}N{pn[1]}")
    verse = tokens[i]["id"].split(".")[:3]

    def punct(t):
        return any(c not in DROP and c != "+" for c in t["after"])

    j = i - 1
    while j >= 0 and tokens[j]["id"].split(".")[:3] == verse and not punct(tokens[j]):
        if want.search(tokens[j]["morph"]):
            return True
        j -= 1
    j = i
    while not punct(tokens[j]) and j + 1 < len(tokens) \
            and tokens[j + 1]["id"].split(".")[:3] == verse:
        j += 1
        if want.search(tokens[j]["morph"]):
            return True
    return False


def inflect(lang, token, gloss, forms, stated=False, by_stem=False):
    """The plain view: say in English what the form says, where that is mechanical.

    noun        plural where the form is plural
    adjective   comparative or superlative, where forms/eng.tsv gives one; plural only
                for a gloss that file lists as a noun ("Jew", "sinner")
    verb        the subject its ending names, as forms/grc.tsv gives it under "subject"
                (I-, you-, they-; the third person singular is marked without being
                named, since the ending gives no gender); in the indicative, the English tense of the
                Greek tense; be- and a past participle where the form can only be
                passive; -ing for a participle

    Greek marks time only in the indicative, so a subjunctive, imperative, infinitive
    or participle prints no tense. Where middle and passive are one form the gloss
    stays bare, tense and all, because English cannot say it without choosing. A passive
    form the source calls deponent (passive in form, active in sense) prints as active.
    Hebrew and Aramaic go through hebrew_inflect: their verb forms do not mark time."""
    if not gloss or gloss[0] in "?*" or gloss[-1] in "?!*":
        return gloss                              # "behold!" is a verb form used as a cry
    if lang != "grc":
        return hebrew_inflect(token, gloss, forms, stated, by_stem)
    morph = token["morph"]
    parts = morph.split("-")
    cls = parts[0]
    if cls == "N":
        m = FEATURES.search(morph)
        return english.plural(gloss) if m and m.group(2) == "P" else gloss
    if cls == "A" or cls == "ADV":
        d = degree_of(morph)
        if d:
            return english.degree(gloss, "cmp" if d == "C" else "sup")
        m = FEATURES.search(morph)
        # The neuter of a word built on a name describes a thing ("letters Roman"), so it
        # is not the people's name.
        if (m and m.group(2) == "P" and ("plural", gloss) in english.TABLE
                and not (m.group(3) == "N" and gloss[:1].isupper())):
            return english.plural(gloss)
        return gloss
    if cls == "V" and len(parts) >= 2:
        tvm = parts[1].lstrip("2")
        tense, voice, mood = tvm[0], tvm[1], tvm[2]
        passive = voice == "P" and tense not in "PIRL"
        ambiguous = voice in "MP" and tense in "PIRL"
        if mood == "P":
            if passive:
                return english.participle(gloss)
            return gloss if ambiguous else english.ing(gloss)
        pn = parts[2][:2] if len(parts) > 2 and parts[2][:1].isdigit() else ""
        subject = "" if stated else forms.get(("subject", pn), "")
        if ambiguous:
            return subject + gloss
        if mood != "I":
            return subject + ("be-" + english.participle(gloss)
                              if passive and not gloss.startswith("be-") else gloss)
        if ("perfect-as-present", lex_key(lang, token)) in forms:
            tense = {"R": "P", "L": "A"}.get(tense, tense)
        return subject + english.finite(gloss, tense, pn, passive)
    return gloss


HEBREW_PASSIVE = set("PHQOML")    # pual, hophal, qal passive, polal, poal, polpal


def hebrew_inflect(token, gloss, forms, stated=False, by_stem=False):
    """The plain view for Hebrew and Aramaic.

    noun      plural where the form is plural or dual, unless forms/hbo.tsv lists the
              word under plural-as-singular ("God", "presence")
    adjective plural only where forms/eng.tsv lists its gloss as a noun ("missers")
    verb      the subject its ending names, with its gender (I-, you-, (he/it)-, (she/it)-,
              they-), except on a command; be- and a past participle in a stem that can
              only be passive; -ing for a participle
    A gloss that names a state ("be-sick") prints make- in the stems that cause the
    state (piel, hiphil) and be-made- in their passives.
    A verb listed under hiphil-make in forms/hbo.tsv prints make- in the hiphil and
    be-made- in the hophal ("make-ascend").
    No tense: these verb forms do not mark time. The niphal is passive or reflexive
    and prints get- and a past participle, which says either. Construct state is handled by the caller (construct_of)."""
    hebrew = token["morph"][:1] == "H"
    m = token["morph"][1:]
    if m[:1] == "N" and m[1:2] in ("c", "g"):
        if m[3:4] in ("p", "d") and ("plural-as-singular", token["strong"]) not in forms:
            return english.plural(gloss)
    elif m[:1] == "A" and m[3:4] in ("p", "d") and ("plural", gloss) in english.TABLE:
        return english.plural(gloss)
    elif m[:1] == "V" and len(m) >= 3:
        passive = hebrew and m[1] in HEBREW_PASSIVE
        kind = m[2]
        # The niphal is passive or reflexive, and the form does not say which. "get-"
        # leaves that open ("get-hidden"). Not where the gloss already says the
        # niphal's sense: a be- gloss, or a word listed under niphal-as-is.
        # by_stem: the gloss was written for this stem (lexicon/hbo.byform.tsv) and
        # already says what the stem does.
        middle = (hebrew and m[1] == "N" and not gloss.startswith("be-") and not by_stem
                  and ("niphal-as-is", token["strong"]) not in forms)
        # A gloss that names a state ("be-heavy") in a stem that causes it: the piel
        # and hiphil print make-, their passives be-made-.
        if hebrew and gloss.startswith("be-") and m[1] in "phPH" and not by_stem:
            if m[1] in "PH" and kind in ("r", "s"):
                return "made-" + gloss[3:]      # participle: "made-humble"
            gloss = ("make-" if m[1] in "ph" else "be-made-") + gloss[3:]
            passive = False
        # A verb listed under hiphil-make: its causing stem makes someone else do what
        # the gloss says ("make-ascend", "make-die"). Listed, not automatic, because
        # many verbs use this stem for the plain sense of the gloss ("tell", "throw").
        elif (hebrew and m[1] in "hH" and not by_stem
              and ("hiphil-make", token["strong"]) in forms):
            gloss = ("make-" if m[1] == "h" else "be-made-") + gloss
            passive = False
        if middle:
            gloss = ("getting-" if kind in ("r", "s") else "get-") + english.participle(gloss)
            if kind in ("r", "s"):
                return gloss
        if kind == "s":
            return english.participle(gloss)
        if kind == "r":
            return english.participle(gloss) if passive else english.ing(gloss)
        if passive:
            gloss = "be-" + english.participle(gloss)
        if kind not in ("c", "a", "v") and not stated:
            gloss = forms.get(("subject", m[3:6]), "") + gloss
    return gloss


def construct_of(tokens, i):
    """True where the Hebrew word at i is in the construct state ("son-of", "house-of")
    and is not followed by an attached pronoun, which already says whose it is."""
    m = tokens[i]["morph"][1:]
    state = (m[4:5] if m[:1] in ("N", "A")
             else m[5:6] if m[:1] == "V" and m[2:3] in ("r", "s") else "")
    if state != "c":
        return False
    nxt = tokens[i + 1] if i + 1 < len(tokens) else None
    return not (nxt and nxt["morph"][1:2] == "S"
                and nxt["id"].rsplit(".", 1)[0] == tokens[i]["id"].rsplit(".", 1)[0])


def hebrew_stated(tokens, i):
    """True where the subject of the finite verb at i stands in the word before or after
    it, so the plain view need not repeat it: for a third person a noun or pronoun with
    no preposition or object marker on it, for a first or second person the matching
    pronoun. A heuristic over neighbouring words, not a parse: an unmarked object after
    the verb is taken for a subject, and the prefix is then left off. A noun before the
    verb that ends a chain begun by a preposition is not a subject."""
    m = tokens[i]["morph"][1:]
    if m[:1] != "V" or not m[3:4].isdigit():
        return False
    person = m[3]
    word = tokens[i]["id"].rsplit(".", 1)[0]
    verse = tokens[i]["id"].split(".")[:3]

    def neighbour(step):
        j = i
        while 0 <= j < len(tokens) and tokens[j]["id"].rsplit(".", 1)[0] == word:
            j += step
        if not (0 <= j < len(tokens)) or tokens[j]["id"].split(".")[:3] != verse:
            return []
        w = tokens[j]["id"].rsplit(".", 1)[0]
        out = []
        while 0 <= j < len(tokens) and tokens[j]["id"].rsplit(".", 1)[0] == w:
            out.append(tokens[j]["morph"][1:])
            j += step
        return out if step > 0 else out[::-1]

    def word_before(j):
        """Morphs of the word that ends at token j, and the index before it."""
        if j < 0 or tokens[j]["id"].split(".")[:3] != verse:
            return [], -1
        w = tokens[j]["id"].rsplit(".", 1)[0]
        out = []
        while j >= 0 and tokens[j]["id"].rsplit(".", 1)[0] == w:
            out.append(tokens[j]["morph"][1:])
            j -= 1
        return out[::-1], j

    def chained():
        """True where the word before the verb ends a phrase that a preposition or the
        object marker begins: "in-pastures-of tender-grass", "on waters-of rests"."""
        j = i
        while j >= 0 and tokens[j]["id"].rsplit(".", 1)[0] == word:
            j -= 1
        morphs, j = word_before(j)                # the word before the verb
        while morphs:
            morphs, j = word_before(j)            # and each word before that
            if morphs and all(x[:1] == "R" or x[:2] == "To" for x in morphs):
                return True                       # a preposition standing alone
            if not (morphs and morphs[-1][:1] == "N" and morphs[-1][4:5] == "c"):
                return False                      # not in the construct state: no chain
            if any(x[:1] == "R" or x[:2] == "To" for x in morphs):
                return True
        return False

    for step, morphs in ((-1, neighbour(-1)), (1, neighbour(1))):
        if any(x[:1] == "R" or x[:2] == "To" for x in morphs):
            continue
        if step < 0 and chained():
            continue
        head = [x for x in morphs if x[:1] not in ("C", "T", "S")]
        if not head:
            continue
        if person == "3" and (head[0][:1] == "N" or head[0][:2] == "Pp" or head[0][:2] == "Pd"):
            return True
        if person != "3" and head[0][:3] == "Pp" + person:
            return True
    return False


POSTPOSITIVE = {"δέ", "γάρ", "μέν", "οὖν", "τέ", "γέ"}
PHRASE_START = set("T P D R S K C F I X Q".split())   # article and pronoun classes


def starts_genitive(tokens, i, lexicon):
    """True where the token at i begins a genitive phrase that no preposition governs,
    so that the plain view may print "of-" before it. A phrase is a run of genitive
    words; a pronoun, or an article with its noun, after a noun begins a new one ("of-the
    glory of-the God"). This is a heuristic over neighbouring words, not a parse: where
    it cannot tell, it prints nothing."""
    t = tokens[i]
    m = FEATURES.search(t["morph"])
    if not m or m.group(1) != "G":
        return False
    verse = t["id"].split(".")[:3]
    j = i - 1
    while j >= 0 and unicodedata.normalize("NFC", tokens[j]["lemma"]) in POSTPOSITIVE:
        j -= 1
    if j < 0 or tokens[j]["id"].split(".")[:3] != verse:
        return True
    prev = tokens[j]
    if any(c not in DROP and c != "+" for c in prev["after"]):
        return True                               # punctuation ends the phrase before it
    if prev["morph"] == "PREP":
        return False
    entry = lexicon.get(lex_key("grc", prev))
    if entry and re.search(r"(^|-)(of|from)$", entry["gloss"]):
        return False                              # "in-sight-of", "apart-from"
    pm = FEATURES.search(prev["morph"])
    if not pm or pm.group(1) != "G":
        return True
    cls, prev_cls = t["morph"].split("-")[0], prev["morph"].split("-")[0]
    if cls not in PHRASE_START or prev_cls not in (PHRASE_START | {"N", "A"}) - {"T"}:
        return False
    if cls == "T":
        # A repeated article may only be adding a description to the same noun ("the
        # life the of-the-age"). Count it as a new phrase only when a noun follows it.
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        return bool(nxt and nxt["morph"].startswith("N-")
                    and nxt["id"].split(".")[:3] == verse)
    return True


SUFFIX = re.compile(r"^[HA]S(p([123][mfc][sp])|[dhn])")


def suffix_gloss(tokens, i, forms):
    """Gloss of a Hebrew or Aramaic suffix, from its form (forms/hbo.tsv), or None.

    A pronoun attached to a noun, adjective, participle or infinitive is the possessor
    ("wife-his"; after a word listed under suffix-as-of, "all-of-us"); attached to a finite verb, a preposition or the object marker it is
    the object ("on-him", "give-him"). The directional ending is "-ward". The two
    endings that only lengthen a verb form carry no meaning and are hidden."""
    m = SUFFIX.match(tokens[i]["morph"])
    if not m:
        return None
    if not m.group(2):
        return forms.get(("suffix", m.group(1)))
    host = tokens[i - 1] if i else None
    same_word = host and host["id"].rsplit(".", 1)[0] == tokens[i]["id"].rsplit(".", 1)[0]
    hm = host["morph"][1:] if same_word else ""
    owner = hm[:1] in ("N", "A") or (hm[:1] == "V" and hm[2:3] in ("r", "s", "c"))
    # "all" with a pronoun: English says "all-of-us", not "all-our". Same grammar,
    # the word order English needs. Listed under suffix-as-of in forms/hbo.tsv.
    if same_word and ("suffix-as-of", host["strong"]) in forms:
        obj = forms.get(("suffix.obj", m.group(2)))
        return obj and "of-" + obj
    return forms.get(("suffix.of" if owner else "suffix.obj", m.group(2)))


def load_form_glosses(lang):
    """Glosses that depend on a grammatical form present in the text:
    lexicon/<lang>.byform.tsv, one line per (lemma, case, number, gender). A blank field
    matches anything. For a preposition the case is the one it governs.
    lexicon/hbo.byform.tsv has one line per (word, verb stem) instead; its gloss takes
    the place of the lexicon gloss and is inflected like it.
    lexicon/grc.byvoice.tsv has one line per (verb, voice letter of its form), for a
    verb whose middle says something the active does not ("cut", "cut-self")."""
    path = ROOT / "lexicon" / f"{lang}.byform.tsv"
    table = collections.defaultdict(list)
    voices = ROOT / "lexicon" / f"{lang}.byvoice.tsv"
    if voices.exists():
        for r in read_tsv(voices):
            table[r["lemma"]].append(("voice:" + r["voice"], "", "", r["gloss"]))
    if path.exists():
        for r in read_tsv(path):
            if "stem" in r:     # Hebrew and Aramaic: one line per (word, verb stem)
                table[r["strong"]].append((r["stem"], "", "", r["gloss"]))
            else:
                table[r["lemma"]].append((r["case"], r["number"], r["gender"], r["gloss"]))
    return table


def form_gloss(lines, case, number, gender):
    """The most specific line that matches, or None."""
    best, score = None, -1
    for c, n, g, gloss in lines:
        if (not c or c == case) and (not n or n == number) and (not g or g == gender):
            specific = bool(c) + bool(n) + bool(g)
            if specific > score:
                best, score = gloss, specific
    return best


def governed_case(tokens, i):
    """Case governed by the preposition at tokens[i]: that of the first case-bearing word
    among the next four in the same verse. A heuristic, not a parse; when nothing is
    found the preposition falls back to its plain lexicon gloss."""
    verse = tokens[i]["id"].split(".")[:3]
    for nxt in tokens[i + 1:i + 5]:
        if nxt["id"].split(".")[:3] != verse:
            break
        m = FEATURES.search(nxt["morph"])
        if m:
            return m.group(1)
    return None


def gloss_of(token, lang, lexicon, overrides, forms=None, view="full", case_gloss=None,
             of=False, stated=False, base=None):
    tags = form_tags(lang, token["morph"], forms, view) if forms else ""
    of = "of-" if of else ""
    if token["id"] in overrides:
        return of + overrides[token["id"]] + tags
    if case_gloss:
        return of + case_gloss + tags
    entry = lexicon.get(lex_key(lang, token))
    if entry is None:
        return f"?{token['lemma']}?" + tags
    gloss = entry["translit"] if entry["render"] == "keep" else entry["gloss"]
    if base and entry["render"] != "keep":
        gloss = base
    if view == "plain":
        gloss = inflect(lang, token, gloss, forms, stated, bool(base))
    return of + gloss + tags


def glossed(tokens, lang, lexicon, overrides, forms, view, byform):
    """Yield (token, gloss) for a chapter, resolving glosses that depend on form. A word
    another edition adds is glossed among its neighbours, but never changes theirs: the
    words of our text are glossed as if it were not there."""
    if any(t.get("edition") for t in tokens):
        own = [t for t in tokens if not t.get("edition")]
        base = {t["id"]: g for t, g in _glossed(own, lang, lexicon, overrides, forms, view, byform)}
        for t, gloss in _glossed(tokens, lang, lexicon, overrides, forms, view, byform):
            yield t, base.get(t["id"], gloss)
        return
    yield from _glossed(tokens, lang, lexicon, overrides, forms, view, byform)


def _glossed(tokens, lang, lexicon, overrides, forms, view, byform):
    for i, t in enumerate(tokens):
        fg = base = None
        lines = byform.get(lex_key(lang, t)) if byform else None
        if lines and lang == "hbo":
            if t["morph"][1:2] == "V":
                base = form_gloss(lines, t["morph"][2:3], None, None)
        elif lines:
            if t["morph"] == "PREP":
                fg = form_gloss(lines, governed_case(tokens, i), None, None)
            elif t["morph"].startswith("V-"):
                base = form_gloss(lines, "voice:" + t["morph"].split("-")[1][1:2], None, None)
            else:
                m = FEATURES.search(t["morph"])
                if m:
                    fg = form_gloss(lines, m.group(1), m.group(2), m.group(3))
        if lang == "hbo" and fg is None:
            fg = suffix_gloss(tokens, i, forms)
        plain = view == "plain" and lang == "grc"
        if view == "plain" and lang == "hbo":
            gloss = gloss_of(t, lang, lexicon, overrides, forms, view, fg,
                             stated=hebrew_stated(tokens, i), base=base)
            if (construct_of(tokens, i) and gloss[:1] not in "?*"
                    and ("construct-bare", t["strong"]) not in forms):
                gloss += "-of"
            yield t, gloss
            continue
        yield t, gloss_of(t, lang, lexicon, overrides, forms, view, fg,
                          plain and starts_genitive(tokens, i, lexicon),
                          plain and stated_subject(tokens, i), base=base)


def literal_verses(lang, path, lexicon, view="full"):
    overrides = load_overrides(lang, path)
    forms = load_forms(lang)
    verses = collections.OrderedDict()
    tokens = read_tokens(lang, path)
    pairs = glossed(tokens, lang, lexicon, overrides, forms, view, load_form_glosses(lang))
    for (t, gloss), nxt in zip(pairs, tokens[1:] + [None]):
        verse = ".".join(t["id"].split(".")[:3])
        out = verses.setdefault(verse, [])
        after = t["after"]
        if view == "plain" and gloss.startswith(HIDDEN):
            # A word with no English of its own (Greek ἄν, the Hebrew object marker).
            # The full view shows it.
            punct = "".join(PUNCT.get(c, c) for c in after
                            if c not in DROP and c not in JOINERS)
            if (out and out[-1] == "-" and after not in JOINERS
                    and lang == "hbo" and t["morph"][1:2] == "S"):
                out[-1] = punct + " "      # a hidden ending closes the word it is on
            elif punct and out and out[-1].endswith(" "):
                out[-1] = out[-1][:-1] + punct + " "
            continue
        out.append(mark_added(t, gloss))
        # The source marks about 830 word boundaries as joined (no space, no maqqef).
        # The data keeps that as given; here a new word still starts after a space.
        new_word = nxt is not None and t["id"].split(".")[:4] != nxt["id"].split(".")[:4]
        if after == "+" and lang == "hbo" and new_word:
            out.append(" ")
        elif after in JOINERS:
            out.append("-")
        else:
            punct = "".join(PUNCT.get(c, c) for c in after if c not in DROP)
            out.append(punct + " ")
    return {v: "".join(parts).strip() for v, parts in verses.items()}


def build():
    lexicons = {}
    for lang, path in chapter_files():
        lexicon = lexicons.setdefault(lang, load_lexicon(lang))
        for view in VIEWS:
            out = ROOT / "build" / view / path.parent.name / path.name
            out.parent.mkdir(parents=True, exist_ok=True)
            with open(out, "w", encoding="utf-8") as f:
                for verse, text in literal_verses(lang, path, lexicon, view).items():
                    f.write(f"{verse}\t{text}\n")
            print(out.relative_to(ROOT))


def show(verse):
    book, ch, _ = verse.split(".")
    for lang, path in chapter_files():
        if not (path.parent.name.endswith("-" + book) and int(path.stem) == int(ch)):
            continue
        lexicon = load_lexicon(lang)
        overrides = load_overrides(lang, path)
        forms = load_forms(lang)
        print(f"{'id':<16}{'morph':<12}{'gloss':<26}{'lemma':<14}text")
        tokens = read_tokens(lang, path)
        for t, gloss in glossed(tokens, lang, lexicon, overrides, forms, "full",
                                load_form_glosses(lang)):
            if t["id"].startswith(verse + "."):
                mark = "*" if t["id"] in overrides else ""
                print(f"{t['id']:<16}{t['morph']:<12}{gloss + mark:<26}"
                      f"{t['lemma']:<14}{t['text']}")
        print()
        for view in VIEWS:
            print(f"{view:<8} {literal_verses(lang, path, lexicon, view).get(verse, '')}")
        # Translations use English numbering, which can differ (even by chapter).
        for eng in Map().to_eng(verse):
            ech = int(eng.split(".")[1])
            label = "" if eng == verse else f"[{eng}] "
            for rdir in sorted((ROOT / "translations").glob("*")):
                rpath = rdir / path.parent.name / f"{ech:03d}.tsv"
                if rpath.exists():
                    for r in read_tsv(rpath):
                        if r["id"] == eng:
                            print(f"{rdir.name:<8} {label}{r['text']}")


def where(key):
    key = unicodedata.normalize("NFC", key)
    for lang, path in chapter_files():
        for t in read_tokens(lang, path):
            if key in (t["strong"], unicodedata.normalize("NFC", t["lemma"]), t.get("lxx_strong")):
                print(f"{t['id']:<16}{t['lemma']:<14}{t['text']:<14}{t.get('lxx', '')}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        build()
    elif args[0] == "show" and len(args) == 2:
        show(args[1])
    elif args[0] == "where" and len(args) == 2:
        where(args[1])
    else:
        sys.exit(__doc__)
