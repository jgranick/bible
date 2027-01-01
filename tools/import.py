#!/usr/bin/env python3
"""Import chapters from the raw sources (see sources.md) into the repository layout.

    tools/import.py GEN.1 JHN.1        # specific chapters
    tools/import.py JHN                # a whole book
    tools/import.py --all              # everything

Writes:
    text/<lang>/<book>/<chapter>.tsv        base tokens (regenerated, never hand-edited)
    translations/bsb/<book>/<chapter>.tsv     Berean Standard Bible, one verse per line
    translations/kjv/<book>/<chapter>.tsv     King James Version, one verse per line, with the
                                              Strong's numbers its source tags words with
    lexicon/<lang>.tsv                      adds seed lines for new lemmas only;
                                            existing lines are never touched
"""
import argparse
import collections
import csv
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from books import BOOKS, BY_NAME, NUM, book_dir, lang_of  # noqa: E402
from patches import Patches  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
csv.field_size_limit(10**9)

GREEK_LATIN = {
    "α": "a", "β": "b", "γ": "g", "δ": "d", "ε": "e", "ζ": "z", "η": "ē", "θ": "th",
    "ι": "i", "κ": "k", "λ": "l", "μ": "m", "ν": "n", "ξ": "x", "ο": "o", "π": "p",
    "ρ": "r", "σ": "s", "ς": "s", "τ": "t", "υ": "u", "φ": "ph", "χ": "ch", "ψ": "ps",
    "ω": "ō",
}


def translit_greek(word):
    decomposed = unicodedata.normalize("NFD", word.lower())
    rough = "\u0314" in decomposed
    out = "".join(GREEK_LATIN.get(c, "") for c in decomposed)
    if rough:
        out = "rh" + out[1:] if out.startswith("r") else "h" + out
    return out


def rows(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)


def parse_ref(ref):
    """'GEN 1:1!1' -> ('GEN', 1, 1, 1)"""
    m = re.fullmatch(r"(\w+) (\d+):(\d+)!(\d+)", ref)
    return m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4))


def after_code(after):
    """Source 'after' is '' (joined to next), ' ' (space) or punctuation.
    We store '+' for joined, blank for a plain space, punctuation as itself."""
    if after == "":
        return "+"
    return after.strip()


def most_common(counter):
    return counter.most_common(1)[0][0] if counter else ""


def wanted(selection, book, chapter):
    return selection is None or book in selection or (book, chapter) in selection


def write_tsv(path, header, lines):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write("\t".join(header) + "\n")
        for line in lines:
            f.write("\t".join(line) + "\n")


def import_greek(raw, selection):
    chapters = collections.defaultdict(list)
    glosses = collections.defaultdict(collections.Counter)
    used = set()
    patches = Patches("grc")
    for r in rows(raw / "grc" / "macula-greek-SBLGNT.tsv"):
        book, ch, vs, word = parse_ref(r["ref"])
        tok = patches.apply({
            "id": f"{book.lower()}.{ch}.{vs}.{word}", "text": r["text"],
            "lemma": r["lemma"], "strong": "G" + r["strong"].zfill(4), "morph": r["morph"]})
        lemma = tok["lemma"]
        # The source encodes accents two ways (one passage uses the older code points).
        # Tokens keep the source spelling; the lexicon is keyed by the normalized form.
        key = unicodedata.normalize("NFC", lemma)
        seed = r["english"] or re.sub(r"\s*\[.*?\]\s*", " ", r["gloss"]).strip(" -")
        if seed:
            glosses[key][seed] += 1
        if not wanted(selection, book, ch):
            continue
        used.add(key)
        chapters[book, ch].append([
            tok["id"], tok["text"], after_code(r["after"]),
            tok["lemma"], tok["strong"], tok["morph"],
        ])
    for (book, ch), lines in chapters.items():
        write_tsv(ROOT / "text" / "grc" / book_dir(book) / f"{ch:03d}.tsv",
                  ["id", "text", "after", "lemma", "strong", "morph"], lines)
    seeds = {l: [l, translit_greek(l), "gloss", most_common(glosses[l])] for l in used}
    update_lexicon("grc", ["lemma", "translit", "render", "gloss"], seeds)
    return len(chapters)


