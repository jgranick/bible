"""Corrections to the source editions. patches/<lang>.tsv, one line per decision:

    where                      set                        note
    lemma=ἑαυτοῦ strong=G0848  lemma=αὐτός strong=G0846   why

`where` and `set` are space-separated column=value pairs over the token columns (id,
text, lemma, strong, morph). A line may name one token (id=jhn.1.1.5) or every token with
the given values. `text/` holds the patched result; tools/check.py confirms that the
source plus these patches equals `text/`, and reports any line that no longer matches
anything (the source may have fixed it)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _pairs(spec):
    return dict(item.split("=", 1) for item in spec.split(" ") if item)


class Patches:
    def __init__(self, lang):
        self.rules, self.hits = [], []
        path = ROOT / "patches" / f"{lang}.tsv"
        if path.exists():
            with open(path, encoding="utf-8") as f:
                next(f)
                for line in f:
                    where, change, _note = line.rstrip("\n").split("\t")
                    self.rules.append((_pairs(where), _pairs(change), where))
                    self.hits.append(0)

    def apply(self, token):
        """Change a token dict in place."""
        for n, (where, change, _) in enumerate(self.rules):
            if all(token.get(k) == v for k, v in where.items()):
                token.update(change)
                self.hits[n] += 1
        return token

    def report(self):
        return [(spec, hits) for (_, _, spec), hits in zip(self.rules, self.hits)]
