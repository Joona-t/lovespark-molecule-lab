#!/usr/bin/env python3
"""Layout and render check for Molecule Lab: every theme x font x screen size, in every state of the page.

    python3.13 tools/check_layout.py                 # exit 1 on any problem
    python3.13 tools/check_layout.py --shots DIR     # also save screenshots (light and dark, desktop and phone) to DIR
    python3.13 tools/check_layout.py --quick         # one font, for a fast pass while editing
    python3.13 tools/check_layout.py --smoke         # one theme, one font, one size, every state (the mutation gate's run)
    python3.13 tools/check_layout.py --fail-fast     # stop at the first state with a problem
    python3.13 tools/check_layout.py --jobs 4        # combinations at a time, each worker with its own browser and server
                                                     # (default: half the CPU count; --jobs 1 is the serial path). The
                                                     # problem lines are sorted, so they are the same at any job count.
    MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick   # puts two real past defects back (BUG-001, BUG-004)
    MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick   # puts BUG-013 back: the app's drawn-versus-typed guard is
                                                                    # removed from the served copy of src/app.js, and PubChem
                                                                    # answers copper sulfate with the sodium chloride drawing

An injected run passes (exit 0, "INJECT n OK") only when the check reports the kinds of problem that defect must cause:
run 1 "content cut off inside" and "low contrast"; run 2 "shows a molecule with the atoms". Otherwise it prints
"INJECT n BROKEN" and exits 1: the check has gone blind to that defect.

It serves the repo itself on a free local port and answers PubChem requests from tools/cache, so it sends nothing out.

Fails on: sideways page scroll; a box that scrolls inside itself (other than the periodic table's own scroller); text or
a control running out of its card; text on text; a control smaller than 32 px; periodic-table text under 4.5:1 contrast;
any text under WCAG AA contrast against the pixels actually painted behind it (4.5:1, or 3:1 for large text; measured on a
screenshot, so glosses, gradients and overlays count); the 3D picture missing or touching the edge of its stage; any page
error; and a 3D scene that does not draw what the page says it shows. The scene is counted from what is drawn, not from
the model: spheres = atoms; in the atom view protons = Z and electrons = Z (from data/elements.json), nucleons = Z +
neutrons; sticks = 2 x the sum of bond orders (capped at 3) in ball and stick, none in space filling; with Labels on, one
label per atom. Each state also checks what it is about: the message, the title, the strip of matches, the address, facts,
notes, "Your lookups" and how many requests reached the stand-in PubChem.
"""
import functools, http.server, io, json, math, os, re, socketserver, statistics, sys, threading
from collections import Counter
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ARGS = sys.argv[1:]
SHOTS = Path(ARGS[ARGS.index("--shots") + 1]) if "--shots" in ARGS else None
QUICK = "--quick" in ARGS
SMOKE = "--smoke" in ARGS
FAIL_FAST = "--fail-fast" in ARGS
INJECT_KIND = os.environ.get("MOL_INJECT_DEFECT", "")
INJECT = INJECT_KIND == "1"
WRONG_DRAWING = INJECT_KIND == "2"
THEMES = ["kr-seoul"] if SMOKE else ["kr-seoul", "kr-gingham", "kr-holo", "kr-neon"]
ONLY = [a.split("=", 1)[1] for a in ARGS if a.startswith("--theme=")]      # --theme=kr-neon, to work on one theme
THEMES = [t for t in THEMES if not ONLY or t in ONLY]
FONTS = [""] if QUICK or SMOKE else ["", "dyslexic", "atkinson"]         # "" is the theme's own font
SIZES = [(1440, 900)] if SMOKE else [(1440, 900), (768, 1024), (390, 844)]
# the GPU path: Metal on macOS; elsewhere (CI on Linux) the software renderer
ANGLE = ["--use-angle=metal"] if sys.platform == "darwin" else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
LONG = "(2S)-2-amino-3-(4-hydroxyphenyl)propanoic acid with a very long name"
# BUG-001 (2026-12-04): the built-in shelf had a fixed height and scrolled inside itself, cutting a row of chips in half.
DEFECT_CSS = ".chips{ max-height:132px; overflow-y:auto }"
# BUG-004 (2026-12-04): a gloss layer over each card washed out the text on the dark theme; only a pixel measurement sees it.
DEFECT_HAZE = ".card::after{ content:''; position:absolute; inset:0; background:rgba(255,255,255,.42); pointer-events:none } .card{ position:relative }"
# BUG-013 (2026-12-04): the app showed a drawing whose atoms differ from the typed composition. Run 2 removes this guard
# from the served copy of src/app.js (never from the file), so only the check's own drawn-versus-typed assertion stands.
GUARD = "if (drawn !== C.hill)"
# what each injected run must report, by the start of the problem text
MUST_REPORT = {"1": ["content cut off inside", "low contrast"], "2": ["shows a molecule with the atoms"]}

ELEMENTS = {e["symbol"]: e for e in json.loads((ROOT / "data" / "elements.json").read_text())["elements"]}
SCHEMA = int(re.search(r"export const SCHEMA = (\d+);", (ROOT / "src" / "store.js").read_text()).group(1))


def atom_of(symbol):
    """Protons and neutrons of one real atom: the most common isotope, or the longest-lived for an element with no stable
    one (data/elements.json "isotope", from CIAAW and NIST). Never a rounded average mass: there is no atom of mercury
    with 121 neutrons in a 200.59 average (BUG-026)."""
    e = ELEMENTS[symbol]
    return {"z": e["z"], "n": e["isotope"]["A"] - e["z"]}


TUNE_FAST = ("eval", "() => { window.molLabTune = { timeoutMs: 400, retryMs: 50 }; }")   # short timeouts and waits for one state
TUNE_OFF = ("eval", "() => { delete window.molLabTune; }")
# nothing a person started is still running: the status line is aria-busy for a search, a pick from the strip and a chip (BUG-049)
IDLE = "() => !document.getElementById('msg').hasAttribute('aria-busy') && !document.getElementById('msg').textContent.endsWith('…')"
# rows written by an older version (no schema) and a current row whose model cannot be drawn; the app must drop both
SEED = """([schema]) => new Promise((res, rej) => {
  const r = indexedDB.open('molecule-lab', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('compounds', { keyPath: 'key' });
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const d = r.result, tx = d.transaction('compounds', 'readwrite'), s = tx.objectStore('compounds');
    s.put({ key: 'stale row', name: 'stale row', model: { atoms: [{ el: 'O', x: 0, y: 0, z: 0 }], bonds: [] }, saved: Date.now() });
    s.put({ key: 'f:H2O', name: 'H2O', model: { list: [], more: false }, saved: Date.now() });
    s.put({ key: 'brokenium', name: 'brokenium', model: { atoms: [], bonds: [] }, saved: Date.now(), v: schema });
    tx.oncomplete = () => { d.close(); res(); }; tx.onerror = () => rej(tx.error);
  };
})"""

STORED_KEYS = """() => new Promise(res => { const r = indexedDB.open('molecule-lab', 1); r.onerror = () => res(null);
  r.onsuccess = () => { const d = r.result, q = d.transaction('compounds').objectStore('compounds').getAllKeys(); q.onsuccess = () => { d.close(); res(q.result); }; }; })"""

