#!/usr/bin/env python3
"""Write build/app/: the views as data for the reader app, every word linked to its token.

    tools/export.py

Nothing here is a new decision. Each file is compiled from the same layers as the other
views, and is never stored:

    books.json                 the books, their language, and the verses in each chapter
    ch/<book>/<chapter>.json   per verse: the tokens (with what follows each in the
                               source), the plain and reading views as
                               words that point at their token, and each translation
    lexicon.<lang>.json        one entry per word: lemma, transliteration, gloss, count,
                               the glosses that depend on a form, the issues that name it
    conc/<lang>/<nn>.json      every verse a word stands in, in 64 files by word key
    dict/<lang>/<nn>.json      what the public dictionaries say of a word, each entry
                               under its dictionary's name, in 64 files by word key
    dictionaries.json          the name and credit of each dictionary
    translations.json          the name and credit of each translation
    originals.json             by language, the words the lexicon has shown in the original
    morph.json                 what each grammar code means, from forms/
    issues.json, issues/*.md   the issue files and the words each one names
    sources.md                 the sources and their licenses, shown as the app's credits
    guide.md                   how to read what the app shows, for a first-time reader
    letters.json               each language's letters and marks: name and sound, from letters/

A translation's verse is [English verse id, text], with a third item where the translation
tags its words with Strong's numbers: [start, end, number, token] over the characters of the
text, the token being the index of the word of this verse with that number, or -1.

A word in a view is [gloss, token, after]: the index of its token in the verse (-1 for a
mark that has none, such as the pause "/"), and the text that follows it (a space,
punctuation, a hyphen, or nothing).
"""
import collections
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
import reading  # noqa: E402
from books import AS_WRITTEN, BOOKS, book_dir, lang_of  # noqa: E402
from versification import Map  # noqa: E402

OUT = build.ROOT / "build" / "app"
SHARDS = 64


def shard(key):
    """The concordance file a word key is in. The app computes the same number."""
    return sum(ord(c) for c in key) % SHARDS


# The translations, in the order the app offers them; the first is the one it opens with.
# "supplied" says the text brackets the words its translators added, as the King James
# italics do; the app slants them.
TRANSLATIONS = {
    "bsb": {"name": "Berean Standard Bible", "short": "BSB", "credit": "Berean Standard Bible, 2023. Public domain."},
    "web": {"name": "World English Bible", "short": "WEB", "credit": "World English Bible. Public domain."},
    "asv": {"name": "American Standard Version", "short": "ASV", "supplied": True,
            "credit": "American Standard Version, 1901. Public domain. Slanted words are those its translators supplied."},
    "ylt": {"name": "Young\u2019s Literal Translation", "short": "YLT",
            "credit": "Young\u2019s Literal Translation, 1898. Public domain."},
    "kjv": {"name": "King James Version", "short": "KJV",
            "credit": "King James Version, 1769 text. Public domain outside the United Kingdom. "
                      "Slanted words are those its translators supplied. Its words are linked "
                      "to ours by the Strong's numbers eBible.org tags them with.", "supplied": True,
            "speech": "An editor's judgment of who is speaking, which no manuscript marks. "
                      "Printing them in red began in 1899; these are the King James files' marks."},
}

# The dictionaries, in the order the app shows them. They are other people's accounts of a
# word, printed under their names; no gloss here is taken from them.
# The way of saying the letters that letters/ follows: one way among others, and said to be.
CONVENTIONS = {
    "grc": "Said as Greek is taught in classrooms (the Erasmian way): every letter has one "
           "sound, which makes a word easy to read aloud. It is not how Greek sounded when "
           "the New Testament was written; by then several of these vowels were said alike.",
    "hbo": "Said as Hebrew is spoken now. The points that give the vowels were added by the "
           "Masoretes, 7th to 10th century, to letters far older; and some letters were said "
           "otherwise in ancient Hebrew (vav was w, so David was Dawid).",
}


# Words whose points are not their own: their letters are named and no sound is given.
UNSAID = {key: "Its points are those of another word, read aloud in its place. How the name "
               "itself was said is not known."
          for key in ("H3068", "H3069")}


