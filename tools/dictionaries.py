#!/usr/bin/env python3
"""Import the public dictionaries from raw/ into dictionaries/.

    tools/dictionaries.py

A dictionary entry is its author's account of a word. It is shown beside this
repository's gloss under its author's name and decides nothing here: no gloss is taken
from it. The sources, their pins and licenses are in sources.md.

Every file is one entry per line, sorted by its first column. Entry text keeps a little
markup: **bold** (a meaning the author sets apart), *italic*, and a literal backslash-n
where the source starts a new line.
"""
import csv
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "dictionaries"


def clean(text):
    """One line of plain text: entities resolved, runs of space joined, no markup characters of ours."""
    text = html.unescape(text).replace("*", "×").replace("\\", "/").replace("\t", " ")
    return re.sub(r"\s+", " ", text).strip()


def mark(text):
    """Turn the placeholder brackets into our markup, dropping any that hold nothing."""
    text = re.sub(r"«\s*»|‹\s*›", "", text)
    return text.replace("«", "**").replace("»", "**").replace("‹", "*").replace("›", "*").replace("␤", "\\n")


def tidy(text):
    """Tidy text that already holds our markup: spaces, and emphasis marks hugging their words."""
    text = re.sub(r"[ \t\r\f\v]+", " ", text.replace("\n", " "))
    text = re.sub(r" ?\\n ?", r"\\n", text)
    text = re.sub(r"(\\n)+", r"\\n", text)
    text = re.sub(r" +([,.;:)])", r"\1", text)
    return re.sub(r"^(\\n)+|(\\n)+$", "", text.strip()).strip()


def strong_id(lang, number, letter=""):
    return f"{lang}{int(number):04d}{letter}"


def write(name, header, rows):
    OUT.mkdir(exist_ok=True)
    rows = sorted(rows)
    with open(OUT / name, "w", encoding="utf-8", newline="\n") as f:
        f.write("\t".join(header) + "\n")
        for row in rows:
            assert all("\t" not in c and "\n" not in c for c in row), row
            f.write("\t".join(row) + "\n")
    print(f"{name}: {len(rows)} entries")


# ---------------------------------------------------------------- Strong, Greek

def strong_greek():
    text = (RAW / "strongs" / "strongsgreek.xml").read_text(encoding="utf-8")

    def inline(part):
        part = re.sub(r'<greek[^>]*unicode="([^"]*)"[^>]*/>', r"\1", part)
        part = re.sub(r'<strongsref language="(\w)\w*" strongs="(\d+)"/>',
                      lambda m: strong_id(m.group(1), m.group(2)), part)
        part = re.sub(r"<pronunciation[^>]*/>", "", part)
        return clean(re.sub(r"<[^>]+>", "", part))

    def field(entry, tag):
        m = re.search(rf"<{tag}>(.*?)</{tag}>", entry, flags=re.S)
        return inline(m.group(1)) if m else ""

    rows = []
    for number, entry in re.findall(r'<entry strongs="(\d+)">(.*?)</entry>', text, flags=re.S):
        head = re.search(r'<greek[^>]*unicode="([^"]*)" translit="([^"]*)"', entry)
        if not head:
            continue  # a number Strong left unused
        rows.append((strong_id("G", number), clean(head.group(1)), clean(head.group(2)),
                     field(entry, "strongs_derivation").rstrip(";"), field(entry, "strongs_def"),
                     re.sub(r"^:--\s*", "", field(entry, "kjv_def"))))
    write("strong.grc.tsv", ("strong", "lemma", "translit", "derivation", "definition", "kjv"), rows)


# ---------------------------------------------------------------- Strong, Hebrew

def strong_hebrew():
    text = (RAW / "hebrewlexicon" / "HebrewStrong.xml").read_text(encoding="utf-8")

    def inline(part):
        part = re.sub(r'<w[^>]*src="H(\d+)"[^>]*>[^<]*</w>', lambda m: strong_id("H", m.group(1)), part)
        part = re.sub(r"<def>(.*?)</def>", r"‹\1›", part, flags=re.S)
        part = clean(re.sub(r"<[^>]+>", "", part))
        return tidy(mark(part))

    def field(entry, tag):
        m = re.search(rf"<{tag}>(.*?)</{tag}>", entry, flags=re.S)
        return inline(m.group(1)) if m else ""

    rows = []
    for number, entry in re.findall(r'<entry id="H(\d+)">(.*?)</entry>', text, flags=re.S):
        head = re.search(r"<w ([^>]*)>([^<]*)</w>", entry)
        xlit = re.search(r'xlit="([^"]*)"', head.group(1))
        rows.append((strong_id("H", number), clean(head.group(2)), clean(xlit.group(1)) if xlit else "",
                     field(entry, "source").rstrip(";"), field(entry, "meaning"), field(entry, "usage")))
    write("strong.hbo.tsv", ("strong", "lemma", "translit", "derivation", "definition", "kjv"), rows)