# state name -> (address hash or None, steps to run, expected atoms drawn or None, what else must be true)
STATES = [
    ("water", "", [], 3, {"sticks": 4}),
    ("oganesson-atom", "#e=Og&v=atom", [], 295, {"atom": "Og"}),
    # 0.3.0: the third press is at the limit: the button says so (aria-disabled) and keeps focus (BUG-038)
    ("iron-crystal-3", "#e=Fe&v=form", [("click", "#cells-more"), ("click", "#cells-more"), ("click", "#cells-more")], 91,
     {"fact": ("Melting point", "1811 K (1538 °C)"), "attr": ("#cells-more", "aria-disabled", "true"), "live": "3 cells wide is the largest block"}),
    ("magnesium-filled", "#e=Mg&v=form", [("click", "#style-fill")], 17, {"sticks": 0}),
    ("mercury-no-form", "#e=Hg&v=form", [("click", "#style-ball")], 80 + 122, {"atom": "Hg", "fact": ("Neutrons", "122 (most common isotope, mercury-202)")}),
    ("neon-gas-labels", "#e=Ne&v=form", [("click", "#labels")], 12, {"labels": 12}),
    ("table-salt", "#c=sodium+chloride", [("click", "#labels")], 27, {"same": 0, "labels": 27, "fact": ("Ions", "Na⁺ and Cl⁻")}),
    ("sucrose-all-chips", "#c=sucrose", [("click", "#more")], 45, {}),
    ("long-name-lookup", None, [("click", "#more"), ("search", LONG)], 24, {"mine": True}),
    ("flat-salt-lookup", None, [("search", "flatium chloride")], 2, {"fact": ("Charges", "Cl⁻, Na⁺")}),
    ("not-found", None, [("search", "nothingium " * 6)], None, {"msg": "no compound called"}),
    ("offline", None, [("search", "offlinium")], None, {"msg": "Could not reach PubChem"}),
    # compositions: typed, compiled, and every molecule with those atoms offered
    ("formula-isomers", None, [("search", "C2H6O")], 9, {"title": "ethanol", "same": 2, "msg": "C2H6O: 9 atoms, 46.07 g/mol. 2 matches.", "note": "isomers"}),
    # 0.3.0: the list is updated in place, so the pressed button keeps focus, and the change is announced (BUG-037)
    # the shape of the second isomer is held back: for as long as it is on its way the status line is aria-busy, which is
    # what every click step waits for. 0.2.0 judged this state before the answer on one CI run in 1,944 (BUG-049)
    ("formula-second-isomer", None, [("search", "CH3OCH3"), ("clickheld", "#same-list li:nth-child(2) button", "/cid/8254/")], 9,
     {"title": "dimethyl ether", "same": 2, "msg": "CH3OCH3: 9 atoms, 46.07 g/mol (C2H6O in Hill order)", "hash": "f=CH3OCH3&n=dimethyl+ether",
      "live": "Showing dimethyl ether, 2 of 2", "desc": "Oxygen is bonded to carbon 1 and carbon 2."}),
    # 0.3.0: from the moment of the click until the answer is shown, the status line says the page is working (BUG-049)
    ("pick-is-busy", None, [("busyclick", "#same-list li:nth-child(1) button")], 9, {"title": "ethanol", "same": 2, "hash": "f=CH3OCH3&n=ethanol"}),
    ("formula-from-link", "#f=C2H6O&n=dimethyl+ether", [], 9, {"title": "dimethyl ether", "same": 2}),
    ("formula-salt", None, [("search", "NaCl")], 27, {"title": "sodium chloride", "same": 1, "msg": "One match"}),
    ("formula-many-long", None, [("search", "C6H12O6"), ("click", "#labels")], 24, {"title": "glucose", "same": 8, "msg": "First 8 matches", "labels": 24}),
    # PubChem's flat record for CID 24463 (tools/cache/2d-cid-24463.sdf): 21 atoms, Cu 1, H 10, O 9, S 1, every hydrogen drawn
    ("formula-hydrate", None, [("search", "CuSO4·5H2O")], 21, {"title": "copper sulfate pentahydrate", "same": 1, "msg": "CuSO4·5H2O: 21 atoms, 249.68 g/mol (CuH10O9S in Hill order)", "nonote": "isomers"}),
    # 0.3.0: decided before any request; the position is named, the field is marked and the fault selected (BUG-041)
    ("formula-bad", None, [("search", "C2H6Qx")], None,
     {"msg": "does not compile as a formula: “Qx” is not an element symbol (the 5th character).", "invalid": [4, 6], "requests_any": 0}),
    ("formula-no-match", None, [("search", "Xe9")], None, {"msg": "no named, neutral compound"}),
    ("formula-offline", None, [("search", "C3H8O")], None, {"msg": "Could not reach PubChem"}),
    # 0.1.2: the scene is counted, not the model; a double bond, both styles, labels on a molecule, the lightest atom
    ("co2-double-bonds", "#c=carbon+dioxide", [], 3, {"sticks": 8}),
    ("caffeine-filled", "#c=caffeine", [("click", "#style-fill")], 24, {"sticks": 0, "joins": "Carbon 1 is bonded to"}),
    ("caffeine-labels", None, [("click", "#style-ball"), ("click", "#labels")], 24, {"labels": 24}),
    ("hydrogen-atom", "#e=H&v=atom", [], 1, {"atom": "H"}),
    # 0.1.2: PubChem's first match has no drawing and its second a drawing of other atoms (caffeine): the third is shown,
    # the message names both, and the wrong drawing never appears (BUG-013 in the normal run; BUG-021)
    ("formula-refused", None, [("search", "C2H6S")], 9,
     {"title": "dimethyl sulfide", "same": 3, "msg": ["PubChem has no drawing for ethanethiol.", "has the atoms C8H10N4O2, not C2H6S, so it is not shown."]}),
    ("formula-refused-click", None, [("click", "#same-list li:nth-child(2) button")], 9,
     {"title": "dimethyl sulfide", "same": 3, "msg": "so it is not shown"}),
    # 0.1.2: a formula search is kept for offline use (BUG-016's f2: rows)
    ("formula-offline-again", None, [("net", "off"), ("search", "C2H6O"), ("net", "on")], 9, {"title": "ethanol", "same": 2, "nomsg": "Could not reach"}),
    # 0.1.2: an answer that arrives after a newer search is dropped
    ("stale-answer", None, [("type", "slowium"), ("held", "slowium"), ("type", "water"), ("wait", "() => document.getElementById('title').textContent === 'water'"),
                            ("release", "slowium"), ("idle",)], 3, {"title": "water", "hash": "c=water"}),
    ("two-lookups", None, [("search", "alphaium"), ("search", "betaium")], 24, {"mine_first": ["betaium", "alphaium"]}),
    # 0.1.2: a busy PubChem (503) is asked again; one that never answers times out; identical requests are shared
    ("retry-503", None, [TUNE_FAST, ("search", "busium"), TUNE_OFF], 24, {"title": "busium", "requests": {"busium": 3}}),
    ("timeout", None, [TUNE_FAST, ("search", "hangium"), TUNE_OFF], None, {"msg": "Could not reach PubChem", "requests": {"hangium": 3}}),
    # each Enter waits until its lookup has asked PubChem: a lookup overtaken while it still reads the store never asks at all
    ("shared-requests", None, [("eval", "() => { window.molLab.net.calls = 0; }"),
                               ("type", "sharium"), ("wait", "() => window.molLab.net.calls === 1"), ("type", "sharium"), ("wait", "() => window.molLab.net.calls === 2"),
                               ("type", "sharium"), ("wait", "() => window.molLab.net.calls === 3"), ("held", "sharium"), ("release", "sharium"), ("idle",)], 24,
     {"title": "sharium", "requests": {"sharium": 1}}),
    # 0.1.2: rows of an older schema are dropped when the store opens; a stored model that fails its check is dropped when read
    ("stored-rows", None, [("seed",), ("reload",), ("search", "brokenium")], None,
     {"msg": "no compound called “brokenium”", "mine_not": ["stale row", "brokenium", "H2O"], "stored_not": ["stale row", "f:H2O", "brokenium"]}),
    # 0.1.2: names of Object's own members find nothing and break nothing
    ("proto-typed", None, [("search", "constructor"), ("search", "toString"), ("search", "__proto__"), ("search", "hasOwnProperty"), ("search", "valueOf")], None,
     {"msg": "no compound called “valueOf”"}),
    ("proto-element-link", "#e=constructor", [], 3, {"title": "water", "msg": "not an element symbol"}),
    ("proto-compound-link", "#c=__proto__", [], 3, {"title": "water", "msg": "no compound called “__proto__”"}),
    # 0.1.2: a first link that finds nothing shows water and keeps its message
    ("bad-first-link", "#f=Xe9", [], 3, {"title": "water", "msg": "no named, neutral compound"}),
    # 0.1.2: the skip link (#view) does not replace what is shown
    # 0.3.0: and the address stays, so a reload shows caffeine again; focus is on the picture
    ("skip-link", "#c=caffeine", [("press", ".skip", "Enter", "#view")], 24, {"title": "caffeine", "hash": "c=caffeine"}),
    # 0.1.2: with only formula searches kept, "Your lookups" and its forget control still show
    # 0.3.0: after forgetting, focus is in the search box (the button it was on is gone)
    ("forget-formula-only", None, [("click", "#forget", "#q"), ("search", "C2H6O")], 9, {"title": "ethanol", "forget_visible": True, "mine_first": []}),
    # 0.1.2: the built-in data cannot be loaded: a plain message, never "Loading…" for good
    # 0.3.0: and only the message and Reload are left: no dead search, table, chips or viewer buttons
    ("data-blocked", None, [("block", "data/library.json"), ("reload",), ("unblock", "data/library.json")], None,
     {"down": True, "title": "Molecule Lab could not start", "msg": "could not be loaded", "visible": ["#reload"], "hidden": ["#q", "#ptable", "#more", "#nav", "#keys", "#stage", "#labels"]}),
    # 0.2.0 (change-set B): science and data. Ions drawn at Shannon's radii, the smaller ion smaller (BUG-030)
    ("salt-ball-radii", "#c=sodium+chloride", [("click", "#style-ball")], 27,
     {"radii": {"Na": 0.51, "Cl": 0.905}, "fact": ("Ion sizes", "Na⁺ 1.02 Å, Cl⁻ 1.81 Å"), "desc": "14 sodium ions and 13 chloride ions"}),
    ("salt-filled-radii", None, [("click", "#style-fill")], 27, {"radii": {"Na": 1.02, "Cl": 1.81}, "sticks": 0}),
    # crystals from their COD records: quartz (every silicon with its 4 oxygens), graphite, selenium's chains, α-lanthanum
    ("quartz", "#c=quartz", [("click", "#style-ball")], 24, {"note": "No molecules here"}),
    ("graphite-carbon", "#e=C&v=form", [], 36, {"note": "graphite"}),
    ("selenium-chains", "#e=Se&v=form", [], 14, {}),
    ("lanthanum-dhcp", "#e=La&v=form", [], 14, {"fact": ("Crystal", "double hexagonal close-packed")}),
    # isotope labels from the record (M  ISO), formal charges that are not ions (M  CHG)
    ("heavy-water", None, [("search", "heavy water")], 3, {"title": "heavy water", "note": "An isotope label", "fact_has": ("Molar mass", "about 20")}),
    ("nitrobenzene", None, [("search", "nitrobenzene")], 14, {"title": "nitrobenzene", "note": "Formal charges", "nonote": "Made of ions"}),
    # formulas as people type them
    ("formula-hydrate-bullet", None, [("search", "CuSO4•5H2O")], 21, {"title": "copper sulfate pentahydrate", "same": 1}),
    ("formula-count", None, [("search", "2H2O")], 3, {"msg": "2 H2O means two molecules of H2O; showing one"}),
    ("formula-lowercase", None, [("search", "h2o")], None, {"msg": "Did you mean H2O?"}),
    ("formula-deuterium", None, [("search", "D2O")], None, {"msg": "deuterium (hydrogen-2)"}),
    ("atomic-number", None, [("search", "26")], 26 + 30, {"atom": "Fe", "title_has": "ron"}),
    # 0.3.0 (change-set C): accessibility. Focus stays on the control pressed, and the change is announced (B5)
    ("table-enter", "#c=water", [("press", '.el[data-symbol="Fe"]', "Enter")], 26 + 30,
     {"atom": "Fe", "live": "Showing iron, its atom", "ring": '.el[data-symbol="Fe"]', "label_has": ('.el[data-symbol="Fe"]', "period 4, group 8")}),
    ("table-click", "#c=water", [("click", '.el[data-symbol="Ne"]')], None, {"atom": "Ne", "live": "Showing neon"}),
    # the table's keys: the f-block in reading order, Home and End, Ctrl+Home and Ctrl+End (B17)
    ("table-keys", "#e=Ba&v=atom", [("press", '.el[data-symbol="Ba"]', "ArrowRight", '.el[data-symbol="La"]'), ("key", "End", '.el[data-symbol="Lu"]'),
                                     ("key", "ArrowRight", '.el[data-symbol="Hf"]'), ("key", "Home", '.el[data-symbol="Cs"]'),
                                     ("key", "Control+End", '.el[data-symbol="Og"]'), ("key", "Control+Home", '.el[data-symbol="H"]')], None, {"atom": "Ba"}),
    ("chip-click", "#c=water", [("click", '#picks .chip[data-key="caffeine"]')], 24, {"title": "caffeine", "live": "Showing caffeine"}),
    ("view-radio", "#e=Fe&v=atom", [("click", "#view-form")], None, {"title": "Iron", "hash": "e=Fe&v=form", "live": "Showing iron, the pure element"}),
    # Back returns to the previous molecule: a person's own picks push history entries (B20)
    ("back-button", "#c=water", [("click", '.el[data-symbol="Fe"]'), ("click", '#picks .chip[data-key="caffeine"]'), ("back",)], 26 + 30, {"atom": "Fe", "hash": "e=Fe&v=atom"}),
    ("back-again", None, [("back",)], 3, {"title": "water"}),
    # turn and zoom without dragging: the buttons call the same code as the keys, and turning stops the spin (B3, B11)
    ("turn-buttons", "#c=water", [("turn",)], 3, {}),
    # the wheel scrolls the page unless the picture has focus or Ctrl is held (B16)
    ("wheel", "#c=water", [("wheel",)], 3, {}),
    # sharp at any zoom: a new device pixel ratio resizes the canvas (B21)
    ("pixel-ratio", "#c=water", [("dpr", 2), ("dpr", 0)], 3, {}),
    # a lost WebGL context says so, and the picture comes back (B14)
    ("context-lost", "#c=caffeine", [("lose",), ("restore",)], 24, {}),
    # above the label limit the Labels control says why nothing is drawn (B19); every atom's bonds are in the disclosure
    ("labels-limit", None, [("search", "polyium"), ("click", "#labels")], 450, {"title": "polyium", "labels": 0, "visible": ["#labels-why", "#joins"],
     "attr": ("#labels", "aria-disabled", "true"), "live": "Labels are drawn for up to 400 atoms"}),
    # 3:1 for the picture against the stage: dark atoms, shell rings, the cell outline (B8)
    ("rim-rubidium", "#e=Rb&v=form", [], None, {"picture": "all"}),
    ("rim-iridium", "#e=Ir&v=form", [], None, {"picture": "all"}),
    ("rim-iodine", "#e=I&v=form", [], 2, {"picture": "all"}),
    ("rim-bromine", "#e=Br&v=form", [], 2, {"picture": "all"}),
    ("rim-nitrogen", "#e=N&v=form", [], 2, {"picture": "all"}),
    ("rim-caesium-chloride", "#c=caesium+chloride", [], None, {"picture": "all"}),
    ("rings", "#e=Fe&v=atom", [], 26 + 30, {"picture": "rings"}),
    ("cell-outline", "#c=sodium+chloride", [], 27, {"picture": "cell"}),
    # Windows High Contrast (forced colours): pressed states, category cells and the stage keep their meaning (B10)
    ("forced-colours", "#c=caffeine", [("media", {"forced_colors": "active"})], 24, {"forced": True}),
    # the print sheet: the picture drawn for paper, dark text on white, no controls (B22)
    ("print", "#c=caffeine", [("media", {"media": "print"})], 24, {"print": True}),
    # without WebGL: no dead canvas or controls, and the skip link goes to the title (B13)
    ("no-webgl", "#c=water", [("nogl", True), ("press", ".skip", "Enter", "#title")], None, {"nogl": True, "title": "water", "hash": "c=water",
     "hidden": ["#view", "#nav", "#keys", "#styles", "#labels", "#reset"], "visible": ["#nogl", "#motion"], "after": [("nogl", False)]}),
]