# A second column of sounds, where letters/<lang>.tsv has one ("older"): what it is and how far to trust it.
OLDER = {
    "grc": {"label": "First century",
            "about": "How the letters were probably said when the New Testament was written, "
                     "given only where it differs from the classroom way. It is a "
                     "reconstruction, gathered from the misspellings of papyri and "
                     "inscriptions: agreed in outline, not in every detail. Here gh is a "
                     "soft g made in the throat, and ü the French u; af and ef are said "
                     "before κ, π, τ, φ, χ, θ, σ, ξ and ψ."},
}


def letters():
    """letters/<lang>.tsv as data: a mark written 'U+05B0' becomes the mark itself."""
    out = {}
    for lang, about in CONVENTIONS.items():
        table = []
        for row in build.read_tsv(build.ROOT / "letters" / f"{lang}.tsv"):
            char = row["char"]
            if re.fullmatch(r"U\+[0-9A-F]{4}", char):
                char = chr(int(char[2:], 16))
            table.append({key: value for key, value in {**row, "char": char}.items() if value or key == "sound"})
        out[lang] = {"convention": about, "letters": table, **({"unsaid": UNSAID} if lang == "hbo" else {}),
                     **({"older": OLDER[lang]} if lang in OLDER else {})}
    return out


DICTIONARIES = {
    "strong": {"name": "Strong",
               "credit": "James Strong, Dictionaries of the Hebrew and Greek words, 1890. Public domain."},
    "bdb": {"name": "Brown, Driver, Briggs",
            "credit": "Brown, Driver and Briggs, Hebrew and English Lexicon, 1906 (public domain), "
                      "as transcribed so far by the Open Scriptures Hebrew Bible Project, CC BY 4.0."},
    "dodson": {"name": "Dodson",
               "credit": "John Jeffrey Dodson, Greek-English Lexicon, 2010. Public domain."},
    "abbott-smith": {"name": "Abbott-Smith",
                     "credit": "G. Abbott-Smith, Manual Greek Lexicon of the New Testament, 1922 "
                               "(public domain), as edited in the Translators Brief lexicon of "
                               "Extended Strongs for Greek, STEPBible.org and Tyndale House, CC BY 4.0."},
}


def septuagint_pairs(strongs):
    """What the source says the Septuagint puts for each Hebrew word, counted both ways:
    {"hbo": {Hebrew key: [[Greek key or "", Greek lemma, places]]}, "grc": the reverse}.
    A Greek word the New Testament does not use has no page of ours, so no key; its
    lemma then comes from Strong's dictionary."""
    key_of = {}                                   # Greek Strong's number -> our Greek key
    for key, numbers in strongs.get("grc", {}).items():
        for number, n in numbers.items():
            if n > key_of.get(number, ("", 0))[1]:
                key_of[number] = (key, n)
    named = {}
    path = build.ROOT / "dictionaries" / "strong.grc.tsv"
    if path.exists():
        named = {r["strong"]: r["lemma"] for r in build.read_tsv(path)}
    lemma_of = {}
    there, back = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for lang, path in build.chapter_files():
        if lang != "hbo":
            continue
        for t in build.read_tsv(path):
            number = t.get("lxx_strong", "")
            if not re.fullmatch(r"G\d{4}", number):
                continue
            hkey = build.lex_key("hbo", t)
            lemma_of[hkey] = t["lemma"]
            gkey = key_of.get(number, ("", 0))[0]
            there[hkey][(gkey, gkey or named.get(number, number))] += 1
            if gkey:
                back[gkey][hkey] += 1
    top = lambda counter, label: [[*label(k), n] for k, n in counter.most_common(12)]
    return {"hbo": {k: top(c, lambda pair: pair) for k, c in there.items()},
            "grc": {k: top(c, lambda h: (h, lemma_of[h])) for k, c in back.items()}}


