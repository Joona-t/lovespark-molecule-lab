#!/usr/bin/env python3
"""The docs gate: the facts listed below are read from the code and the data and compared with what the documents say.
It compares only these; a sentence it does not list is not checked. Offline, no browser, a second or two.

    python3 tools/check_docs.py         # exit 1 and one line per wrong fact, each with the file and value to write

What it compares (the "current" documents are CURRENT below; the logs of past versions, BUGS_AND_ITERATIONS.md,
CHANGELOG.md and docs/AUDIT-*.md, keep the numbers of their day and are not swept):
  1. Counts. Every "N page states", "N statement pages", "N unit tests", "N mutants", "N of the M elements",
     "N of the M have one" (built-in molecules with a PubChem 3D record) and "N computed 3D conformers" in a current
     document, against: the STATES list in tools/check_layout.py, the PAGES list in tools/build_pages.py, the tests
     `node --test` runs in tests/, the MUTANTS list in tools/mutants.py, data/elements.json and data/library.json. Some
     must be stated at all (README: states, tests, mutants and the element and salt counts; the conformance report:
     states and statement pages; CREDITS.md: the PubChem 3D records).
  2. PubChem requests. Every request shape the page can make (each argument of pug() in src/*.js, with constants,
     `+`, template parts, ternaries and the callers of the function it is in followed through) is written out in
     PRIVACY.md and CREDITS.md, and every shape they write out is one the code makes; the build's shapes
     (tools/build_data.py) are in CREDITS.md too. Placeholders (`<the name>`, `${cid}`) compare as one wildcard. No
     fetch() in src/ may take an address this check cannot follow, and the PubChem address may appear only in PUG.
  3. Storage. The localStorage keys the code reads or writes (src/*.js), the IndexedDB database names it opens and the
     Cache Storage name sw.js uses are each named in PRIVACY.md, and PRIVACY.md names no `ml-` key the code does not
     use. No cookie and no sessionStorage in src/ (PRIVACY.md says there are none).
  4. Security policy. The connect-src hosts of index.html's Content-Security-Policy are exactly the places PRIVACY.md,
     SECURITY.md and README.md say the policy allows connections to; every page (index.html and the three statement
     pages) has <meta name="referrer" content="no-referrer"> while PRIVACY.md and README.md say the page sends no Referer.
     Every page's policy has worker-src 'self' (0.5.0), and every new Worker( in src/ starts a module of src/ by
     new URL('./x.js', import.meta.url) with { type: 'module' }. A fetch() of a file beside its module (the same form) is
     a request to this site, not PubChem, and is followed by the offline check (9).
  5. Versions: package.json, data/version.json, sw.js, CITATION.cff, the top of CHANGELOG.md and the version the
     statement pages describe all agree; data/version.json's repository is package.json's repository address.
  6. Relative links in every Markdown and HTML file (except research notes and vendored code) point at files that exist.
  7. README commands: every script a README command runs exists, and every option and variable it passes is one the
     script reads.
  8. The generated files are current: tools/build_pages.py --check (the statement pages) and
     tools/geometry_check.py --check (docs/GEOMETRY-CHECK.md).
  9. The offline copy: every file in sw.js's SHELL exists, and every file a page loads is in it: the pages' scripts,
     stylesheets and images, the modules they import (followed through), the fonts styles.css names and the data files
     the app fetches. 0.4.0 left src/page.js out, and the statement pages opened offline without it (BUG-066).
     Files named by new URL('./x', import.meta.url) (the generator's worker and OpenChemLib's resources) are followed too.
  The counts (1) include the generator's fixed set: "N fixed SMILES (P drawn, R refused" in README.md is
  tools/reference/generator-set.json's entries and locked counts (0.5.0).
"""
import ast, json, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
bad = []
CURRENT = ["README.md", "ACCESSIBILITY.md", "PRIVACY.md", "CREDITS.md", "SECURITY.md", "CONTRIBUTING.md", "MOLECULE-LAB-ROADMAP.md",
           "PRE-PUBLIC-CHECKLIST.md", "docs/ACCESSIBILITY-CONFORMANCE.md", "fonts/SOURCES.md"]


