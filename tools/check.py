#!/usr/bin/env python3
"""Round-trip check: the original text rebuilt from text/ must equal the raw source.

    tools/check.py          # every imported chapter; exits non-zero on any difference

Compares, verse by verse, the running text (each word followed by what comes after it)
and the lemma, Strong's number and morphology of every token.
"""
import collections
import csv
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from books import NUM  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
csv.field_size_limit(10**9)


def decode_after(code):
    return "" if code == "+" else (code or " ")


def ours():
    verses = collections.defaultdict(list)
    for path in sorted((ROOT / "text").glob("*/*/*.tsv")):
        with open(path, encoding="utf-8") as f:
            header = next(f).rstrip("\n").split("\t")
            for line in f:
                t = dict(zip(header, line.rstrip("\n").split("\t")))
                verse = tuple(t["id"].split(".")[:3])
                verses[verse].append((t["text"], decode_after(t["after"]),
                                      t["lemma"], t["strong"], t["morph"]))
    return verses


def raw(path, fields):
    verses = collections.defaultdict(list)
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            book, rest = r["ref"].split(" ")
            ch, vs = rest.split("!")[0].split(":")
            verses[book.lower(), ch, vs].append(fields(r))
    return verses


def main():
    mine = ours()
    source = raw(ROOT / "raw/grc/macula-greek-SBLGNT.tsv", lambda r: (
        r["text"], r["after"], r["lemma"], "G" + r["strong"].zfill(4), r["morph"]))
    source.update(raw(ROOT / "raw/hbo/macula-hebrew.tsv", lambda r: (
        r["text"], r["after"], r["stronglemma"] or r["lemma"],
        "H" + r["strongnumberx"], r["lang"] + r["morph"])))
    bad = 0
    for verse, tokens in mine.items():
        if tokens != source.get(verse):
            bad += 1
            if bad <= 10:
                print("DIFF", ".".join(verse))
                for a, b in zip(tokens, source.get(verse, [])):
                    if a != b:
                        print("   ours", a, "\n    raw", b)
                        break
    books = {v[0] for v in mine}
    missing = [v for v in source if v[0] in books and v not in mine]
    print(f"{len(mine)} verses checked, {bad} differ; "
          f"{len(missing)} source verses missing from imported books "
          f"({len(books)} of {len(NUM)} books imported)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