# ---------------------------------------------------------------- Brown, Driver, Briggs

def bdb():
    index = (RAW / "hebrewlexicon" / "LexicalIndex.xml").read_text(encoding="utf-8")
    links, wanted = [], set()
    for entry in re.findall(r"<entry id=\"[^\"]*\">(.*?)</entry>", index, flags=re.S):
        xref = re.search(r"<xref([^>]*)/>", entry)
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', xref.group(1))) if xref else {}
        if not attrs.get("strong", "").isdigit() or "bdb" not in attrs:
            continue
        word = re.search(r"<w[^>]*>([^<]*)</w>", entry)
        pos = re.search(r"<pos>([^<]*)</pos>", entry)
        short = re.search(r"<def>([^<]*)</def>", entry)
        links.append((strong_id("H", attrs["strong"], attrs.get("aug", "")), attrs["bdb"],
                      clean(word.group(1)) if word else "", clean(pos.group(1)) if pos else "",
                      clean(short.group(1)) if short else ""))
        wanted.add(attrs["bdb"])
    write("bdb.index.hbo.tsv", ("strong", "bdb", "lemma", "class", "short"), set(links))

    text = (RAW / "hebrewlexicon" / "BrownDriverBriggs.xml").read_text(encoding="utf-8")
    rows = []
    for ident, entry in re.findall(r'<entry id="([^"]*)"[^>]*>(.*?)</entry>', text, flags=re.S):
        if ident not in wanted:
            continue
        entry = re.sub(r"<status[^>]*>.*?</status>|<page[^>]*/>|<page[^>]*>.*?</page>", "", entry, flags=re.S)
        entry = re.sub(r'<sense n="([^"]*)"[^>]*>', r"␤\1. ", entry)
        entry = re.sub(r"<sense[^>]*>", "␤", entry)
        entry = re.sub(r"<def>(.*?)</def>", r"«\1»", entry, flags=re.S)
        entry = re.sub(r"<(?:stem|pos|em)>(.*?)</(?:stem|pos|em)>", r"‹\1›", entry, flags=re.S)
        entry = clean(re.sub(r"<[^>]+>", "", entry))
        rows.append((ident, tidy(mark(entry))))
    write("bdb.hbo.tsv", ("bdb", "entry"), rows)


# ---------------------------------------------------------------- Dodson

def dodson():
    rows = []
    with open(RAW / "dodson" / "dodson.csv", encoding="utf-8", newline="") as f:
        reader = csv.reader(f, delimiter="\t")
        next(reader)
        for row in reader:
            if len(row) < 5 or not row[0].strip().isdigit():
                continue
            rows.append((strong_id("G", row[0]), clean(row[3]), clean(row[4])))
    write("dodson.grc.tsv", ("strong", "brief", "longer"), rows)


# ---------------------------------------------------------------- Abbott-Smith, by way of STEPBible

def abbott_smith():
    rows, seen = [], set()
    for line in (RAW / "step" / "TBESG.txt").read_text(encoding="utf-8-sig").split("\n"):
        cells = line.split("\t")
        if len(cells) < 8 or not re.fullmatch(r"G\d{4,5}", cells[0]):
            continue
        # The first line of a number is the word itself; later lines are its spellings, senses and names.
        if cells[0] in seen:
            continue
        seen.add(cells[0])
        entry = re.sub(r"<BR\s*/?>|<br\s*/?>", "␤", cells[7])
        entry = re.sub(r"<b>(.*?)</b>", r"«\1»", entry, flags=re.S)
        entry = re.sub(r"<i>(.*?)</i>", r"‹\1›", entry, flags=re.S)
        entry = clean(re.sub(r"<[^>]+>", "", entry)).replace("__", "")
        rows.append((cells[0], clean(cells[3]), clean(cells[6]), tidy(mark(entry))))
    write("abbott-smith.grc.tsv", ("strong", "lemma", "gloss", "entry"), rows)


def main():
    if not RAW.exists():
        sys.exit("raw/ is missing: fetch the sources listed in sources.md first")
    strong_greek()
    strong_hebrew()
    bdb()
    dodson()
    abbott_smith()


if __name__ == "__main__":
    main()