def fail(what):
    bad.append(what)


def read(p):
    return (ROOT / p).read_text()


readme = read("README.md")

# 1. counts ------------------------------------------------------------------------------------------------------------
elements = json.loads(read("data/elements.json"))["elements"]
lattices = json.loads(read("data/lattices.json"))["lattices"]
library = json.loads(read("data/library.json"))["compounds"]
none = [e for e in elements if (e.get("form") or {}).get("kind") == "none"]
why = lambda w: sum(1 for e in none if e["form"].get("why") == w)
salts = sum(1 for l in lattices if l["type"] in ("rocksalt", "cscl", "zincblende"))
with3d = sum(1 for c in library.values() if c.get("origin") == "pubchem-3d")

layout = read("tools/check_layout.py")
try:
    states_block = layout[layout.index("\nSTATES = [") : layout.index("\n]\n", layout.index("\nSTATES = ["))]
    states = len(re.findall(r'^    \("[a-z0-9-]+",', states_block, re.M))
except ValueError:
    states = 0
if not states:
    fail("tools/check_layout.py: no STATES list found: the state count has gone blind (update this check)")
pages = len(re.findall(r'\("[A-Z]+\.md", "[a-z]+\.html"', read("tools/build_pages.py")))


def list_length(path, name):
    """len() of a module-level list literal, read without running the module."""
    for node in ast.parse(read(path)).body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
            if isinstance(node.value, (ast.List, ast.Tuple)):
                return len(node.value.elts)
    return 0


mutants = list_length("tools/mutants.py", "MUTANTS")
if not mutants:
    fail("tools/mutants.py: no MUTANTS list found: the mutant count has gone blind (update this check)")
test_files = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "tests").glob("*.test.mjs"))
tests = 0
if not shutil.which("node"):
    fail("node is not installed: the unit-test count cannot be read (it is what `node --test` reports)")
else:
    r = subprocess.run(["node", "--test", "--test-reporter=tap", *test_files], cwd=ROOT, capture_output=True, text=True)
    m = re.search(r"^# tests (\d+)", r.stdout, re.M)
    tests = int(m.group(1)) if m else 0
    if not tests:
        fail("`node --test` reported no test count: the unit-test count has gone blind")

# the generator's fixed set (0.5.0): how many SMILES, how many drawn and refused, as locked by tools/check_generator.mjs --lock
gen_set = json.loads(read("tools/reference/generator-set.json"))
gen_n, gen_pass, gen_refused = len(gen_set["entries"]), gen_set["counts"]["pass"], gen_set["counts"]["refused"]
if gen_n != gen_pass + gen_refused or sum(1 for e in gen_set["entries"] if e.get("expect") == "pass") != gen_pass:
    fail("tools/reference/generator-set.json: its locked counts do not add up to its entries: run node tools/check_generator.mjs --set --lock")
# (pattern, the number each group must be, what it counts, where that number comes from)
COUNTS = [
    (r"(\d+) fixed SMILES \((\d+) drawn, (\d+) refused", [gen_n, gen_pass, gen_refused], "fixed SMILES, drawn and refused", "tools/reference/generator-set.json"),
    (r"(\d[\d,]*) page states", [states], "page states", "the STATES list in tools/check_layout.py"),
    (r"(\d+) statement pages", [pages], "statement pages", "PAGES in tools/build_pages.py"),
    (r"(\d[\d,]*) unit tests", [tests], "unit tests", "the tests `node --test tests/*.test.mjs` runs"),
    (r"(\d[\d,]*) mutants", [mutants], "mutants", "the MUTANTS list in tools/mutants.py"),
    (r"(\d+) of the (\d+) elements", [len(none), len(elements)], "elements with no pure-element view, of all elements", "data/elements.json"),
    (r"(\d+) of the (\d+) have one", [with3d, len(library)], "built-in molecules with a PubChem 3D record, of all built-in molecules", "data/library.json (origin pubchem-3d)"),
    (r"(\d+) computed 3D conformers", [with3d], "built-in PubChem 3D conformers", "data/library.json (origin pubchem-3d)"),
    (r"(\d+) (?:of them nothing is known|with nothing known)", [why("unknown")], "elements with nothing known about the solid", "data/elements.json"),
    (r"(\d+) (?:have|with) a crystal type the lab does not draw", [why("complex")], "elements with a crystal type not drawn", "data/elements.json"),
    (r"(\d+) salts have lattice data", [salts], "salts with lattice data", "data/lattices.json"),
]
# documents that must state a count, so that deleting the sentence is caught as well as changing it
REQUIRED = {"README.md": ["page states", "unit tests", "mutants", "fixed SMILES, drawn and refused", "elements with no pure-element view, of all elements",
                          "elements with nothing known about the solid", "elements with a crystal type not drawn", "salts with lattice data"],
            "docs/ACCESSIBILITY-CONFORMANCE.md": ["page states", "statement pages"],
            "CREDITS.md": ["built-in molecules with a PubChem 3D record, of all built-in molecules"]}