# what the stand-in PubChem answers for a formula search: real rows (2026-12-04) plus the junk the app has to filter out.
# units is CovalentUnitCount: 1 for a single molecule; a mixture or a salt has more (BUG-016)
# (looked up for CID 5234 and 24463; the isotope and charged rows next to them copy their parent's count, not looked up)
ROW = lambda cid, title, conn, charge=0, iso=0, units=1: {"CID": cid, "Title": title, "ConnectivitySMILES": conn, "Charge": charge,
                                                       "IsotopeAtomCount": iso, "CovalentUnitCount": units}
# conn is PubChem's ConnectivitySMILES: records that share it are one molecule drawn in different ways (0.2.0, ITER-006)
FORMULAS = {
    # "Ethene--water (1/1)" is a constructed row of the kind PubChem returns (real ones for C3H8O: tools/cache/formula-C3H8O.json)
    "C2H6O": [ROW(702, "Ethanol", "CCO"), ROW(900000001, "Ethene--water (1/1)", "C=C.O", units=2), ROW(8254, "Dimethyl Ether", "COC"),
              ROW(11980, "Ethanol-d6", "CCO", iso=6), ROW(2734, "Ethanolate", "CC[O-]", charge=-1), ROW(99999, "CID 99999", "CCO"), ROW(88888, "SCHEMBL88888", "COC")],
    "ClNa": [ROW(5234, "Sodium Chloride", "[Na+].[Cl-]", units=2), ROW(23667643, "Sodium chloride na 22", "[Na+].[Cl-]", iso=1, units=2)],
    # PubChem's own answer, fetched 2026-12-04 (tools/cache/formula3-C6H12O6.json, in MANIFEST.json): 60 rows, galactose and
    # glucose share a connectivity and are one entry
    "C6H12O6": json.loads((ROOT / "tools" / "cache" / "formula3-C6H12O6.json").read_text())["PropertyTable"]["Properties"],
    "CuH10O9S": [ROW(24463, "Copper sulfate pentahydrate", "O.O.O.O.O.[O-]S(=O)(=O)[O-].[Cu+2]", units=7),
                 ROW(21711858, "Copper(1+);sulfate;pentahydrate", "O.O.O.O.O.[O-]S(=O)(=O)[O-].[Cu+]", charge=-1, units=7)],
    # constructed (not PubChem's rows): ethanethiol is answered with no drawing, the "wrongly drawn" record with the caffeine
    # drawing, and dimethyl sulfide with a constructed drawing (below)
    "C2H6S": [ROW(6343, "Ethanethiol", "CCS"), ROW(900000021, "Wrongly Drawn Sulfide", "C(C)S"), ROW(1068, "Dimethyl Sulfide", "CSC")],
}
CACHE = ROOT / "tools" / "cache"
CAFFEINE = lambda: (CACHE / "3d-caffeine.sdf").read_text()


def dimethyl_sulfide():
    """Constructed, not a PubChem record: the dimethyl ether record (CID 8254) with its one oxygen made sulfur (C2H6S)."""
    lines = (CACHE / "3d-cid-8254.sdf").read_text().split("\n")
    n = int(lines[3][:3])
    oxygens = [i for i in range(4, 4 + n) if lines[i][31:34] == "O  "]
    assert len(oxygens) == 1, oxygens
    lines[oxygens[0]] = lines[oxygens[0]][:31] + "S  " + lines[oxygens[0]][34:]
    return "\n".join(lines).replace("<PUBCHEM_COMPOUND_CID>\n8254", "<PUBCHEM_COMPOUND_CID>\n1068")


def polyium():
    """Constructed, not a PubChem record: a chain of 150 carbons with 2 hydrogens each, 450 atoms (above the 400-atom
    label limit) and 449 single bonds, folded back and forth in rows of 15 so it fills the stage, as a V2000 file."""
    atoms, bonds = [], []
    for k in range(150):
        row, col = divmod(k, 15)
        x, y = 1.5 * (col if row % 2 == 0 else 14 - col), 1.5 * row
        atoms += [("C", x, y, 0.0), ("H", x, y, 1.0), ("H", x, y, -1.0)]
        c = 3 * k
        bonds += [(c + 1, c + 2), (c + 1, c + 3)] + ([(c + 1, c + 4)] if k < 149 else [])
    lines = ["polyium", "  constructed for the layout check", "", f"{len(atoms):3d}{len(bonds):3d}  0     0  0  0  0  0  0999 V2000"]
    lines += [f"{x:10.4f}{y:10.4f}{z:10.4f} {el:<3} 0  0  0  0  0  0  0  0  0  0  0  0" for el, x, y, z in atoms]
    lines += [f"{a:3d}{b:3d}  1  0  0  0  0" for a, b in bonds]
    return "\n".join(lines + ["M  END", "$$$$", ""])


CIDS = {"8254": lambda: (CACHE / "3d-cid-8254.sdf").read_text(), "900000021": CAFFEINE, "1068": dimethyl_sulfide}
NAMES = {"polyium": polyium, "heavy%20water": lambda: (CACHE / "3d-cid-24602.sdf").read_text(), "nitrobenzene": lambda: (CACHE / "3d-cid-7416.sdf").read_text(),
         "amino": CAFFEINE, "alphaium": CAFFEINE, "betaium": CAFFEINE, "slowium": CAFFEINE, "busium": CAFFEINE, "sharium": CAFFEINE}
HOLD = {"slowium", "sharium"}          # answered only at a ("release", name) step
HANG = {"hangium"}                     # never answered: the app has to time out
ARMED = set()                          # held only while a ("clickheld", selector, key) step waits for them (BUG-049)
BUSY = {"busium": 2}                   # answered "503 busy" this many times, then normally
NET = {"off": False}
SEEN, HELD, HUNG = Counter(), {}, []

FLAT_SDF = "\n".join(["5234", "  -OEChem-12032621212D", "", "  2  0  0     0  0  0  0  0  0999 V2000",
                      "    2.0000    0.0000    0.0000 Cl  0  5  0  0  0  0  0  0  0  0  0  0",
                      "    3.0000    0.0000    0.0000 Na  0  3  0  0  0  0  0  0  0  0  0  0",
                      "M  CHG  2   1  -1   2   1", "M  END", "> <PUBCHEM_COMPOUND_CID>", "5234", "", "$$$$", ""])

