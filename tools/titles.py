#!/usr/bin/env python3
"""Write the titles that stand over the books: the SBL edition's for Greek, and for Hebrew
the names the books are traditionally known by.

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

The Hebrew text hands down no titles: its books are known by names, most of them the
book's own first words (בְּרֵאשִׁית, "in-beginning") or the name of the one it tells of.
titles/hbo.names.tsv, kept by hand, says for each book which words of our text its name
is, and this writes titles/hbo.tsv from it in the same shape as the Greek:

    book     gen
    name     the name as it is traditionally written, for the reader of the file
    at       the tokens of our text that are its words, in order: each is copied with its
             lemma and form ("text"), without the accents of chanting, which belong to
             the verse it stands in, and without what follows it there
    numeral  א or ב, where later custom divides one book in two
    ours     for a name our text has in no such form (תְּהִלִּים): the word, its Strong's
             number and its form, given there
"""
import collections
import re
import sys
import unicodedata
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


def hebrew():
    """titles/hbo.tsv from titles/hbo.names.tsv: the words of our text each name points at."""
    names = build.ROOT / "titles" / "hbo.names.tsv"
    chapters, rows, ours = {}, [], 0

    def token(ident):
        book, ch = ident.split(".")[:2]
        if (book, ch) not in chapters:
            path = build.ROOT / "text" / "hbo" / book_dir(book.upper()) / f"{int(ch):03d}.tsv"
            chapters[book, ch] = {t["id"]: t for t in build.read_tsv(path)}
        return chapters[book, ch][ident]

    def bare(text):
        return unicodedata.normalize("NFC", "".join(
            c for c in unicodedata.normalize("NFD", text)
            if not ("\u0591" <= c <= "\u05af") and c != "\u05bd"))

    for line in build.read_tsv(names):
        word, last, part = 0, None, 0
        ids = line["at"].split()
        for n, ident in enumerate(ids):
            t = token(ident)
            if ident.rsplit(".", 1)[0] != last:
                word, part, last = word + 1, 0, ident.rsplit(".", 1)[0]
            part += 1
            # Inside a word the text's own join is kept; what ends the word there is not.
            joined = n + 1 < len(ids) and ids[n + 1].rsplit(".", 1)[0] == last
            rows.append((f"{line['book']}.0.0.{word}.{part}", bare(t["text"]),
                         "+" if joined else "", t["lemma"], t["strong"], t["morph"], "text"))
        if line["ours"]:
            text, strong, morph = line["ours"].split()
            lemma = next(r["lemma"] for r in build.read_tsv(build.ROOT / "lexicon" / "hbo.tsv")
                         if r["strong"] == strong)
            word += 1
            rows.append((f"{line['book']}.0.0.{word}.1", text, "", lemma, strong, morph, "ours"))
            ours += 1
        if line["numeral"]:
            rows.append((f"{line['book']}.0.0.{word + 1}.1", line["numeral"], "", "", "", "NUM", ""))
    with open(build.ROOT / "titles" / "hbo.tsv", "w", encoding="utf-8", newline="") as f:
        f.write("id\ttext\tafter\tlemma\tstrong\tmorph\tby\n")
        for row in rows:
            f.write("\t".join(row) + "\n")
    print(f"titles/hbo.tsv: {len(rows)} tokens of {len({r[0].split('.')[0] for r in rows})} titles; "
          f"grammar given in the names file for {ours}")


def main():
    hebrew()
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