counted = 0
for doc in CURRENT:
    if not (ROOT / doc).exists():
        continue
    text = read(doc)
    for pattern, actual, what, source in COUNTS:
        found = list(re.finditer(pattern, text))
        if not found and what in REQUIRED.get(doc, []):
            fail(f"{doc}: no sentence states the number of {what} (looked for /{pattern}/). Fix: state it ({', '.join(map(str, actual))}, from {source})")
        for m in found:
            counted += 1
            said = [int(g.replace(",", "")) for g in m.groups()]
            if said != actual:
                line = text.count("\n", 0, m.start()) + 1
                fail(f"{doc}:{line} says \"{m.group(0)}\"; {source} gives {' of '.join(map(str, actual))} {what}. "
                     f"Fix: write {' and '.join(map(str, actual))} in {doc} at line {line}")

# 2. PubChem requests --------------------------------------------------------------------------------------------------
PUG_HOST = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/"


def split_top(expr, sep):
    """Split expr on sep where it is not inside brackets, quotes or a template literal."""
    parts, depth, quote, cur, i = [], 0, None, "", 0
    while i < len(expr):
        ch = expr[i]
        if quote:
            if ch == "\\":
                cur += expr[i:i + 2]; i += 2; continue
            if ch == quote:
                quote = None
            elif quote == "`" and expr.startswith("${", i):
                j, d = i + 2, 1
                while j < len(expr) and d:
                    d += {"{": 1, "}": -1}.get(expr[j], 0); j += 1
                cur += expr[i:j]; i = j; continue
        elif ch in "'\"`":
            quote = ch
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif depth == 0 and expr.startswith(sep, i):
            parts.append(cur); cur = ""; i += len(sep); continue
        cur += ch; i += 1
    parts.append(cur)
    return [x.strip() for x in parts]


def call_args(text, name):
    """(argument text, offset) of every call name(...) in text, whole arguments only."""
    out = []
    for m in re.finditer(r"(?<![\w.])" + re.escape(name) + r"\(", text):
        i, d = m.end(), 1
        while i < len(text) and d:
            d += {"(": 1, ")": -1}.get(text[i], 0); i += 1
        out.append((text[m.end():i - 1], m.start()))
    return out


def enclosing_function(text, at):
    """The name and parameters of the innermost `function name(params)` that starts before offset at."""
    best = None
    for m in re.finditer(r"function\s+(\w+)\s*\(([^)]*)\)", text[:at]):
        best = (m.group(1), [x.strip() for x in m.group(2).split(",") if x.strip()])
    return best