def import_hebrew(raw, selection):
    chapters = collections.defaultdict(list)
    glosses = collections.defaultdict(collections.Counter)
    fallback = collections.defaultdict(collections.Counter)
    translits = collections.defaultdict(collections.Counter)   # form identical to lemma
    loose = collections.defaultdict(collections.Counter)       # any inflected form
    lemmas = collections.defaultdict(collections.Counter)
    used = set()
    for r in rows(raw / "hbo" / "macula-hebrew.tsv"):
        book, ch, vs, word = parse_ref(r["ref"])
        key = "H" + r["strongnumberx"]
        lemmas[key][r["stronglemma"]] += 1
        if r["english"]:
            glosses[key][r["english"]] += 1
        elif r["gloss"]:
            fallback[key][r["gloss"]] += 1
        tr = r["transliteration"].strip("-:– ")
        if tr:
            bare = "".join(c for c in unicodedata.normalize("NFD", r["text"])
                           if not 0x0591 <= ord(c) <= 0x05AF and c != "\u05bd")
            (translits if bare == unicodedata.normalize("NFD", r["stronglemma"])
             else loose)[key][tr] += 1
        if not wanted(selection, book, ch):
            continue
        used.add(key)
        # xml:id is o + 12 digits (last digit = morph within word); a trailing
        # letter marks an article that is implied by the vowels but not written.
        xid = r["xml:id"]
        implied = "h" if len(xid) > 13 else ""
        chapters[book, ch].append([
            f"{book.lower()}.{ch}.{vs}.{word}.{xid[12]}{implied}", r["text"],
            after_code(r["after"]) if not implied else "+",
            r["stronglemma"], key, r["lang"] + r["morph"], r["greek"],
            "G" + r["greekstrong"].zfill(4) if r["greekstrong"] else "",
        ])
    for (book, ch), lines in chapters.items():
        write_tsv(ROOT / "text" / "hbo" / book_dir(book) / f"{ch:03d}.tsv",
                  ["id", "text", "after", "lemma", "strong", "morph", "lxx", "lxx_strong"],
                  lines)
    seeds = {k: [k, headword(lemmas[k]), most_common(translits[k]) or most_common(loose[k]), "gloss",
                 most_common(glosses[k]) or most_common(fallback[k])] for k in used}
    update_lexicon("hbo", ["strong", "lemma", "translit", "render", "gloss"], seeds)
    return len(chapters)


def headword(counter):
    """The source spells some lemmas several ways under one Strong's number (unpointed
    variants, compounds). Tokens keep the source spelling; the lexicon line takes the
    most common spelling that has vowel points."""
    pointed = [(n, w) for w, n in counter.items() if any(0x05B0 <= ord(c) <= 0x05BC for c in w)]
    return max(pointed)[1] if pointed else most_common(counter)


def update_lexicon(lang, header, seeds):
    """Add lines for keys not yet present. Existing lines are yours and are kept as-is."""
    path = ROOT / "lexicon" / f"{lang}.tsv"
    existing = {}
    if path.exists():
        with open(path, encoding="utf-8") as f:
            next(f)
            for line in f:
                existing[line.split("\t", 1)[0]] = line.rstrip("\n").split("\t")
    for key, line in seeds.items():
        existing.setdefault(key, line)
    write_tsv(path, header, [existing[k] for k in sorted(existing)])


def import_bsb(raw, selection):
    chapters = collections.defaultdict(list)
    with open(raw / "bsb" / "bsb.txt", encoding="utf-8-sig") as f:
        for line in f:
            m = re.match(r"(.+) (\d+):(\d+)\t(.*)", line.rstrip("\n"))
            if not m or m.group(1) not in BY_NAME:
                continue
            book, ch, vs = BY_NAME[m.group(1)], int(m.group(2)), int(m.group(3))
            if wanted(selection, book, ch):
                chapters[book, ch].append([f"{book.lower()}.{ch}.{vs}", m.group(4).strip()])
    for (book, ch), lines in chapters.items():
        write_tsv(ROOT / "translations" / "bsb" / book_dir(book) / f"{ch:03d}.tsv",
                  ["id", "text"], lines)
    return len(chapters)


