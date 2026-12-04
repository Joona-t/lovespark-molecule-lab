#!/usr/bin/env python3
"""Check every quotation in the research reading notes against the saved full text it claims to come from.

    python3 research/check_quotes.py            # exit 1 if any quotation is not found in its source file

A note block names its source with a line containing `source file: research/sources/<key>.txt`; every following line of
the form `> "..."` is a quotation from that file, until the next `source file:` line. Whitespace is collapsed on both
sides (PDF text breaks lines anywhere) and typographic quotes, dashes and soft hyphens are folded, so only wording counts.
"""
import re, sys, unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
FOLD = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "−": "-", "­": "", " ": " ", "ﬁ": "fi", "ﬂ": "fl"})


def norm(s):
    s = unicodedata.normalize("NFKC", s).translate(FOLD)
    s = re.sub(r"(?<=[A-Za-z])-\s*\n\s*(?=[a-z])", "", s)   # a word hyphenated across a line break (not a table cell ending in "--")
    return re.sub(r"\s+", " ", s).strip().lower()


def main():
    bad = total = 0
    for notes in sorted(HERE.glob("READING-NOTES*.md")):
        src, text = None, ""
        for n, line in enumerate(notes.read_text().splitlines(), 1):
            m = re.search(r"source file:\s*`?(research/sources/[^\s`]+)`?", line)
            if m:
                src = HERE.parent / m.group(1)
                text = norm(src.read_text(errors="replace")) if src.exists() else ""
                if not src.exists():
                    print(f"MISSING SOURCE {notes.name}:{n}: {m.group(1)}"); bad += 1
                continue
            q = re.match(r'\s*>\s*"(.*)"\s*$', line)
            if not q:
                continue
            total += 1
            quote = norm(q.group(1))
            if src is None:
                print(f"NO SOURCE {notes.name}:{n}: {q.group(1)[:80]}"); bad += 1
            elif quote not in text and quote.replace("- ", "") not in text.replace("- ", ""):
                print(f"NOT FOUND {notes.name}:{n} in {src.name}: {q.group(1)[:110]}"); bad += 1
    print(f"{'QUOTES FAIL' if bad else 'QUOTES OK'}: {total} quotations checked, {bad} not found")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