def shapes(expr, text, at, seen=()):
    """Every string expr can be, with what cannot be known written as *. Follows consts, parameters and ternaries."""
    expr = expr.strip()
    if expr.startswith("(") and expr.endswith(")") and len(split_top(expr[1:-1], ",")) == 1:
        expr = expr[1:-1].strip()
    q = split_top(expr, "?")
    if len(q) == 2:
        alt = split_top(q[1], ":")
        if len(alt) == 2:
            return shapes(alt[0], text, at, seen) | shapes(alt[1], text, at, seen)
    parts = split_top(expr, "+")
    if len(parts) > 1:
        out = {""}
        for part in parts:
            out = {a + b for a in out for b in shapes(part, text, at, seen)}
        return out
    if re.fullmatch(r"'[^']*'|\"[^\"]*\"", expr):
        return {expr[1:-1]}
    if expr.startswith("`") and expr.endswith("`"):
        out = {""}
        for lit, sub in re.findall(r"([^$]*(?:\$(?!\{)[^$]*)*)(?:\$\{((?:[^{}]|\{[^{}]*\})*)\})?", expr[1:-1]):
            out = {a + lit for a in out}
            if sub:
                out = {a + b for a in out for b in shapes(sub, text, at, seen)}
        return out
    if re.fullmatch(r"[A-Za-z_]\w*", expr) and expr not in seen:
        const = list(re.finditer(r"(?:const|let)\s+" + expr + r"\s*=\s*([^;\n]+)", text[:at]))
        if const:
            return shapes(const[-1].group(1), text, const[-1].start(), seen + (expr,))
        fn = enclosing_function(text, at)
        if fn and expr in fn[1]:
            k = fn[1].index(expr)
            out = set()
            for args, where in call_args(text, fn[0]):
                if text[max(0, where - 9):where].strip().endswith("function"):
                    continue
                a = split_top(args, ",")
                if k < len(a):
                    out |= shapes(a[k], text, where, seen + (expr,))
            return out or {"*"}
    return {"*"}


def code_only(text):
    """JavaScript with its comments blanked out (strings, templates and regular expressions kept), same length."""
    out, i, quote = list(text), 0, None
    while i < len(text):
        ch = text[i]
        if quote:
            if ch == "\\":
                i += 2; continue
            if ch == quote or (ch == "\n" and quote != "`"):
                quote = None
        elif ch in "'\"`":
            quote = ch
        elif text.startswith("//", i):
            j = text.find("\n", i)
            j = len(text) if j < 0 else j
            out[i:j] = " " * (j - i); i = j; continue
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            j = len(text) if j < 0 else j + 2
            out[i:j] = [c if c == "\n" else " " for c in text[i:j]]; i = j; continue
        i += 1
    return "".join(out)


def norm(shape):
    """A request as the documents write it: the part after .../rest/pug/, every unknown part one *."""
    shape = shape.replace(PUG_HOST, "").replace("https://pubchem.ncbi.nlm.nih.gov/rest/pug", "").lstrip("/")
    shape = re.sub(r"<[^<>]*>", "*", shape)
    return re.sub(r"\*+", "*", shape)


page_req = set()
for f in sorted((ROOT / "src").glob("*.js")):
    text = code_only(f.read_text())
    rel = f"src/{f.name}"
    for line_no, line in enumerate(text.splitlines(), 1):
        if "pubchem.ncbi.nlm.nih.gov/rest" in line and not re.match(r"\s*const PUG = ", line):
            fail(f"{rel}:{line_no} names the PubChem request address outside PUG: this check follows requests only through PUG and pug()")
    for args, at in call_args(text, "fetch"):
        first = split_top(args, ",")[0]
        # a file of this site, beside the module (0.5.0: the generator worker's OpenChemLib resources): never PubChem,
        # and the offline check (9) follows it into sw.js's SHELL
        if re.fullmatch(r"new URL\('\.{1,2}/[\w./-]+', import\.meta\.url\)", first):
            continue
        if first not in ("url", "u"):
            fail(f"{rel}: fetch({first}) is a request this check cannot follow: send PubChem requests through pug(), or teach this check")
    for args, at in call_args(text, "pug"):
        if text[max(0, at - 9):at].strip().endswith("function"):
            continue
        page_req |= {norm(x) for x in shapes(split_top(args, ",")[0], text, at)}
build = read("tools/build_data.py")
build_req = set()
for m in re.finditer(r'get\(f"(\{PUG\}[^"]*)"', build):
    build_req.add(norm(re.sub(r"\{PUG\}", "", re.sub(r"\{(?!PUG\})[^{}]*\}", "*", m.group(1)))))
if not page_req or not build_req:
    fail("no PubChem request found in src/ or tools/build_data.py: this check has gone blind")
