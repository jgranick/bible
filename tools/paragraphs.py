#!/usr/bin/env python3
"""Import the paragraphs the SBL edition sets its Greek text in.

    tools/paragraphs.py

Our Greek New Testament is the SBL edition (text/grc), taken from a source that keeps its
words and not its layout. The edition's own files hold the paragraphs. This writes them to
paragraphs/sblgnt.tsv, one line per paragraph:

    token   the id of the token of ours the paragraph begins at

Greek manuscripts hand down no agreed paragraphs, so these are the editor's judgment
(Michael W. Holmes), unlike the breaks of the Hebrew text, which are part of what was
copied. They are kept in a layer of their own for that reason, and decide only where the
reader starts a new paragraph.

Only the paragraph and verse marks are read, and the words to line them up with ours: a
paragraph is taken when the word it begins at is the same word in our text, counted from
the start of its verse. One that does not line up is reported and left out.
"""
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
from books import BOOKS, book_dir  # noqa: E402

RAW = build.ROOT / "raw" / "sblgnt" / "xml"
OUT = build.ROOT / "paragraphs" / "sblgnt.tsv"

# The edition's file for each book of ours, in our order.
FILES = {"MAT": "Matt", "MRK": "Mark", "LUK": "Luke", "JHN": "John", "ACT": "Acts",
         "ROM": "Rom", "1CO": "1Cor", "2CO": "2Cor", "GAL": "Gal", "EPH": "Eph",
         "PHP": "Phil", "COL": "Col", "1TH": "1Thess", "2TH": "2Thess", "1TI": "1Tim",
         "2TI": "2Tim", "TIT": "Titus", "PHM": "Phlm", "HEB": "Heb", "JAS": "Jas",
         "1PE": "1Pet", "2PE": "2Pet", "1JN": "1John", "2JN": "2John", "3JN": "3John",
         "JUD": "Jude", "REV": "Rev"}


def fold(word):
    """A word with its accents, breathings, case and punctuation removed, for lining up."""
    plain = unicodedata.normalize("NFD", word)
    return "".join(c for c in plain if "\u0370" <= c <= "\u03ff").lower()


def our_words(code):
    """Verse id -> the folded words of our text, in order."""
    verses = {}
    for path in sorted((build.ROOT / "text" / "grc" / book_dir(code)).glob("*.tsv")):
        with open(path, encoding="utf-8") as f:
            next(f)
            for line in f:
                token, text = line.split("\t")[:2]
                verses.setdefault(token.rsplit(".", 1)[0], []).append((token, fold(text)))
    return verses


def main():
    starts, left = [], []
    for code, _ in BOOKS:
        if code not in FILES:
            continue
        ours = our_words(code)
        source = (RAW / f"{FILES[code]}.xml").read_text(encoding="utf-8-sig")
        verse, count, opened = None, 0, False
        for tag, ref, word in re.findall(
                r"<(p)>|<verse-number id=\"[^\"]*? (\d+:\d+)\">|<w>([^<]*)</w>", source):
            if tag:
                opened = True
            elif ref:
                verse, count = f"{code.lower()}.{ref.replace(':', '.')}", 0
            else:
                count += 1
                if opened:
                    opened = False
                    here = ours.get(verse, [])
                    if count <= len(here) and here[count - 1][1] == fold(word):
                        starts.append(here[count - 1][0])
                    else:
                        left.append(f"{verse} word {count} ({word})")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        f.write("token\n")
        for token in starts:
            f.write(token + "\n")
    print(f"paragraphs/sblgnt.tsv: {len(starts)} paragraphs; left out: {len(left)}")
    for line in left:
        print("  " + line)


if __name__ == "__main__":
    main()
