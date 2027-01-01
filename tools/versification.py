"""Verse numbering. Token ids use the numbering of the original-language editions;
English translations use English numbering. versification/eng.tsv lists every verse where
the two differ, one pair per line; a verse that appears nowhere in it has the same number
in both. A blank `orig` means the English verse has no text in our original edition.

A translation that numbers a passage otherwise than the rest do has a file of its own,
versification/<translation>.tsv, in the same form; its lines are laid over the common ones."""
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Map:
    def __init__(self, name="eng", translation=None):
        self.to_orig_ = collections.defaultdict(list)
        self.to_eng_ = collections.defaultdict(list)
        self.read(ROOT / "versification" / f"{name}.tsv")
        own = ROOT / "versification" / f"{translation}.tsv"
        if translation and own.exists():
            self.read(own, over=True)

    def read(self, path, over=False):
        pairs = []
        with open(path, encoding="utf-8") as f:
            next(f)
            for line in f:
                pairs.append(line.rstrip("\n").split("\t"))
        if over:
            # What a translation's own file says of a verse replaces what was said of it.
            for eng, orig in pairs:
                self.to_orig_.pop(eng, None)
                self.to_eng_.pop(orig, None)
        for eng, orig in pairs:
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