JS = r"""(x) => {
  const out = [], W = innerWidth, de = document.documentElement;
  // the content of a closed <details> keeps its boxes in Chrome (content-visibility: hidden) but is not painted
  const shown = e => { if (!e.getClientRects().length || e.closest('details:not([open]) > :not(summary)')) return false;
    for (let a = e; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; } return true; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')) + ' ' + JSON.stringify((e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30));
  const inScroller = e => !!e.closest('[data-scroll-x]');

  // 1. the page never scrolls sideways
  if (Math.max(de.scrollWidth, document.body.scrollWidth) > W + 1) out.push(`page scrolls sideways (${Math.max(de.scrollWidth, document.body.scrollWidth)} in ${W})`);

  // 2. nothing scrolls inside itself except the periodic table's scroller (a box that scrolls inside cuts its content)
  for (const e of document.querySelectorAll('body *')) {
    if (!shown(e) || e.matches('[data-scroll-x], select, input, canvas, option, datalist, .sr')) continue;
    const cs = getComputedStyle(e), clipX = cs.overflowX !== 'visible', clipY = cs.overflowY !== 'visible';
    if (clipY && e.scrollHeight > e.clientHeight + 1) out.push(`content cut off inside ${name(e)} (${e.scrollHeight} tall in ${e.clientHeight})`);
    if (clipX && e.scrollWidth > e.clientWidth + 1) out.push(`content cut off sideways inside ${name(e)} (${e.scrollWidth} wide in ${e.clientWidth})`);
  }

  // 3. every piece of text and every control stays inside its card (or, in the table, inside the table)
  const lines = [];                                        // one rectangle per line of text, for the text-on-text test
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const p = n.parentElement;
    if (!n.textContent.trim() || !shown(p) || p.closest('.sr, .skip, select, datalist, script, style')) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const fs = parseFloat(getComputedStyle(p).fontSize);
    const box = p.closest('[data-scroll-x] .ptable, .card, .foot p, .top');
    const b = box && box.getBoundingClientRect();
    for (const q of r.getClientRects()) {
      if (q.width < 1) continue;
      if (b && (q.left < b.left - 1 || q.right > b.right + 1)) out.push(`text runs out of its box: ${name(p)} (${q.left | 0} to ${q.right | 0}, box ${b.left | 0} to ${b.right | 0})`);
      if (!inScroller(p) && (q.left < -1 || q.right > W + 1)) out.push(`text off-screen: ${name(p)}`);
      const mid = (q.top + q.bottom) / 2;                  // the em box, so tall line boxes (OpenDyslexic) do not count as touching
      lines.push({ e: p, l: q.left, r: q.right, t: mid - fs * 0.42, b: mid + fs * 0.42, fs });
    }
  }
  for (const e of document.querySelectorAll('button, input, select, a, canvas, .stage, .seg, .stepper')) {
    if (!shown(e) || e.closest('.skip')) continue;
    const q = e.getBoundingClientRect(), box = e.closest('[data-scroll-x] .ptable, .card, .foot p, .top'), b = box && box.getBoundingClientRect();
    if (b && (q.left < b.left - 1 || q.right > b.right + 1)) out.push(`control runs out of its box: ${name(e)} (${q.left | 0} to ${q.right | 0}, box ${b.left | 0} to ${b.right | 0})`);
    if (e.matches('button, input, select') && (q.height < 32 || q.width < 32)) out.push(`control too small to tap: ${name(e)} (${q.width | 0} x ${q.height | 0})`);
  }

  // 4. text on text
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) out.push(`text on text: ${name(a.e)} / ${name(b.e)}`);
  }

  // 5. periodic table: number and symbol readable on every group colour (WCAG AA, 4.5:1)
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const seen = new Set();
  for (const cell of document.querySelectorAll('.el')) {
    if (seen.has(cell.dataset.cat)) continue; seen.add(cell.dataset.cat);
    const bg = rgb(getComputedStyle(cell).backgroundColor);
    for (const part of cell.children) { const k = ratio(rgb(getComputedStyle(part).color), bg); if (k < 4.5) out.push(`low contrast in the table: ${cell.dataset.cat} .${part.className} ${k.toFixed(2)}:1`); }
  }
  const cells = document.querySelectorAll('.el').length;
  if (x.down ? cells !== 0 : cells !== 118) out.push(`periodic table has ${cells} elements, not ${x.down ? '0 (the data did not load)' : 118}`);

  // 5b. a second cue beside colour (0.3.0, B7): every category's cell carries a corner mark of its own shape, drawn and visible
  if (!x.down && !x.print) {
    const cues = new Map();
    for (const cell of document.querySelectorAll('.el')) {
      if (cues.has(cell.dataset.cat)) continue;
      const a = getComputedStyle(cell, '::after');
      if (a.content === 'none' || parseFloat(a.width) < 5 || parseFloat(a.height) < 5 || a.clipPath === 'none' || !a.clipPath) out.push(`table: ${cell.dataset.cat} cells have no corner mark`);
      cues.set(cell.dataset.cat, a.clipPath);
    }
    if (new Set(cues.values()).size !== cues.size) out.push(`table: ${cues.size} categories share ${new Set(cues.values()).size} corner marks`);
    for (const sw of document.querySelectorAll('#cats .sw')) if (getComputedStyle(sw, '::after').clipPath !== cues.get(sw.parentElement.dataset.cat)) out.push(`table legend: ${sw.parentElement.dataset.cat} shows another mark than its cells`);
  }

  // 6. the 3D picture is there, fits its stage, and draws what the page says it shows. Counts come from the scene (drawn),
  //    and are compared with the model (what the app asked for), with what this check expects, and with the page's own
  //    buttons (style, labels).
  const st = window.molLab.stats();
  // a toggle is pressed, or a radio button (drawn as a segmented pill: the input itself is transparent over its label) checked
  const pressed = id => { const b = document.getElementById(id); return !!b && (b.type === 'radio' ? b.checked && shown(b.parentElement) : shown(b) && b.getAttribute('aria-pressed') === 'true'); };
  if (x.nogl) {
    if (st) out.push('the 3D viewer started although WebGL was refused');
  } else if (x.down) {
    if (st && st.drawn.spheres) out.push(`3D stage draws ${st.drawn.spheres} spheres although the data did not load`);
  } else if (!st) out.push('3D viewer did not start');
  else {
    const d = st.drawn, m = st.model;
    if (st.coverage < 0.008) out.push(`3D stage is empty (${(st.coverage * 100).toFixed(2)}% drawn)`);
    if (st.touchesEdge) out.push('3D model touches the edge of its stage (cut off)');
    if (!st.drawn.rimmed) out.push('3D spheres or sticks drawn without the light rim (B8: dark atoms need an outline at 3:1)');
    if (m.kind === 'atom') {
      if (x.atoms != null && d.nucleons !== x.atoms) out.push(`3D nucleus has ${d.nucleons} particles, expected ${x.atoms}`);
      if (d.nucleons !== m.z + m.neutrons) out.push(`3D nucleus has ${d.nucleons} particles, the model has ${m.z} + ${m.neutrons}`);
      if (d.protons !== m.z || d.neutrons !== m.neutrons) out.push(`3D nucleus has ${d.protons} protons and ${d.neutrons} neutrons, the model has ${m.z} and ${m.neutrons}`);
      if (d.electrons !== m.electrons) out.push(`3D atom has ${d.electrons} electrons, the model has ${m.electrons}`);
      if (x.atom && (d.protons !== x.atom.z || d.electrons !== x.atom.z || d.neutrons !== x.atom.n))
        out.push(`3D atom has ${d.protons} protons, ${d.neutrons} neutrons, ${d.electrons} electrons; expected ${x.atom.z}, ${x.atom.n}, ${x.atom.z}`);
      if (d.spheres !== d.nucleons + d.electrons || d.sticks || d.labels) out.push(`3D atom draws ${d.spheres} spheres, ${d.sticks} sticks, ${d.labels} labels`);
      if (d.protonsMarked !== d.protons) out.push(`3D atom marks ${d.protonsMarked} of ${d.protons} protons with "+" (B7: protons differ from neutrons by shape too)`);
      if (d.rings !== (m.shells || 0)) out.push(`3D atom draws ${d.rings} shell rings for ${m.shells} shells`);
    } else {
      if (d.spheres !== d.atoms) out.push(`3D scene has ${d.spheres} spheres but ${d.atoms} atoms`);
      if (d.atoms !== m.atoms) out.push(`3D scene draws ${d.atoms} atoms, the model has ${m.atoms}`);
      if (x.atoms != null && d.atoms !== x.atoms) out.push(`3D scene draws ${d.atoms} atoms, expected ${x.atoms}`);
      const fill = m.kind === 'structure' && pressed('style-fill');
      if (d.style !== (fill ? 'fill' : 'ball')) out.push(`3D scene is drawn as ${d.style}, the page says ${fill ? 'space filling' : 'ball and stick'}`);
      const sticks = m.kind === 'structure' && !fill ? 2 * m.orderSum : 0;
      if (d.sticks !== sticks) out.push(`3D scene draws ${d.sticks} sticks, expected ${sticks} (${fill ? 'space filling' : `2 x ${m.orderSum} bond orders`})`);
      if (x.sticks != null && d.sticks !== x.sticks) out.push(`3D scene draws ${d.sticks} sticks, expected ${x.sticks}`);
      const labels = pressed('labels') && d.atoms <= 400 ? d.atoms : 0;
      if (m.lines !== d.cellEdges) out.push(`3D scene draws ${d.cellEdges} cell edges, the model has ${m.lines}`);
      if (d.labels !== labels) out.push(`3D scene shows ${d.labels} labels, expected ${labels} (Labels ${pressed('labels') ? 'on' : 'off'})`);
      if (x.labels != null && d.labels !== x.labels) out.push(`3D scene shows ${d.labels} labels, expected ${x.labels}`);
    }
  }
  // 6b. a molecule shown for a typed composition has that composition (BUG-013). Both sides are worked out here: the atoms
  //     of the model the app drew, and this check's own reading of the text in the strip ("CuSO4·5H2O", "CH3OCH3", "(CH3)2O").
  //     The header's formula is not used: since 0.2.0 it repeats the typed text, so comparing it with the strip proves nothing.
  const sameF = document.querySelector('#same:not([hidden]) .same-f'), sel = window.molLab.state.sel;
  if (sameF && sel?.model?.atoms) {
    const key = n => JSON.stringify(Object.entries(n).filter(([, k]) => k).sort());
    const group = t => {                                   // one formula with brackets: "(CH3)2O" -> {C: 2, H: 6, O: 1}
      const stack = [{}];
      for (const [, el, k, open, close, kk] of t.matchAll(/([A-Z][a-z]?)(\d*)|(\()|(\))(\d*)/g)) {
        if (open) stack.push({});
        else if (close) { const g = stack.pop(), top = stack[stack.length - 1]; for (const e in g) top[e] = (top[e] || 0) + g[e] * (+kk || 1); }
        else { const top = stack[stack.length - 1]; top[el] = (top[el] || 0) + (+k || 1); }
      }
      return stack[0];
    };
    const typed = {};
    for (const part of sameF.textContent.replace(/\s+/g, '').split(/[·.*•⋅∙]/)) {
      const [, m, f] = part.match(/^(\d*)(.*)$/), g = group(f);
      for (const e in g) typed[e] = (typed[e] || 0) + g[e] * (+m || 1);
    }
    const drawn = {};
    for (const a of sel.model.atoms) drawn[a.el] = (drawn[a.el] || 0) + 1;
    if (key(drawn) !== key(typed)) out.push(`shows a molecule with the atoms ${key(drawn)} under "matches for ${sameF.textContent}" (${key(typed)})`);
  }
  // 7. for the pixel contrast test: where each line of text is on the page, and the colour it is painted in
  const paint = [];
  for (const ln of lines) {
    const cs = getComputedStyle(ln.e), sc = ln.e.closest('[data-scroll-x]'), sb = sc && sc.getBoundingClientRect();
    if (ln.e.closest(':disabled, .stage, [aria-hidden="true"]') || (sb && (ln.l < sb.left || ln.r > sb.right))) continue;
    const fill = cs.webkitTextFillColor || cs.color;
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = fill; ctx.fillRect(0, 0, 1, 1);
    if (ctx.getImageData(0, 0, 1, 1).data[3] < 250) continue;             // gradient-clipped display heading: its ink is not one colour
    const big = ln.fs >= 24 || (ln.fs >= 18.66 && +cs.fontWeight >= 700);
    paint.push({ x: ln.l + scrollX, y: ln.t + scrollY, w: ln.r - ln.l, h: ln.b - ln.t, ink: rgb(fill), need: big ? 3 : 4.5, who: name(ln.e) });
  }
  const stage = document.querySelector('.stage').getBoundingClientRect();
  if (!x.down && (stage.width < 240 || stage.height < 240)) out.push(`3D stage too small (${stage.width | 0} x ${stage.height | 0})`);
  if (!x.down && !x.print && stage.height > innerHeight * 0.7 + 1) out.push(`3D stage is ${stage.height | 0} px tall, more than 70% of the window (${innerHeight}): it can fill a zoomed screen (B16)`);

  // forced colours (B10): states stay visible in the system's colours, the categories keep theirs, the stage stays dark
  if (x.forced) {
    if (!matchMedia('(forced-colors: active)').matches) out.push('forced colours: the emulation is not on');
    const cur = document.querySelector('#picks .chip[aria-current="true"]'), other = document.querySelector('#picks .chip:not([aria-current])');
    if (!cur || getComputedStyle(cur).backgroundColor === getComputedStyle(other).backgroundColor) out.push('forced colours: the current chip looks like the others');
    const fills = new Set([...document.querySelectorAll('.el')].map(c => getComputedStyle(c).backgroundColor));
    if (fills.size < 10) out.push(`forced colours: the table shows ${fills.size} fills for 10 categories`);
    const sb = rgb(getComputedStyle(document.querySelector('.stage')).backgroundColor);
    if (lum(sb) > 0.2) out.push(`forced colours: the stage is light (${sb}), white atoms vanish on it`);
    for (const d of document.querySelectorAll('#legend .dot')) if (getComputedStyle(d).backgroundColor === 'rgba(0, 0, 0, 0)') out.push('forced colours: a legend dot lost its colour');
  }
  // print (B22): the picture drawn for paper is there, the page is white, no control is printed
  if (x.print) {
    const shot = document.getElementById('shot');
    if (!shown(shot) || !shot.complete || !shot.naturalWidth) out.push('print: the picture is missing from the print sheet');
    else {
      const c = document.createElement('canvas'); c.width = 200; c.height = 144; const g = c.getContext('2d'); g.drawImage(shot, 0, 0, 200, 144);
      const px = g.getImageData(0, 0, 200, 144).data; let ink = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 40 && px[i] + px[i + 1] + px[i + 2] < 600) ink++;
      if (ink < 200 * 144 * 0.01) out.push(`print: the printed picture is nearly empty (${ink} inked pixels)`);
    }
    const bg = rgb(getComputedStyle(document.documentElement).backgroundColor);
    if (lum(bg) < 0.95) out.push(`print: the page is not white (${bg})`);
    for (const c of document.querySelectorAll('button, input, select, canvas')) if (shown(c)) out.push(`print: a control is printed: ${name(c)}`);
  }
  // no WebGL (B13): nothing dead is shown or focusable
  if (x.nogl) for (const c of document.querySelectorAll('#view, .nav button, #styles input, #labels, #reset')) if (c.getClientRects().length || c.tabIndex >= 0 && shown(c)) out.push(`no WebGL: ${name(c)} is still on the page`);
  const cards = document.querySelectorAll('.card').length;
  if (cards !== 4) out.push(`page has ${cards} cards, not 4 (is the check looking at the right boxes?)`);
  const same = document.getElementById('same');
  const text = id => document.getElementById(id).textContent;
  // the text a sighted reader sees: words only for screen readers (.sr, such as a charge said as "plus") are left out
  const vis = e => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('.sr').forEach(n => n.remove()); return c.textContent; };
  const facts = [...document.querySelectorAll('#facts dt')].map(dt => [vis(dt), vis(dt.nextElementSibling)]);
  return { problems: [...new Set(out)], paint, stats: st, title: text('title'), msg: text('msg'),
    same: same.hidden ? 0 : same.querySelectorAll('.chip').length, pressed: same.querySelectorAll('.chip[aria-current="true"]').length, hash: location.hash.slice(1),
    facts, notes: text('notes'), desc: text('desc'), mine: [...document.querySelectorAll('#mine .chip')].filter(shown).map(b => b.textContent), forget: shown(document.getElementById('forget')),
    live: text('live'), joins: shown(document.getElementById('joins')) ? text('joins-list') : null,
    visible: Object.fromEntries((x.ask || []).map(sel => [sel, !!document.querySelector(sel) && shown(document.querySelector(sel))])) };
}"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    socketserver.ThreadingTCPServer.request_queue_size = 128
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/"


CORS = {"access-control-allow-origin": "*", "content-type": "chemical/x-mdl-sdfile"}


def pubchem(route):
    """Stand in for PubChem so the check is repeatable and nothing leaves this machine."""
    url = route.request.url
    SEEN["*"] += 1                                                  # every request, for "decided before any request"
    for k in [*HOLD, *HANG, *BUSY]:
        if k in url:
            SEEN[k] += 1
    if NET["off"] or "offlinium" in url or "fastformula/C3H8O/" in url:
        return route.abort()
    if any(k in url for k in HANG):
        HUNG.append(route)                                          # never answered (aborted when the page closes)
        return
    for k in [*HOLD, *ARMED]:
        if k in url:
            HELD.setdefault(k, []).append(route)
            return
    for k, n in BUSY.items():
        if k in url and SEEN[k] <= n:
            return route.fulfill(status=503, headers=CORS, body="Status: 503")
    answer(route)


def answer(route):
    url = route.request.url
    missing = lambda: route.fulfill(status=404, headers=CORS, body="Status: 404")
    if "/fastformula/" in url:
        rows = FORMULAS.get(url.split("/fastformula/")[1].split("/")[0])
        if not rows:
            return missing()
        return route.fulfill(status=200, headers={**CORS, "content-type": "application/json"}, body=json.dumps({"PropertyTable": {"Properties": rows}}))
    if "/cid/" in url:
        cid = url.split("/cid/")[1].split("/")[0]
        if cid == "24463":                                          # copper sulfate pentahydrate: no 3D record, its real flat one (BUG-013)
            flat = FLAT_SDF if WRONG_DRAWING else (CACHE / "2d-cid-24463.sdf").read_text()
            return missing() if "record_type=3d" in url else route.fulfill(status=200, headers=CORS, body=flat)
        return route.fulfill(status=200, headers=CORS, body=CIDS[cid]()) if cid in CIDS else missing()
    if "flatium" in url:
        return missing() if "record_type=3d" in url else route.fulfill(status=200, headers=CORS, body=FLAT_SDF)
    for k, body in NAMES.items():
        if f"/name/{k}" in url or (k == "amino" and k in url):     # "amino": the long name
            return missing() if "record_type=2d" in url else route.fulfill(status=200, headers=CORS, body=body())
    return missing()


def lum(c):
    r, g, b = [(v / 255 / 12.92) if v / 255 <= 0.03928 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in c[:3]]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def painted_contrast(page, paint):
    """Contrast of each line of text against what is really painted behind it, measured on a screenshot.

    Every pixel of the line's box is compared with the ink colour; the background is taken as the contrast that at least
    a quarter of the box reaches. A median fails for heavy display type (Black Han Sans covers over half of its box, so
    the median pixel is the ink itself); a quarter still holds there, and invisible text scores 1:1 either way.
    The box is widened by 2 px on each side: a one-letter text node ("H" in H<sub>2</sub>O) is a box the width of the
    letter, and a dense letter can cover a quarter of it, so its measure depended on how it fell on the pixel grid (0.3.0).
    """
    img = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert("RGB")
    out = []
    for t in paint:
        box = (max(0, int(t["x"]) - 2), max(0, int(t["y"])), min(img.width, int(t["x"] + t["w"]) + 3), min(img.height, int(t["y"] + t["h"]) + 1))
        if box[2] - box[0] < 2 or box[3] - box[1] < 2:
            continue
        raw, ink = img.crop(box).tobytes(), lum(t["ink"])
        ratios = sorted((max(ink, v) + 0.05) / (min(ink, v) + 0.05) for v in (lum(raw[i:i + 3]) for i in range(0, len(raw), 3)))
        ratio = ratios[int(len(ratios) * 0.75)]
        if ratio < t["need"]:
            out.append(f"low contrast: {t['who']} {ratio:.2f}:1 (needs {t['need']}:1; ink {tuple(t['ink'])} at {box[0]},{box[1]})")
    return out


def settle(page):
    """The page has finished starting, two frames have been painted, and no transition is still part-way (BUG-006)."""
    page.evaluate("""() => window.molLab.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
        .then(() => Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => {}))))""")



def wait_held(page, key):
    """Until the stand-in PubChem holds a request for key (events are delivered while Playwright waits)."""
    for _ in range(200):
        if HELD.get(key):
            return
        page.wait_for_timeout(25)
    raise TimeoutError(f"no request for {key} reached the stand-in PubChem")


# where focus is after an action (0.3.0, B5): on the element wanted, and that element on screen
FOCUS = """(sel) => { const a = document.activeElement, want = sel && document.querySelector(sel), r = a && a !== document.body && a.getBoundingClientRect();
  const who = !a || a === document.body ? 'nothing (the page)' : (a.id ? '#' + a.id : a.tagName.toLowerCase() + (a.dataset.symbol ? `[${a.dataset.symbol}]` : '')
    + (a.dataset.key ? `[${a.dataset.key}]` : '') + ' ' + JSON.stringify((a.textContent || '').trim().slice(0, 24)));
  return { ok: !!want && a === want, who, inView: !!r && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }; }"""
# after a typed search that changed what is shown: the title has focus, and its heading is fully on screen
TITLE_VIEW = """() => { const h = document.querySelector('.lab-head').getBoundingClientRect(), t = document.getElementById('title').getBoundingClientRect();
  return h.top >= -1 && t.bottom <= innerHeight + 1; }"""
# no WebGL, for the no-webgl state: getContext refuses every WebGL kind while the session flag is set (a flag in
# sessionStorage, so it holds across the reload that starts the app again)
NOGL = """try { if (sessionStorage.getItem('ml-check-nogl') === '1') { const g = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/i.test(k) ? null : g.call(this, k, ...a); }; } } catch (e) {}"""
CAMERA = "() => { const v = window.molLab.viewer, p = v.camera.position.clone().sub(v.controls.target); return [Math.atan2(p.x, p.z), p.length(), window.molLab.viewer.motion]; }"
AXE = ROOT / "tools" / "vendor" / "axe.min.js"
AXE_RUN = """() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    resultTypes: ['violations', 'incomplete'] }).then(r => ({
  violations: r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target.join(' ')).slice(0, 4), n: v.nodes.length })),
  incomplete: r.incomplete.map(v => ({ id: v.id, n: v.nodes.length })) }))"""


CDP = {}


def focus_on(page, sel, what):
    """[] when focus is on sel and on screen, else one problem line."""
    f = page.evaluate(FOCUS, sel)
    if not f["ok"]:
        return [f"after {what}, focus is on {f['who']}, expected {sel}"]
    if not f["inView"]:
        return [f"after {what}, the focused {sel} is off screen"]
    return []


def run_step(page, base, step):
    """Do one step; returns the problems it found itself (focus after an action, the viewer's own reactions)."""
    kind, arg = step[0], (step[1] if len(step) > 1 else None)
    out = []
    if kind == "click":
        if page.locator(arg).is_visible():
            # a control at its limit (aria-disabled) can still be pressed, and must say why: Playwright waits for it to be
            # enabled unless forced
            page.click(arg, force=page.get_attribute(arg, "aria-disabled") == "true")
            # a click can start a fetch (the second isomer's shape): wait for the page's own signal, not for two frames.
            # On a slow machine two frames were over before the answer came, and the old picture was judged (BUG-049)
            page.wait_for_function(IDLE)
            settle(page)
            out += focus_on(page, step[2] if len(step) > 2 else arg, f"a click on {arg}")
    elif kind in ("search", "type"):
        before = page.evaluate("() => [document.getElementById('title').textContent, location.hash]")
        page.fill("#q", arg)
        page.press("#q", "Enter")
        if kind == "search":
            # the search form is aria-busy until the answer is on screen. Waiting for the message alone raced:
            # a name lookup reads the browser's store before it says anything, so the old message passed (BUG-017)
            page.wait_for_function(IDLE)
            settle(page)
            # only a typed search that changed what is shown moves focus, to the title, in view; otherwise it stays in the box (B5, B6)
            after = page.evaluate("() => [document.getElementById('title').textContent, location.hash]")
            if after != before:
                out += focus_on(page, "#title", f"the search {arg[:20]!r}")
                if not page.evaluate(TITLE_VIEW):
                    out.append(f"after the search {arg[:20]!r}, the title's heading is not fully on screen")
            else:
                out += focus_on(page, "#q", f"the search {arg[:20]!r}")
    elif kind == "clickheld":
        # a real click whose request is held back: the page must say it is working until the answer is shown
        key = step[2]
        ARMED.add(key)
        page.click(arg)
        wait_held(page, key)
        page.wait_for_timeout(120)                    # well past two frames: a wait that guessed would have judged by now
        if not page.evaluate("() => document.getElementById('msg').hasAttribute('aria-busy')"):
            out.append(f"while the answer to a click on {arg} was on its way, the status line was not marked busy")
        if page.evaluate(IDLE):
            out.append(f"while the answer to a click on {arg} was on its way, the check's idle test already passed")
        ARMED.discard(key)
        for r in HELD.pop(key, []):
            answer(r)
        page.wait_for_function(IDLE)
        settle(page)
        out += focus_on(page, arg, f"a click on {arg}")
    elif kind == "busyclick":
        # the signal the click step waits for must be there in the same task as the click, or that wait is a race (BUG-049)
        if not page.evaluate("sel => { document.querySelector(sel).click(); return document.getElementById('msg').hasAttribute('aria-busy'); }", arg):
            out.append(f"a click on {arg} did not mark the status line busy")
        page.wait_for_function(IDLE)
        settle(page)
    elif kind == "idle":
        page.wait_for_function(IDLE)
    elif kind == "wait":
        page.wait_for_function(arg)
    elif kind == "held":
        wait_held(page, arg)
    elif kind == "release":
        for r in HELD.pop(arg, []):
            answer(r)
    elif kind == "net":
        NET["off"] = arg == "off"
    elif kind == "eval":
        page.evaluate(arg)
    elif kind == "seed":
        page.evaluate(SEED, [SCHEMA])
    elif kind == "reload":
        page.reload()
    elif kind == "press":
        page.focus(arg)
        page.keyboard.press(step[2])
        page.wait_for_function(IDLE)
        settle(page)
        out += focus_on(page, step[3] if len(step) > 3 else arg, f"{step[2]} on {arg}")
    elif kind == "key":
        page.keyboard.press(arg)
        page.wait_for_function(IDLE)
        settle(page)
        out += focus_on(page, step[2], f"{arg}")
    elif kind == "back":
        page.go_back()
        page.wait_for_function(IDLE)
    elif kind == "media":
        page.emulate_media(**arg)
        page.wait_for_timeout(100)                    # the app's media listeners run, then the page settles below
    elif kind == "nogl":
        page.evaluate("on => on ? sessionStorage.setItem('ml-check-nogl', '1') : sessionStorage.removeItem('ml-check-nogl')", arg)
        page.reload()
    elif kind == "dpr":
        # a new device pixel ratio (browser zoom, another screen): the canvas follows at up to 2 (B21)
        # the override lasts as long as its session: kept open until the step that clears it
        if arg:
            cdp = CDP[page] = page.context.new_cdp_session(page)
            vp = page.viewport_size
            cdp.send("Emulation.setDeviceMetricsOverride", {"width": vp["width"], "height": vp["height"], "deviceScaleFactor": arg, "mobile": False})
        else:
            cdp = CDP.pop(page)
            cdp.send("Emulation.clearDeviceMetricsOverride")
            cdp.detach()
        want = min(arg or 1, 2)
        try:
            page.wait_for_function("r => window.molLab.viewer.renderer.getPixelRatio() === r", arg=want, timeout=3000)
        except Exception:
            got = page.evaluate("() => window.molLab.viewer.renderer.getPixelRatio()")
            out.append(f"at device pixel ratio {arg or 1} the picture is drawn at {got}, expected {want}")
        ok = page.evaluate("r => { const c = document.getElementById('view'); return Math.abs(c.width - Math.round(c.clientWidth * r)) <= 1; }", want)
        if not ok:
            out.append(f"at device pixel ratio {arg or 1} the canvas is not {want} pixels per CSS pixel")
    elif kind == "lose":
        page.evaluate("() => { window.molLabLose = window.molLab.viewer.renderer.getContext().getExtension('WEBGL_lose_context'); window.molLabLose.loseContext(); }")
        try:
            page.wait_for_function("() => !document.getElementById('lost').hidden", timeout=3000)
        except Exception:
            out.append("after the graphics context was lost, the page did not say so")
    elif kind == "restore":
        page.evaluate("() => window.molLabLose.restoreContext()")
        try:
            page.wait_for_function("() => document.getElementById('lost').hidden", timeout=3000)
        except Exception:
            out.append("after the graphics context came back, the lost-picture message stayed")
    elif kind == "turn":
        # each button turns or zooms the camera and keeps focus; holding one repeats it (B3)
        settle(page)
        for b, moves in (("left", 0), ("right", 0), ("in", 1), ("out", 1)):
            sel = f'.navb[data-step="{b}"]'
            a = page.evaluate(CAMERA)
            page.click(sel)
            z = page.evaluate(CAMERA)
            if abs(z[moves] - a[moves]) < 1e-3:
                out.append(f"the {b} button did not {'turn' if moves == 0 else 'zoom'} the picture")
            out += focus_on(page, sel, f"a click on the {b} button")
        sel = '.navb[data-step="right"]'
        a = page.evaluate(CAMERA)
        box = page.locator(sel).bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down(); page.wait_for_timeout(900); page.mouse.up()
        z = page.evaluate(CAMERA)
        turned = (z[0] - a[0]) % (2 * math.pi)
        if turned < 3 * math.pi / 18 - 1e-3:
            out.append(f"holding the turn button for 0.9 s turned the picture {math.degrees(turned):.0f} degrees: it does not repeat while held")
        page.evaluate("() => window.molLab.viewer.step('reset')")
    elif kind == "wheel":
        # without focus the wheel scrolls the page and leaves the picture alone; with focus (or Ctrl) it zooms (B16)
        page.evaluate("() => { document.activeElement?.blur(); document.getElementById('view').scrollIntoView({ block: 'center' }); }")
        page.wait_for_timeout(50)
        box = page.locator("#view").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        a, y0 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        page.mouse.wheel(0, 240); page.wait_for_timeout(250)
        z, y1 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        if abs(z[1] - a[1]) > 1e-3:
            out.append("the wheel over the picture zoomed it although the picture had no focus (it should scroll the page)")
        if y1 == y0 and page.evaluate("() => document.documentElement.scrollHeight > innerHeight + scrollY + 10"):
            out.append("the wheel over the picture did not scroll the page")
        page.focus("#view")
        box = page.locator("#view").bounding_box()                 # focusing can scroll: aim at the picture again
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        a, y0 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        page.mouse.wheel(0, 240); page.wait_for_timeout(250)
        z, y1 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        if abs(z[1] - a[1]) < 1e-3:
            out.append("the wheel over the focused picture did not zoom it")
        if y1 != y0:
            out.append("the wheel over the focused picture scrolled the page as well")
        page.evaluate("() => { window.molLab.viewer.step('reset'); scrollTo(0, 0); }")
    elif kind == "block":
        page.route(base + arg, lambda r: r.abort())
    elif kind == "unblock":
        page.unroute(base + arg)
    else:
        raise ValueError(f"unknown step {kind}")
    if kind not in ("held", "net", "type", "wait", "eval", "seed"):
        settle(page)
    return out


def check_want(tag, res, page, want):
    out = []
    msgs = want.get("msg", [])
    for m in [msgs] if isinstance(msgs, str) else msgs:
        if m not in res["msg"]:
            out.append(f"message should say {m!r}, says {res['msg']!r}")
    if "nomsg" in want and want["nomsg"] in res["msg"]:
        out.append(f"message should not say {want['nomsg']!r}, says {res['msg']!r}")
    if "title" in want and res["title"] != want["title"]:
        out.append(f"shows {res['title']!r}, expected {want['title']!r}")
    if "same" in want and (res["same"] != want["same"] or (want["same"] and res["pressed"] != 1)):
        out.append(f"same-composition strip has {res['same']} molecules ({res['pressed']} marked as shown), expected {want['same']}")
    if "hash" in want and res["hash"] != want["hash"]:
        out.append(f"address is #{res['hash']}, expected #{want['hash']}")
    if want.get("mine") and not page.locator("#mine-shelf").is_visible():
        out.append("the lookup was not added to Your lookups")
    if "fact" in want:
        k, v = want["fact"]
        got = dict(res["facts"]).get(k)
        if got != v:
            out.append(f"Facts say {k}: {got!r}, expected {v!r}")
    if "desc" in want and want["desc"] not in res["desc"]:
        out.append(f"the description should say {want['desc']!r}: {res['desc'][:120]!r}")
    if "title_has" in want and want["title_has"] not in res["title"]:
        out.append(f"shows {res['title']!r}, expected a title with {want['title_has']!r}")
    if "fact_has" in want:
        k, v = want["fact_has"]
        got = dict(res["facts"]).get(k) or ""
        if v not in got:
            out.append(f"Facts say {k}: {got!r}, expected it to contain {v!r}")
    for el, r in want.get("radii", {}).items():                      # read back from the drawn balls, not from the data
        got = ((res["stats"] or {}).get("drawn") or {}).get("radii", {}).get(el)
        if got is None or abs(got - r) > 0.005:
            out.append(f"{el} balls are drawn with radius {got}, expected {r}")
    if "note" in want and want["note"] not in res["notes"]:
        out.append(f"notes should mention {want['note']!r}")
    if "nonote" in want and want["nonote"] in res["notes"]:
        out.append(f"notes should not mention {want['nonote']!r}: {res['notes'][:120]!r}")
    if "mine_first" in want:                                         # [] means no names at all
        first = want["mine_first"]
        if (res["mine"][:len(first)] if first else res["mine"]) != first:
            out.append(f"Your lookups start {res['mine'][:3]}, expected {first or 'none'}")
    for name in want.get("mine_not", []):
        if name in res["mine"]:
            out.append(f"Your lookups should not list {name!r}")
    if want.get("forget_visible") and not res["forget"]:
        out.append("the forget control is hidden although lookups are kept")
    if "stored_not" in want:                                         # read straight from IndexedDB, not through the app
        keys = page.evaluate(STORED_KEYS) or []
        for k in want["stored_not"]:
            if k in keys:
                out.append(f"the browser's store still holds the row {k!r}")
    for k, n in want.get("requests", {}).items():
        if SEEN[k] != n:
            out.append(f"{SEEN[k]} requests for {k} reached PubChem, expected {n}")
    if "requests_any" in want and SEEN["*"] != want["requests_any"]:
        out.append(f"{SEEN['*']} requests reached PubChem, expected {want['requests_any']}")
    # 0.3.0 (change-set C)
    if "live" in want and want["live"] not in res["live"]:
        out.append(f"the announcement should say {want['live']!r}, says {res['live']!r}")
    if "joins" in want and want["joins"] not in (res["joins"] or ""):
        out.append(f"the list of every atom's bonds should say {want['joins']!r}: {(res['joins'] or 'not shown')[:100]!r}")
    if "attr" in want:
        sel, a, v = want["attr"]
        got = page.get_attribute(sel, a)
        if got != v:
            out.append(f"{sel} has {a}={got!r}, expected {v!r}")
    if "label_has" in want:
        sel, t = want["label_has"]
        got = page.get_attribute(sel, "aria-label") or ""
        if t not in got:
            out.append(f"{sel} is named {got!r}, expected it to say {t!r}")
    for sel in want.get("visible", []):
        if not res["visible"].get(sel):
            out.append(f"{sel} should be on the page and is not")
    for sel in want.get("hidden", []):
        if res["visible"].get(sel):
            out.append(f"{sel} should be gone and is still on the page")
    if "invalid" in want:                                              # the field is marked and the fault selected (B12)
        f = page.evaluate("() => { const q = document.getElementById('q'); return [q.getAttribute('aria-invalid'), q.getAttribute('aria-describedby'), q.selectionStart, q.selectionEnd, document.activeElement === q]; }")
        if f[0] != "true" or f[1] != "msg":
            out.append(f"the search box is not marked invalid and described by the message (aria-invalid={f[0]!r}, aria-describedby={f[1]!r})")
        if f[2:4] != want["invalid"] or not f[4]:
            out.append(f"the search box selects {f[2]} to {f[3]}{'' if f[4] else ' without focus'}, expected the fault at {want['invalid'][0]} to {want['invalid'][1]}")
    if "ring" in want:
        out += page.evaluate(RING, want["ring"])
    if "picture" in want:
        out += picture_contrast(page, want["picture"])
    return [f"{tag}: {p}" for p in out]


# a focused cell that is also the one shown: the focus outline and the "shown" ring both reach 3:1 (B4)
RING = r"""(sel) => { const out = [], e = document.querySelector(sel);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  if (document.activeElement !== e) out.push(`${sel} does not have focus`);
  if (e.getAttribute('aria-current') !== 'true') out.push(`${sel} is not marked as the element shown (aria-current)`);
  const cs = getComputedStyle(e), card = getComputedStyle(e.closest('.card')), bg = rgb(card.backgroundColor), cell = rgb(cs.backgroundColor);
  if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2) out.push(`${sel} has focus but no outline of 2 px or more`);
  else if (ratio(rgb(cs.outlineColor), bg) < 3) out.push(`the focus outline of ${sel} is ${ratio(rgb(cs.outlineColor), bg).toFixed(2)}:1 against the card (needs 3:1)`);
  const inset = cs.boxShadow.split(/,(?![^(]*\))/).find(p => p.includes('inset'));
  const col = inset && inset.match(/rgba?\([^)]*\)/);
  if (!col) out.push(`${sel}, the element shown, has no inner ring`);
  else if (ratio(rgb(col[0]), cell) < 3) out.push(`the inner ring of ${sel} is ${ratio(rgb(col[0]), cell).toFixed(2)}:1 against its fill (needs 3:1)`);
  return out; }"""

SHOW = """(m) => { const v = window.molLab.viewer; v.root.visible = m !== 'none';
  v.root.traverse(o => { if (o !== v.root && o.userData.part) o.visible = m === 'none' || m === 'all' || o.userData.part === m; }); v.render(); }"""


def picture_contrast(page, mode):
    """The edge of the picture against the stage behind it, at 3:1 (WCAG 1.4.11), measured on screenshots (B8).

    The canvas is shot with the picture (only the shell rings for "ring", only the cell outline for "cell") and without it;
    pixels that change are the picture. For each pixel on its edge the best contrast within 2 px inside the picture is
    taken against the stage at that pixel. At least 90% of the edge must reach 3:1: an outline is seen as a line, so a few
    pixels where two atoms touch do not count against it, and an atom with no light rim fails by far."""
    part = {"all": "all", "rings": "ring", "cell": "cell"}[mode]
    shot = lambda: Image.open(io.BytesIO(page.locator("#view").screenshot(animations="disabled"))).convert("RGB")
    page.evaluate(SHOW, part); on = shot()
    page.evaluate(SHOW, "none"); off = shot()
    page.evaluate(SHOW, "all")
    w, h = on.size
    a, b = on.load(), off.load()
    mask = ImageChops.difference(on, off).convert("L").point(lambda v: 255 if v > 6 else 0)
    inner = mask.filter(ImageFilter.MinFilter(3))
    m, edge = mask.load(), ImageChops.subtract(mask, inner).load()
    L = {}
    def lu(p):
        if p not in L:
            L[p] = lum(p)
        return L[p]
    edges = good = 0
    for y in range(3, h - 3):
        for x in range(3, w - 3):
            if not edge[x, y]:
                continue
            edges += 1
            back, best = lu(b[x, y]), 0
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    if m[x + dx, y + dy]:
                        f = lu(a[x + dx, y + dy])
                        best = max(best, (max(f, back) + 0.05) / (min(f, back) + 0.05))
            good += best >= 3
    if edges < 40:
        return [f"the picture ({mode}) is not drawn: {edges} edge pixels"]
    if good / edges < 0.9:
        return [f"the picture's edge ({mode}) reaches 3:1 against the stage at {100 * good / edges:.0f}% of {edges} pixels (needs 90%)"]
    return []


def expectations(expect, want):
    x = {"atoms": expect, "down": bool(want.get("down")), "forced": bool(want.get("forced")), "print": bool(want.get("print")),
         "nogl": bool(want.get("nogl")), "ask": [*want.get("visible", []), *want.get("hidden", [])]}
    for k in ("sticks", "labels"):
        if k in want:
            x[k] = want[k]
    if "atom" in want:
        x["atom"] = atom_of(want["atom"])
    return x


def run_combo(browser, base, combo):
    """Every state in one theme x font x size: (problems, page states run, stopped early by --fail-fast, axe's
    needs-review counts by rule)."""
    theme, font, (w, h) = combo
    problems, runs, stop, review = [], 0, False, Counter()
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce")
    ctx.set_default_timeout(15000)
    ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)
    if WRONG_DRAWING:
        unguarded = (ROOT / "src" / "app.js").read_text().replace(GUARD, "if (false)")
        ctx.route(base + "src/app.js", lambda r: r.fulfill(status=200, headers={"content-type": "text/javascript"}, body=unguarded))
    ctx.add_init_script(f"try {{ localStorage.setItem('ml-theme', '{theme}'); localStorage.setItem('ml-font', '{font}'); }} catch (e) {{}}")
    ctx.add_init_script(NOGL)
    if font == FONTS[0]:
        ctx.add_init_script(path=str(AXE))               # axe-core in every page; the page's own policy does not apply to it
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
    # the browser logs every 404 and 503 the stand-in PubChem gives, and every request it refuses: expected
    page.on("console", lambda m: errors.append(f"console error: {m.text}") if m.type == "error" and "ERR_FAILED" not in m.text and "404" not in m.text and "Error creating WebGL context" not in m.text and "status of 503" not in m.text else None)
    NET["off"] = False
    HELD.clear()
    for state, hash_, steps, expect, want in STATES:
        tag = f"{theme}/{font}/{w}x{h}/{state}"
        SEEN.clear()
        before = len(problems)
        at = None
        try:
            if page.evaluate("() => matchMedia('print').matches || matchMedia('(forced-colors: active)').matches"):
                page.emulate_media(media="null", forced_colors="null")
            if hash_ is not None:
                page.goto(base + hash_)
                page.reload()
            settle(page)
            if INJECT:
                # through the CSSOM: the page's own security policy refuses injected <style> tags
                for rule in [DEFECT_CSS] + DEFECT_HAZE.replace("} ", "}|").split("|"):
                    page.evaluate("css => { const s = [...document.styleSheets].find(s => s.href && s.href.endsWith('/styles.css')); s.insertRule(css, s.cssRules.length); }", rule)
            found = []
            for at, step in enumerate(steps):
                found += run_step(page, base, step)
            page.evaluate("() => document.fonts.ready")
            res = page.evaluate(JS, expectations(expect, want))
            if font == FONTS[0]:
                found += check_want(tag, res, page, want)
                axe = page.evaluate(AXE_RUN)
                for v in axe["violations"]:
                    found.append(f"axe {v['id']} ({v['impact']}): {v['n']} element{'s' if v['n'] > 1 else ''}, " + "; ".join(v["nodes"]))
                for v in axe["incomplete"]:
                    review[v["id"]] += v["n"]
            else:                                        # the picture and axe do not change with the font: measured once
                found += check_want(tag, res, page, {k: v for k, v in want.items() if k != "picture"})
        except Exception as e:                       # a wait that never ends is a failure of this state, not of the check
            where = f" at step {at + 1} {steps[at][:2]}" if at is not None else ""
            problems.append(f"{tag}: the state did not finish{where}: {str(e).splitlines()[0]}")
            NET["off"] = False
            try:
                page.evaluate("() => { delete window.molLabTune; }")
            except Exception:
                pass
        else:
            runs += 1
            for prob in res["problems"] + (painted_contrast(page, res["paint"]) if font == FONTS[0] else []):
                problems.append(f"{tag}: {prob}")
            problems.extend(p if p.startswith(tag) else f"{tag}: {p}" for p in found)
            if SHOTS and font == FONTS[0] and (w, h) != (768, 1024):
                SHOTS.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(SHOTS / f"{theme}-{w}-{state}.png"), full_page=True)
        # undo what the state set up for the next one (no-webgl), once everything above has looked at this page
        try:
            for step in want.get("after", []):
                run_step(page, base, step)
        except Exception as e:
            problems.append(f"{tag}: could not undo the state's set-up: {str(e).splitlines()[0]}")
        problems.extend(f"{tag}: {e}" for e in errors)
        errors.clear()
        if FAIL_FAST and len(problems) > before:
            stop = True
            break
    for r in HUNG + [r for rs in HELD.values() for r in rs]:
        try:
            r.abort()
        except Exception:
            pass                                    # the page gave up on it already
    HUNG.clear(); HELD.clear()
    ctx.close()
    return problems, runs, stop, review