# Lines of a USFM file that carry a verse's text on after its first line: paragraphs, lines of
# verse, list items. Headings, introductions and speakers' names are not among them.
USFM_TEXT = re.compile(r"(?:p|m|mi|nb|b|pc|pm|pmo|pmc|pmr|pi\d?|ph\d?|q\d?|qc|qr|qm\d?|li\d?)$")

# The other translations taken from eBible.org's USFM files, by folder under raw/ and under
# translations/. Their text only: the Strong's numbers these files carry were attached by
# machine and too often name another word, so they are not kept as links.
USFM_TRANSLATIONS = ("web", "asv", "ylt")


def import_headings(raw, name):
    """The title a translation sets over each book, as its files print it: the main-title
    lines that stand before a book's first chapter, in their order ("The First Book of
    Moses," "Commonly Called" "Genesis"), one book per line of translations/<name>/titles.tsv.
    Capitals are the files' own."""
    rows = []
    for path in sorted((raw / name / "usfm").glob("*.usfm")):
        book, parts = None, []
        with open(path, encoding="utf-8-sig") as f:
            for line in f:
                m = re.match(r"\\(\w+)\s?(.*)", line.rstrip("\n"))
                if not m:
                    continue
                tag, rest = m.groups()
                if tag == "id":
                    book = rest.split()[0]
                elif tag == "c":
                    break
                elif re.fullmatch(r"mt\d?", tag) and rest.strip():
                    parts.append(re.sub(r"\s+", " ", rest).strip())
        if book in NUM and parts:
            rows.append((NUM[book], [book.lower(), " ".join(parts)]))
    if rows:
        write_tsv(ROOT / "translations" / name / "titles.tsv", ["book", "title"],
                  [row for _, row in sorted(rows)])
    return len(rows)


