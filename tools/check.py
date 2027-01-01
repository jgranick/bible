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
from versification import Map  # noqa: E402
from patches import Patches  # noqa: E402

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


def raw(path, fields, patches):
    """Source tokens per verse, with patches/ applied."""
    verses = collections.defaultdict(list)
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            book, rest = r["ref"].split(" ")
            chvs, word = rest.split("!")
            ch, vs = chvs.split(":")
            text, after, lemma, strong, morph, sub = fields(r)
            tok = patches.apply({"id": f"{book.lower()}.{ch}.{vs}.{word}{sub}", "text": text,
                                 "lemma": lemma, "strong": strong, "morph": morph})
            verses[book.lower(), ch, vs].append(
                (tok["text"], after, tok["lemma"], tok["strong"], tok["morph"]))
    return verses


def main():
    mine = ours()
    grc, hbo = Patches("grc"), Patches("hbo")
    source = raw(ROOT / "raw/grc/macula-greek-SBLGNT.tsv", lambda r: (
        r["text"], r["after"], r["lemma"], "G" + r["strong"].zfill(4), r["morph"], ""), grc)
    source.update(raw(ROOT / "raw/hbo/macula-hebrew.tsv", lambda r: (
        r["text"], r["after"], r["stronglemma"] or r["lemma"],
        "H" + r["strongnumberx"], r["lang"] + r["morph"],
        "." + r["xml:id"][12] + ("h" if len(r["xml:id"]) > 13 else "")), hbo))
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
    for spec, hits in grc.report() + hbo.report():
        print(f"patch [{spec}] changed {hits} tokens" + ("  <-- matches nothing" if not hits else ""))
        bad += not hits
    bad += check_versification({".".join(v) for v in mine})
    sys.exit(1 if bad else 0)


def check_versification(orig_verses):
    """Every translation verse must land on existing original verses, and every original
    verse must be covered by each translation."""
    bad = 0
    for rdir in sorted((ROOT / "translations").glob("*")):
        vmap = Map(translation=rdir.name)
        covered, verses = set(), 0
        for path in sorted(rdir.glob("*/*.tsv")):
            with open(path, encoding="utf-8") as f:
                next(f)
                for line in f:
                    verses += 1
                    eng = line.split("\t", 1)[0]
                    targets = vmap.to_orig(eng)
                    missing = [t for t in targets if t not in orig_verses]
                    if missing:
                        bad += 1
                        print("NO ORIGINAL", rdir.name, eng, "->", missing)
                    covered.update(targets)
        uncovered = sorted(orig_verses - covered)
        bad += len(uncovered)
        print(f"{rdir.name}: {verses} verses map onto the original; "
              f"{len(uncovered)} original verses uncovered {uncovered[:5]}")
    return bad


if __name__ == "__main__":
    main()