def run_motion(browser, base):
    """With reduced motion off, the electrons move and a structure turns. One Motion control stops the model and the
    glyph background together, is remembered, follows a live change of the system setting, and turning by key stops
    the spin (B11, B26)."""
    problems = []
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="no-preference")
    page = ctx.new_page()
    page.goto(base + "#e=C&v=atom"); settle(page); page.wait_for_timeout(600)
    if not page.evaluate("() => window.molLab.viewer.phase > 0.1"):
        problems.append("motion: electrons did not move with motion on")
    page.goto(base + "#c=water"); page.reload(); settle(page); page.wait_for_timeout(600)
    if not page.evaluate("() => Math.abs(window.molLab.viewer.root.rotation.y) > 0.05"):
        problems.append("motion: the molecule did not turn with motion on")
    still = lambda: page.evaluate("""() => new Promise(r => { const f = window.molLab.field(), y = window.molLab.viewer.root.rotation.y;
        setTimeout(() => r([window.molLab.field() - f, window.molLab.viewer.root.rotation.y - y]), 500); })""")
    moved = still()
    if moved[0] <= 0:
        problems.append("motion: the glyph background did not move with motion on")
    # turning by key stops the spin, and the Motion control says so
    page.focus("#view"); page.keyboard.press("ArrowLeft"); page.wait_for_timeout(100)
    if still()[1] != 0 or page.get_attribute("#motion", "aria-pressed") != "false":
        problems.append("motion: turning the picture by key did not stop the spin (or Motion still says on)")
    # one control for both, remembered across a reload
    page.reload(); settle(page)
    if page.get_attribute("#motion", "aria-pressed") != "true":
        problems.append("motion: a turn by key was remembered as a choice to stop motion")
    page.click("#motion"); page.wait_for_timeout(100)
    got = still()
    if got != [0, 0]:
        problems.append(f"motion: with Motion off, the background drew {got[0]} frames and the model turned {got[1]:.3f}")
    page.reload(); settle(page); page.wait_for_timeout(300)
    if page.get_attribute("#motion", "aria-pressed") != "false" or still() != [0, 0]:
        problems.append("motion: Motion off was not remembered after a reload")
    page.click("#motion"); page.wait_for_timeout(300)
    if still()[1] == 0:
        problems.append("motion: Motion on again did not start the model")
    # a live change of the system setting is followed, and wins over the old choice
    page.emulate_media(reduced_motion="reduce"); page.wait_for_timeout(200)
    if page.get_attribute("#motion", "aria-pressed") != "false" or still() != [0, 0]:
        problems.append("motion: turning on Reduce motion in the system did not stop the page")
    ctx.close()
    return problems, 0, False, Counter()