DOC_REQ = re.compile(r"`((?:compound|periodictable)/[^`]*)`")
for doc, want in (("PRIVACY.md", page_req), ("CREDITS.md", page_req | build_req)):
    named = {norm(x) for x in DOC_REQ.findall(read(doc))}
    for r_ in sorted(want - named):
        fail(f"{doc} does not write out the request {r_} that the code makes. Fix: add `{r_.replace('*', '<…>')}` to {doc}")
    for r_ in sorted(named - want):
        fail(f"{doc} writes out the request {r_}, which the code does not make. Fix: remove it from {doc}, or make the code agree")

# 3. storage -----------------------------------------------------------------------------------------------------------
privacy = read("PRIVACY.md")
src_all = "".join((ROOT / "src" / f).read_text() for f in sorted(x.name for x in (ROOT / "src").glob("*.js")))
keys = set(re.findall(r"(?:localStorage\.(?:getItem|setItem|removeItem)|\bsave)\(\s*'([^']+)'", src_all))
if not keys:
    fail("no localStorage key found in src/: the storage check has gone blind")
said_keys = set(re.findall(r"`(ml-[\w-]+)`", privacy))
for k in sorted(keys - said_keys):
    fail(f"src/ keeps the localStorage key {k}, which PRIVACY.md does not name. Fix: add `{k}` to PRIVACY.md's list of choices")
for k in sorted(said_keys - keys):
    fail(f"PRIVACY.md names the key {k}, which no code in src/ reads or writes. Fix: remove it from PRIVACY.md")
dbs = set(re.findall(r"indexedDB\.open\(\s*'([^']+)'", src_all))
if not dbs:
    fail("no indexedDB.open() found in src/: the storage check has gone blind")
for d in sorted(dbs):
    if f"the database `{d}`" not in privacy:
        fail(f"src/ opens the IndexedDB database {d}, which PRIVACY.md does not name. Fix: write \"the database `{d}`\" in PRIVACY.md")
for d in sorted(set(re.findall(r"the database `([^`]+)`", privacy)) - dbs):
    fail(f"PRIVACY.md names the IndexedDB database {d}, which src/ never opens. Fix: remove it from PRIVACY.md")
cache = re.search(r"const CACHE = `([^`]+)`", read("sw.js"))
cache_name = cache.group(1).replace("${VERSION}", "<version>") if cache else None
if not cache_name or f"`{cache_name}`" not in privacy:
    fail(f"sw.js names its cache {cache_name}, and PRIVACY.md does not say so. Fix: write `{cache_name}` in PRIVACY.md")
for api in ("document.cookie", "sessionStorage"):
    if api in src_all:
        fail(f"src/ uses {api}, and PRIVACY.md says the page keeps only localStorage, IndexedDB and Cache Storage. Fix: name it in PRIVACY.md, or remove it")

# 4. security policy ---------------------------------------------------------------------------------------------------
index = read("index.html")
csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', index)
directives = {d.split()[0]: d.split()[1:] for d in csp.group(1).split(";") if d.strip()} if csp else {}
connect = set(directives.get("connect-src", directives.get("default-src", [])))
if not connect:
    fail("index.html: no Content-Security-Policy connect-src found: the policy check has gone blind")
PLACES = {"its own site": "'self'", "PubChem": "https://pubchem.ncbi.nlm.nih.gov"}   # how the documents name each source
for doc in ("PRIVACY.md", "SECURITY.md", "README.md"):
    m = re.search(r"connections only to ([^.;]+)", read(doc))
    if not m:
        fail(f"{doc}: no sentence says where the security policy allows connections (looked for \"connections only to\")")
        continue
    named = [x.strip() for x in re.split(r",| and ", m.group(1).replace(" and to ", " and ")) if x.strip()]
    named = [re.sub(r"^to ", "", x) for x in named]
    unknown = [x for x in named if x not in PLACES]
    if unknown:
        fail(f"{doc} says the policy allows connections to {', '.join(unknown)}, a place this check does not know. Fix: add it to PLACES in tools/check_docs.py")
    hosts = {PLACES[x] for x in named if x in PLACES}
    for h in sorted(connect - hosts):
        fail(f"index.html's connect-src allows {h}, and {doc} does not say so (it says: {m.group(1)}). Fix: remove {h} from the policy, or name it in {doc}")
    for h in sorted(hosts - connect):
        fail(f"{doc} says the policy allows connections to {h}; index.html's connect-src does not. Fix: make them agree")