def dictionary_entries(lang):
    """Strong's number -> the entries for it, each {source, id, lemma, parts: [[label, text]]}."""
    folder = build.ROOT / "dictionaries"
    found = collections.defaultdict(list)

    def rows(name):
        path = folder / name
        if not path.exists():
            return
        for r in build.read_tsv(path):
            # A stored line break is a backslash and an "n".
            yield {k: v.replace("\\n", "\n") for k, v in r.items()}

    for r in rows(f"strong.{lang}.tsv"):
        parts = [["", r["definition"]], ["Derivation", r["derivation"]], ["King James renderings", r["kjv"]]]
        found[r["strong"]].append({"source": "strong", "id": r["strong"], "lemma": r["lemma"],
                                   "parts": [p for p in parts if p[1]]})
    if lang == "hbo":
        text = {r["bdb"]: r["entry"] for r in rows("bdb.hbo.tsv")}
        for r in rows("bdb.index.hbo.tsv"):
            if r["bdb"] in text:
                found[r["strong"]].append({"source": "bdb", "id": r["strong"], "lemma": r["lemma"],
                                           "parts": [["", text[r["bdb"]]]]})
    else:
        for r in rows("dodson.grc.tsv"):
            found[r["strong"]].append({"source": "dodson", "id": r["strong"], "lemma": "",
                                       "parts": [["", r["longer"] or r["brief"]]]})
        for r in rows("abbott-smith.grc.tsv"):
            found[r["strong"]].append({"source": "abbott-smith", "id": r["strong"], "lemma": r["lemma"],
                                       "parts": [["", r["entry"]]]})
    return found


def dictionary_for(found, strong):
    """The entries for one of our words. A number the dictionaries split into "a", "b", ...
    where our text does not gets every part, and one our text splits where a dictionary does
    not gets the whole: which is meant is left for the reader to see."""
    order = list(DICTIONARIES)
    base = re.sub(r"[a-z]$", "", strong)
    out = []
    for source in order:
        for number in (strong, base):
            hits = [e for e in found.get(number, []) if e["source"] == source]
            if hits:
                break
        else:
            hits = [e for letter in "abcdefghij" for e in found.get(strong + letter, [])
                    if e["source"] == source] if strong == base else []
        out.extend(hits)
    return out


def headings(name):
    """What a translation heads each book with, where its files say (translations/<name>/titles.tsv)."""
    path = build.ROOT / "translations" / name / "titles.tsv"
    return {"titles": {r["book"]: r["title"] for r in build.read_tsv(path)}} if path.exists() else {}


def plain_items(lang, tokens, pairs):
    """The plain view as words, by the same steps as build.literal_verses."""
    verses = collections.OrderedDict()
    for (t, gloss), nxt in zip(pairs, tokens[1:] + [None]):
        out = verses.setdefault(".".join(t["id"].split(".")[:3]), [])
        after = t["after"]
        if gloss.startswith(build.HIDDEN):
            punct = "".join(build.PUNCT.get(c, c) for c in after
                            if c not in build.DROP and c not in build.JOINERS)
            if (out and out[-1][2] == "-" and after not in build.JOINERS
                    and lang == "hbo" and t["morph"][1:2] == "S"):
                out[-1][2] = punct + " "
            elif punct and out and out[-1][2].endswith(" "):
                out[-1][2] = out[-1][2][:-1] + punct + " "
            continue
        new_word = nxt is not None and t["id"].split(".")[:4] != nxt["id"].split(".")[:4]
        if after == "+" and lang == "hbo" and new_word:
            trail = " "
        elif after in build.JOINERS:
            trail = "-"
        else:
            trail = "".join(build.PUNCT.get(c, c) for c in after if c not in build.DROP) + " "
        out.append([gloss, t, trail])
    return verses


def reading_items(items):
    """reading.py's (gloss, token, joined) as [gloss, token, after]."""
    out = []
    for gloss, token, joined in items:
        if joined and out:
            if token is None:                     # punctuation closes the word before it
                out[-1][2] = gloss + " "
                continue
            out[-1][2] = ""                       # "-ward" joins on
        if gloss:
            out.append([gloss, token, " "])
    return out


def line(items):
    return "".join(build.mark_added(t, g) + trail for g, t, trail in items).strip()


