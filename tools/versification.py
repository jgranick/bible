"""Verse numbering. Token ids use the numbering of the original-language editions;
English translations use English numbering. versification/eng.tsv lists every verse where
the two differ, one pair per line; a verse that appears nowhere in it has the same number
in both. A blank `orig` means the English verse has no text in our original edition."""
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Map:
    def __init__(self, name="eng"):
        self.to_orig_ = collections.defaultdict(list)
        self.to_eng_ = collections.defaultdict(list)
        with open(ROOT / "versification" / f"{name}.tsv", encoding="utf-8") as f:
            next(f)
            for line in f:
                eng, orig = line.rstrip("\n").split("\t")
                if orig:
                    self.to_orig_[eng].append(orig)
                    self.to_eng_[orig].append(eng)
                else:
                    self.to_orig_[eng] = []

    def to_orig(self, eng):
        """Original verse ids covered by an English verse id (possibly none)."""
        if eng in self.to_orig_:
            return self.to_orig_[eng]
        return [] if eng in self.to_eng_ else [eng]

    def to_eng(self, orig):
        """English verse ids covering an original verse id."""
        if orig in self.to_eng_:
            return self.to_eng_[orig]
        return [] if orig in self.to_orig_ else [orig]