# the generator's worker (0.5.0): every page's policy says where a worker may come from, and only this site's own files
for page in ("index.html", "credits.html", "privacy.html", "accessibility.html"):
    m = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', read(page))
    d = {x.split()[0]: x.split()[1:] for x in m.group(1).split(";") if x.strip()} if m else {}
    if d.get("worker-src") != ["'self'"]:
        fail(f"{page}: the Content-Security-Policy's worker-src is {d.get('worker-src')}, not 'self'. Fix: worker-src 'self' "
             f"({'tools/build_pages.py writes it for the statement pages' if page != 'index.html' else 'in the head of index.html'})")
for f in sorted((ROOT / "src").glob("*.js")):
    for w in re.findall(r"new Worker\((.*?)\);", code_only(f.read_text())):
        if not re.fullmatch(r"new URL\('\./[\w-]+\.js', import\.meta\.url\), \{ type: 'module' \}", w):
            fail(f"src/{f.name}: new Worker({w}) does not start a module from this site's src/ (new URL('./x.js', import.meta.url), {{ type: 'module' }})")
if re.search(r"sends no `?Referer`?", privacy) or re.search(r"sends no `?Referer`?", readme):
    for page in ("index.html", "credits.html", "privacy.html", "accessibility.html"):
        if '<meta name="referrer" content="no-referrer">' not in read(page):
            fail(f"{page} has no <meta name=\"referrer\" content=\"no-referrer\">, and PRIVACY.md and README.md say the page sends no Referer. "
                 f"Fix: put the line back ({'tools/build_pages.py writes it for the statement pages' if page != 'index.html' else 'in the head of index.html'})")

# 5. versions ----------------------------------------------------------------------------------------------------------
version = json.loads(read("package.json"))["version"]
found = {
    "data/version.json": json.loads(read("data/version.json"))["version"],
    "sw.js": (re.search(r"VERSION = '([^']+)'", read("sw.js")) or [None, None])[1],
    "CITATION.cff": (re.search(r"^version: (\S+)", read("CITATION.cff"), re.M) or [None, None])[1],
    "CHANGELOG.md": (re.search(r"^## (\d+\.\d+\.\d+)", read("CHANGELOG.md"), re.M) or [None, None])[1],
    "PRIVACY.md": (re.search(r"describes version (\d+\.\d+\.\d+)", read("PRIVACY.md")) or [None, None])[1],
    "ACCESSIBILITY.md": (re.search(r"version (\d+\.\d+\.\d+)", read("ACCESSIBILITY.md")) or [None, None])[1],
}
for where, v in found.items():
    if v != version:
        fail(f"{where} gives version {v}; package.json gives {version}. Fix: write {version} in {where}")
repo = re.sub(r"^git\+|\.git$", "", json.loads(read("package.json"))["repository"]["url"])
if json.loads(read("data/version.json")).get("repository") != repo:
    fail(f"data/version.json gives repository {json.loads(read('data/version.json')).get('repository')}; package.json gives {repo}. Fix: run tools/build_data.py --offline")

# 6. relative links ----------------------------------------------------------------------------------------------------
tracked = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
docs = [p for p in tracked if p.endswith((".md", ".html")) and not p.startswith(("research/", "vendor/", "tools/vendor/", "tools/reference/"))]
for p in docs:
    text = read(p)
    links = re.findall(r"\]\(([^)\s]+)\)", text) if p.endswith(".md") else re.findall(r'(?:href|src)="([^"]+)"', text)
    for link in links:
        if re.match(r"^[a-z]+:|^#|^//", link):
            continue
        target = (ROOT / p).parent / link.split("#")[0].split("?")[0]
        if not target.exists():
            fail(f"{p}: the link {link} points at nothing")