# One worker process: its own local server (own port) and its own browser, kept for every task it is given.
WORKER = {}


def worker_start():
    from multiprocessing.util import Finalize
    pw = sync_playwright().start()
    WORKER.update(pw=pw, base=serve(), browser=pw.chromium.launch(args=[*ANGLE, "--enable-gpu", "--ignore-gpu-blocklist"]))
    Finalize(None, worker_stop, exitpriority=10)    # runs when the pool closes the worker normally: no browser left behind


def worker_stop():
    for k in ("browser", "pw"):
        try:
            WORKER[k].close() if k == "browser" else WORKER[k].stop()
        except Exception:
            pass


def worker_task(task):
    try:
        if task == "motion":
            return run_motion(WORKER["browser"], WORKER["base"])
        return run_combo(WORKER["browser"], WORKER["base"], task)
    except Exception as e:                           # a crashed browser is a failure of the run, never a silent gap
        return [f"{task}: the worker failed: {str(e).splitlines()[0] if str(e) else type(e).__name__}"], 0, False, Counter()


def jobs_wanted(combos):
    """--jobs N; by default half the CPU count (each worker is a whole browser with a GPU process), at most the combinations."""
    arg = next((a.split("=", 1)[1] for a in ARGS if a.startswith("--jobs=")), None)
    if arg is None and "--jobs" in ARGS:
        arg = ARGS[ARGS.index("--jobs") + 1]
    n = int(arg) if arg else max(1, (os.cpu_count() or 2) // 2)
    return max(1, min(n, combos + 1))


def main():
    app_js = (ROOT / "src" / "app.js").read_text()
    if WRONG_DRAWING and app_js.count(GUARD) != 1:
        print(f"INJECT 2 BROKEN: the guard {GUARD!r} is in src/app.js {app_js.count(GUARD)} times, not once; update GUARD")
        sys.exit(1)
    combos = [(t, f, s) for t in THEMES for f in FONTS for s in SIZES]
    tasks = [*combos, "motion"]
    jobs = jobs_wanted(len(combos))
    problems, runs, stop, review = [], 0, False, Counter()
    if jobs == 1:                                    # the serial path: one browser, every combination in order
        with sync_playwright() as p:
            base = serve()
            browser = p.chromium.launch(args=[*ANGLE, "--enable-gpu", "--ignore-gpu-blocklist"])
            for task in tasks:
                if stop:
                    break
                got = run_motion(browser, base) if task == "motion" else run_combo(browser, base, task)
                problems += got[0]; runs += got[1]; stop = got[2]; review += got[3]
            browser.close()
    else:
        # worker processes, each with its own server and browser. Results are merged in the order of the task list, and
        # the printed lines are sorted, so the output is the serial run's whatever order the workers finish in.
        import multiprocessing as mp
        pool = mp.get_context("spawn").Pool(jobs, initializer=worker_start)
        try:
            for got in pool.imap(worker_task, tasks):
                if stop:
                    continue
                problems += got[0]; runs += got[1]; stop = got[2]; review += got[3]
        finally:
            pool.close(); pool.join()
    seen = sorted(set(problems))
    for line in seen:
        print("FAIL", line)
    if review:                                       # axe's "needs review": listed for a person to look at, not failures
        print("AXE NEEDS REVIEW: " + ", ".join(f"{k} x{n}" for k, n in sorted(review.items())))
    combos = len(THEMES) * len(FONTS) * len(SIZES)
    print(f"{'LAYOUT FAIL' if seen else 'LAYOUT OK'}: {len(seen)} problems in {runs} page states ({combos} theme x font x size combinations, {len(STATES)} states each)"
          + (" (stopped at the first failing state)" if stop else ""))
    if INJECT_KIND in MUST_REPORT:
        kinds = {k: sum(1 for line in seen if line.split(": ", 1)[-1].startswith(k) or f": {k}" in line) for k in MUST_REPORT[INJECT_KIND]}
        ok = all(kinds.values())
        print(f"INJECT {INJECT_KIND} {'OK: failed as expected' if ok else 'BROKEN: the check did not report it'} "
              f"({len(seen)} problems: " + ", ".join(f"{n} {k!r}" for k, n in kinds.items()) + ")")
        sys.exit(0 if ok else 1)
    sys.exit(1 if seen else 0)


if __name__ == "__main__":
    main()
