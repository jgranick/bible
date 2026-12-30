#!/usr/bin/env python3
"""Import the words the Textus Receptus has and our Greek text does not.

    tools/textus.py

Our Greek New Testament is the SBL edition (text/grc). The King James Version was made
from the Textus Receptus, which holds words, sentences and eighteen whole verses that the
SBL edition leaves out. This writes them to variants/tr/<book>/<chapter>.tsv, one word per
line, each with the token of our text it follows:

    id      <verse>.t<n>: the nth such word of its verse
    at      the id of our token it comes after, or blank for the start of the verse
    text, after, lemma, strong, morph   as in text/grc

The source is STEPBible's amalgamated Greek New Testament (see sources.md), which lists for
every word the editions that hold it. A word is taken when Scrivener's Textus Receptus has
it, the SBL edition does not, and the source counts the difference as one that changes a
translation (its upper-case "K"). Differences of spelling and of word order are left out,
and so is a word the Textus Receptus has in place of another: only what it adds.

Only the Greek, the Strong's number and the grammar code are read. The source's English is
not used. Lemmas are ours where our text has the Strong's number; a word new to our text
gets a lexicon line with the source's dictionary gloss as its seed.
"""
import collections
import difflib
import importlib
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
from books import book_dir  # noqa: E402

_importer = importlib.import_module("import")     # tools/import.py; "import" is a keyword
translit_greek, update_lexicon, write_tsv = (
    _importer.translit_greek, _importer.update_lexicon, _importer.write_tsv)

RAW = build.ROOT / "raw" / "step"
OUT = build.ROOT / "variants" / "tr"
FILES = ("TAGNT-Mat-Jhn.txt", "TAGNT-Act-Rev.txt")


# Numbers the source gives a word that our text has under another number.
SAME_WORD = {"G6063": "G1492"}     # οἶδα, which the source splits from "see"

def fold(word):
    """A word with its accents, breathings, case and punctuation removed, for lining up."""
    plain = unicodedata.normalize("NFD", word)
    return "".join(c for c in plain if c.isalpha()).lower()


def source_rows():
    """Every word of the source: (book, chapter, verse, type, cells)."""
    for name in FILES:
        with open(RAW / name, encoding="utf-8-sig") as f:
            for line in f:
                m = re.match(r"(\w+)\.(\d+)\.(\d+)(\S*)#\d+=(\S+)\t", line)
                if m:
                    yield (m.group(1).upper(), int(m.group(2)), int(m.group(3)), m.group(4),
                           m.group(5), line.rstrip("\n").split("\t"))


def main():
    if not RAW.exists():
        sys.exit("raw/step is missing: fetch the sources listed in sources.md first")
    ours = collections.defaultdict(list)          # verse -> our tokens
    lemma_of = collections.defaultdict(collections.Counter)
    morphs = set()
    for lang, path in build.chapter_files():
        if lang != "grc":
            continue
        for t in build.read_tsv(path):
            ours[".".join(t["id"].split(".")[:3])].append(t)
            lemma_of[t["strong"]][unicodedata.normalize("NFC", t["lemma"])] += 1
            morphs.add(t["morph"])

    verses = collections.OrderedDict()
    for book, ch, vs, alt, kind, cells in source_rows():
        verses.setdefault((book, ch, vs), []).append((alt, kind, cells))

    last = {}                                     # book -> its last verse
    for book, ch, vs in verses:
        last[book] = (ch, vs)
    chapters = collections.defaultdict(list)
    seeds, skipped = {}, collections.Counter()
    for (book, ch, vs), words in verses.items():
        verse = f"{book.lower()}.{ch}.{vs}"
        editions = [set(re.sub(r"[»«]\d+", "", w[2][5]).split("+")) for w in words]
        adds = [i for i, (alt, kind, _) in enumerate(words)
                if "TR" in editions[i] and "SBL" not in editions[i] and "K" in kind]
        if not adds:
            continue
        if any(words[i][0] for i in adds):
            skipped["numbered otherwise in the Textus Receptus"] += len(adds)
            continue
        # Line the source's SBL words up with our tokens of the verse.
        shared = [i for i in range(len(words)) if "SBL" in editions[i]]
        mine = ours.get(verse, [])
        anchor = {}
        if len(shared) == len(mine):
            anchor = {i: t["id"] for i, t in zip(shared, mine)}
        else:
            a = [fold(words[i][2][1].split(" (")[0]) for i in shared]
            b = [fold(t["text"]) for t in mine]
            for x, y, size in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
                for k in range(size):
                    anchor[shared[x + k]] = mine[y + k]["id"]
        # A passage the source counts as absent from SBL but which our text has (SBL
        # prints it in double brackets) is ours already, not an addition.
        loose = [t for t in mine if t["id"] not in set(anchor.values())]
        if loose:
            a = [fold(words[i][2][1].split(" (")[0]) for i in adds]
            b = [fold(t["text"]) for t in loose]
            have = set()
            for x, y, size in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
                for k in range(size):
                    anchor[adds[x + k]] = loose[y + k]["id"]
                    have.add(adds[x + k])
            skipped["already in our text"] += len(have)
            adds = [i for i in adds if i not in have]
        # The note after a letter ("to the Colossians, written from Rome through
        # Tychicus") is an editor's, not part of the letter.
        if last[book] == (ch, vs):
            folded = [fold(words[i][2][1].split(" (")[0]) for i in adds]
            if "εγραφη" in folded:
                wrote = folded.index("εγραφη")
                start = max((k for k in range(wrote) if folded[k] == "προς"), default=wrote)
                skipped["note after a letter"] += len(adds) - start
                adds = adds[:start]
        n = 0
        for i in adds:
            cells = words[i][2]
            before = [anchor[j] for j in range(i) if j in anchor]
            written = cells[1].split(" (")[0].replace("¶", "").strip()
            m = re.match(r"^(.*?)([.,;·:!?]*)$", written)
            text, after = m.group(1), m.group(2)
            number, _, morph = cells[3].partition("=")
            strong = re.sub(r"[A-Z]$", "", number.strip())
            strong = SAME_WORD.get(strong, strong)
            morph = morph.split(" + ")[0].strip()
            while morph not in morphs and "-" in morph:      # "N-NSM-T": a title, a place
                morph = morph.rsplit("-", 1)[0]
            if morph not in morphs:
                skipped["grammar code unknown to forms/grc.tsv"] += 1
                continue
            theirs, _, seed = cells[4].partition("=")
            theirs = unicodedata.normalize("NFC", theirs.split(",")[0].strip())
            known = lemma_of.get(strong)
            lemma = known.most_common(1)[0][0] if known else theirs
            if not known:
                seeds.setdefault(lemma, [lemma, translit_greek(lemma), "gloss",
                                         re.sub(r"^to ", "", seed.strip()).replace(" ", "-")])
            n += 1
            chapters[book, ch].append([f"{verse}.t{n}", before[-1] if before else "",
                                       text, after, lemma, strong, morph])
    if OUT.exists():
        for old in OUT.glob("*/*.tsv"):
            old.unlink()
    for (book, ch), lines in chapters.items():
        write_tsv(OUT / book_dir(book) / f"{ch:03d}.tsv",
                  ["id", "at", "text", "after", "lemma", "strong", "morph"], lines)
    update_lexicon("grc", ["lemma", "translit", "render", "gloss"], seeds)
    total = sum(len(v) for v in chapters.values())
    print(f"variants/tr: {total} words in {len(chapters)} chapters; "
          f"{len(seeds)} lemmas new to our text; left out: {dict(skipped)}")


if __name__ == "__main__":
    main()