# Names of grammar, for describing a code in words. These are the terms of the source's
# coding schemes, not decisions; what a tense, stem or case conveys is in forms/<lang>.tsv.
GREEK_CLASS = {
    "N": "noun", "V": "verb", "T": "article", "A": "adjective", "P": "personal pronoun",
    "R": "relative pronoun", "D": "demonstrative pronoun", "S": "possessive adjective",
    "C": "reciprocal pronoun", "F": "reflexive pronoun", "I": "interrogative pronoun",
    "X": "indefinite pronoun", "Q": "correlative or interrogative pronoun",
    "K": "correlative pronoun", "CONJ": "conjunction", "PREP": "preposition",
    "ADV": "adverb", "PRT": "particle", "COND": "conditional", "INJ": "interjection",
    "ARAM": "Aramaic word", "HEB": "Hebrew word",
}
PERSON = {"1": "first person", "2": "second person", "3": "third person"}
NUMBER = {"S": "singular", "P": "plural", "s": "singular", "p": "plural", "d": "dual"}
GENDER = {"M": "masculine", "F": "feminine", "N": "neuter",
          "m": "masculine", "f": "feminine", "b": "masculine or feminine", "c": "common"}
STATE = {"a": "absolute", "c": "construct", "d": "determined"}
HEBREW_CLASS = {
    "Nc": "noun", "Np": "name", "Ng": "name of a people", "Aa": "adjective",
    "Ac": "cardinal number", "Ao": "ordinal number", "Ag": "name of a people",
    "Pd": "demonstrative pronoun", "Pp": "personal pronoun", "Pi": "interrogative pronoun",
    "Pr": "relative pronoun", "Pf": "indefinite pronoun", "Sp": "attached pronoun",
    "Sd": "directional ending", "Sh": "added ending", "Sn": "added ending",
    "Td": "article", "To": "object marker", "Ta": "particle of affirmation",
    "Te": "particle of exhortation", "Ti": "interrogative particle", "Tj": "interjection",
    "Tm": "demonstrative particle", "Tn": "negative particle", "Tr": "relative particle",
    "Tc": "conditional particle", "C": "conjunction", "R": "preposition", "D": "adverb",
    "Rd": "preposition with the article",
}


def morph_meaning(lang, morph, meanings):
    """A grammar code in words. `meanings` is forms/<lang>.tsv as (slot, code) -> meaning."""
    out = []
    if lang == "grc":
        parts = morph.split("-")
        out.append("negative particle" if morph == "PRT-N" else GREEK_CLASS.get(parts[0], parts[0]))
        if parts[0] == "V" and len(parts) > 1:
            tvm = parts[1].lstrip("2")
            voice = "E" if tvm[0] in "PIRL" and tvm[1] != "A" else tvm[1]
            out += [meanings.get(("tense", tvm[0]), ""), meanings.get(("voice", voice), ""),
                    meanings.get(("mood", tvm[2]), "")]
            if len(parts) > 2 and parts[2][:1].isdigit():
                out += [PERSON.get(parts[2][0], ""), NUMBER.get(parts[2][1:2], "")]
        m = build.FEATURES.search(morph)
        if m:
            person = re.search(r"-([123])[NGDAV][SP]", morph)
            out += [PERSON.get(person.group(1), "") if person else "",
                    meanings.get(("case", m.group(1)), ""), NUMBER.get(m.group(2), ""),
                    GENDER.get(m.group(3) or "", "")]
        d = build.degree_of(morph)
        if d:
            out.append(meanings.get(("degree", d), ""))
        if morph.endswith(("-PRI", "-LI", "-OI", "-NUI")):
            out.append("does not change its form")
    else:
        m = morph[1:]
        if morph[:1] == "A":
            out.append("Aramaic")
        if m[:1] == "V":
            out.append("verb")
            stem = meanings.get(("stem.arc" if morph[:1] == "A" else "stem", m[1:2]), "")
            out += [stem or meanings.get(("stem", m[1:2]), ""), meanings.get(("type", m[2:3]), "")]
            if m[3:4].isdigit():
                out += [PERSON.get(m[3], ""), GENDER.get(m[4:5], ""), NUMBER.get(m[5:6], "")]
            else:
                out += [GENDER.get(m[3:4], ""), NUMBER.get(m[4:5], ""), STATE.get(m[5:6], "")]
        else:
            out.append(HEBREW_CLASS.get(m[:2], HEBREW_CLASS.get(m[:1], m[:2])))
            rest = m[2:]
            if rest[:1].isdigit():
                out.append(PERSON.get(rest[0], ""))
                rest = rest[1:]
            out += [GENDER.get(rest[:1], ""), NUMBER.get(rest[1:2], ""), STATE.get(rest[2:3], "")]
    return "; ".join(x for x in out if x)


