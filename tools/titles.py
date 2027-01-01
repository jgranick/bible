#!/usr/bin/env python3
"""Import the titles the SBL edition sets over its books.

    tools/titles.py

Our Greek New Testament is the SBL edition (text/grc), taken from a source that keeps its
words and not its titles. The edition's own files hold them. This writes them to
titles/grc.tsv, one line per word of a title, in the shape of text/ so that the build
glosses a title by the rules it glosses any other words by:

    id      jhn.0.0.1: the book, then chapter 0 and verse 0 (before its text), then the word
    text    the word as the edition prints it: in capitals, with no accents
    after   what follows it besides a space (nothing, in a title)
    lemma, strong, morph   as in text/
    by      where the grammar is from: "text" or "ours" (below); empty for a numeral

A title is a label from the copying tradition, not part of what was written: the oldest
copies have them, and the authors did not. They are kept in a layer of their own for that
reason, and only head a book's first page.

The edition gives a title's words and no grammar. A word that stands in our text in the
same letters, in the case a title has it in, takes the lemma and the form of that word
there ("text"). The case is what the grammar of a title settles: the accusative after
ΚΑΤΑ and ΠΡΟΣ; the genitive for a name standing alone (ΙΑΚΩΒΟΥ, "of Jacob") and after a
noun (ΑΠΟΚΑΛΥΨΙΣ ΙΩΑΝΝΟΥ); the nominative for that noun. A word our text never has in that
form is given its lemma and form here (OURS), and says so in "by".

The letters Α, Β, Γ after a title number the letters to one people or by one writer. They
have no lemma; the build prints them as 1, 2, 3.
"""
import collections
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402
from books import BOOKS, book_dir  # noqa: E402
from paragraphs import FILES, RAW, fold  # noqa: E402

OUT = build.ROOT / "titles" / "grc.tsv"
NUMERALS = {"Α": "1", "Β": "2", "Γ": "3"}
GOVERNING = {"κατα", "προς"}

# Words of a title that our text never has in the title's form: the lemma, and the number
# and gender of the form (the case is the title's). The word class and Strong's number are
# those the lemma has in our text.
OURS = {
    "ΛΟΥΚΑΝ": ("Λουκᾶς", "SM"),
    "ΠΡΑΞΕΙΣ": ("πρᾶξις", "PF"),
    "ΚΟΡΙΝΘΙΟΥΣ": ("Κορίνθιος", "PM"),
    "ΓΑΛΑΤΑΣ": ("Γαλάτης", "PM"),
    "ΕΦΕΣΙΟΥΣ": ("Ἐφέσιος", "PM"),
    "ΦΙΛΙΠΠΗΣΙΟΥΣ": ("Φιλιππήσιος", "PM"),
    "ΚΟΛΟΣΣΑΕΙΣ": ("Κολοσσαεύς", "PM"),
    "ΘΕΣΣΑΛΟΝΙΚΕΙΣ": ("Θεσσαλονικεύς", "PM"),
    "ΦΙΛΗΜΟΝΑ": ("Φιλήμων", "SM"),
}
# A lemma our text does not have at all: its Strong's number and word class.
ABSENT = {"Κολοσσαεύς": ("G2858", "N")}


def our_forms():
    """Folded word -> how often our text has it as each (lemma, strong, morph); and
    lemma -> how often as each (strong, word class)."""
    forms = collections.defaultdict(collections.Counter)
    lemmas = collections.defaultdict(collections.Counter)
    for lang, path in build.chapter_files():
        if lang != "grc":
            continue
        for t in build.read_tsv(path):
            lemma = build.lex_key("grc", t)
            forms[fold(t["text"])][lemma, t["strong"], t["morph"]] += 1
            lemmas[lemma][t["strong"], t["morph"].split("-")[0]] += 1
    return forms, lemmas


def cases(words):
    """The case of each word of a title, "PREP" for what governs one."""
    if fold(words[0]) in GOVERNING:
        return ["PREP"] + ["A"] * (len(words) - 1)
    return ["G"] if len(words) == 1 else ["N"] + ["G"] * (len(words) - 1)


def main():
    forms, lemmas = our_forms()
    rows, ours = [], []
    for code, _ in BOOKS:
        if code not in FILES:
            continue
        source = (RAW / f"{FILES[code]}.xml").read_text(encoding="utf-8-sig")
        title = re.search(r"<title>([^<]*)</title>", source).group(1).split()
        words = [w for w in title if w not in NUMERALS or len(title) == 1]
        for n, (word, case) in enumerate(zip(title, cases(words) + [""]), 1):
            ident = f"{code.lower()}.0.0.{n}"
            if n > len(words):
                rows.append((ident, word, "", "", "", "NUM", ""))
                continue
            seen = [(count, key) for key, count in forms[fold(word)].items()
                    if (key[2] == "PREP" if case == "PREP"
                        else re.search(rf"-{case}[SP][MFN]", key[2]))]
            if seen:
                lemma, strong, morph = max(seen)[1]
                rows.append((ident, word, "", lemma, strong, morph, "text"))
                continue
            if word not in OURS:
                sys.exit(f"{ident} {word}: not in our text as {case}, and not in OURS")
            lemma, form = OURS[word]
            strong, kind = (max((c, k) for k, c in lemmas[lemma].items())[1]
                            if lemma in lemmas else ABSENT[lemma])
            rows.append((ident, word, "", lemma, strong, f"{kind}-{case}{form}", "ours"))
            ours.append(f"{word} {lemma} {kind}-{case}{form}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as f:
        f.write("id\ttext\tafter\tlemma\tstrong\tmorph\tby\n")
        for row in rows:
            f.write("\t".join(row) + "\n")
    print(f"titles/grc.tsv: {len(rows)} words of {len({r[0].split('.')[0] for r in rows})} titles; "
          f"grammar given here for {len(ours)}:")
    for line in ours:
        print("  " + line)


if __name__ == "__main__":
    main()