def import_usfm(raw, selection, name, tagged=False):
    """A translation from eBible.org's USFM files, one verse per line. "[was]"
    marks a word the translators supplied (its italics) and a pilcrow the start of one of
    its paragraphs; a psalm's title stands at the head of its first verse. The `strong`
    column lists the words the files tag with a Strong's number, as start-end=number over
    the characters of `text`. The tagging is the files' own and is not complete. The `wj`
    column lists, as start-end over the same characters, what the files mark as words of
    Jesus: their editors' judgment of who is speaking, which no manuscript marks.

    Only the King James files are read as `tagged`. From the others the text alone is kept:
    footnotes, cross-references, and the files' word tags and speech marks are left out."""
    folder = raw / name / "usfm"
    if not folder.exists():
        return 0
    import_headings(raw, name)
    chapters = collections.defaultdict(list)
    for path in sorted(folder.glob("*.usfm")):
        book, ch, verse, title, verses = None, 0, None, "", {}
        with open(path, encoding="utf-8-sig") as f:
            for line in f:
                m = re.match(r"\\(\w+)\s?(.*)", line.rstrip("\n"))
                if not m:
                    continue
                tag, rest = m.groups()
                if tag == "id":
                    book = rest.split()[0]
                elif tag == "c":
                    ch, verse = int(rest.split()[0]), None
                elif tag == "d":
                    title += rest + " "
                elif tag == "v":
                    n, _, rest = rest.partition(" ")
                    verse = (ch, int(n))
                    verses[verse] = title + rest + " "
                    title = ""
                elif USFM_TEXT.match(tag) and verse and rest.strip():
                    verses[verse] += rest + " "
        if book not in NUM:
            continue
        for (ch, vs), raw_text in verses.items():
            if not wanted(selection, book, ch):
                continue
            raw_text = re.sub(r"\\f .*?\\f\*", "", raw_text)
            raw_text = re.sub(r"\\x .*?\\x\*", "", raw_text)
            if not tagged:
                raw_text = re.sub(r"\\\+?w (.*?)(?:\|[^\\]*)?\\\+?w\*", r"\1", raw_text)
                raw_text = re.sub(r"\\\+?wj(?:\*| ?)", "", raw_text)
            raw_text = re.sub(r"\\\+?add\*", "]", raw_text)
            raw_text = re.sub(r"\\\+?add ?", "[", raw_text)
            raw_text = re.sub(r"\s*\\\+?wj\*", "\x02", raw_text)
            raw_text = re.sub(r"\\\+?wj\s*", "\x01", raw_text)
            raw_text = re.sub(r"\\\+?(?:nd|tl)(?:\*| )", "", raw_text)
            # Whatever other marks remain say how words are set (small capitals, a book's
            # name, Selah to the right); the words stay.
            raw_text = re.sub(r"\\\+?[a-z]+\d?(?:\*| ?)", lambda m: m.group(0) if re.match(r"\\\+?w[ *]", m.group(0) + " ") else "", raw_text)
            text, spans, pos = "", [], 0
            for m in re.finditer(r'\\\+?w (.*?)\|strong="([GH]\d+)"\\\+?w\*', raw_text):
                text = re.sub(r"\s+", " ", text + raw_text[pos:m.start()]).lstrip()
                text = re.sub(r"\[ $", "[", text)
                word = re.sub(r"\s+", " ", m.group(1)).strip()
                spans.append(f"{len(text)}-{len(text) + len(word)}={m.group(2)[0]}{int(m.group(2)[1:]):04d}")
                text += word
                pos = m.end()
            tail = re.sub(r"\s+", " ", raw_text[pos:]).rstrip()
            text += tail
            # Take the speech marks out again, keeping where they stood.
            clean, moved, said, open_at = "", [], [], None
            for c in text:
                moved.append(len(clean))
                if c == "\x01":
                    open_at = len(clean) if open_at is None else open_at
                elif c == "\x02":
                    if open_at is not None and len(clean) > open_at:
                        said.append(f"{open_at}-{len(clean)}")
                    open_at = None
                else:
                    clean += c
            moved.append(len(clean))
            if open_at is not None and len(clean) > open_at:
                said.append(f"{open_at}-{len(clean)}")
            spans = [f"{moved[int(a)]}-{moved[int(b)]}={n}" for a, b, n in
                     (re.match(r"(\d+)-(\d+)=(.*)", s).groups() for s in spans)]
            row = [f"{book.lower()}.{ch}.{vs}", clean]
            chapters[book, ch].append(row + [" ".join(spans), " ".join(said)] if tagged else row)
    for (book, ch), lines in chapters.items():
        write_tsv(ROOT / "translations" / name / book_dir(book) / f"{ch:03d}.tsv",
                  ["id", "text", "strong", "wj"] if tagged else ["id", "text"], lines)
    return len(chapters)


def import_kjv(raw, selection):
    return import_usfm(raw, selection, "kjv", tagged=True)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("chapters", nargs="*", help="e.g. GEN.1 JHN.1 ROM")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--raw", type=Path, default=ROOT / "raw", help="directory of raw sources")
    args = ap.parse_args()
    if not args.all and not args.chapters:
        ap.error("name chapters to import, or pass --all")

    selection = None
    if not args.all:
        selection = set()
        for spec in args.chapters:
            book, _, ch = spec.upper().partition(".")
            if book not in NUM:
                ap.error(f"unknown book {book!r}; codes: {' '.join(c for c, _ in BOOKS)}")
            selection.add((book, int(ch)) if ch else book)

    def has(lang):
        return selection is None or any(
            lang_of(s if isinstance(s, str) else s[0]) == lang for s in selection)

    if has("grc"):
        print("greek chapters:  ", import_greek(args.raw, selection))
    if has("hbo"):
        print("hebrew chapters: ", import_hebrew(args.raw, selection))
    print("bsb chapters:    ", import_bsb(args.raw, selection))
    print("kjv chapters:    ", import_kjv(args.raw, selection))
    for name in USFM_TRANSLATIONS:
        print(f"{name} chapters:    ", import_usfm(args.raw, selection, name))


if __name__ == "__main__":
    main()
