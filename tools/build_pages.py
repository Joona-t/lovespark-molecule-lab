#!/usr/bin/env python3
"""The three statement pages, made from the Markdown files that are their single source:

    CREDITS.md       -> credits.html
    PRIVACY.md       -> privacy.html
    ACCESSIBILITY.md -> accessibility.html

    python3 tools/build_pages.py           # write the pages
    python3 tools/build_pages.py --check   # exit 1 if a page is not what this script writes (tools/check_docs.py runs it)

The pages use the app's own stylesheet, theme and font (src/boot.js applies the saved choice, src/page.js wires the two
menus), the same strict security policy, and no inline script or style. Only the Markdown the three files use is
understood: headings, paragraphs, lists (nested by two spaces), **bold**, *italic*, `code`, [links](url) and bare
https:// addresses.
"""
import html, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = [("CREDITS.md", "credits.html", "Credits and sources"), ("PRIVACY.md", "privacy.html", "Privacy"), ("ACCESSIBILITY.md", "accessibility.html", "Accessibility")]
ISSUES = "https://github.com/Joona-t/lovespark-molecule-lab/issues/new/choose"


def code(raw):
    """A code span with a line-break chance (<wbr>) after each / , ? & = and before the dot of a file extension, so a long
    path or address breaks between its parts on a phone, never inside a word ("Co / nnectivitySMILES", ".jso / n": the
    0.4.0 screenshots). The CSS overflow-wrap stays only as the fallback for a single part wider than the line."""
    out = []
    for i, ch in enumerate(raw):
        if ch == "." and 0 < i and raw[i - 1].isalnum() and re.match(r"\.[A-Za-z]{2,5}\b", raw[i:]):
            out.append("<wbr>")
        out.append(html.escape(ch))
        if ch in "/,?&=" and i < len(raw) - 1:
            out.append("<wbr>")
    return "".join(out)


def inline(text):
    keep = []
    def stash(s):
        keep.append(s)
        return f"\x00{len(keep) - 1}\x00"
    text = re.sub(r"`([^`]+)`", lambda m: stash(f"<code>{code(m.group(1))}</code>"), text)
    text = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: stash(f'<a href="{html.escape(m.group(2))}">{html.escape(m.group(1))}</a>'), text)
    text = re.sub(r"https?://[^\s<>()]+[^\s<>().,;:]", lambda m: stash(f'<a href="{html.escape(m.group(0))}">{html.escape(m.group(0))}</a>'), text)
    text = html.escape(text, quote=False)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])", r"<em>\1</em>", text)
    return re.sub(r"\x00(\d+)\x00", lambda m: keep[int(m.group(1))], text)


def body(md):
    out, para, stack = [], [], []                    # stack: indent of each open list
    def flush():
        if para:
            out.append(f"<p>{inline(' '.join(para))}</p>")
            para.clear()
    def close(to=-1):
        while stack and stack[-1] > to:
            stack.pop()
            out.append("</li></ul>")
    for raw in md.split("\n"):
        line = raw.rstrip()
        m = re.match(r"^(\s*)- (.*)$", line)
        if not line.strip():
            flush()
            continue
        if line.startswith("#"):
            flush(); close()
            level = len(line) - len(line.lstrip("#"))
            out.append(f"<h{level}>{inline(line[level:].strip())}</h{level}>")
        elif m:
            flush()
            indent = len(m.group(1))
            if not stack or indent > stack[-1]:
                out.append("<ul>"); stack.append(indent)
            else:
                close(indent)
                out.append("</li>")
            out.append(f"<li>{inline(m.group(2))}")
        elif stack and raw.startswith(" "):
            out[-1] += " " + inline(line.strip())   # a list item continued on the next line
        else:
            close()
            para.append(line.strip())
    flush(); close()
    return "\n".join(out)


def page(md_name, title):
    md = (ROOT / md_name).read_text()
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; worker-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'">
<meta name="referrer" content="no-referrer">
<meta name="description" content="Molecule Lab: {html.escape(title.lower())}.">
<title>{html.escape(title)} · Molecule Lab</title>
<script src="src/boot.js"></script>
<link rel="stylesheet" href="styles.css">
</head>
<body class="page">
<!-- made by tools/build_pages.py from {md_name}; edit that file, not this one -->
<a class="skip" href="#main">Skip to the text</a>
<header class="top">
  <div class="brand">
    <img src="assets/mascot.png" alt="" width="58" height="58">
    <div>
      <p class="kicker">LoveSpark</p>
      <p class="brand-name"><a href="index.html">Molecule Lab</a></p>
    </div>
  </div>
  <div class="prefs">
    <label class="pref"><span>Theme</span>
      <select id="theme">
        <option value="kr-seoul">Seoul Y2K</option><option value="kr-gingham">Gingham Sticker</option>
        <option value="kr-holo">Holo Mochi</option><option value="kr-neon">Neon Usagi</option>
      </select>
    </label>
    <label class="pref"><span>Font</span>
      <select id="font">
        <option value="">Theme font</option><option value="dyslexic">OpenDyslexic</option>
        <option value="atkinson">Atkinson Hyperlegible</option>
      </select>
    </label>
  </div>
</header>
<main class="wrap page-wrap" id="main" tabindex="-1">
<article class="card prose">
<p><a href="index.html">Back to Molecule Lab</a></p>
{body(md)}
</article>
</main>
<footer class="foot">
  <ul class="foot-links">
    <li><a href="index.html">Molecule Lab</a></li>
    <li><a href="credits.html">Credits and sources</a></li>
    <li><a href="privacy.html">Privacy</a></li>
    <li><a href="accessibility.html">Accessibility</a></li>
    <li><a href="{ISSUES}" target="_blank" rel="noopener noreferrer">Report a problem<span class="sr"> (opens in a new tab)</span></a></li>
  </ul>
</footer>
<script src="src/page.js" defer></script>
</body>
</html>
"""


if __name__ == "__main__":
    bad = []
    for md_name, out_name, title in PAGES:
        text = page(md_name, title)
        out = ROOT / out_name
        if "--check" in sys.argv:
            if not out.exists() or out.read_text() != text:
                bad.append(out_name)
        else:
            out.write_text(text)
            print(f"wrote {out_name}")
    if bad:
        sys.exit(f"not what tools/build_pages.py writes from their Markdown: {', '.join(bad)}. Run it and commit the result")
    if "--check" in sys.argv:
        print("PAGES OK: credits.html, privacy.html and accessibility.html match their Markdown")