def words_in(text):
    """Greek and Hebrew words and Strong's numbers in an issue file."""
    text = unicodedata.normalize("NFC", text)
    found = set(re.findall(r"[\u0370-\u03ff\u1f00-\u1fff\u0590-\u05ff]+", text))
    return found | set(re.findall(r"\b[GH]\d{4}[a-z]?\b", text))


def poetic(verse):
    """Whether a verse ("psa.23.1") is in the accents of the three poetical books.

    Psalms, Proverbs and the speeches of Job (3:2 to 42:6) are pointed with a system of
    accents of their own, which divides a verse into lines of verse. That is the text's own
    mark of poetry, and the only one it has: the songs and oracles of the other books are
    accented as prose, so nothing here calls them verse.
    """
    book, chapter, number = verse.split(".")
    if book in ("psa", "pro"):
        return True
    return book == "job" and (3, 2) <= (int(chapter), int(number)) <= (42, 6)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    reader = reading.Reader()
    # Each translation's numbering: the common English one, and its own where it differs.
    versemaps = {name: Map(translation=name) for name in TRANSLATIONS}
    lexicons, counts, strongs = {}, {}, {}
    concordance = {}
    form_places = {}
    morphs = collections.defaultdict(dict)
    translation_cache = {}
    chapters = collections.defaultdict(list)
    # The tokens of our Greek text that the SBL edition begins a paragraph at.
    paragraphs = {r["token"] for r in build.read_tsv(build.ROOT / "paragraphs" / "sblgnt.tsv")}
    titles = {lang: build.load_titles(lang) for lang in ("grc", "hbo")}

    def translation(name, bdir, ch):
        if (name, bdir, ch) not in translation_cache:
            path = build.ROOT / "translations" / name / bdir / f"{ch:03d}.tsv"
            translation_cache[name, bdir, ch] = (
                {r["id"]: (r["text"], r.get("strong", ""), r.get("wj", "")) for r in build.read_tsv(path)}
                if path.exists() else {})
        return translation_cache[name, bdir, ch]

    for lang, path in build.chapter_files():
        if lang not in lexicons:
            lexicons[lang] = build.load_lexicon(lang)
            counts[lang] = collections.Counter()
            strongs[lang] = collections.defaultdict(collections.Counter)
            concordance[lang] = collections.defaultdict(list)
            form_places[lang] = collections.defaultdict(lambda: collections.defaultdict(list))
        lexicon = lexicons[lang]
        overrides = build.load_overrides(lang, path)
        forms = build.load_forms(lang)
        meanings = {(r["slot"], r["code"]): r["meaning"]
                    for r in build.read_tsv(build.ROOT / "forms" / f"{lang}.tsv")}
        byform = build.load_form_glosses(lang)
        tokens = build.read_tokens(lang, path)
        full = {t["id"]: g for t, g in build.glossed(tokens, lang, lexicon, overrides, forms,
                                                     "full", byform)}
        plain = plain_items(lang, tokens, list(build.glossed(
            tokens, lang, lexicon, overrides, forms, "plain", byform)))
        check = build.literal_verses(lang, path, lexicon, "plain")
        read = reader.items(lang, path)
        by_verse = collections.OrderedDict()
        for t in tokens:
            by_verse.setdefault(".".join(t["id"].split(".")[:3]), []).append(t)
        bdir = path.parent.name
        verses, ended = [], ""
        starts = paragraphs if lang == "grc" else ()
        for verse, vtokens in by_verse.items():
            at = {t["id"]: i for i, t in enumerate(vtokens)}
            rows = []
            seen = set()
            for t, nxt in zip(vtokens, vtokens[1:] + [None]):
                key = build.lex_key(lang, t)
                counts[lang][key] += 1
                strongs[lang][key][t["strong"]] += 1
                if key not in seen:
                    seen.add(key)
                    concordance[lang][key].append(verse)
                # The same places by grammatical form, as numbers into the word's list.
                place = len(concordance[lang][key]) - 1
                if place not in form_places[lang][key][t["morph"]][-1:]:
                    form_places[lang][key][t["morph"]].append(place)
                if t["morph"] not in morphs[lang]:
                    morphs[lang][t["morph"]] = morph_meaning(lang, t["morph"], meanings)
                # What stands between this token and the next in the source: nothing inside
                # a Hebrew word, the maqqef, or punctuation and a space.
                after = t["after"]
                new_word = nxt is not None and t["id"].split(".")[:4] != nxt["id"].split(".")[:4]
                if after == "+":
                    after = " " if lang == "hbo" and new_word else ""
                elif after != "\u05be":
                    after = "".join(c for c in after if c not in ("\u05e4", "\u05e1")).strip() + " "
                rows.append([t["text"], key, t["morph"], full[t["id"]], after]
                            + ([t["edition"]] if t.get("edition") else []))
            by_number = collections.defaultdict(list)
            for i, t in enumerate(vtokens):
                for number in re.findall(r"[GH]\d{4}", t.get("strong", "")):
                    by_number[number].append(i)
            pitems = plain.get(verse, [])
            assert line(pitems) == check.get(verse, ""), verse
            ritems = reading_items(read.get(verse, []))
            link = lambda items: [[g, at[t["id"]] if t else -1, trail] for g, t, trail in items]
            eng = {name: [] for name in TRANSLATIONS}
            votes, marked, covered, length = collections.Counter(), False, 0, 0
            # A verse only another edition has is one the verse map says our text lacks;
            # the translations number it as that edition does.
            added = all(t.get("edition") for t in vtokens)
            for name in TRANSLATIONS:
                for e in ([verse] if added else versemaps[name].to_eng(verse)):
                    found = translation(name, bdir, int(e.split(".")[1])).get(e)
                    if found is None:
                        continue
                    text, tagged, speech = found
                    said = [[int(x) for x in s.split("-")] for s in speech.split()]
                    if "speech" in TRANSLATIONS[name]:
                        marked = marked or bool(said)
                        covered += sum(b - a for a, b in said)
                        length += len(text)
                    if not tagged:
                        eng[name].append([e, text] + ([[], said] if said else []))
                        continue
                    # A word the translation tags with a Strong's number points at the token
                    # of this verse with that number: the first such word at the first such
                    # token, the second at the second, the last token again after that. A
                    # number the verse does not hold (the translation followed another text,
                    # or split the words otherwise) keeps the number and points at none.
                    met, spans = collections.Counter(), []
                    for span in tagged.split():
                        place, number = span.split("=")
                        start, end = place.split("-")
                        here = by_number.get(number, [])
                        token = here[min(met[number], len(here) - 1)] if here else -1
                        met[number] += 1
                        spans.append([int(start), int(end), number, token])
                        if token >= 0 and "speech" in TRANSLATIONS[name]:
                            votes[token] += 1 if any(a <= int(start) < b for a, b in said) else -1
                    eng[name].append([e, text, spans] + ([said] if said else []))
            # Our words take the marking of the translation's words linked to them; a word
            # with no link takes that of the linked word before it, or of the first after.
            red = []
            if marked:
                state = None
                decided = [votes[i] > 0 if i in votes else None for i in range(len(vtokens))]
                first = next((d for d in decided if d is not None), covered * 2 > length)
                for i, d in enumerate(decided):
                    state = d if d is not None else (first if state is None else state)
                    if state:
                        red.append(i)
            ours = [t["id"] for t in vtokens if not t.get("edition")]
            inside = [at[i] for i in ours[1:] if i in starts]
            # Verse set as verse: the token each of its lines ends with, but the last.
            ends = []
            if poetic(verse):
                for i, t in enumerate(vtokens):
                    if reading.PAUSE & set(t["text"]):
                        while i + 1 < len(vtokens) and vtokens[i]["after"] == "+":
                            i += 1                  # the pause is on a word; the line ends with it
                        if i + 1 < len(vtokens) and i not in ends:
                            ends.append(i)
            verses.append({"n": int(verse.split(".")[2]), "tokens": rows,
                           "plain": link(pitems), "reading": link(ritems), "tr": eng,
                           **({"wj": red} if red else {}),
                           # The Hebrew text's own paragraph marks: a verse that follows an
                           # open break (פ, a new line) or a closed one (ס, a space in the line).
                           # In Greek the SBL edition's paragraphs, an editor's: at the
                           # verse's first word, or at a word inside it.
                           **({"par": ended} if ended else {}),
                           **({"par": "open"} if ours and ours[0] in starts else {}),
                           **({"breaks": inside} if inside else {}),
                           **({"lines": ends} if ends else {})})
            ended = next(({"\u05e4": "open", "\u05e1": "closed"}[c]
                          for c in (vtokens[-1]["after"] if lang == "hbo" else "")
                          if c in "\u05e4\u05e1"), "")
        # The title the edition sets over the book, as a verse of its own before the first:
        # its words glossed as any others are, and counted nowhere, being no part of the text.
        heading = {}
        words = titles[lang].get(bdir.split("-")[1], []) if int(path.stem) == 1 else []
        if words:
            said = [t for t in words if t["lemma"]]
            tfull = {t["id"]: g for t, g in build.glossed(said, lang, lexicon, {}, forms,
                                                          "full", byform)}
            tplain = next(iter(plain_items(lang, said, list(build.glossed(
                said, lang, lexicon, {}, forms, "plain", byform))).values()), [])
            place = {t["id"]: i for i, t in enumerate(words)}
            rows = []
            for t in words:
                key = build.lex_key(lang, t) if t["lemma"] else ""
                if t["morph"] not in morphs[lang]:
                    morphs[lang][t["morph"]] = ("numeral" if not t["lemma"]
                                                else morph_meaning(lang, t["morph"], meanings))
                rows.append([t["text"], key, t["morph"],
                             tfull.get(t["id"], build.NUMERALS.get(t["text"], t["text"])),
                             # A Hebrew word's parts stay one word, as in the text.
                             "" if t["after"] == "+" else " "])
                if not t["lemma"]:
                    tplain.append([rows[-1][3], t, " "])
            shown = [[g, place[t["id"]], trail] for g, t, trail in tplain]
            heading = {"title": {"n": 0, "tokens": rows, "plain": shown, "reading": shown,
                                 "tr": {}}}
        out = OUT / "ch" / bdir / f"{int(path.stem):03d}.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps({"book": bdir.split("-")[1], "chapter": int(path.stem),
                                   "lang": lang, **heading, "verses": verses},
                                  ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        chapters[bdir].append(len(verses))

    # Issues, and the words each one names.
    issues, named = [], collections.defaultdict(list)
    (OUT / "issues").mkdir(parents=True)
    for path in sorted((build.ROOT / "issues").glob("*.md")):
        text = path.read_text(encoding="utf-8")
        title = next((l[2:].strip() for l in text.splitlines() if l.startswith("# ")), path.stem)
        issues.append({"file": path.name, "title": title})
        shutil.copy(path, OUT / "issues" / path.name)
        for w in words_in(text):
            named[w].append(path.name)
    (OUT / "issues.json").write_text(json.dumps(issues, ensure_ascii=False), encoding="utf-8")
    shutil.copy(build.ROOT / "sources.md", OUT / "sources.md")    # the app's credits page
    shutil.copy(build.ROOT / "guide.md", OUT / "guide.md")        # how to read what it shows

    septuagint = septuagint_pairs(strongs)
    for lang, lexicon in lexicons.items():
        byform = collections.defaultdict(list)
        for name in ("byform", "byvoice"):
            fpath = build.ROOT / "lexicon" / f"{lang}.{name}.tsv"
            if fpath.exists():
                for r in build.read_tsv(fpath):
                    cells = list(r.values())
                    gloss = r.get("gloss", "")
                    form = " ".join(c for k, c in r.items()
                                    if k not in ("gloss", "note") and c and c != cells[0])
                    byform[cells[0]].append([form, gloss, r.get("note", "") or ""])
        entries = []
        dictionaries, dict_shards = dictionary_entries(lang), collections.defaultdict(dict)
        for key, n in counts[lang].items():
            row = lexicon.get(key, {})
            strong = strongs[lang][key].most_common(1)[0][0]
            lemma = row.get("lemma", key)
            files = sorted(set(named.get(unicodedata.normalize("NFC", lemma), [])
                               + named.get(strong, []) + named.get(key, [])))
            if re.fullmatch(r"[GH]\d{4}[a-z]?", strong):
                said = dictionary_for(dictionaries, strong)
                if said:
                    dict_shards[shard(key)][key] = said
            entries.append({"key": key, "lemma": lemma, "translit": row.get("translit", ""),
                            "gloss": row.get("gloss", ""), "render": row.get("render", ""),
                            "strong": strong, "count": n,
                            "forms": byform.get(key, []), "issues": files,
                            **({"lxx": septuagint[lang][key]} if key in septuagint.get(lang, {}) else {})})
        entries.sort(key=lambda e: (-e["count"], e["key"]))
        (OUT / f"lexicon.{lang}.json").write_text(
            json.dumps(entries, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        (OUT / "dict" / lang).mkdir(parents=True)
        for n in range(SHARDS):
            (OUT / "dict" / lang / f"{n:02d}.json").write_text(
                json.dumps(dict_shards.get(n, {}), ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8")
        shards = collections.defaultdict(dict)
        for key, verses in concordance[lang].items():
            shards[shard(key)][key] = verses
        (OUT / "conc" / lang).mkdir(parents=True)
        for n in range(SHARDS):
            (OUT / "conc" / lang / f"{n:02d}.json").write_text(
                json.dumps(shards.get(n, {}), ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8")

    # conc/<lang>/<shard>.json lists a word's verses; form/<lang>/<shard>.json says, for each
    # grammatical form of the word, which of those verses hold it.
    for lang in form_places:
        shards = collections.defaultdict(dict)
        for key, forms_of in form_places[lang].items():
            shards[shard(key)][key] = forms_of
        (OUT / "form" / lang).mkdir(parents=True)
        for n in range(SHARDS):
            (OUT / "form" / lang / f"{n:02d}.json").write_text(
                json.dumps(shards.get(n, {}), ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8")

    # Words the lexicon marks `original`: the reader shows them as written until told not to.
    kept = {lang: sorted(key for key, row in lexicons[lang].items() if row.get("render") == "original")
            for lang in lexicons}
    (OUT / "originals.json").write_text(
        json.dumps(kept, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "translations.json").write_text(
        json.dumps({name: {**about, **headings(name)} for name, about in TRANSLATIONS.items()},
                   ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "dictionaries.json").write_text(
        json.dumps(DICTIONARIES, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "letters.json").write_text(
        json.dumps(letters(), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "morph.json").write_text(
        json.dumps(morphs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    books = [{"code": code.lower(), "dir": book_dir(code), "name": name, "lang": lang_of(code),
              "chapters": chapters[book_dir(code)],
              **({"written": AS_WRITTEN[code]} if code in AS_WRITTEN else {})}
             for code, name in BOOKS if book_dir(code) in chapters]
    (OUT / "books.json").write_text(json.dumps(books, ensure_ascii=False), encoding="utf-8")
    print(f"{OUT.relative_to(build.ROOT)}: {len(books)} books, "
          f"{sum(len(b['chapters']) for b in books)} chapters")


if __name__ == "__main__":
    main()