# 7. README commands ---------------------------------------------------------------------------------------------------
for block in re.findall(r"```sh\n(.*?)```", readme, re.S):
    for line in block.splitlines():
        cmd = line.split("#")[0].strip()
        if not cmd:
            continue
        if cmd.startswith("node --test"):
            if not list(ROOT.glob(cmd.split()[-1])):
                fail(f"README runs {cmd}, and there are no such tests")
            continue
        scripts = re.findall(r"(?:\./)?((?:tools/)?[\w-]+\.(?:py|sh|mjs))", cmd)
        if not scripts:
            fail(f"README command runs no script this check knows: {cmd}")
            continue
        script = scripts[-1]
        path = ROOT / script
        if not path.exists():
            fail(f"README runs {script}, which does not exist")
            continue
        body = path.read_text()
        for opt in re.findall(r"(?<!\S)(--[a-z-]+)", cmd):
            if opt not in body:
                fail(f"README passes {opt} to {script}, which never reads it")
        for var in re.findall(r"\b([A-Z][A-Z_]{3,})=", cmd):
            if var not in body:
                fail(f"README sets {var} for {script}, which never reads it")

# 8. generated files ---------------------------------------------------------------------------------------------------
for script in ("tools/build_pages.py", "tools/geometry_check.py"):
    r = subprocess.run([sys.executable, script, "--check"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        fail(f"{script} --check: {(r.stderr or r.stdout).strip().splitlines()[-1] if (r.stderr or r.stdout).strip() else 'failed'}")

# 9. the offline copy ---------------------------------------------------------------------------------------------------
sw = read("sw.js")
shell = set(re.findall(r"'([^']+)'", sw[sw.index("const SHELL = [") : sw.index("];", sw.index("const SHELL = ["))]))
for f in sorted(shell - {"./"}):
    if not (ROOT / f).exists():
        fail(f"sw.js SHELL lists {f}, which does not exist")
loads, todo = set(), []
for page in ("index.html", "credits.html", "privacy.html", "accessibility.html"):
    loads.add(page)
    html = read(page)
    todo += re.findall(r'<script[^>]*\ssrc="([^":]+)"', html) + re.findall(r'<link[^>]*rel="stylesheet"[^>]*href="([^":]+)"', html) \
        + re.findall(r'<img[^>]*\ssrc="([^":]+)"', html)
while todo:
    f = todo.pop()
    if f in loads:
        continue
    loads.add(f)
    if f.endswith(".js") and (ROOT / f).exists():
        # imports, and files named beside the module (a worker, its resources): new URL('./x', import.meta.url)
        for imp in re.findall(r"""(?:^import[^'"]*|\bimport\()\s*['"](\.{1,2}/[^'"]+)['"]""", read(f), re.M) \
                + re.findall(r"""new URL\(['"](\.{1,2}/[^'"]+)['"],\s*import\.meta\.url\)""", read(f)):
            todo.append(str((Path(f).parent / imp).as_posix()).replace("src/../", ""))
    if f.endswith(".css"):
        todo += re.findall(r'url\("?([^")]+)"?\)', read(f))
loads |= set(re.findall(r"'(data/[\w-]+\.json)'", read("src/app.js")))
if not any(f.startswith("src/") for f in loads) or not any(f.startswith("fonts/") for f in loads):
    fail("the offline check found no scripts or no fonts that the pages load: it has gone blind")
for f in sorted(loads - shell):
    fail(f"a page loads {f}, and sw.js's SHELL does not keep it: offline it is missing")

if bad:
    print("\n".join(f"DOCS: {b}" for b in bad))
    print(f"DOCS FAIL: {len(bad)} wrong fact{'s' if len(bad) != 1 else ''}")
    sys.exit(1)
print(f"DOCS OK: {counted} counts ({states} states, {tests} tests, {mutants} mutants), {len(page_req)} page and {len(build_req)} build request shapes, "
      f"{len(keys)} storage keys, {len(dbs)} database, the policy's {len(connect)} connect sources and no-referrer, versions in {len(found) + 1} files, "
      f"links in {len(docs)} documents, README commands, generated pages, the offline copy ({len(loads)} files)")
