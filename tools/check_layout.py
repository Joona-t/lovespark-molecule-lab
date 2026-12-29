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
import datetime
import threading, functools, http.server, io, json, math, os, re, socketserver, statistics, sys, threading, time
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
ALL_THEMES = ["kr-seoul", "kr-gingham", "kr-holo", "kr-neon"]
THEMES = ["kr-seoul"] if SMOKE else ALL_THEMES
def opt_values(name):
    """Every value of a repeatable option, as --name=VALUE or --name VALUE (both spellings, so PowerShell and sh agree)."""
    out = [a.split("=", 1)[1] for a in ARGS if a.startswith(name + "=")]
    out += [ARGS[i + 1] for i, a in enumerate(ARGS) if a == name and i + 1 < len(ARGS)]
    return out


# --theme kr-neon (repeatable): only that theme; CI runs one job per theme (0.4.0, a full run in one job did not fit its hour)
ONLY = opt_values("--theme")
assert all(t in ALL_THEMES for t in ONLY), f"--theme must be one of {', '.join(ALL_THEMES)}, not {ONLY}"
THEMES = ONLY or THEMES                                                      # with --smoke, the named theme instead of Seoul
FONTS = [""] if QUICK or SMOKE else ["", "dyslexic", "atkinson"]         # "" is the theme's own font
SIZES = [(1440, 900)] if SMOKE else [(1440, 900), (768, 1024), (390, 844)]
# --browser firefox | webkit: the same states in another engine (0.4.0). Chromium is the default and the full run; the
# others are run with --smoke in the gates (tools/gates.sh, CI). Only Chromium takes the GPU flags below.
BROWSER = next((a.split("=", 1)[1] for a in ARGS if a.startswith("--browser=")), None) or (ARGS[ARGS.index("--browser") + 1] if "--browser" in ARGS else "chromium")
assert BROWSER in ("chromium", "firefox", "webkit"), f"--browser must be chromium, firefox or webkit, not {BROWSER!r}"
# --slow: every page's CPU throttled 6 times through the DevTools protocol, as slow as CI's Linux runner or slower
# (about 2 s a page state there); proves a wait follows the page's own signal and not a guess at how long it takes
SLOW = "--slow" in ARGS
TRACE = os.environ.get("MOL_TRACE") == "1"
assert not SLOW or BROWSER == "chromium", "--slow throttles through the DevTools protocol, which only Chromium has"
SLOW_KEEP = []                                      # the throttling lasts as long as its DevTools session: kept open
TIMEOUT = 60000 if SLOW else 15000                  # a cap on a wait for a condition, not a guess: a pass never waits it out
# --extra=motion (offline, touch): run only that extra, without the theme x font x size combinations
EXTRA_ONLY = [a.split("=", 1)[1] for a in ARGS if a.startswith("--extra=")]
# --only-state NAME (repeatable; --state=NAME is the same): run only that state, and the states it continues from. A state
# with no address of its own (None below) goes on from the page the state before it left, so it is run after the states
# before it, back to the nearest one that loads an address; that chain runs in a fresh browser context of its own, so
# nothing from an earlier, unrelated state is carried in. "extra:offline" (motion, touch) runs that extra alone. Each named
# target gets one line, "ONLY <name>: ok", "fail" or "unknown", for the mutation gate's kill map (tools/mutants.py).
STATE_ONLY = opt_values("--only-state") + opt_values("--state")
# What another engine cannot run, and why (0.4.0). Each is printed in the run's summary line; nothing is left out silently.
# Measured in WebKit 26.4 (Playwright 1.60) on 2026-12-04.
NOT_RUN = {
    "pixel-ratio": "needs the DevTools protocol (a device pixel ratio override)",
    "forced-colours": "forced colours are Windows High Contrast; only Chromium emulates them (Safari and Firefox on a Mac have none)",
} if BROWSER != "chromium" else {}
ENGINE_NOTES = [] if BROWSER == "chromium" else [
    "focus after a mouse click is not asserted: WebKit (as Safari) does not focus a button on a click; focus after keys is",
    "the clipboard is not read back: Playwright grants clipboard reading only in Chromium; the announcement is checked",
    "Playwright's screenshot stylesheet, refused by the page's policy, is not counted: the page itself sets none",
] if BROWSER == "webkit" else []
# the statement pages, each checked alone in every theme, font and size (0.4.0)
PAGES = ["credits.html", "privacy.html", "accessibility.html"]
# the GPU path: Metal on macOS; elsewhere (CI on Linux) the software renderer
# the GPU path on Windows is Direct3D 11 (measured on a Windows 11 machine, 0.4.0: the smoke run draws on the graphics card and passes)
ANGLE = (["--use-angle=metal"] if sys.platform == "darwin" and not SLOW else ["--use-angle=d3d11"] if sys.platform == "win32" and not SLOW
         else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
# (--slow also draws in software, as CI's Linux runner does: there every WebGL frame costs CPU time, which the throttle multiplies)


class NoStart(Exception):
    """The browser under test could not start: not a page that passed or failed. The run ends with exit 3."""


def launch(pw):
    """The browser under test: Chromium with the GPU path, or Firefox or WebKit as they come. Every engine's launch is in
    the same try (0.4.0, CHK-4: Chromium's was not, and in a worker process an uncaught failure made the pool start a new
    worker for ever). It raises NoStart; the serial path and the worker pool both turn that into exit 3."""
    try:
        if BROWSER == "chromium":
            return pw.chromium.launch(args=[*ANGLE, "--enable-gpu", "--ignore-gpu-blocklist"], timeout=90000)
        return getattr(pw, BROWSER).launch(timeout=90000)
    except Exception as e:
        lines = str(e).splitlines() or [type(e).__name__]
        raise NoStart(next((l.strip() for l in lines if "Error" in l or "failed" in l or "doesn't exist" in l), lines[0])[:300]) from None


def no_start(why):
    print(f"LAYOUT FAIL: {BROWSER} could not start, so no page state was checked: {why}", flush=True)
    sys.exit(3)


# A state that never ends (0.4.0, BUG-095). Playwright's evaluate has no timeout of its own: when WebKit's content process
# died on a Windows machine, the call waited for an answer that never came and the run printed nothing for 42 minutes.
# No Playwright call can be interrupted from another thread, so the watchdog ends the whole process: it names the state,
# prints the verdict line and exits 4 (an ERROR for the mutation gate, never a kill). The cap is ten times the cap on one
# wait: a passing state takes seconds, and a failing one runs out of its own waits long before it.
STALL = 10 * TIMEOUT / 1000
STALLED = 4


class watchdog:
    def __init__(self, tag, cap=STALL):
        self.tag, self.cap = tag, cap

    def __enter__(self):
        self.timer = threading.Timer(self.cap, self.fire)
        self.timer.daemon = True
        self.timer.start()

    def __exit__(self, *exc):
        self.timer.cancel()

    def fire(self):
        print(f"FAIL {self.tag}: the browser stopped answering: the state did not end within {self.cap:.0f} s", flush=True)
        print(f"LAYOUT FAIL: {BROWSER} stopped answering in {self.tag}; the run was ended there (exit {STALLED})", flush=True)
        os._exit(STALLED)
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
# none of those kinds comes from axe, so an injected run skips axe: it cannot change the verdict, and it is the slowest
# part of a state (0.4.0, item 10). The header line of such a run says so.
AXE_ON = not INJECT_KIND

VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
ELEMENTS = {e["symbol"]: e for e in json.loads((ROOT / "data" / "elements.json").read_text(encoding="utf-8"))["elements"]}
SCHEMA = int(re.search(r"export const SCHEMA = (\d+);", (ROOT / "src" / "store.js").read_text(encoding="utf-8")).group(1))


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
# 0.7.0: the editor reads its drawing in a worker of its own; it has finished when nothing is pending
DRAW_IDLE = "() => window.molLab.draw && !window.molLab.draw.state().pending"
# click points for the pointer state, from the SVG's own geometry: the drawing area scrolled into view, then a point in it
# (fractions of its box), the centre of atom N's drawn mark, or the middle of bond N's drawn line, through the SVG's
# screen matrix. None of them asks the editor where its atoms are
DRAW_AT = """(fx, fy) => { const a = document.getElementById('draw-area'); a.scrollIntoView({ block: 'center' });
  const r = a.getBoundingClientRect(); return { x: r.left + r.width * fx, y: r.top + r.height * fy }; }"""
ATOM_AT = """(i) => { const g = document.querySelector(`#draw-svg [data-atom="${i}"]`); g.scrollIntoView({ block: 'center' });
  const m = g.querySelector('.draw-label, .draw-dot'), r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }"""
BOND_AT = """(k) => { const l = document.querySelector(`#draw-svg [data-bond="${k}"] .draw-line`); l.scrollIntoView({ block: 'center' });
  const svg = l.ownerSVGElement, m = svg.getScreenCTM(), p = svg.createSVGPoint();
  p.x = (l.x1.baseVal.value + l.x2.baseVal.value) / 2; p.y = (l.y1.baseVal.value + l.y2.baseVal.value) / 2;
  const q = p.matrixTransform(m); return { x: q.x, y: q.y }; }"""
def at(js, *args):
    """A function of no arguments for the mouseat step: js applied to args."""
    return f"() => ({js})({', '.join(json.dumps(a) for a in args)})"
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

# for the Built-in only states (0.4.0 fix round): the switch is on; the address carries ?pubchem=off; every link to a page
# of the site itself (not another site, not a place on this page) carries it too
BUILTIN_ON = "() => document.getElementById('builtin').checked"
ADDRESS_OFF = "() => new URLSearchParams(location.search).get('pubchem') === 'off'"
LINKS_OFF = r"""() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !/^([a-z][\w+.-]*:|\/\/|#)/i.test(h))
  .every(h => /[?&]pubchem=off(&|#|$)/.test(h))"""
# the label sprites shown, as boxes on screen (the same box placeLabels in src/viewer.js keeps apart)
LABEL_BOXES = """const v = window.molLab.viewer, H = v.canvas.clientHeight, W = v.canvas.clientWidth, perPx = 2 * Math.tan(v.camera.fov * Math.PI / 360) / H;
  const all = v.labelSprites, shown = all.filter(s => s.visible);
  const boxes = shown.map(s => { const p = s.getWorldPosition(s.position.clone()), d = p.distanceTo(v.camera.position), k = s.getWorldScale(s.scale.clone()).x, q = p.clone().project(v.camera);
    const px = k / (perPx * d); return { x: (q.x + 1) * W / 2, y: (1 - q.y) * H / 2, w: px * (s.userData.text.length > 1 ? 0.8 : 0.58) / 2, h: px * 0.33, px }; });"""
# some labels hidden (behind a ball, or under a nearer label), and no two shown ones on each other
LABELS_APART = "() => { " + LABEL_BOXES + """
  if (!shown.length || shown.length >= all.length) return false;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j];
    if (Math.abs(a.x - b.x) < a.w + b.w && Math.abs(a.y - b.y) < a.h + b.h) return false; }
  return true; }"""
# every label shown at least 32 CSS px across (LABEL_MIN_PX in src/viewer.js)
LABELS_BIG = "() => { " + LABEL_BOXES + """
  return shown.length > 0 && boxes.every(b => b.px >= 31.5); }"""

# ---- the screenshot readers' second pass (BUG-098..104)
# BUG-098: at 320 px both Bonds tables fit their card ("Lengt", "Siz" and the units were cut at its edge in OpenDyslexic)
# BUG-124: the geometry of a click on the picture, worked out by the check itself (no call to the viewer's atomAt or
# atomPoint): where each ball and stick is drawn, what a ray from the camera meets first, and the client pixel of a point.
PICK_GEOMETRY = r"""([kind, n]) => {
  const v = window.molLab.viewer, balls = v.atomBalls, model = v.model;
  if (!balls || !balls.length) return { why: 'no atoms are drawn' };
  v.root.updateMatrixWorld(true); v.camera.updateMatrixWorld(true);
  const M = v.root.matrixWorld.elements, scale = Math.hypot(M[0], M[1], M[2]);
  const world = b => [M[0] * b.x + M[4] * b.y + M[8] * b.z + M[12], M[1] * b.x + M[5] * b.y + M[9] * b.z + M[13], M[2] * b.x + M[6] * b.y + M[10] * b.z + M[14]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a));
  const C = v.camera.matrixWorld.elements.slice(12, 15), V = v.camera.matrixWorldInverse.elements, P = v.camera.projectionMatrix.elements;
  const mul = (m, a) => [0, 1, 2, 3].map(r => m[r] * a[0] + m[4 + r] * a[1] + m[8 + r] * a[2] + m[12 + r] * a[3]);
  const rect = v.canvas.getBoundingClientRect(), fov = v.camera.fov * Math.PI / 180;
  const pixel = w => { const c = mul(P, mul(V, [...w, 1])); return [Math.round(rect.left + (c[0] / c[3] + 1) / 2 * rect.width), Math.round(rect.top + (1 - c[1] / c[3]) / 2 * rect.height)]; };
  const perPixel = depth => 2 * depth * Math.tan(fov / 2) / rect.height;      // world units per CSS pixel at that depth
  const B = balls.map(b => ({ c: world(b), r: b.r * scale }));
  // sticks as drawn in ball and stick: each bond's line, as thick as its widest stick and the gap of a double or triple
  const sticks = v.drawnStyle === 'ball' ? model.bonds.map(b => ({ a: b.a, b: b.b, order: b.order, p: B[b.a].c, q: B[b.b].c, r: 0.3 * scale })) : [];
  // where a ray (from C along unit d) first meets a ball grown by g, or Infinity
  const ballEntry = (d, ball, g) => { const t = dot(sub(ball.c, C), d), e = sub(sub(ball.c, C), d.map(x => x * t)), h = (ball.r + g) ** 2 - dot(e, e); return h < 0 ? Infinity : t - Math.sqrt(h); };
  // the nearest approach of the ray to a stick's line segment: { dist, t } (t along the ray)
  const near = (d, s) => { const u = sub(s.q, s.p), w = sub(C, s.p), a = dot(u, u), b = dot(u, d), e = dot(d, w), c = dot(u, w), den = a - b * b;
    let sc = den > 1e-12 ? (c - b * e) / den : 0; sc = Math.max(0, Math.min(1, sc)); let t = sc * b - e; if (t < 0) t = 0;
    const cp = [s.p[0] + u[0] * sc, s.p[1] + u[1] * sc, s.p[2] + u[2] * sc], rp = [C[0] + d[0] * t, C[1] + d[1] * t, C[2] + d[2] * t];
    return { dist: len(sub(cp, rp)), t }; };
  const seen = ([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y) === v.canvas;
  if (kind === 'pickvisible') {
    const good = [];
    B.forEach((ball, i) => {
      const to = sub(ball.c, C), dist = len(to), d = to.map(x => x / dist), m = 3 * perPixel(dist), front = dist - ball.r;
      if (ball.r / perPixel(dist) < 5) return;
      if (B.some((o, j) => j !== i && ballEntry(d, o, m) < front)) return;
      if (sticks.some(s => { const k = near(d, s); return k.dist < s.r + m && k.t < front; })) return;
      const xy = pixel(ball.c);
      if (!seen(xy)) return;
      const behind = B.some((o, j) => j !== i && ballEntry(d, o, 0) > dist && ballEntry(d, o, 0) < Infinity);
      good.push({ i, x: xy[0], y: xy[1], behind });
    });
    good.sort((p, q) => (q.behind - p.behind) || (p.i - q.i));
    if (good.length < n) return { why: `only ${good.length} atoms are seen unoccluded at their centres (3 px to spare, inside the window), ${n} were to be clicked` };
    return { points: good.slice(0, n).sort((p, q) => p.i - q.i) };
  }
  // pickstick: a point on a bond's line, halfway between the two balls' surfaces, where the stick is the nearest thing
  for (const s of sticks.filter(s => s.order === 1)) for (const f of [0.5, 0.4, 0.6]) {   // a single bond: one stick on its line
    const w = [0, 1, 2].map(k => s.p[k] + (s.q[k] - s.p[k]) * f), to = sub(w, C), dist = len(to), d = to.map(x => x / dist), px = perPixel(dist), m = 3 * px;
    if (0.11 * scale / px < 2) continue;                        // the stick (radius 0.11) 2 px or more round its line: a rounded click is within 0.71 px
    if (B.some(o => ballEntry(d, o, m) < dist + m)) continue;   // a ball at or in front of the point
    if (sticks.some(o => o !== s && near(d, o).dist < o.r + m && near(d, o).t < dist + 0.3 * scale)) continue;
    const behind = B.findIndex(o => ballEntry(d, o, -m) > dist + 0.3 * scale && ballEntry(d, o, -m) < Infinity);
    if (behind < 0) continue;
    const xy = pixel(w);
    if (!seen(xy)) continue;
    return { points: [{ x: xy[0], y: xy[1], bond: `${s.a}-${s.b}`, behind }] };
  }
  return { why: 'no point was found where a stick is the nearest thing and a ball lies behind it' };
}"""

# 0.6.0: a third table (dihedral angles) follows them; it may scroll (SCROLL_CUE says so), the Bonds and Angles tables may not.
# All three must be there, and the two are found by their captions, not by their count
TABLES_FIT = """() => { const b = [...document.querySelectorAll('.mscroll')], cap = x => x.querySelector('caption')?.textContent || '';
  const two = b.filter(x => /^(Bond lengths|Angles at atoms)/.test(cap(x)));
  return b.length === 3 && b.some(x => /^Dihedral angles/.test(cap(x))) && two.length === 2 && two.every(x => x.scrollWidth <= x.clientWidth + 1); }"""
# BUG-098: a table that is wider than its scroller says so in a line that is seen, just above it, and is a tab stop; one
# that fits says nothing
SCROLL_CUE = """() => [...document.querySelectorAll('.mscroll')].every(b => { const wide = b.scrollWidth > b.clientWidth + 1, cue = b.previousElementSibling;
  const seen = !!cue && cue.matches('.mcue') && cue.getClientRects().length > 0 && /Scroll sideways to see the rest of the table/.test(cue.textContent);
  return wide ? seen && b.tabIndex === 0 : !seen; })"""
SCROLL_CUE_SOME = "() => [...document.querySelectorAll('.mscroll')].some(b => b.scrollWidth > b.clientWidth + 1)"
# BUG-105: the search box's example ("H2O, salt, CCO" since BUG-114) shows whole: typed in as a value, it does not scroll the field
PLACEHOLDER_WHOLE = "() => { const q = document.getElementById('q'), v = q.value; q.value = q.placeholder; const fits = q.scrollWidth <= q.clientWidth; q.value = v; return fits; }"
# BUG-102: no word of "Cite this" breaks across lines (an address wraps only after / # = ? & . -), measured where its letters are painted
CITE_WHOLE = r"""() => { const w = document.createTreeWalker(document.getElementById('cite-text'), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.textContent.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    if (m[0].length < 2) continue;
    const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
    const tops = [...r.getClientRects()].filter(q => q.width >= 1).map(q => q.top);
    if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 4) return false; }
  return document.getElementById('cite-text').textContent.length > 0; }"""
# BUG-103: each label shown, as a box of the page with the colour of its letters (the sprite's userData.ink), for painted_contrast
LABEL_PAINT = "() => { " + LABEL_BOXES + """
  const c = v.canvas.getBoundingClientRect(), hex = h => /^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
  return boxes.map((b, i) => ({ x: c.left + scrollX + b.x - b.w, y: c.top + scrollY + b.y - b.h, w: 2 * b.w, h: 2 * b.h, ink: hex(shown[i].userData.ink), who: `the atom label "${shown[i].userData.text}"` })); }"""

# state name -> (address hash or None, steps to run, expected atoms drawn or None, what else must be true)
# a protein-sized PDB (0.6.0): one atom more than the lab draws, so it is refused with a pointer to Mol*
BIG_PDB = "".join(f"ATOM  {i % 100000:5d}  CA  ALA A{i % 10000:4d}    {i % 50:8.3f}{i % 37:8.3f}{i % 23:8.3f}  1.00  0.00           C\n" for i in range(1, 10002)).encode()

STATES = [
    ("water", "", [], 3, {"sticks": 4}),
    ("oganesson-atom", "#e=Og&v=atom", [], 295, {"atom": "Og"}),
    # 0.3.0: the third press is at the limit: the button says so (aria-disabled) and keeps focus (BUG-038)
    ("iron-crystal-3", "#e=Fe&v=form", [("click", "#cells-more"), ("click", "#cells-more"), ("click", "#cells-more")], 91,
     {"fact": ("Melting point", "1811 K (1538 °C)"), "attr": ("#cells-more", "aria-disabled", "true"), "live": "3 cells wide is the largest block"}),
    ("magnesium-filled", "#e=Mg&v=form", [("click", "#style-fill")], 17, {"sticks": 0}),
    # mercury has no pure-element form: its atom is shown, with no drawing style to choose (the click on #style-ball this
    # state had was never made: the control is hidden, and the click step skipped hidden controls until 0.4.0, CHK-1)
    ("mercury-no-form", "#e=Hg&v=form", [], 80 + 122, {"atom": "Hg", "fact": ("Neutrons", "122 (most common isotope, mercury-202)"), "hidden": ["#style-ball"]}),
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
     {"title": "dimethyl ether", "same": 2, "msg": "CH3OCH3: 9 atoms, 46.07 g/mol (C2H6O in Hill order)", "hash": "f=CH3OCH3&n=dimethyl+ether&cid=8254",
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
    # (quartz offers no drawing style; its click on #style-ball was never made, see mercury-no-form)
    ("quartz", "#c=quartz", [], 24, {"note": "No molecules here"}),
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
    # ---- 0.4.0 (change-set D): what each picture is, bonds and angles, sharing, built-in only, the WCAG overrides
    # the record's identity: PubChem's CID, IUPAC name and InChIKey (built in: fetched in the build, tools/cache)
    ("identity-builtin", "#c=caffeine", [], 24, {"facts_all": [("PubChem CID", "2519"), ("IUPAC name", "1,3,7-trimethylpurine-2,6-dione"),
                                                               ("InChIKey", "RYYVLZVUVIJVGH-UHFFFAOYSA-N"), ("Retrieved", "on or before 2026-12-04")],
                                                 "note": "is not at an energy minimum and may not represent the lowest energetic form"}),
    # a record fetched now: one more request for its identifiers, and today's date
    ("identity-lookup", None, [("search", "gammaium")], 24, {"title": "gammaium", "facts_all": [("PubChem CID", "2519"), ("InChIKey", "RYYVLZVUVIJVGH-UHFFFAOYSA-N")],
                                                             "fact_today": "Retrieved"}),
    # PubChem has no identifiers for this record (the stand-in answers 404): the record is still shown, and the facts say so
    ("identity-missing", None, [("search", "deltaium")], 14, {"title": "deltaium", "facts_all": [("PubChem CID", "7416"), ("IUPAC name", "not retrieved"), ("InChIKey", "not retrieved")]}),
    # a flat drawing says why there is no 3D shape, in PubChem's words
    # (quoted whole since the 0.4.0 fix round: the quotation had stopped before "and contains only atom types recognized by
    # the MMFF94s force field", CHEM-5)
    ("flat-why", None, [("search", "flatium chloride")], 2, {"note": ["has a single covalent unit (i.e., not a salt or a mixture), and contains only atom types recognized by the MMFF94s force field"]}),
    # "Cite this": the record, PubChem's citation, the version and the address; Copy citation keeps focus and says so
    ("cite-pubchem", "#c=caffeine", [("click", "#cite > summary"), ("click", "#cite-copy")], 24,
     # served from 127.0.0.1, so the citation gives the repository and says the copy ran locally (decision 13)
     {"cite": [f"Caffeine. Molecule Lab {VERSION}, run locally from its source code: https://github.com/Joona-t/lovespark-molecule-lab.", "PubChem Identifier: CID 2519. URL: https://pubchem.ncbi.nlm.nih.gov/compound/2519#section=3D-Conformer. Retrieved on or before 2026-12-04.",
               "InChIKey: RYYVLZVUVIJVGH-UHFFFAOYSA-N.", "Kim S, Chen J, Cheng T, et al. PubChem 2025 update.", "PubChem3D: A new resource for scientists."],
      "live": "Citation copied", "clipboard": "PubChem Identifier: CID 2519", "visible": ["#cite", "#cite-text"], "cite_not": ["127.0.0.1"]}),
    ("cite-crystal", "#c=sodium+chloride", [("click", "#cite > summary")], 27, {"cite": ["Jürgens", "doi:10.1021/ic991044f", "record 4300180", "Crystallography Open Database (COD)"],
                                                                                 "visible": ["#cite", "#cite-text"],
                                                                                 # BUG-099: a salt's legend names its ions as ions, as the description does
                                                                                 "has_text": [("#legend", "Sodium ions (14 drawn)"), ("#legend", "Chloride ions (13 drawn)")],
                                                                                 "true": [("() => !/Chlorine/.test(document.getElementById('legend').textContent)", "the legend should name chloride ions, not chlorine ions")]}),
    # BUG-102: on a phone, the addresses in "Cite this" wrap only after / # = ? & . -, never inside a word ("compoun/d", "43001/80")
    ("cite-phone", "#c=caffeine", [("viewport", 390, 844), ("click", "#cite > summary")], 24,
     {"cite": ["https://pubchem.ncbi.nlm.nih.gov/compound/2519#section=3D-Conformer."], "true": [(CITE_WHOLE, "a word in Cite this is broken across lines on a phone")], "after": [("viewport",)]}),
    ("cite-crystal-phone", "#c=sodium+chloride", [("viewport", 390, 844), ("click", "#cite > summary")], 27,
     {"cite": ["https://www.crystallography.net/cod/4300180.html."], "true": [(CITE_WHOLE, "a word in Cite this is broken across lines on a phone")], "after": [("viewport",)]}),
    # "Bonds and angles": tables measured on the shape, atoms named as on the picture (short names since the 0.4.0 fix
    # round, decision 4: "C1 – N2", so no cell has to break a word on a phone)
    ("measure-water", "#c=water", [("click", "#measure > summary")], 3, {"measure": ["O – H1", "0.969 Å", "H1 – O – H2", "104.0°", "not measured in a laboratory",
                                                                                 "O is the only oxygen, so it has no number"]}),   # BUG-100
    ("measure-numbers", "#c=caffeine", [("click", "#measure > summary"), ("click", "#labels"), ("click", "#numbers")], 24,
     {"measure": ["C1 – ", "Angles at atoms with two or more bonds"], "labels": 24, "numbered": 24, "hash": "c=caffeine&l=numbers", "live": "Atom numbers shown"}),
    ("measure-flat", None, [("search", "flatium chloride"), ("open", "#measure")], 2, {"measure": ["flat drawing laid in space"]}),
    # Atom, Neighbours, Distance: one row per distance (2% tolerance), iron's 8 at 2.49 Å
    ("measure-crystal", "#e=Fe&v=form", [("click", "#measure > summary")], 9, {"measure": ["coordination number", "2.49 Å", "Iron82.49 Å"]}),
    # a shared link opens the exact record, drawn the way it was shared
    ("link-restores", "#c=caffeine&s=fill&l=names", [], 24, {"sticks": 0, "labels": 24, "hash": "c=caffeine&s=fill&l=names"}),
    ("link-block", "#e=Fe&v=form&b=3", [], 91, {"hash": "e=Fe&v=form&b=3"}),
    # the record named by its number is shown under PubChem's own title for it, never the name in the link (decision 2,
    # RT-1: until the 0.4.0 fix round this state asserted the link's made-up name as the title), and that name is not kept
    ("link-cid", "#c=epsilonium&cid=8254", [], 9, {"title": "Dimethyl Ether", "hash": "c=Dimethyl+Ether&cid=8254", "facts_all": [("PubChem CID", "8254")]}),
    ("link-name-not-kept", None, [("search", "epsilonium")], None, {"title": "Dimethyl Ether", "msg": "no compound called “epsilonium”", "mine_not": ["epsilonium"]}),
    # each share button leaves a visible line beside the buttons, not only an announcement (RT-5, decision 7). In full
    # screen only the picture is painted, so there the line is read, and seen once full screen is closed
    ("copy-link", "#c=water&l=names", [("click", "#copy-link")], 3, {"live": "Link copied", "clipboard": "#c=water&l=names",
                                                                     "visible": ["#share-status"], "has_text": [("#share-status", "Link copied")]}),
    ("save-picture", "#c=caffeine", [("download", "#save")], 24, {"live": "Picture saved", "visible": ["#share-status"], "has_text": [("#share-status", "Picture saved as a PNG file")]}),
    ("full-screen", "#c=water", [("click", "#full"), ("fullwait", True)], 3, {"attr": ("#full", "aria-pressed", "true"), "live": "Full screen.",
                                                                          "has_text": [("#share-status", "Full screen. Press Escape or the button to leave.")]}),
    ("full-screen-off", None, [("click", "#full"), ("fullwait", False)], 3, {"attr": ("#full", "aria-pressed", "false"), "live": "Full screen closed",
                                                                         "visible": ["#share-status"], "has_text": [("#share-status", "Full screen closed")]}),
    # Built-in only: nothing reaches PubChem, the built-ins and earlier lookups still open, and the page says what is off
    ("builtin-only", "#c=water", [("click", "#builtin"), ("search", "C2H6O"), ("search", "zetaium")], None,
     {"title": "ethanol", "msg": "PubChem is switched off", "requests_any": 0, "visible": ["#builtin-note"], "live": "Built-in only: PubChem switched off",
      "after": [("click", "#builtin")]}),
    ("builtin-address", "?pubchem=off#c=water", [("search", "etaium"), ("search", "C3H8O")], None,
     {"title": "water", "msg": "PubChem is switched off", "requests_any": 0, "visible": ["#builtin-note"],
      "after": [("click", "#builtin")]}),      # the switch: since the 0.4.0 fix round a link without ?pubchem=off keeps it on
    # ---- the 0.4.0 fix round (integration pass): each is a defect the review found; tools/mutants.py puts each back
    # decision 3: after a typed CH3OCH3, each molecule shows its own formula (C2H6O), never the typed text
    ("isomer-formula-ethanol", "#c=water", [("search", "CH3OCH3"), ("click", "#same-list li:nth-child(1) button")], 9,
     # BUG-104: the same Hill-order C2H6O carries the same label on both isomers (it was "Formula" here, "Formula (Hill order)" there)
     {"title": "ethanol", "same": 2, "formula": "C2H6O", "facts_all": [("Formula (Hill order)", "C2H6O"), ("Formula", None)],
      "true": [("() => document.getElementById('same-h').textContent.includes('CH3OCH3')", "the strip should still say what was typed, CH3OCH3")]}),
    ("isomer-formula-ether", None, [("click", "#same-list li:nth-child(2) button")], 9,
     {"title": "dimethyl ether", "same": 2, "formula": "C2H6O", "facts_all": [("Formula (Hill order)", "C2H6O"), ("Formula", None)]}),
    # decision 2 (RT-1): the name in a link and its record disagree: PubChem's title is shown and cited, the link's name is
    # neither shown nor kept, so a later typed "ibuprofen" never opens this record
    ("link-names-disagree", "#c=ibuprofen&cid=8254", [("click", "#cite > summary")], 9,
     {"title": "Dimethyl Ether", "hash": "c=Dimethyl+Ether&cid=8254", "facts_all": [("PubChem CID", "8254")], "cite": [f"Dimethyl Ether. Molecule Lab {VERSION}"], "cite_not": ["buprofen"]}),
    ("link-name-not-stored", None, [("click", "#builtin"), ("search", "ibuprofen")], None,
     {"title": "Dimethyl Ether", "msg": "PubChem is switched off", "requests_any": 0, "mine_not": ["ibuprofen"], "stored_not": ["ibuprofen"],
      "after": [("click", "#builtin")]}),
    # RT-8: a name in a link longer than 400 characters is never looked up
    ("link-too-long", "#c=" + "a" * 401, [], 3, {"title": "water", "msg": "longer than 400 characters", "requests_any": 0}),
    # decision 1 (RT-2): turned on while a lookup is held at PubChem, Built-in only stops it, and nothing more is sent
    ("builtin-stops-held", "#c=water", [("type", "heldium"), ("held", "heldium"), ("mark",), ("clicknow", "#builtin"), ("release", "heldium"), ("idle",)], 3,
     {"title": "water", "msg": "PubChem is switched off", "requests_since_mark": 0, "after": [("click", "#builtin")]}),
    # and while a retry waits after a busy answer (503): the wait ends at once and no retry is sent. The wait is made long
    # (retryMs) and the switch is turned on while the page says a retry is waiting (molLab.net.pausing), never after a guess
    ("builtin-stops-retry", "#c=water", [("eval", "() => { window.molLabTune = { retryMs: 600000 }; }"), ("type", "pausium"),
                                         ("wait", "() => window.molLab.net.pausing > 0"), ("mark",), ("clicknow", "#builtin"), ("idle",), TUNE_OFF], 3,
     {"title": "water", "msg": "PubChem is switched off", "requests_since_mark": 0, "requests": {"pausium": 1}, "after": [("click", "#builtin")]}),
    # remembered across a reload (CHK-2)
    ("builtin-remembered", "#c=water", [("click", "#builtin"), ("reload",), ("search", "thetaium")], None,
     {"msg": "PubChem is switched off", "requests_any": 0, "visible": ["#builtin-note"], "true": [(BUILTIN_ON, "Built-in only should still be on after a reload")],
      "after": [("click", "#builtin")]}),
    # a link without ?pubchem=off does not turn lookups back on: only the switch does (decision 1)
    ("builtin-link-keeps-off", "#c=water", [("click", "#builtin"), ("goto", "#c=caffeine"), ("search", "iotaium")], None,
     {"msg": "PubChem is switched off", "requests_any": 0, "true": [(BUILTIN_ON, "Built-in only should stay on after a link without ?pubchem=off"),
                                                                   (ADDRESS_OFF, "the address should carry ?pubchem=off again")], "after": [("click", "#builtin")]}),
    # and only the switch turns it off: the address loses ?pubchem=off, so a reload keeps it off (at the site's root the
    # address kept it until the 0.4.0 integration pass, and a reload turned lookups off again)
    ("builtin-switched-off", "#c=water", [("click", "#builtin"), ("click", "#builtin"), ("reload",)], 3,
     {"true": [("() => !document.getElementById('builtin').checked", "Built-in only should stay off after it was turned off and the page reloaded"),
               ("() => !location.search.includes('pubchem')", "the address should lose ?pubchem=off when Built-in only is turned off")]}),
    # it rides on every link to a statement page and back (RT-3)
    ("builtin-carried", "?pubchem=off#c=water", [("follow", '.foot-links a[href^="privacy.html"]'),
                                                 ("assert", f"() => ({ADDRESS_OFF})() && ({LINKS_OFF})()", "on the privacy page, the address and every link to the site's own pages should carry ?pubchem=off"),
                                                 ("follow", 'a:text-is("Back to Molecule Lab")'), ("search", "kappaium")], None,
     {"msg": "PubChem is switched off", "requests_any": 0, "true": [(BUILTIN_ON, "Built-in only should be on back in the lab"),
      (f"() => ({ADDRESS_OFF})() && ({LINKS_OFF})()", "back in the lab, the address and every link to the site's own pages should carry ?pubchem=off")],
      "after": [("click", "#builtin")]}),
    # a browser that keeps nothing (RT-6): the page says so, the address carries the choice, and a reload keeps it
    ("builtin-storage-blocked", "#c=water", [("nostore", True), ("click", "#builtin"), ("reload",)], 3,
     {"title": "water", "has_text": [("#builtin-note", "This browser does not keep the choice, so the address carries it")],
      "true": [(BUILTIN_ON, "with storage blocked, Built-in only should still be on after a reload"), (ADDRESS_OFF, "the address should carry ?pubchem=off")],
      "after": [("click", "#builtin"), ("nostore", False)]}),
    # record links are plain text while it is on (RT-7), and links again when it is off
    ("builtin-record-links", "#c=caffeine", [("click", "#builtin")], 24,
     {"has_text": [("#source", "not a link while Built-in only is on")],
      "true": [("() => !document.querySelector('#source a') && document.querySelector('#source .record-off')?.textContent === 'pubchem.ncbi.nlm.nih.gov/compound/2519'",
                "with Built-in only on, the PubChem record should be plain text (pubchem.ncbi.nlm.nih.gov/compound/2519), not a link")]}),
    ("builtin-record-links-back", None, [("click", "#builtin")], 24,
     {"true": [("() => document.querySelectorAll('#source a[href=\"https://pubchem.ncbi.nlm.nih.gov/compound/2519\"]').length === 1 && !document.querySelector('#source .record-off')",
                "with Built-in only off again, the PubChem record should be one link")]}),
    ("builtin-cod-link", "#c=sodium+chloride", [("click", "#builtin")], 27,
     {"true": [("() => !document.querySelector('#source a') && /^www\\.crystallography\\.net\\/cod\\/\\d+\\.html$/.test(document.querySelector('#source .record-off')?.textContent || '')",
                "with Built-in only on, the COD record should be plain text, not a link")], "after": [("click", "#builtin")]}),
    # a refused clipboard: the link is shown in a box, focused and selected, and the line says so (RT-5, decision 7)
    ("copy-link-refused", "#c=water", [("eval", "() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('refused by the check', 'NotAllowedError')); }"),
                                       ("click", "#copy-link", "#link-box")], 3,
     {"visible": ["#share-status", "#link-box"], "has_text": [("#share-status", "Could not copy the link")],
      "true": [("() => { const b = document.getElementById('link-box'); return document.activeElement === b && b.value === location.href && b.selectionStart === 0 && b.selectionEnd === b.value.length; }",
                "the link box should hold the page's address, have focus and be fully selected")], "after": [("reload",)]}),
    ("full-screen-refused", "#c=water", [("eval", "() => { Element.prototype.requestFullscreen = function () { return Promise.reject(new TypeError('refused by the check')); }; }"),
                                         ("click", "#full")], 3,
     {"visible": ["#share-status"], "has_text": [("#share-status", "Full screen is not available here")], "attr": ("#full", "aria-pressed", "false"), "after": [("reload",)]}),
    # decision 6: on a phone, labels in space filling never cover each other and some are hidden; numbers are 32 px or more
    ("labels-fill-phone", "#c=caffeine&s=fill&l=names", [("viewport", 390, 844)], 24,
     {"labels": 24, "sticks": 0, "true": [(LABELS_APART, "in space filling, labels should be hidden behind atoms and never cover each other")], "after": [("viewport",)],
      "label_contrast": 4.5}),   # BUG-103: every label shown reads at 4.5:1 against what is painted behind its letters
    ("labels-numbers-phone", "#c=caffeine&l=numbers", [("viewport", 390, 844)], 24,
     {"numbered": 24, "true": [(LABELS_BIG, "every atom-number label shown should be at least 32 px across")], "after": [("viewport",)]}),
    # CHEM-3 (decision 8): zinc has 6 neighbours at one distance and 6 a little further, never 12 nearest neighbours
    ("zinc-shells", "#e=Zn&v=form", [("click", "#measure > summary")], None,
     {"measure": ["Zinc62.66 Å", "Zinc62.91 Å", "Zinc has 6 neighbours at 2.66 Å and 6 at 2.91 Å"],
      "note": "Each atom has a stick to 12 others: 6 neighbours at 2.66 Å and 6 at 2.91 Å. Only the first 6 are its nearest neighbours.",
      "true": [("() => !/Zinc12/.test(document.getElementById('measure-body').textContent)", "zinc should not be said to have 12 neighbours at one distance"),
               # BUG-096: the picture joins both distances, so the note must not say the sticks join only nearest neighbours
               ("() => !document.body.textContent.includes('The sticks join nearest neighbours')", "zinc's note should say its sticks join two distances, not nearest neighbours")]}),
    # CHEM-1 (decision 9): H2 and F2 at their measured bond lengths, as many decimals as the source gives, cited to it
    ("bond-length-h2", "#c=hydrogen", [("click", "#measure > summary"), ("click", "#cite > summary")], 2,
     {"measure": ["H1 – H2", "0.741 Å", "experimental bond length from NIST CCCBDB", "H1 is hydrogen 1"],   # BUG-100: no carbon example "source": ["0.741 Å", "NIST CCCBDB", "Huber and Herzberg (1979)"], "source_not": ["Ashcroft"],
      "cite": ["Bond length 0.741 Å", "CCCBDB", "Huber, K.P.; Herzberg, G."], "cite_not": ["Ashcroft"]}),
    ("bond-length-f2", "#c=fluorine", [("click", "#measure > summary"), ("click", "#cite > summary")], 2,
     {"measure": ["F1 – F2", "1.412 Å", "F1 is fluorine 1"], "source": ["1.412 Å", "NIST CCCBDB"], "source_not": ["Ashcroft"], "cite": ["Bond length 1.412 Å", "CCCBDB"], "cite_not": ["Ashcroft"]}),
    # the theme and font menus show their whole choice at 320 px with the longest theme name ("Gingham Sticke", 0.4.0 fix round)
    ("menus-narrow", "#c=water", [("viewport", 320, 640), ("eval", "() => { for (const [id, v] of [['theme', 'kr-gingham'], ['font', 'atkinson']]) { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change')); } }")], 3,
     {"true": [("() => document.documentElement.dataset.theme === 'kr-gingham'", "the theme menu should have switched the page to Gingham Sticker")], "after": [("reload",), ("viewport",)]}),
    # the browser floor: the lab's script cannot load, and the page says it could not start (CHK-2)
    ("floor", "#c=water", [("block", "src/app.js"), ("reload",), ("unblock", "src/app.js")], None,
     {"floor": True, "title": "Molecule Lab could not start", "visible": ["#floor"], "after": [("reload",)],
      # BUG-101: every part the lab's script fills or drives goes with the periodic table: no empty Facts card or version bar
      "hidden": ["#ptable-scroll", ".facts", "#ver", ".find", "#viewer-box", ".tools", ".prefs"]}),
    # WCAG 1.4.12 text spacing, 1.4.10 reflow at 320 px, 1.4.4 the page at 200%: nothing cut off, overlapping or off-screen
    ("text-spacing", "#c=caffeine", [("click", "#measure > summary"), ("click", "#cite > summary"), ("textspacing",)], 24, {"after": [("reload",)]}),
    ("reflow-320", "#c=caffeine", [("viewport", 320, 640), ("click", "#measure > summary"), ("click", "#cite > summary")], 24, {"after": [("viewport",)]}),
    # BUG-076: the Bonds table at 320 px in the widest font (OpenDyslexic), where its columns are squeezed: a cell that may
    # wrap inside a word ("Lengt/h", "doub/le") is caught here; in the default font the short names fit without squeezing
    ("reflow-320-wide-font", "#c=caffeine", [("viewport", 320, 640), ("eval", "() => { const s = document.getElementById('font'); s.value = 'dyslexic'; s.dispatchEvent(new Event('change')); }"), ("click", "#measure > summary")], 24,
     {"measure": ["double"], "true": [("() => document.documentElement.dataset.font === 'dyslexic'", "the font menu should have switched the page to OpenDyslexic"),
                                      (TABLES_FIT, "at 320 px both Bonds and angles tables should fit the card, in OpenDyslexic too"),   # BUG-098
                                      (SCROLL_CUE, "a table wider than its card should say it scrolls sideways, and one that fits should not"),
                                      (PLACEHOLDER_WHOLE, "the search box's example should show whole at 320 px, in OpenDyslexic too")],   # BUG-105
      "after": [("reload",), ("viewport",)]}),
    # BUG-098: a molecule whose angles table cannot fit at 320 px (sucrose, "O10 – C11 – H12") says it scrolls, in a line that is seen
    ("table-scroll-cue", "#c=sucrose", [("viewport", 320, 640), ("eval", "() => { const s = document.getElementById('font'); s.value = 'dyslexic'; s.dispatchEvent(new Event('change')); }"), ("click", "#measure > summary")], 45,
     {"true": [(SCROLL_CUE_SOME, "sucrose's angles table should be wider than the card at 320 px in OpenDyslexic (the cue's test case)"),
               (SCROLL_CUE, "a table wider than its card should say it scrolls sideways and be a tab stop, and one that fits should not")],
      "after": [("reload",), ("viewport",)]}),
    ("zoom-200", "#c=sodium+chloride", [("viewport", "half"), ("click", "#measure > summary")], 27, {"after": [("viewport",)]}),
    # ---- 0.5.0 (change-set E): shapes generated in the browser from SMILES (OpenChemLib + MMFF94s, in a worker)
    # plainly SMILES (a repeated atom): generated, the provenance card says how, the link carries the SMILES and the seed
    ("smiles-ethanol", None, [("search", "CCO")], 9, {"title": "CCO", "hash": "smi=CCO&seed=42", "visible": ["#prov"], "hidden": ["#gen-here"], "nonote": "A computed shape",
        "has_text": [("#prov", "Generated in this browser from the SMILES CCO"), ("#prov", "MMFF94s"), ("#prov", "Yes, converged"), ("#prov", "kcal/mol"),
                     ("#prov", "Seed42"), ("#prov", "In vacuo, one conformer, not a global minimum search."), ("#prov", "Friedrich et al. 2017"), ("#kind", "shape generated here")]}),
    ("smiles-cite", None, [("open", "#cite"), ("open", "#measure")], 9,
     {"cite": ["3D shape generated in the browser from the SMILES CCO: OpenChemLib 9.26.0 conformer generator (seed 42), minimised with MMFF94s (converged;",
               "One conformer, in vacuo, not a global minimum search.", "OpenChemLib: https://github.com/cheminfo/openchemlib-js.", "Halgren TA. MMFF VI. MMFF94s option"],
      "measure": ["Measured on the shape generated in this browser (OpenChemLib, MMFF94s)"]}),
    # ambiguous (decision in README, "SMILES or formula"): read as a formula first, and the message offers SMILES
    ("smiles-either", None, [("search", "OCO")], 3, {"title": "carbon dioxide", "msg": "“OCO” was read as a formula; it is also SMILES.", "visible": ["#msg button"]}),
    # the offered SMILES reading: OCO as SMILES is methanediol (single bonds), generated; the message offers the formula back
    ("smiles-either-switch", None, [("click", "#msg button", "#title")], 7, {"title": "OCO", "hash": "smi=OCO&seed=42", "msg": "“OCO” is read here as SMILES.", "visible": ["#msg button", "#prov"]}),
    # S=C=S: MMFF94 has no parameter for an sp carbon's C=S, and its empirical rule makes it a single bond (BUG-106):
    # refused, said why, nothing new drawn
    # refused, said why, and the message says the picture is still the one before (BUG-115)
    ("smiles-refused-cs2", None, [("search", "S=C=S")], 7, {"title": "OCO", "msg": ["Not drawn. MMFF94s and OpenChemLib's own bond table disagree about the bond C2–S3", "Still showing the previous molecule, OCO."]}),
    ("smiles-refused-metal", None, [("search", "[Na+].[Cl-]")], 7, {"title": "OCO", "msg": ["Na is outside what the generator handles", "Still showing the previous molecule, OCO."]}),
    # O=C=O is drawn since patch OCL-1 (its oxygens typed O=C, not carboxylate): linear, at MMFF94's C=O of 1.176 A
    ("smiles-co2", None, [("search", "O=C=O")], 3, {"title": "O=C=O", "hash": "smi=O%3DC%3DO&seed=42", "visible": ["#prov"], "has_text": [("#prov", "Generated in this browser from the SMILES O=C=O")]}),
    # stereo the SMILES leaves open is said, named as on the picture
    ("smiles-stereo-open", None, [("search", "CCC(C)O")], 15, {"title": "CCC(C)O", "note": "Stereo not given", "has_text": [("#prov", "not given: C3 drawn as")]}),
    # a link draws the same molecule with the same seed; L-alanine's S is kept and checked
    ("smiles-link", "#smi=C%5BC%40%40H%5D%28C%28%3DO%29O%29N&seed=7", [], 13, {"title": "C[C@@H](C(=O)O)N", "hash": "smi=C%5BC%40%40H%5D%28C%28%3DO%29O%29N&seed=7",
        "has_text": [("#prov", "Seed7"), ("#prov", "1 given in the input, each checked on the 3D shape")]}),
    # Generate here on a PubChem shape: generated from its structure, with the heavy-atom RMSD to PubChem's
    ("generate-here", "#c=caffeine", [("click", "#gen-here", "#title")], 24, {"title": "caffeine", "visible": ["#prov"], "hidden": ["#gen-here"],
        "has_text": [("#prov", "Generated in this browser from PubChem compound 2519"), ("#prov", "Heavy-atom RMSD"), ("#prov", "14 atoms")]}),
    ("generate-here-offered", "#c=caffeine", [], 24, {"visible": ["#gen-here", "#gen-here-hint", "#prov"], "has_text": [("#prov", "PubChem, compound 2519")]}),
    # a new request cancels the one still running: the first worker is terminated and only the second answer is drawn
    # Generate here refused (N2: MMFF94 has no N#N parameter): PubChem's shape stays and is named, focus stays on the button
    ("generate-here-refused", "#c=nitrogen", [("click", "#gen-here")], 2, {"title": "nitrogen", "msg": ["Not drawn.", "Still showing PubChem's shape of nitrogen."], "visible": ["#gen-here"]}),
    # a chip clicked while a shape is still being generated: the chip's molecule is shown, the generator's late answer is not
    ("smiles-stale", "#f=C2H6O", [("eval", "() => { const q = document.getElementById('q'); q.value = 'CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'; q.form.requestSubmit(); document.querySelector('#same-list li:nth-child(2) button').click(); }"),
                                  ("wait", "() => window.molLab.gen.answered >= 1 && document.getElementById('title').textContent === 'dimethyl ether'"), ("idle",)], 9,
     {"title": "dimethyl ether"}),
    ("smiles-cancel", "#c=water", [("eval", "() => { const q = document.getElementById('q'); q.value = 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O'; q.form.requestSubmit(); q.value = 'CCO'; q.form.requestSubmit(); }"),
                                   ("wait", "() => document.getElementById('title').textContent === 'CCO' && !document.getElementById('msg').hasAttribute('aria-busy')")], 9,
     {"title": "CCO", "true": [("() => window.molLab.gen.cancelled >= 1", "the first generation should have been cancelled")]}),
    # ---- 0.6.0 (change-set F): conformers, dihedrals, picking atoms, files in and out
    # a conformer ensemble: listed by energy, each with its own link; the card says what was asked, kept, the cutoff, and that it is a sample
    ("conformers-butane", "#smi=CCCC&seed=42", [("click", "#conf-run")], 14,
     {"hash": "smi=CCCC&seed=42&conf=10&k=1", "msg": "3 conformers kept of 10 requested. Showing conformer 1, 0.00 kcal/mol from the lowest.", "visible": ["#conf-step", "#conf-list table"],
      "has_text": [("#prov", "Conformer 1 of 3 kept, generated in this browser from the SMILES CCCC"), ("#prov", "10 requested"), ("#prov", "heavy-atom RMSD under 0.1 Å"),
                   ("#prov-list", "A stochastic sample, not an exhaustive search"), ("#conf-list", "A stochastic sample, not an exhaustive search"), ("#conf-list", "1 (shown)"), ("#conf-list", "+0.78"), ("#kind", "conformer 1 of 3")],
      "true": [("() => document.querySelectorAll('#conf-list tbody tr').length === 3 && document.querySelectorAll('#conf-list tr[aria-current=\"true\"]').length === 1", "the list should have 3 conformers, one marked as shown")]}),
    # stepping, by keyboard: Enter on Next shows the next conformer, focus stays, the link follows
    ("conformers-step", "#smi=CCCC&seed=42", [("click", "#conf-run"), ("press", "#conf-next", "Enter")], 14,
     {"hash": "smi=CCCC&seed=42&conf=10&k=2", "has_text": [("#kind", "conformer 2 of 3"), ("#conf-list", "2 (shown)")], "live": "Conformer 2 of 3"}),
    ("conformers-link", "#smi=CCCC&seed=42&conf=10&k=3", [], 14, {"hash": "smi=CCCC&seed=42&conf=10&k=3", "has_text": [("#kind", "conformer 3 of 3"), ("#prov", "Relative energy0.78 kcal/mol")]}),
    # cyclohexane: the two chairs the generator makes are one shape, so one is kept
    ("conformers-cyclohexane", "#smi=C1CCCCC1&seed=42&conf=10&k=1", [], 18, {"has_text": [("#prov", "Conformer 1 of 1 kept"), ("#prov", "1 duplicate removed")]}),
    ("conformers-bad-count", "#smi=CCCC&seed=42", [("eval", "() => { document.getElementById('conf-n').value = '0'; }"), ("click", "#conf-run")], 14,
     {"msg": "Ask for a whole number of conformers from 1 to 50.", "attr": ("#conf-n", "aria-invalid", "true"), "hash": "smi=CCCC&seed=42"}),
    # Stop cancels the run: the worker is terminated and the shape before stays
    ("conformers-stop", "#smi=CCCCCCCCCCCC&seed=42", [("eval", "() => { document.getElementById('conf-n').value = '50'; document.getElementById('conf-run').click(); document.getElementById('conf-stop').click(); }"), ("idle",)], 38,
     {"msg": "Stopped: no conformers were made.", "hash": "smi=CCCCCCCCCCCC&seed=42", "hidden": ["#conf-stop", "#conf-step"], "true": [("() => window.molLab.gen.cancelled >= 1", "Stop should have cancelled the run")]}),
    # dihedrals: a third table, heavy atoms by default, hydrogens on request
    ("dihedral-table", "#smi=CCCC&seed=42", [("open", "#measure")], 14,
     {"measure": ["Dihedral angles, heavy atoms only", "C1 – C2 – C3 – C4", "IUPAC’s sign"], "visible": ["#torsion-all-row"]}),
    ("dihedral-hydrogens", "#smi=CCCC&seed=42", [("open", "#measure"), ("click", "#torsion-all")], 14, {"measure": ["Dihedral angles", "H1 – C1 – C2 – C3"]}),
    # measuring between atoms: typed names (any case), clicked atoms, a name that is not there
    ("pick-typed", "#smi=CCCC&seed=42", [("eval", "() => { document.getElementById('pick-atoms').value = 'c1 C2 c3 C4'; }"), ("press", "#pick-atoms", "Enter")], 14,
     {"has_text": [("#pick-out", "Dihedral angle C1 – C2 – C3 – C4: "), ("#pick-out", "° (IUPAC sign)")], "live": "Dihedral angle C1 – C2 – C3 – C4",
      "true": [("() => window.molLab.stats().drawn.picked === 4 && window.molLab.stats().drawn.atoms === 14", "four halos should be drawn, not counted as atoms"),
               ("() => Math.abs(Math.abs(window.molLab.pick.value) - 180) < 1", "butane's shape at seed 42 is anti: C1-C2-C3-C4 should measure 180 degrees")]}),
    ("pick-clicked", "#smi=CCCC&seed=42", [("pickvisible", 3)], 14, {"true": [("() => window.molLab.pick?.kind === 'angle' && /^Angle /.test(document.getElementById('pick-out').textContent)", "three clicked atoms should give an angle")]}),
    # BUG-124: a click on a stick that is drawn in front of a ball picks nothing (the ball behind is not under the pointer)
    ("pick-stick-front", "#smi=Cn1cnc2c1c(=O)n(C)c(=O)n2C&seed=42", [("pickstick", 1)], 24, {"true": [("() => window.molLab.pick === null", "a click on a stick should pick no atom")]}),
    ("pick-bad-name", "#smi=CCCC&seed=42", [("eval", "() => { document.getElementById('pick-atoms').value = 'C1 X9'; }"), ("press", "#pick-atoms", "Enter")], 14,
     {"has_text": [("#pick-out", "There is no atom called “X9” here")], "attr": ("#pick-atoms", "aria-invalid", "true")}),
    # files in: each format, by the Open button or by a drop; the card says where the coordinates came from
    ("import-sdf", "#c=water", [("upload", "alanine.sdf")], 13,
     {"title": "alanine.sdf", "msg": "Opened alanine.sdf (SDF V2000): 13 atoms, coordinates as given, not minimised.", "note": "2 records; the first is shown", "visible": ["#imp-min"],
      "has_text": [("#prov", "Imported file alanine.sdf, coordinates as given, not minimised"), ("#prov", "Read from the coordinates: C2 S"), ("#kind", "from a file, as given"), ("#source", "nothing was uploaded")]}),
    ("import-v3000", "#c=water", [("upload", "alanine-v3000.mol")], 13, {"msg": "Opened alanine-v3000.mol (MOL V3000)", "has_text": [("#prov", "Geometry checkPassed")]}),
    ("import-pdb", "#c=water", [("upload", "acetate.pdb")], 7, {"msg": "Opened acetate.pdb (PDB)", "fact": ("Charges", "O⁻"), "has_text": [("#prov", "BondsAs given in the file")]}),
    ("import-xyz-drop", "#c=water", [("drop", "water.xyz")], 3,
     {"msg": "Opened water.xyz (XYZ)", "note": "Bonds perceived from distances", "hidden": ["#imp-min"], "has_text": [("#imp-min-hint", "Minimising needs bond orders"), ("#prov", "StereoNot perceived")]}),
    ("import-refused", "#c=water", [("upload", "bad.mol")], 3, {"title": "water", "msg": ["Not opened: bad.mol. Line 5: atom 1 has the element “Qq”".replace("“", '"').replace("”", '"'), "Still showing the previous molecule, water."]}),
    ("import-protein-refused", "#c=water", [("upload", "big.pdb", BIG_PDB)], 3, {"title": "water", "msg": ["Not opened: big.pdb.", "more than the 10,000 the lab draws", "https://molstar.org/viewer/"]}),
    ("import-minimise", "#c=water", [("upload", "alanine.sdf"), ("click", "#imp-min", "#title")], 13,
     {"title": "alanine.sdf (minimised)", "msg": "Minimised with MMFF94s: a new structure, labelled as minimised.", "hidden": ["#imp-min"],
      "has_text": [("#prov", "Imported file alanine.sdf, minimised in this browser"), ("#prov", "Final energy"), ("#kind", "minimised here")]}),
    ("import-no-link", "#c=water", [("upload", "alanine.sdf"), ("click", "#copy-link")], 13, {"has_text": [("#share-status", "A link cannot carry a file opened from this computer")]}),
    # files out: each structure format, read back; each quantum-chemistry input against its manual's skeleton
    ("export-menu", "#smi=CCCC&seed=42", [("open", "#export")], 14, {"visible": ["#export-files", "#export-format", "#png-save", "#png-size"], "hidden": ["#spin-row", "#png-width"]}),
    ("export-structures", "#smi=CCCC&seed=42", [("open", "#export"), ("export", "sdf"), ("export", "mol"), ("export", "xyz"), ("export", "pdb")], 14, {"has_text": [("#export-status", "Saved cccc.pdb")]}),
    ("export-quantum", "#smi=CCCC&seed=42", [("open", "#export"), ("export", "orca"), ("export", "gaussian"), ("export", "psi4"), ("export", "nwchem")], 14,
     {"visible": ["#spin-row", "#qm-note"], "has_text": [("#export-charge", "Charge 0"), ("#spin-why", "Singlet"), ("#export-status", "edit its method line")]}),
    # a radical: the multiplicity is asked for, never guessed; Save refuses until it is chosen
    ("export-radical-asks", "#c=water", [("upload", "methyl-radical.mol"), ("open", "#export"), ("eval", "() => { const s = document.getElementById('export-format'); s.value = 'orca'; s.dispatchEvent(new Event('change')); }"), ("click", "#export-save", "#export-mult")], 4,
     {"has_text": [("#spin-why", "Choose the multiplicity: the structure marks 1 radical electron"), ("#export-status", "Not saved: choose the multiplicity first")]}),
    ("export-radical-chosen", "#c=water", [("upload", "methyl-radical.mol"), ("open", "#export"), ("eval", "() => { const s = document.getElementById('export-format'); s.value = 'orca'; s.dispatchEvent(new Event('change')); const m = document.getElementById('export-mult'); m.value = '2'; }"), ("export", "orca")], 4,
     {"true": [("() => /\\* xyz 0 2\\n/.test(window.molLab.exported.text)", "the ORCA input should say charge 0, multiplicity 2")]}),
    ("export-crystal", "#c=diamond", [("open", "#export")], None, {"hidden": ["#export-files"], "visible": ["#png-save"], "has_text": [("#export-what", "A crystal is a pattern that repeats without end")]}),
    # BUG-126: with Export open (a quantum input, its longest panel), the picture's own controls stay directly under it
    ("export-open-controls-near", "#smi=CCCC&seed=42", [("open", "#export"), ("eval", "() => { const s = document.getElementById('export-format'); s.value = 'orca'; s.dispatchEvent(new Event('change')); }"),
                                                        ("controlsnear", 420)], 14, {"visible": ["#qm-note", "#png-save"]}),   # 221 to 370 px measured (390 px, OpenDyslexic, the most)
    # BUG-125: every structure menu shows its whole choice in the widest font (the generic menu check, 3b, on all of them)
    ("menus-structures-dyslexic", "#smi=C1CCCCC1&seed=42", [("eval", "() => { const s = document.getElementById('font'); s.value = 'dyslexic'; s.dispatchEvent(new Event('change')); }"),
                                                       ("click", "#conf-run"), ("open", "#export"), ("eval", "() => { const s = document.getElementById('export-format'); s.value = 'orca'; s.dispatchEvent(new Event('change')); }")], 18,
     {"visible": ["#png-size", "#conf-pick", "#export-format", "#export-mult"], "true": [("() => document.documentElement.dataset.font === 'dyslexic'", "the font menu should have switched the page to OpenDyslexic")],
      "after": [("reload",)]}),
    ("png-width-option", "#smi=CCCC&seed=42", [("open", "#export"), ("eval", "() => { const s = document.getElementById('png-size'); s.value = 'w'; s.dispatchEvent(new Event('change')); }")], 14, {"visible": ["#png-width"]}),
    ("png-save", "#smi=CCCC&seed=42", [("open", "#export"), ("pngsave",)], 14, {"has_text": [("#export-status", "Saved cccc-")]}),
    ("png-transparent-width", "#smi=CCCC&seed=42", [("open", "#export"), ("eval", "() => { const s = document.getElementById('png-size'); s.value = 'w'; s.dispatchEvent(new Event('change')); document.getElementById('png-width').value = '640'; }"),
                                                    ("click", "#png-clear"), ("pngsave",)], 14, {"has_text": [("#export-status", "640 by"), ("#export-status", "transparent background")]}),
    # ---- 0.7.0 (change-set G): the 2D editor, point groups, colour by charge
    # the editor, empty: its parts are on the page, Make 3D says it cannot run yet (aria-disabled, focus kept)
    ("draw-empty", "#c=water", [("open", "#draw"), ("click", "#draw-make")], 3,
     {"visible": ["#draw-area", "#draw-palette", "#draw-make", "#draw-smiles", "#draw-load"], "title": "water", "attr": ("#draw-make", "aria-disabled", "true"),
      "has_text": [("#draw-said", "The drawing is empty. Press Enter to add a carbon atom."), ("#draw-status", "Nothing drawn yet.")], "live": "Draw a molecule first."}),
    # keyboard only: Enter adds C1, Enter grows C2, O makes it oxygen; Left selects C1, Shift+Right the bond, 2 makes it double
    ("draw-keyboard", "#c=water", [("open", "#draw"), ("press", "#draw-area", "Enter"), ("key", "Enter", "#draw-area"), ("key", "o", "#draw-area"), ("wait", DRAW_IDLE),
                                   ("key", "ArrowLeft", "#draw-area"), ("key", "Shift+ArrowRight", "#draw-area"), ("key", "2", "#draw-area"), ("wait", DRAW_IDLE)], 3,
     {"has_text": [("#draw-said", "Selected Bond C1–O2: double."), ("#draw-status", "SMILES from the drawing: C=O")], "live": "Bond now double.", "attr": ("#draw-make", "aria-disabled", "false"),
      "true": [("() => document.getElementById('draw-smiles').value === 'C=O'", "the SMILES box should read C=O"),
               ("() => window.molLab.draw.state().labels.join() === 'O'", "the drawing should label only the oxygen (C=O: no hydrogen on O)")]}),
    # a drawing from a SMILES (laid out by OpenChemLib), with its hydrogens written on the heteroatoms; Undo brings the empty drawing back
    ("draw-from-smiles", "#c=water", [("open", "#draw"), ("eval", "() => { document.getElementById('draw-smiles').value = 'CC(=O)N'; }"), ("click", "#draw-load"), ("wait", DRAW_IDLE)], 3,
     {"has_text": [("#draw-status", "SMILES from the drawing: CC(N)=O")], "live": "Drew CC(=O)N: 4 atoms, 3 bonds.",
      "true": [("() => window.molLab.draw.state().labels.sort().join() === 'NH₂,O'", "acetamide should be drawn with NH2 and O written"),
               ("() => document.querySelectorAll('#draw-svg .draw-bond').length === 3", "three bonds should be drawn")]}),
    ("draw-undo", "#c=water", [("open", "#draw"), ("eval", "() => { document.getElementById('draw-smiles').value = 'CCO'; }"), ("click", "#draw-load"), ("wait", DRAW_IDLE), ("click", "#draw-undo"), ("wait", DRAW_IDLE)], 3,
     {"has_text": [("#draw-said", "The drawing is empty")], "live": "Undone.", "attr": ("#draw-redo", "aria-disabled", "false")}),
    # Make 3D: the drawing goes through the generator like a typed SMILES; the card says it was drawn
    ("draw-make-3d", "#c=water", [("open", "#draw"), ("eval", "() => { document.getElementById('draw-smiles').value = 'CC(=O)O'; }"), ("click", "#draw-load"), ("wait", DRAW_IDLE), ("click", "#draw-make", "#title")], 8,
     {"title": "CC(O)=O", "visible": ["#prov", "#pg"], "has_text": [("#prov", "Generated in this browser from a drawing in the editor, read by OpenChemLib as the SMILES CC(O)=O"), ("#kind", "shape generated here")]}),
    # the error state: a carbon given a fifth bond; OpenChemLib's reason and the atom are said, Make 3D says why it cannot run
    ("draw-error", "#c=water", [("open", "#draw"), ("eval", "() => { document.getElementById('draw-smiles').value = 'C(C)(C)(C)C'; }"), ("click", "#draw-load"), ("wait", DRAW_IDLE),
                                ("press", "#draw-area", "ArrowRight"), ("key", "Enter", "#draw-area"), ("wait", DRAW_IDLE), ("click", "#draw-make")], 3,
     {"title": "water", "attr": ("#draw-make", "aria-disabled", "true"), "has_text": [("#draw-status", "valence"), ("#draw-status", "Too many bonds on C1.")],
      "live": "The drawing is not a structure the generator can take.", "true": [("() => document.querySelectorAll('#draw-svg .is-over .draw-over').length === 1", "the atom with too many bonds should be marked with a drawn ring")]}),
    # drawing with the mouse (real clicks, at points the check reads from the SVG): an atom in the empty drawing, a click
    # beside it adds a second bonded to it, a click on the bond selects it and a second click makes it double. (A palette
    # element chosen while an atom is selected changes that atom, so the palette is not used here.)
    ("draw-pointer", "#c=water", [("open", "#draw"), ("mouseat", at(DRAW_AT, 0.35, 0.5)), ("mouseat", at(DRAW_AT, 0.8, 0.5)),
                                  ("mouseat", at(BOND_AT, 0)), ("mouseat", at(BOND_AT, 0))], 3,
     {"has_text": [("#draw-status", "SMILES from the drawing: C=C"), ("#draw-said", "Selected Bond C1–C2: double.")],
      "true": [("() => document.getElementById('draw-smiles').value === 'C=C'", "the SMILES box should read C=C after two atoms, the bond and its second click"),
               ("() => { const s = window.molLab.draw.state(); return s.atoms === 2 && s.bonds === 1; }", "two atoms and one bond should be drawn: a click on the bond must not add an atom")]}),
    # a click on an atom selects it and Shift+click on another bonds them: two free carbons (Escape clears the selection
    # between them), then C1 clicked and C2 Shift+clicked
    ("draw-pointer-shift", "#c=water", [("open", "#draw"), ("mouseat", at(DRAW_AT, 0.3, 0.5)), ("key", "Escape", "#draw-area"), ("mouseat", at(DRAW_AT, 0.8, 0.5)), ("mouseat", at(ATOM_AT, 0)),
                                        ("mouseat", at(ATOM_AT, 1), "shift")], 3,
     {"has_text": [("#draw-status", "SMILES from the drawing: CC")], "live": "Bonded C1 to C2.",
      "true": [("() => { const s = window.molLab.draw.state(); return s.atoms === 2 && s.bonds === 1 && s.sel && s.sel.type === 'bond'; }", "a Shift+click on the second atom should not add atoms and leave the bond selected")]}),
    # BUG-133: two questions before the first answer, and the answers delivered out of order through the page's own hook
    # (no timed wait): each answer must go to its own question, and the box must show the drawing as it is
    ("draw-answer-order", "#c=water", [("open", "#draw"),
                                       ("eval", "() => { window.molLabDrawReorder = {}; const a = document.getElementById('draw-area'); a.focus(); for (let k = 0; k < 2; k++) a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); }"),
                                       ("wait", DRAW_IDLE)], 3,
     {"has_text": [("#draw-status", "SMILES from the drawing: CC")],
      "true": [("() => document.getElementById('draw-smiles').value === 'CC'", "the SMILES box should show the drawing as it is (CC), not an earlier answer"),
               ("() => { const l = window.molLab.draw.state().log; return l.length === 2 && l.every(e => e.smiles === (e.atoms === 1 ? 'C' : 'CC')); }",
                "each answer should go to its own question: the one-atom drawing gets C, the two-atom drawing CC")]}),
    # point group, with its tolerance and its symmetry elements in words
    ("point-group-water", "#smi=O&seed=42", [], 3,
     {"visible": ["#pg"], "has_text": [("#pg", "Point group: C2v (tolerance 0.1 Å"), ("#pg", "Symmetry elements: 1 C2 axis; 2 mirror planes containing the main axis (σv).")]}),
    ("point-group-benzene", "#smi=c1ccccc1&seed=42", [], 12, {"has_text": [("#pg", "Point group: D6h"), ("#pg", "1 mirror plane across the main axis (σh)"), ("#pg", "a centre of inversion")]}),
    ("point-group-flat", None, [("search", "flatium chloride")], 2, {"has_text": [("#pg", "not determined, because this is a flat drawing")]}),
    ("point-group-crystal", "#c=diamond", [], None, {"hidden": ["#pg", "#charge-colour"]}),
    # colour by charge: each atom's ball in the colour of its MMFF94 charge, the legend in e, every charge in words
    ("charge-colour", "#smi=O&seed=42", [("click", "#charge-colour")], 3,
     {"visible": ["#charge-note", "#charges", "#legend"], "attr": ("#charge-colour", "aria-pressed", "true"),
      "has_text": [("#legend", "−1 e or below"), ("#legend", "+1 e or above"), ("#charge-note", "MMFF94 force-field partial charges, not measured, not a quantum-chemical population analysis"),
                   ("#charges-list", "O −0.86 e"), ("#charges-list", "H1 +0.43 e"), ("#charges-list", "H2 +0.43 e")],
      "true": [("() => { const c = window.molLab.stats().drawn.colors; return c.length === 3 && c[0] === '#c3383a' && c[1] === '#7bb4d5' && c[2] === '#7bb4d5'; }",
                "water's oxygen (−0.86 e) should be drawn #c3383a and each hydrogen (+0.43 e) #7bb4d5")]}),
    ("charge-colour-off", "#smi=O&seed=42", [("click", "#charge-colour"), ("click", "#charge-colour")], 3,
     {"hidden": ["#charge-note", "#charges"], "attr": ("#charge-colour", "aria-pressed", "false"), "has_text": [("#legend", "Oxygen (1)")]}),
    # PubChem's or the lab's own shapes have no charges here: the button says why and keeps focus
    ("charge-unavailable", "#c=water", [("click", "#charge-colour")], 3,
     {"visible": ["#charge-why"], "hidden": ["#charges", "#charge-note"], "attr": ("#charge-colour", "aria-disabled", "true"),
      "live": "Partial charges are computed for shapes generated or minimised in this browser (MMFF94)."}),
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
    "C6H12O6": json.loads((ROOT / "tools" / "cache" / "formula3-C6H12O6.json").read_text(encoding="utf-8"))["PropertyTable"]["Properties"],
    "CuH10O9S": [ROW(24463, "Copper sulfate pentahydrate", "O.O.O.O.O.[O-]S(=O)(=O)[O-].[Cu+2]", units=7),
                 ROW(21711858, "Copper(1+);sulfate;pentahydrate", "O.O.O.O.O.[O-]S(=O)(=O)[O-].[Cu+]", charge=-1, units=7)],
    # constructed (not PubChem's rows): ethanethiol is answered with no drawing, the "wrongly drawn" record with the caffeine
    # drawing, and dimethyl sulfide with a constructed drawing (below)
    "C2H6S": [ROW(6343, "Ethanethiol", "CCS"), ROW(900000021, "Wrongly Drawn Sulfide", "C(C)S"), ROW(1068, "Dimethyl Sulfide", "CSC")],
}
CACHE = ROOT / "tools" / "cache"
CAFFEINE = lambda: (CACHE / "3d-caffeine.sdf").read_text(encoding="utf-8")
# PubChem's own title for CID 8254, from its formula search (tools/cache/formula3-C2H6O.json, fetched 2026-12-04): what a
# link #c=<any name>&cid=8254 must show (decision 2). No IUPAC name or InChIKey: those facts then say "not retrieved".
TITLES = {r["CID"]: {"CID": r["CID"], "Title": r["Title"]} for r in json.loads((ROOT / "tools" / "cache" / "formula3-C2H6O.json").read_text(encoding="utf-8"))["PropertyTable"]["Properties"]
          if r["CID"] == 8254}
PROPS = {r["CID"]: r for r in json.loads((CACHE / "properties-builtins.json").read_text(encoding="utf-8"))["PropertyTable"]["Properties"]}


def dimethyl_sulfide():
    """Constructed, not a PubChem record: the dimethyl ether record (CID 8254) with its one oxygen made sulfur (C2H6S)."""
    lines = (CACHE / "3d-cid-8254.sdf").read_text(encoding="utf-8").split("\n")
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


CIDS = {"8254": lambda: (CACHE / "3d-cid-8254.sdf").read_text(encoding="utf-8"), "900000021": CAFFEINE, "1068": dimethyl_sulfide}
NAMES = {"polyium": polyium, "heavy%20water": lambda: (CACHE / "3d-cid-24602.sdf").read_text(encoding="utf-8"), "nitrobenzene": lambda: (CACHE / "3d-cid-7416.sdf").read_text(encoding="utf-8"),
         "gammaium": CAFFEINE, "deltaium": lambda: (CACHE / "3d-cid-7416.sdf").read_text(encoding="utf-8"),
         "amino": CAFFEINE, "alphaium": CAFFEINE, "betaium": CAFFEINE, "slowium": CAFFEINE, "busium": CAFFEINE, "sharium": CAFFEINE,
         "heldium": CAFFEINE, "pausium": CAFFEINE}
HOLD = {"slowium", "sharium", "heldium"}   # answered only at a ("release", name) step
HANG = {"hangium"}                     # never answered: the app has to time out
ARMED = set()                          # held only while a ("clickheld", selector, key) step waits for them (BUG-049)
BUSY = {"busium": 2, "pausium": 1}     # answered "503 busy" this many times, then normally
NET = {"off": False}
SEEN, HELD, HUNG, ABORTED = Counter(), {}, [], set()
MARK = Counter()                       # SEEN["*"] at a ("mark",) step

FLAT_SDF = "\n".join(["5234", "  -OEChem-12032621212D", "", "  2  0  0     0  0  0  0  0  0999 V2000",
                      "    2.0000    0.0000    0.0000 Cl  0  5  0  0  0  0  0  0  0  0  0  0",
                      "    3.0000    0.0000    0.0000 Na  0  3  0  0  0  0  0  0  0  0  0  0",
                      "M  CHG  2   1  -1   2   1", "M  END", "> <PUBCHEM_COMPOUND_CID>", "5234", "", "$$$$", ""])

JS = r"""(x) => {
  const out = [], W = innerWidth, de = document.documentElement;
  // the content of a closed <details> keeps its boxes in Chrome (content-visibility: hidden) but is not painted
  // in full screen only the full-screen element is painted (0.4.0)
  const shown = e => { if (!e.getClientRects().length || e.closest('details:not([open]) > :not(summary)') || (document.fullscreenElement && !document.fullscreenElement.contains(e))) return false;
    for (let a = e; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; } return true; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')) + ' ' + JSON.stringify((e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30));
  const inScroller = e => !!e.closest('[data-scroll-x]');
  // the box each piece of text and control must stay in: in full screen, the viewer itself (0.4.0)
  // a table in a sideways scroller (the periodic table, 0.4.0's Bonds and Angles tables) is its own box: its text may run
  // past the card while the scroller scrolls, and 2b checks that such a scroller can be reached and named
  const BOXES = '.viewer-box:fullscreen, [data-scroll-x] .ptable, [data-scroll-x] .mtable, .card, .foot p, .foot-links li, .top';

  // 1. the page never scrolls sideways
  if (Math.max(de.scrollWidth, document.body.scrollWidth) > W + 1) out.push(`page scrolls sideways (${Math.max(de.scrollWidth, document.body.scrollWidth)} in ${W})`);

  // 2b. a sideways scroller that scrolls is a tab stop with a name (WCAG 2.1.1, 4.1.2): otherwise what it hides past the
  //     edge cannot be reached from the keyboard
  for (const sc of document.querySelectorAll('[data-scroll-x]')) {
    if (!shown(sc) || sc.scrollWidth <= sc.clientWidth + 1) continue;
    if (sc.tabIndex !== 0) out.push(`a scroller that scrolls is not a tab stop: ${name(sc)}`);
    if (!(sc.getAttribute('aria-label') || '').trim()) out.push(`a scroller that scrolls has no name: ${name(sc)}`);
  }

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
    const box = p.closest(BOXES);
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
    const q = e.getBoundingClientRect(), box = e.closest(BOXES), b = box && box.getBoundingClientRect();
    if (b && (q.left < b.left - 1 || q.right > b.right + 1)) out.push(`control runs out of its box: ${name(e)} (${q.left | 0} to ${q.right | 0}, box ${b.left | 0} to ${b.right | 0})`);
    // a checkbox inside its label (Built-in only, 0.4.0): the label is what is pressed, at least 44 px tall, and the box
    // itself at least 24 px (WCAG 2.5.8's floor)
    const label = e.matches('input[type=checkbox]') && e.closest('label');
    if (label) {
      const l = label.getBoundingClientRect();
      if (q.height < 24 || q.width < 24 || l.height < 44 || l.width < 44) out.push(`control too small to tap: ${name(e)} (${q.width | 0} x ${q.height | 0}, its label ${l.width | 0} x ${l.height | 0})`);
    } else if (e.matches('button, input, select') && (q.height < 32 || q.width < 32)) out.push(`control too small to tap: ${name(e)} (${q.width | 0} x ${q.height | 0})`);
  }

  // 3b. a menu shows its whole choice (0.4.0 fix round: "Gingham Sticke" at 390 px): the chosen option's text, set in the
  //     menu's own font and spacing, fits the menu's content box
  for (const s of document.querySelectorAll('select')) {
    if (!shown(s) || s.selectedIndex < 0) continue;
    const cs = getComputedStyle(s), probe = document.createElement('span');
    for (const k of ['font', 'letterSpacing', 'wordSpacing', 'textTransform']) probe.style[k] = cs[k];
    probe.style.position = 'absolute'; probe.style.whiteSpace = 'pre'; probe.style.visibility = 'hidden';
    probe.textContent = s.options[s.selectedIndex].text; document.body.append(probe);
    const need = probe.getBoundingClientRect().width, room = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    probe.remove();
    if (need > room + 1) out.push(`a menu cuts off its choice: ${name(s)} "${s.options[s.selectedIndex].text}" (${need | 0} px in ${room | 0})`);
  }

  // 4. text on text
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) out.push(`text on text: ${name(a.e)} / ${name(b.e)}`);
  }

  // 4b. no word broken across lines (0.4.0, decision 4: "singl/e", "Ato/m", "Coordinati/on" in the tables at 320 px). A word
  //     is a run of letters, marks and digits (a decimal number counts as one word); a line may end at a space, a hyphen or
  //     a dash, never inside a word. Measured from where the word's own letters are painted: more than one line of them is
  //     a broken word. In table cells and headers, buttons, disclosure summaries and headings.
  const doneText = new Set();
  for (const host of document.querySelectorAll('td, th, caption, button, summary, h1, h2, h3, h4, h5, h6')) {
    if (!shown(host)) continue;
    const tw = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const p = n.parentElement;
      if (doneText.has(n) || !shown(p) || p.closest('.sr, select, option')) continue;
      doneText.add(n);
      const fs = parseFloat(getComputedStyle(p).fontSize);
      for (const m of n.textContent.matchAll(/\p{N}+(?:[.,]\p{N}+)+|[\p{L}\p{M}\p{N}]+/gu)) {
        if (m[0].length < 2) continue;
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const tops = [...r.getClientRects()].filter(q => q.width >= 1).map(q => q.top);
        if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > fs * 0.5) out.push(`a word is broken across lines: ${name(host)} "${m[0]}"`);
      }
    }
  }

  // 5. periodic table: number and symbol readable on every group colour (WCAG AA, 4.5:1)
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  let st = null;
  // x.floor: the lab's script never ran (the browser floor, src/floor.js): there is no lab to measure, only the message
  if (!x.page && !x.floor) {                               // sections 5 to 6b are about the lab; a statement page has none of it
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
  st = window.molLab.stats();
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
      // 0.4.0 fix round (decision 6): a label is made for every atom, and shown unless its atom is hidden or it would cover a
      // nearer label; with Labels on, at least one shows
      if (d.labelsShown > d.labels) out.push(`3D scene shows ${d.labelsShown} labels of ${d.labels} made`);
      if (d.labels && d.atoms && !d.labelsShown) out.push(`3D scene makes ${d.labels} labels and shows none`);
      // 0.4.0: with Numbers on, a label carries its atom's number, as in the description and the bond table
      if (x.numbered != null && d.numbered !== x.numbered) out.push(`3D scene shows ${d.numbered} numbered labels, expected ${x.numbered}`);
      if (!pressed('numbers') && d.numbered) out.push(`3D scene shows ${d.numbered} numbered labels with Numbers off`);
    }
  }
  // 6b. a molecule shown for a typed composition has that composition (BUG-013). Both sides are worked out here: the atoms
  //     of the model the app drew, and this check's own reading of the text in the strip ("CuSO4·5H2O", "CH3OCH3", "(CH3)2O").
  //     (Until the 0.4.0 fix round the header repeated the typed text, so it was not used here; 6c now checks it on its own.)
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
  // 6c. the formula beside a compound's title is that molecule's own (decision 3: after a typed CH3OCH3 the page said
  //     "Ethanol CH3OCH3"). Read as a reader sees it (no screen-reader words, no isotope mass numbers) and compared with the
  //     atoms drawn, in every state that shows a compound.
  if (sel?.type === 'compound' && sel.model?.atoms) {
    const f = document.getElementById('formula').cloneNode(true);
    f.querySelectorAll('.sr, sup').forEach(n => n.remove());
    const said = {}, drawn = {};
    for (const [, el, k] of f.textContent.replace(/\s+/g, '').matchAll(/([A-Z][a-z]?)(\d*)/g)) said[el] = (said[el] || 0) + (+k || 1);
    for (const a of sel.model.atoms) drawn[a.el] = (drawn[a.el] || 0) + 1;
    const key = n => JSON.stringify(Object.entries(n).sort());
    if (key(said) !== key(drawn)) out.push(`the formula beside the title reads "${f.textContent.trim()}" for a molecule with the atoms ${key(drawn)}`);
  }
  }                                                        // end of the lab's own sections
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
  if (x.floor) {
    if (window.molLab) out.push('the floor state: the lab started although its script was refused');
    return { problems: [...new Set(out)], paint, title: document.getElementById('title').textContent, msg: '', hash: location.hash.slice(1), live: '',
      visible: Object.fromEntries((x.ask || []).map(sel => [sel, !!document.querySelector(sel) && shown(document.querySelector(sel))])) };
  }
  if (x.page) {
    if (document.querySelectorAll('.card').length !== 1) out.push(`a statement page has ${document.querySelectorAll('.card').length} cards, not 1`);
    if (!document.querySelector('h1')) out.push('a statement page has no heading');
    return { problems: [...new Set(out)], paint };
  }
  const stage = document.querySelector('.stage').getBoundingClientRect();
  if (!x.down && (stage.width < 240 || stage.height < 240)) out.push(`3D stage too small (${stage.width | 0} x ${stage.height | 0})`);
  if (!x.down && !x.print && !document.fullscreenElement && stage.height > innerHeight * 0.7 + 1) out.push(`3D stage is ${stage.height | 0} px tall, more than 70% of the window (${innerHeight}): it can fill a zoomed screen (B16)`);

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
    facts, notes: text('notes'), desc: text('desc'), formula: vis(document.getElementById('formula')), source: vis(document.getElementById('source')), mine: [...document.querySelectorAll('#mine .chip')].filter(shown).map(b => b.textContent), forget: shown(document.getElementById('forget')),
    live: text('live'), joins: shown(document.getElementById('joins')) ? text('joins-list') : null,
    // read only as a reader sees them: shown, and their disclosure open (CHK-1: the citation was read while hidden)
    measure: shown(document.getElementById('measure-body')) ? text('measure-body') : '(not shown)',
    cite: shown(document.getElementById('cite-text')) ? text('cite-text') : '(not shown)', picture: window.molLab.picture,
    visible: Object.fromEntries((x.ask || []).map(sel => [sel, !!document.querySelector(sel) && shown(document.querySelector(sel))])) };
}"""


def serve(own=False):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    socketserver.ThreadingTCPServer.request_queue_size = 128
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/"
    return (url, srv) if own else url


CORS = {"access-control-allow-origin": "*", "content-type": "chemical/x-mdl-sdfile"}


def pubchem(route):
    """Stand in for PubChem so the check is repeatable and nothing leaves this machine."""
    url = route.request.url
    SEEN["*"] += 1                                                  # every request, for "decided before any request"
    for k in [*HOLD, *HANG, *BUSY]:
        if k in url:
            SEEN[k] += 1
    if NET["off"] or "offlinium" in url or "fastformula/C3H8O/" in url:
        ABORTED.add(url)                                            # refused on purpose: see console_problem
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
    if "/property/Title,IUPACName,InChIKey/JSON" in url:
        # identifiers of a record: PubChem's real rows for the built-ins (fetched in the build, tools/cache), PubChem's own
        # title for CID 8254 (decision 2: a link names its record by the record's title), none for the rest
        cid = int(url.split("/cid/")[1].split("/")[0])
        row = PROPS.get(cid) or TITLES.get(cid)
        if not row:
            return missing()
        return route.fulfill(status=200, headers={**CORS, "content-type": "application/json"}, body=json.dumps({"PropertyTable": {"Properties": [row]}}))
    if "/cid/" in url:
        cid = url.split("/cid/")[1].split("/")[0]
        if cid == "24463":                                          # copper sulfate pentahydrate: no 3D record, its real flat one (BUG-013)
            flat = FLAT_SDF if WRONG_DRAWING else (CACHE / "2d-cid-24463.sdf").read_text(encoding="utf-8")
            return missing() if "record_type=3d" in url else route.fulfill(status=200, headers=CORS, body=flat)
        return route.fulfill(status=200, headers=CORS, body=CIDS[cid]()) if cid in CIDS else missing()
    if "flatium" in url:
        return missing() if "record_type=3d" in url else route.fulfill(status=200, headers=CORS, body=FLAT_SDF)
    for k, body in NAMES.items():
        if f"/name/{k}" in url or (k == "amino" and k in url):     # "amino": the long name
            return missing() if "record_type=2d" in url else route.fulfill(status=200, headers=CORS, body=body())
    return missing()


def console_problem(m):
    """A console message that is a problem, or None. The browser logs every 404 and 503 the stand-in PubChem gives, and
    every request it refuses on purpose: expected. Firefox words a request the stand-in aborts as "Cross-Origin Request
    Blocked ... (Reason: CORS request did not succeed)", its message for a request that got no answer at all (decision 14;
    the states formula-offline and offline). That is let through only for the very requests the stand-in aborted; any other
    reason (a missing or wrong allow-origin header: a real cross-origin fault) is still a problem."""
    if m.type != "error":
        return None
    t = m.text
    if "ERR_FAILED" in t or "404" in t or "Error creating WebGL context" in t or "status of 503" in t:
        return None
    if BROWSER == "webkit" and t.startswith("Refused to apply a stylesheet because its hash"):
        return None
    # Playwright's Firefox hands the text over wrapped: [JavaScript Error: "Cross-Origin Request Blocked: ..."] (first seen
    # on the Windows machine's Firefox run, 2026-12-04; the unwrapped form never arrives)
    inner = t.removeprefix('[JavaScript Error: "')
    if (BROWSER == "firefox" and inner.startswith("Cross-Origin Request Blocked") and "(Reason: CORS request did not succeed)" in t
            and any(u in t for u in ABORTED)):
        return None
    return f"console error: {t}"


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
    with Image.open(io.BytesIO(full_shot(page))) as raw_img:
        img = raw_img.convert("RGB")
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


def new_page(ctx):
    """A page of ctx; with --slow, its CPU throttled 6 times (Chrome DevTools protocol)."""
    page = ctx.new_page()
    if SLOW:
        cdp = ctx.new_cdp_session(page)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})
        SLOW_KEEP.append(cdp)
    return page


def frames(page, n=2):
    """n animation frames painted: whatever the page does in response to an event it has already received is drawn."""
    page.evaluate("n => new Promise(r => { const f = k => k ? requestAnimationFrame(() => f(k - 1)) : r(); f(n); })", n)


def until(page, js, arg=None):
    """Wait for a condition the page shows; True when it came, False if it never did within the cap (the caller then
    reports what is wrong). Never a guess at a time: a passing page returns as soon as the condition holds."""
    try:
        page.wait_for_function(js, arg=arg, timeout=TIMEOUT)
        return True
    except Exception:
        return False


# the stage's drawing buffer has caught up with its size on screen (the viewer's ResizeObserver has run)
SIZED = """() => { const v = window.molLab.viewer, c = document.getElementById('view');
  if (!v || !c.clientWidth) return true;
  const want = Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 2));
  return Math.abs(c.width - want) <= 1; }"""
# what each emulated media feature must read in the page before the step is over
MEDIA_JS = """(m) => {
  const q = { reduced_motion: v => matchMedia(`(prefers-reduced-motion: ${v === 'null' ? 'no-preference' : v})`).matches,
              forced_colors: v => matchMedia(`(forced-colors: ${v === 'null' ? 'none' : v})`).matches,
              media: v => v === 'null' ? !matchMedia('print').matches : matchMedia(v).matches,
              color_scheme: v => v === 'null' || matchMedia(`(prefers-color-scheme: ${v})`).matches };
  if (!Object.entries(m).every(([k, v]) => !q[k] || q[k](v))) return false;
  const shot = document.getElementById('shot');
  // the app's own answer to print: the picture redrawn for paper (printSheet in src/app.js) is shown, or hidden again
  if ('media' in m && shot && window.molLab && window.molLab.viewer && !window.molLab.viewer.lost) {
    if (m.media === 'print' && shot.hidden) return false;
    if (m.media === 'null' && !shot.hidden) return false;
  }
  return true; }"""


def full_shot(page, path=None):
    """The whole page as PNG bytes (and saved to path). A page taller than the renderer's largest texture cannot be taken
    in one shot (SwiftShader, CI's software WebGL, stops at 8192 px; the 320 px state is 10,452 px tall): it is then
    taken in clipped tiles of 4000 px and stitched. Only when the page is taller than that, so results elsewhere stay the same."""
    # decided before, not by trying: a failed attempt takes the GPU process down, and Chromium then blocks WebGL for the
    # page ("Web page caused context loss and was blocked", the next state's picture never starts)
    h, w, limit = page.evaluate("""() => { const v = window.molLab && window.molLab.viewer;
      let m = v && v.renderer && v.renderer.capabilities.maxTextureSize;
      if (!m) { const g = document.createElement('canvas').getContext('webgl2'); m = g ? g.getParameter(g.MAX_TEXTURE_SIZE) : 8192; }
      return [document.documentElement.scrollHeight, document.documentElement.scrollWidth, m / (devicePixelRatio || 1)]; }""")
    if h <= limit:
        png = page.screenshot(full_page=True)
    else:
        tiles = []
        for y in range(0, h, 4000):
            with Image.open(io.BytesIO(page.screenshot(full_page=True, clip={"x": 0, "y": y, "width": w, "height": min(4000, h - y)}))) as tile:
                tiles.append(tile.convert("RGB"))
        img = Image.new("RGB", (tiles[0].width, sum(t.height for t in tiles)))
        y = 0
        for t in tiles:
            img.paste(t, (0, y)); y += t.height
        buf = io.BytesIO(); img.save(buf, "PNG"); png = buf.getvalue()
    if path:
        Path(path).write_bytes(png)
    return png


def settle(page):
    """The page has finished starting, two frames have been painted, and no transition is still part-way (BUG-006)."""
    page.evaluate("""() => (window.molLab ? window.molLab.ready : Promise.resolve()).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
        .then(() => Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => {}))))""")



def wait_held(page, key):
    """Until the stand-in PubChem holds a request for key (events are delivered while Playwright waits)."""
    end = time.monotonic() + TIMEOUT / 1000           # the same cap as every other wait (60 s under --slow), not a fixed 5 s
    while not HELD.get(key):
        if time.monotonic() > end:
            raise TimeoutError(f"no request for {key} reached the stand-in PubChem within {TIMEOUT // 1000} s")
        page.wait_for_timeout(25)                     # a poll, not a guess: the condition (a held request) is on this side, not the page's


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
# a browser that keeps nothing (storage blocked, RT-6): every use of localStorage throws while the session flag is set
NOSTORE = """try { if (sessionStorage.getItem('ml-check-nostore') === '1') Object.defineProperty(window, 'localStorage',
  { configurable: true, get() { throw new DOMException('The check blocks storage', 'SecurityError'); } }); } catch (e) {}"""
CAMERA = "() => { const v = window.molLab.viewer, p = v.camera.position.clone().sub(v.controls.target); return [Math.atan2(p.x, p.z), p.length(), window.molLab.viewer.motion]; }"
AXE = ROOT / "tools" / "vendor" / "axe.min.js"
AXE_RUN = """() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    resultTypes: ['violations', 'incomplete'] }).then(r => ({
  violations: r.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target.join(' ')).slice(0, 4), n: v.nodes.length })),
  incomplete: r.incomplete.map(v => ({ id: v.id, n: v.nodes.length })) }))"""


CDP = {}


def focus_on(page, sel, what):
    """[] when focus is on sel and on screen, else one problem line."""
    if BROWSER == "webkit" and what.startswith("a click"):
        return []                                     # WebKit does not focus a button on a mouse click (ENGINE_NOTES)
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
        # a control that is not on the page is a problem of the state, never a step skipped in silence (CHK-1: the step
        # used to do nothing, so cite-crystal passed with "Cite this" hidden for every crystal)
        if not page.locator(arg).is_visible():
            out.append(f"{arg} is not on the page, so it could not be clicked")
        else:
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
        sent = page.evaluate("() => window.molLab.submits")
        page.fill("#q", arg)
        page.press("#q", "Enter")
        # one Enter, one search: Safari spent an Enter on closing the suggestion list (BUG-061); a double search is as wrong
        if not until(page, "n => window.molLab.submits >= n", sent + 1):
            out.append(f"Enter in the search box with {arg[:20]!r} did not search")
        elif page.evaluate("() => window.molLab.submits") != sent + 1:
            out.append(f"one Enter with {arg[:20]!r} searched {page.evaluate('() => window.molLab.submits') - sent} times")
        if kind == "search":
            # the search form is aria-busy until the answer is on screen. Waiting for the message alone raced:
            # a name lookup reads the browser's store before it says anything, so the old message passed (BUG-017)
            page.wait_for_function(IDLE)
            settle(page)
            # a typed search that changed what is shown moves focus to the title, in view; otherwise it stays in the box (B5, B6).
            # (The page's other deliberate focus moves, the offer button, Forget all and the skip link, have steps of their own.)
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
        page.wait_for_timeout(120)                    # timed on purpose: the busy signal must hold through it (a wait that guessed would have judged by now)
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
            try:
                answer(r)
            except Exception:
                pass                                  # the page aborted it already (Built-in only turned on, RT-2)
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
        out += focus_on(page, step[2], f"a click on {arg}")
    elif kind == "back":
        page.go_back()
        page.wait_for_function(IDLE)
    elif kind == "media":
        page.emulate_media(**arg)
        if not until(page, MEDIA_JS, {k: (v if v is not None else "null") for k, v in arg.items()}):
            out.append(f"after {arg}, the page did not follow the emulated media")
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
            page.wait_for_function("r => window.molLab.viewer.renderer.getPixelRatio() === r", arg=want, timeout=TIMEOUT)
        except Exception:
            got = page.evaluate("() => window.molLab.viewer.renderer.getPixelRatio()")
            out.append(f"at device pixel ratio {arg or 1} the picture is drawn at {got}, expected {want}")
        ok = page.evaluate("r => { const c = document.getElementById('view'); return Math.abs(c.width - Math.round(c.clientWidth * r)) <= 1; }", want)
        if not ok:
            out.append(f"at device pixel ratio {arg or 1} the canvas is not {want} pixels per CSS pixel")
    elif kind == "lose":
        page.evaluate("() => { window.molLabLose = window.molLab.viewer.renderer.getContext().getExtension('WEBGL_lose_context'); window.molLabLose.loseContext(); }")
        try:
            page.wait_for_function("() => !document.getElementById('lost').hidden", timeout=TIMEOUT)
        except Exception:
            out.append("after the graphics context was lost, the page did not say so")
    elif kind == "restore":
        page.evaluate("() => window.molLabLose.restoreContext()")
        try:
            page.wait_for_function("() => document.getElementById('lost').hidden", timeout=TIMEOUT)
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
        page.mouse.down(); page.wait_for_timeout(900); page.mouse.up()   # timed on purpose: what a hold of 0.9 s does
        z = page.evaluate(CAMERA)
        turned = (z[0] - a[0]) % (2 * math.pi)
        if turned < 3 * math.pi / 18 - 1e-3:
            out.append(f"holding the turn button for 0.9 s turned the picture {math.degrees(turned):.0f} degrees: it does not repeat while held")
        page.evaluate("() => window.molLab.viewer.step('reset')")
    elif kind == "wheel":
        # without focus the wheel scrolls the page and leaves the picture alone; with focus (or Ctrl) it zooms (B16)
        page.evaluate("() => { document.activeElement?.blur(); document.getElementById('view').scrollIntoView({ block: 'center', behavior: 'instant' }); }")
        frames(page)
        box = page.locator("#view").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        a, y0 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        page.mouse.wheel(0, 240)
        # the page scrolls, or cannot (already at the bottom); if it never does, that is reported below
        until(page, "y0 => scrollY !== y0 || document.documentElement.scrollHeight <= innerHeight + scrollY + 10", y0)
        frames(page)                                  # and the picture has drawn whatever the wheel did to it
        z, y1 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        if abs(z[1] - a[1]) > 1e-3:
            out.append("the wheel over the picture zoomed it although the picture had no focus (it should scroll the page)")
        if y1 == y0 and page.evaluate("() => document.documentElement.scrollHeight > innerHeight + scrollY + 10"):
            out.append("the wheel over the picture did not scroll the page")
        page.focus("#view")
        box = page.locator("#view").bounding_box()                 # focusing can scroll: aim at the picture again
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        a, y0 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        page.mouse.wheel(0, 240)
        until(page, f"d0 => Math.abs(({CAMERA})()[1] - d0) > 1e-3", a[1])   # the picture zooms (if never, reported below)
        frames(page)                                  # a scroll of the page, if the wheel wrongly made one, has landed
        z, y1 = page.evaluate(CAMERA), page.evaluate("() => scrollY")
        if abs(z[1] - a[1]) < 1e-3:
            out.append("the wheel over the focused picture did not zoom it")
        if y1 != y0:
            out.append("the wheel over the focused picture scrolled the page as well")
        page.evaluate("() => { window.molLab.viewer.step('reset'); scrollTo(0, 0); }")
    # ---- 0.4.0 (change-set D)
    elif kind == "download":
        # Save picture: a real download, read back as a file. The PNG must decode, be the size the page says, carry the
        # picture, and have ink in every line of its caption strip (the strip is drawn with fillText, so ink in each
        # line's band is the text the rendering path drew; the words themselves are in window.molLab.picture.lines)
        with page.expect_download(timeout=TIMEOUT) as d:
            page.click(arg)
        page.wait_for_function(IDLE)
        settle(page)
        out += picture_file(page, Path(d.value.path()).read_bytes(), d.value.suggested_filename)
        out += focus_on(page, arg, f"a click on {arg}")
    elif kind == "viewport":
        # ("viewport", w, h) sets the window; ("viewport", "half") is the page at 200% zoom: half the CSS pixels, never
        # under 320 (WCAG 1.4.10's width); ("viewport",) puts the combination's own size back
        if arg == "half":
            vp = VIEW[page]
            page.set_viewport_size({"width": max(320, vp[0] // 2), "height": max(256, vp[1] // 2)})
        elif arg is None:
            page.set_viewport_size({"width": VIEW[page][0], "height": VIEW[page][1]})
        else:
            page.set_viewport_size({"width": arg, "height": step[2]})
        frames(page)                                  # layout at the new size, then the viewer's ResizeObserver
        if not until(page, SIZED):
            out.append("after the window changed size, the picture's drawing buffer did not follow")
    elif kind == "textspacing":
        # WCAG 1.4.12's overrides, through the CSSOM (the page's policy refuses an injected <style>): line height 1.5,
        # paragraphs 2 em apart, letters 0.12 em and words 0.16 em
        for rule in ["* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; }", "p { margin-bottom: 2em !important; }"]:
            page.evaluate("css => { const s = [...document.styleSheets].find(s => s.href && s.href.endsWith('/styles.css')); s.insertRule(css, s.cssRules.length); }", rule)
        frames(page)
        if not until(page, SIZED):
            out.append("after the text-spacing overrides, the picture's drawing buffer did not follow the stage")
    elif kind == "fullwait":
        page.wait_for_function("on => !!document.fullscreenElement === on", arg=arg)
        frames(page)
        if not until(page, SIZED):
            out.append("after full screen changed, the picture's drawing buffer did not follow the stage")
    elif kind == "mouseat":
        # 0.7.0: a real mouse click at a point the check works out from the drawing's own geometry (arg: a function
        # returning the point in viewport pixels), never from the editor's hit-testing code (the lesson of BUG-124).
        # step[2]: "shift" for a Shift+click
        pt = page.evaluate(arg)
        vw, vh = page.evaluate("() => [innerWidth, innerHeight]")
        if not pt or not (0 <= pt["x"] < vw and 0 <= pt["y"] < vh):
            out.append(f"the click point {pt} is not on the screen")
        else:
            mods = ["Shift"] if len(step) > 2 and step[2] == "shift" else []
            for m in mods:
                page.keyboard.down(m)
            page.mouse.click(pt["x"], pt["y"])
            for m in mods:
                page.keyboard.up(m)
            page.wait_for_function(DRAW_IDLE)
            settle(page)
    elif kind == "open":
        # open a disclosure (it may be open already, from the state before): a click on its summary only when closed
        if not page.evaluate("sel => document.querySelector(sel).open", arg):
            page.click(f"{arg} > summary")
            page.wait_for_function(IDLE)
            out += focus_on(page, f"{arg} > summary", f"a click on {arg}'s summary")
    elif kind == "goto":
        page.goto(base + arg)
        page.reload()
    # ---- the fix round of 0.4.0 (integration pass)
    elif kind == "clicknow":
        # a click whose work is held on purpose (a held request, a long retry wait): the page's idle signal cannot come
        # until the stand-in releases it, so this step does not wait for it; a later ("idle",) does
        page.click(arg)
    elif kind == "mark":
        MARK["*"] = SEEN["*"]                         # requests_since_mark counts the requests after this point
    elif kind == "nostore":
        # this browser keeps nothing: localStorage throws (a session flag, so it holds across the reload that starts the app)
        page.evaluate("on => on ? sessionStorage.setItem('ml-check-nostore', '1') : sessionStorage.removeItem('ml-check-nostore')", arg)
        page.reload()
    elif kind == "follow":
        # a real link to another page of the site (or back): clicked, and the new page loaded and settled
        if not page.locator(arg).is_visible():
            out.append(f"{arg} is not on the page, so it could not be followed")
        else:
            with page.expect_navigation():
                page.click(arg)
            page.wait_for_load_state("load")
    elif kind == "assert":
        # ("assert", js, what): js is true here, in the middle of the state (on a statement page, before going back)
        if not page.evaluate(arg):
            out.append(f"{step[2]}")
    # ---- 0.6.0 (change-set F): files in and out, picking atoms
    elif kind in ("upload", "drop"):
        # ("upload", name[, bytes]): through the Open button's file chooser; ("drop", name[, bytes]): dropped on the picture
        # (a synthetic DataTransfer: the browser's own drag needs a real file manager). Bytes default to tests/fixtures/<name>
        data = step[2] if len(step) > 2 else (ROOT / "tests" / "fixtures" / arg).read_bytes()
        before = page.evaluate("() => window.molLab.opens")
        if kind == "upload":
            with page.expect_file_chooser(timeout=TIMEOUT) as fc:
                page.click("#import-open")
            fc.value.set_files(files=[{"name": arg, "mimeType": "application/octet-stream", "buffer": data}])
        else:
            page.evaluate("""([name, bytes]) => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], name)); const box = document.getElementById('viewer-box');
                for (const t of ['dragenter', 'dragover', 'drop']) box.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); }""", [arg, list(data)])
        if not until(page, "n => window.molLab.opens > n", before):
            out.append(f"{arg} was handed to the page ({kind}) but the page did not take it")
        page.wait_for_function(IDLE)
        settle(page)
    elif kind == "controlsnear":
        # BUG-126: ("controlsnear", px): what operates the picture stays with it while Export is open. The display
        # controls (Ball and stick) come before the Export panel in the page's order (so in tab and reading order too),
        # and their bottom edge is at most px below the bottom of the picture
        got = page.evaluate("""() => { const stage = document.getElementById('stage').getBoundingClientRect(), ball = document.getElementById('style-ball').closest('label'),
            ex = document.getElementById('export'), b = ball.getBoundingClientRect();
          return { open: ex.open && ex.getClientRects().length > 0, before: !!(ball.compareDocumentPosition(ex) & Node.DOCUMENT_POSITION_FOLLOWING), gap: Math.round(b.bottom - stage.bottom) }; }""")
        if not got["open"]:
            out.append("controlsnear: the Export panel is not open, so the order cannot be judged")
        if not got["before"]:
            out.append("the display controls (Ball and stick) come after the Export panel in the page's order: an open Export separates them from the picture")
        if got["gap"] > arg:
            out.append(f"the display controls (Ball and stick) end {got['gap']} px below the picture, more than {arg} px")
    elif kind in ("pickvisible", "pickstick"):
        # BUG-124. The check's own geometry, independent of the viewer's hit test (atomAt): the camera, the root's
        # matrix and the balls and bonds as drawn, a ray to each candidate, and every ball and stick tested against it.
        # ("pickvisible", n): click n atoms whose centre is seen unoccluded with 3 px to spare (a rounded click lands on
        # the same atom), at least 5 px across, inside the window and under no other element; those with another atom
        # behind them on the ray first, so a hit test that took the farthest ball would pick wrong. The page must pick
        # exactly those, in that order, with one halo each.
        # ("pickstick", 1): click a point where a stick is the nearest surface and a ball lies behind it: nothing may be
        # picked (a click on a bond is not a click on the atom behind it).
        scrolled = page.evaluate("() => { const y = scrollY; window.molLab.viewer.canvas.scrollIntoView({ block: 'center' }); return y; }")
        frames(page)
        found = page.evaluate(PICK_GEOMETRY, [kind, arg])
        if kind == "pickstick":
            # no such point in this view: turn the molecule with the picture's own arrow keys (10 degrees a press), as a
            # person would, a whole turn at three heights, until a stick lies in front of a ball
            turns = 0
            for key in ["ArrowLeft"] * 36 + ["ArrowUp"] * 3 + ["ArrowLeft"] * 36 + ["ArrowDown"] * 6 + ["ArrowLeft"] * 36:
                if not found.get("why"):
                    break
                page.focus("#view")
                page.keyboard.press(key)
                frames(page)
                turns += 1
                found = page.evaluate(PICK_GEOMETRY, [kind, arg])
            page.evaluate("() => window.molLab.viewer.canvas.blur()")
        if found.get("why"):
            out.append(f"{kind}: {found['why']}")
        else:
            pts = found["points"]
            before = page.evaluate("() => window.molLab.pick && window.molLab.pick.atoms")
            for p in pts:
                page.mouse.click(p["x"], p["y"])
            frames(page)
            got = page.evaluate("() => [window.molLab.pick && window.molLab.pick.atoms, window.molLab.stats().drawn.picked]")
            if kind == "pickvisible" and (got[0] != [p["i"] for p in pts] or got[1] != len(pts)):
                out.append(f"clicked atoms {[p['i'] for p in pts]} at {[(p['x'], p['y']) for p in pts]}; the page picked {got[0]} and drew {got[1]} halos")
            if kind == "pickstick" and (got[0] != before or got[1] != 0):
                out.append(f"a click on the stick {pts[0]['bond']} in front of atom {pts[0]['behind']} at ({pts[0]['x']}, {pts[0]['y']}) picked {got[0]} and drew {got[1]} halos; nothing should be picked")
        page.evaluate("y => scrollTo(0, y)", scrolled)              # the page as the step found it, for the checks after it
        frames(page)
    elif kind == "export":
        # ("export", format): a real download of that file, read back: the same text the page made, its provenance first,
        # and (MOL, SDF, XYZ, PDB) read again by the page's own reader to the shown atoms within the format's precision
        page.select_option("#export-format", arg)
        with page.expect_download(timeout=TIMEOUT) as d:
            page.click("#export-save")
        page.wait_for_function(IDLE)
        settle(page)
        out += export_file(page, arg, Path(d.value.path()).read_text(encoding="utf-8"), d.value.suggested_filename)
        out += focus_on(page, "#export-save", "a click on #export-save")
    elif kind == "pngsave":
        with page.expect_download(timeout=TIMEOUT) as d:
            page.click("#png-save")
        page.wait_for_function(IDLE)
        settle(page)
        out += png_file(page, Path(d.value.path()).read_bytes(), d.value.suggested_filename)
        out += focus_on(page, "#png-save", "a click on #png-save")
    elif kind == "block":
        page.route(base + arg, lambda r: r.abort())
    elif kind == "unblock":
        page.unroute(base + arg)
    else:
        raise ValueError(f"unknown step {kind}")
    if kind not in ("held", "net", "type", "wait", "eval", "seed", "clicknow", "mark", "assert"):
        settle(page)
    return out


VIEW = {}                                             # page -> its combination's (width, height), for ("viewport",)


def picture_file(page, data, filename):
    """The saved PNG (0.4.0): a real image of the picture with its caption strip under it."""
    out, info = [], page.evaluate("() => window.molLab.picture")
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return [f"Save picture gave {filename!r}, which is not a PNG"]
    if not info:
        return ["Save picture gave a file but the page did not record what it drew"]
    with Image.open(io.BytesIO(data)) as raw_img:
        img = raw_img.convert("RGB")
    if img.size != (info["width"], info["height"]) or len(data) != info["bytes"]:
        out.append(f"the saved picture is {img.size} and {len(data)} bytes, the page drew {info['width']}x{info['height']} and {info['bytes']} bytes")
    if not filename.endswith("-molecule-lab.png"):
        out.append(f"the saved picture is named {filename!r}")
    H = info["height"] - info["strip"]
    px = img.crop((0, 0, img.width, H)).getdata()
    inked = sum(1 for p in px if sum(p) < 600)
    if inked < len(px) * 0.01:
        out.append(f"the saved picture is nearly empty ({inked} inked pixels)")
    for i, line in enumerate(info["lines"]):
        band = img.crop((0, H + 18 + i * 40, img.width, H + 18 + i * 40 + 36)).getdata()
        ink = sum(1 for p in band if lum(p) < 0.1)
        if ink < 120:
            out.append(f"line {i + 1} of the saved picture's caption ({line!r}) has no text drawn ({ink} dark pixels)")
    title = page.evaluate("() => document.getElementById('title').textContent")
    if not info["lines"][0].lower().startswith(title.lower()) or not info["lines"][-1].startswith(f"Molecule Lab {VERSION}"):
        out.append(f"the saved picture's caption is {info['lines']}, expected it to name {title!r} and Molecule Lab {VERSION}")
    return out


EXPORT_SYNTAX = {                                                    # each input's skeleton, as docs/EXPORT-FORMATS.md cites it
    "orca": [r"^# Molecule Lab ", r"\n! B3LYP def2-SVP Opt\n", r"\n\* xyz -?\d+ \d+\n", r"\n\*\n$"],
    "gaussian": [r"^! Molecule Lab ", r"\n# B3LYP/Def2SVP Opt\n\n[^\n]+\n\n-?\d+ \d+\n", r"\n\n$"],
    "psi4": [r"^# Molecule Lab ", r"\nmolecule \{\n-?\d+ \d+\n", r"\nunits angstrom\n\}\n", r"\nset basis def2-svp\noptimize\('b3lyp'\)\n$"],
    "nwchem": [r"^# Molecule Lab ", r"\ncharge -?\d+\ngeometry units angstroms\n", r"\nbasis spherical\n  \* library def2-svp\nend\n", r"\n  mult \d+\nend\ntask dft optimize\n$"],
}


def export_file(page, fmt, text, filename):
    """An exported structure file (0.6.0), as saved: what the page made, with its provenance, and readable again."""
    out, info = [], page.evaluate("() => window.molLab.exported")
    if not info or info["format"] != fmt or info["text"] != text or filename != info["name"]:
        return [f"the {fmt} file saved ({filename!r}) is not the one the page says it made"]
    if f"Molecule Lab {VERSION}" not in text.split("\n", 4)[0] + text.split("\n", 4)[1] + text.split("\n", 4)[2]:
        out.append(f"the {fmt} file has no provenance (Molecule Lab {VERSION}) at its top: {text[:120]!r}")
    if fmt in EXPORT_SYNTAX:
        for rx in EXPORT_SYNTAX[fmt]:
            if not re.search(rx, text):
                out.append(f"the {fmt} input does not match its manual's syntax ({rx}): {text[:200]!r}")
        if "EDIT THE METHOD" not in text:
            out.append(f"the {fmt} input does not mark its method line to be edited")
        atoms = page.evaluate("() => window.molLab.state.sel.model.atoms.length")
        coords = len(re.findall(r"^ *[A-Z][a-z]? +-?\d+\.\d{6} +-?\d+\.\d{6} +-?\d+\.\d{6}$", text, re.M))
        if coords != atoms:
            out.append(f"the {fmt} input has {coords} coordinate lines for {atoms} atoms")
        return out
    # read again by src/formats.js, compared with the shown model
    back = page.evaluate("""async ([name, text]) => { const F = await import('./src/formats.js'); const m = window.molLab.state.sel.model;
        try { const r = F.readStructure(name, text).model;
          return { n: r.atoms.length, want: m.atoms.length, els: r.atoms.every((a, i) => a.el === m.atoms[i]?.el),
                   dev: Math.max(...r.atoms.map((a, i) => Math.max(Math.abs(a.x - m.atoms[i].x), Math.abs(a.y - m.atoms[i].y), Math.abs(a.z - m.atoms[i].z)))) };
        } catch (e) { return { error: String(e.message || e) }; } }""", [filename, text])
    tol = 5e-4 if fmt == "pdb" else 1e-4                            # PDB's columns hold 3 decimals
    if "error" in back:
        out.append(f"the saved {fmt} file cannot be read back: {back['error']}")
    elif back["n"] != back["want"] or not back["els"] or back["dev"] > tol:
        out.append(f"the saved {fmt} file reads back as {back['n']} atoms (shown: {back['want']}), elements {'the same' if back['els'] else 'different'}, coordinates off by {back['dev']:.2e} A (allowed {tol})")
    return out


def png_chunks(data):
    """The chunks of a PNG as [(type, bytes)]."""
    out, at = [], 8
    while at + 12 <= len(data):
        n = int.from_bytes(data[at:at + 4], "big")
        out.append((data[at + 4:at + 8].decode("latin-1"), data[at + 8:at + 8 + n]))
        at += 12 + n
    return out


def png_file(page, data, filename):
    """The PNG export (0.6.0): the size asked for, the background asked for, the picture in it, the provenance in a tEXt chunk."""
    out, info = [], page.evaluate("() => window.molLab.png")
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or not info:
        return [f"Save PNG gave {filename!r}, which is not a PNG the page recorded"]
    want = page.evaluate("""() => { const c = document.getElementById('png-size').value, s = window.molLab.viewer.screenSize();
        if (c === 'w') { const w = +document.getElementById('png-width').value; return [w, Math.max(1, Math.round(w * s.h / s.w))]; }
        return [Math.round(s.w * c), Math.round(s.h * c)]; }""")
    with Image.open(io.BytesIO(data)) as img:
        img_size = img.size
        rgba = img.convert("RGBA")
    if list(img_size) != want or img_size != (info["width"], info["height"]) or len(data) != info["bytes"]:
        out.append(f"the PNG is {img_size}, {len(data)} bytes; asked for {want}, the page recorded {info['width']}x{info['height']}, {info['bytes']} bytes")
    texts = {t.split(b"\0", 1)[0].decode("latin-1"): t.split(b"\0", 1)[1].decode("latin-1") for k, t in png_chunks(data) if k == "tEXt"}
    if not texts.get("Comment", "").startswith(f"Molecule Lab {VERSION}"):
        out.append(f"the PNG carries no provenance comment: {texts}")
    a = rgba.getchannel("A")
    lo, hi = a.getextrema()
    corner = a.getpixel((0, 0))
    ink = sum(1 for p in rgba.getdata() if p[3] > 0 and sum(p[:3]) < 600)
    if info["transparent"] and (corner != 0 or hi == 0):
        out.append(f"a transparent PNG should have a clear corner and an opaque molecule (corner alpha {corner}, most {hi})")
    if not info["transparent"] and lo != 255:
        out.append(f"a PNG on white should be opaque everywhere (least alpha {lo})")
    if ink < img_size[0] * img_size[1] * 0.005:
        out.append(f"the PNG is nearly empty ({ink} inked pixels)")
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
    for t in [want["note"]] if isinstance(want.get("note"), str) else want.get("note", []):
        if t not in res["notes"]:
            out.append(f"notes should mention {t!r}")
    if "nonote" in want and want["nonote"] in res["notes"]:
        out.append(f"notes should not mention {want['nonote']!r}: {res['notes'][:120]!r}")
    if "mine_first" in want:                                         # [] means no names at all
        first = want["mine_first"]
        if (res["mine"][:len(first)] if first else res["mine"]) != first:
            out.append(f"Your lookups start {res['mine'][:3]}, expected {first or 'none'}")
    # in every state (BUG-097): one chip per compound; "dimethyl ether" and "Dimethyl Ether" side by side were one record
    mine = res.get("mine") or []                                     # a page with no shelf (the browser floor) has none
    twice = sorted({n for n in mine if [m.casefold() for m in mine].count(n.casefold()) > 1})
    if twice:
        out.append(f"Your lookups show the same compound more than once: {twice}")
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
    # 0.4.0 (change-set D)
    for k, v in want.get("facts_all", []):
        got = dict(res["facts"]).get(k)
        if got != v:
            out.append(f"Facts say {k}: {got!r}, expected {v!r}")
    if "fact_today" in want:                                         # a record fetched now carries today's date (UTC)
        today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
        got = dict(res["facts"]).get(want["fact_today"])
        if got != today:
            out.append(f"Facts say {want['fact_today']}: {got!r}, expected today, {today}")
    for t in want.get("cite", []):
        if t not in res["cite"]:
            out.append(f"the citation should say {t!r}: {res['cite'][:160]!r}")
    for t in want.get("measure", []):
        if t not in res["measure"]:
            out.append(f"Bonds and angles should say {t!r}: {res['measure'][:160]!r}")
    if "clipboard" in want and BROWSER == "chromium":     # only Chromium grants clipboard reading (ENGINE_NOTES)
        got = page.evaluate("() => navigator.clipboard.readText().catch(e => 'unreadable: ' + e)")
        if want["clipboard"] not in got:
            out.append(f"the clipboard holds {got[:120]!r}, expected it to contain {want['clipboard']!r}")
    if "picture" in want:
        out += picture_contrast(page, want["picture"])
    # ---- the fix round of 0.4.0 (integration pass)
    if "requests_since_mark" in want and SEEN["*"] - MARK["*"] != want["requests_since_mark"]:
        out.append(f"{SEEN['*'] - MARK['*']} requests reached PubChem after Built-in only was turned on, expected {want['requests_since_mark']}")
    if "formula" in want and res["formula"].strip() != want["formula"]:
        out.append(f"the formula beside the title reads {res['formula'].strip()!r}, expected {want['formula']!r}")
    for t in want.get("source", []):
        if t not in res["source"]:
            out.append(f"the source line should say {t!r}: {res['source'][:160]!r}")
    for t in want.get("source_not", []):
        if t in res["source"]:
            out.append(f"the source line should not say {t!r}: {res['source'][:160]!r}")
    for t in want.get("cite_not", []):
        if t in res["cite"]:
            out.append(f"the citation should not say {t!r}: {res['cite'][:160]!r}")
    for sel, t in want.get("has_text", []):                          # what a sighted reader sees in that element
        got = page.evaluate("sel => { const e = document.querySelector(sel); return e ? (e.value ?? '') + e.textContent : null; }", sel)
        if got is None or t not in got:
            out.append(f"{sel} should say {t!r}, says {got!r}")
    if "label_contrast" in want:                                     # BUG-103: measured on a screenshot, as page text is
        paint = page.evaluate(LABEL_PAINT)
        if not paint:
            out.append("no atom label is shown to measure")
        for t in paint:
            if t["ink"] is None:
                out.append(f"{t['who']} does not say the colour of its letters (userData.ink), so its contrast cannot be measured")
        out += painted_contrast(page, [{**t, "need": want["label_contrast"]} for t in paint if t["ink"]])
    for js, what in want.get("true", []):                            # anything else, as one sentence that must hold
        if not page.evaluate(js):
            out.append(what)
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
    def shot():
        with Image.open(io.BytesIO(page.locator("#view").screenshot(animations="disabled"))) as raw_img:
            return raw_img.convert("RGB")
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
         "nogl": bool(want.get("nogl")), "floor": bool(want.get("floor")), "ask": [*want.get("visible", []), *want.get("hidden", [])]}
    for k in ("sticks", "labels", "numbered"):
        if k in want:
            x[k] = want[k]
    if "atom" in want:
        x["atom"] = atom_of(want["atom"])
    return x


def chain(name):
    """The states run for --only-state NAME: NAME and the states before it, back to the nearest one that loads an address."""
    i = next(k for k, s in enumerate(STATES) if s[0] == name)
    j = i
    while j > 0 and STATES[j][1] is None:
        j -= 1
    return [s for s in STATES[j:i + 1] if s[0] not in NOT_RUN]


def run_combo(browser, base, combo, states=None):
    """Every state in one theme x font x size: (problems, page states run, stopped early by --fail-fast, axe's
    needs-review counts by rule). states: only these (a chain from chain()), and no statement pages."""
    theme, font, (w, h) = combo
    problems, runs, stop, review = [], 0, False, Counter()
    # service workers are blocked here: a cached copy must never stand in for the files under test (the offline state,
    # run_offline, is the one place they run). Copy link and Copy citation write to the clipboard; the check reads it back
    ctx = browser.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", service_workers="block", accept_downloads=True)
    if BROWSER == "chromium":
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    ctx.set_default_timeout(TIMEOUT)
    ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)
    if WRONG_DRAWING:
        unguarded = (ROOT / "src" / "app.js").read_text(encoding="utf-8").replace(GUARD, "if (false)")
        ctx.route(base + "src/app.js", lambda r: r.fulfill(status=200, headers={"content-type": "text/javascript"}, body=unguarded))
    ctx.add_init_script(f"try {{ localStorage.setItem('ml-theme', '{theme}'); localStorage.setItem('ml-font', '{font}'); }} catch (e) {{}}")
    ctx.add_init_script(NOGL)
    ctx.add_init_script(NOSTORE)
    if font == FONTS[0] and AXE_ON:
        ctx.add_init_script(path=str(AXE))               # axe-core in every page; the page's own policy does not apply to it
    page = new_page(ctx)
    VIEW[page] = (w, h)
    errors = []
    page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
    # the browser logs every 404 and 503 the stand-in PubChem gives, and every request it refuses: expected
    page.on("console", lambda m: errors.append(console_problem(m)) if console_problem(m) else None)
    NET["off"] = False
    HELD.clear()
    for state, hash_, steps, expect, want in STATES if states is None else states:
        tag = f"{theme}/{font}/{w}x{h}/{state}"
        if state in NOT_RUN:
            continue
        if TRACE:                                     # MOL_TRACE=1: each state's name and seconds, to find a slow one
            print(f"TRACE {tag} {datetime.datetime.now():%H:%M:%S} ({len(problems)} problems so far)", file=sys.stderr, flush=True)
        SEEN.clear(); MARK.clear()
        before = len(problems)
        at = None
        with watchdog(tag):                           # a call that never returns ends the run (BUG-095)
            try:
                if page.evaluate("() => matchMedia('print').matches || matchMedia('(forced-colors: active)').matches"):
                    page.emulate_media(media="null", forced_colors="null")
                if hash_ is not None:
                    # one fresh load of the address. goto then reload was a hash change first: the page started that work
                    # (a lookup) and the reload cancelled it, which Safari reports as a page error (BUG-064)
                    page.goto("about:blank")
                    page.goto(base + hash_)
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
                    found += run_axe(page, review)
                else:                                        # the picture and axe do not change with the font: measured once
                    found += check_want(tag, res, page, {k: v for k, v in want.items() if k != "picture"})
            except Exception as e:                       # a wait that never ends is a failure of this state, not of the check
                where = f" at step {at + 1} {steps[at][:2]}" if at is not None else ""
                # the first line says what timed out; the last line of Playwright's call log says why (not stable, covered, ...)
                lines = str(e).splitlines() or [type(e).__name__]
                why = next((l.strip() for l in reversed(lines) if l.strip().startswith("- ")), "")
                problems.append(f"{tag}: the state did not finish{where}: {lines[0]}" + (f" (last: {why[2:160]})" if why else ""))
                NET["off"] = False
                try:
                    page.evaluate("() => { delete window.molLabTune; }")
                except Exception:
                    pass
            else:
                runs += 1
                # a measurement that cannot be taken is this state's problem, not the end of every state after it
                try:
                    for prob in res["problems"] + (painted_contrast(page, res["paint"]) if font == FONTS[0] else []):
                        problems.append(f"{tag}: {prob}")
                    if SHOTS and font == FONTS[0] and (w, h) != (768, 1024):
                        SHOTS.mkdir(parents=True, exist_ok=True)
                        full_shot(page, SHOTS / f"{theme}-{w}-{state}.png")
                except Exception as e:
                    problems.append(f"{tag}: the page could not be measured: {str(e).splitlines()[0]}")
                problems.extend(p if p.startswith(tag) else f"{tag}: {p}" for p in found)
            # undo what the state set up for the next one (no-webgl), once everything above has looked at this page
            try:
                for step in want.get("after", []):
                    problems.extend(f"{tag}: undoing the state: {p}" for p in run_step(page, base, step))
            except Exception as e:
                problems.append(f"{tag}: could not undo the state's set-up: {str(e).splitlines()[0]}")
            problems.extend(f"{tag}: {e}" for e in errors)
            errors.clear()
        if FAIL_FAST and len(problems) > before:
            stop = True
            break
    # the statement pages, each in this theme, font and size: the same layout, contrast and axe checks (0.4.0)
    for name in PAGES if not stop and states is None else []:
        tag = f"{theme}/{font}/{w}x{h}/page:{name}"
        with watchdog(tag):
            try:
                page.goto(base + name)
                page.evaluate("() => document.fonts.ready")
                res = page.evaluate(JS, {"page": True, "atoms": None, "ask": []})
                found = res["problems"] + (painted_contrast(page, res["paint"]) if font == FONTS[0] else [])
                if font == FONTS[0]:
                    found += run_axe(page, review)
                    if page.evaluate("() => document.documentElement.dataset.theme || 'kr-seoul'") != theme:
                        found.append(f"the page does not follow the saved theme {theme}")
            except Exception as e:
                found = [f"the page did not finish: {str(e).splitlines()[0]}"]
            else:
                runs += 1
                if SHOTS and font == FONTS[0] and (w, h) != (768, 1024):
                    try:
                        full_shot(page, SHOTS / f"{theme}-{w}-page-{name.split('.')[0]}.png")
                    except Exception as e:
                        found.append(f"the page could not be photographed: {str(e).splitlines()[0]}")
            problems.extend(f"{tag}: {p}" for p in found + errors)
            errors.clear()
    for r in HUNG + [r for rs in HELD.values() for r in rs]:
        try:
            r.abort()
        except Exception:
            pass                                    # the page gave up on it already
    HUNG.clear(); HELD.clear()
    ctx.close()
    return problems, runs, stop, review


def run_axe(page, review):
    """axe-core on the page as it is: violations are problems, "needs review" items are counted. Skipped in an injected run."""
    if not AXE_ON:
        return []
    found, axe = [], page.evaluate(AXE_RUN)
    for v in axe["violations"]:
        found.append(f"axe {v['id']} ({v['impact']}): {v['n']} element{'s' if v['n'] > 1 else ''}, " + "; ".join(v["nodes"]))
    for v in axe["incomplete"]:
        review[v["id"]] += v["n"]
    return found


def run_offline(browser, base):
    """The offline copy (0.4.0): with service workers allowed, one visit, then no network at all. A reload shows the lab
    with its built-in data and the 3D picture, a built-in compound opens, and a statement page opens too. Nothing else in
    the check lets a service worker run.
    The outage is real: this run has its own copy of the site and shuts it down, and PubChem is refused. Playwright's
    offline emulation is not used: in WebKit it fails every navigation, even one the service worker answers (BUG-064)."""
    problems = []
    base, srv = serve(own=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="allow")
    ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)   # the stand-in, as everywhere: nothing leaves this machine
    page = new_page(ctx)
    errors = []
    page.on("pageerror", lambda e: errors.append(f"offline: page error: {e}"))
    # after the outage every file of the site must come from the offline copy: a failed one is a file the copy lacks
    # (src/page.js in 0.4.0, BUG-066). Before this, a failed script showed only as a console line the check ignores
    down = []
    page.on("requestfailed", lambda r: errors.append(f"offline: {r.url[len(base):] or 'the page itself'} did not load with no network") if down and r.url.startswith(base) else None)
    try:
        # an offline copy kept by an older version, on this origin before the visit (CHK-2): the new version's worker must
        # delete it when it takes over (sw.js deletes old copies in activate, before clients.claim())
        page.goto(base + "credits.html")
        page.evaluate("() => caches.open('molecule-lab-0.0.0').then(c => c.put('old', new Response('an older version')))")
        page.goto(base + "#c=caffeine"); settle(page)
        # the worker is active, then it controls this page: two conditions, each waited for and asserted. (CHK-7: one
        # wait_for_function on the promise returned as soon as it settled, even on false, so control was never checked)
        page.evaluate("() => navigator.serviceWorker.ready.then(() => true)")
        if not until(page, "() => !!navigator.serviceWorker.controller"):
            raise RuntimeError("the service worker is active but does not control the page")
        if "molecule-lab-0.0.0" in page.evaluate("() => caches.keys()"):
            problems.append("offline: the copy of an older version was not deleted when the new one took over")
        # every file of the offline copy's list (SHELL in sw.js) is in the copy before the site goes away
        shell = re.findall(r"'([^']+)'", re.search(r"const SHELL = \[(.*?)\];", (ROOT / "sw.js").read_text(encoding="utf-8"), re.S).group(1))
        missing = page.evaluate("""files => caches.keys().then(names => Promise.all(files.map(f => caches.match(new URL(f, location.href).href)
            .then(r => r ? null : f)))).then(r => r.filter(Boolean))""", shell)
        if missing:
            problems.append(f"offline: {len(missing)} of the {len(shell)} files in sw.js's SHELL are not in the offline copy: {', '.join(missing[:6])}")
        cached = page.evaluate("() => caches.keys().then(k => Promise.all(k.map(n => caches.open(n).then(c => c.keys().then(r => [n, r.length])))))")
        srv.shutdown(); srv.server_close()             # the site is gone: nothing answers on its port
        down.append(1)
        NET["off"] = True                              # and PubChem refuses every request
        page.reload(); settle(page)
        got = page.evaluate("() => [document.getElementById('title').textContent, window.molLab.stats()?.drawn.atoms, document.getElementById('ver').textContent]")
        if got[0] != "caffeine" or got[1] != 24:
            problems.append(f"offline: after a reload with no network the page shows {got[0]!r} with {got[1]} atoms drawn, expected caffeine with 24 (cache: {cached})")
        if VERSION not in got[2]:
            problems.append(f"offline: the footer says {got[2]!r}, expected version {VERSION}")
        page.click('#picks .chip[data-key="glucose"]'); page.wait_for_function(IDLE); settle(page)
        if page.evaluate("() => document.getElementById('title').textContent") != "glucose":
            problems.append("offline: a built-in compound did not open with no network")
        page.goto(base + "privacy.html")
        if "Privacy" not in page.title():
            problems.append(f"offline: the privacy page did not open with no network (title {page.title()!r})")
    except Exception as e:
        problems.append(f"offline: the state did not finish: {str(e).splitlines()[0]}")
    NET["off"] = False
    try:
        srv.shutdown(); srv.server_close()             # when a step failed before the outage
    except Exception:
        pass
    ctx.close()
    return problems + errors, (0 if problems or errors else 1), False, Counter()


def run_touch(browser, base):
    """A touch screen (0.4.0, 2.5.x): the hint speaks of fingers, one finger on the picture scrolls the page (touch-action
    pan-y) and two fingers turn it; every control is at least 44 px on a phone."""
    problems = []
    opts = {"viewport": {"width": 390, "height": 844}, "has_touch": True, "reduced_motion": "reduce", "service_workers": "block"}
    if BROWSER != "firefox":
        opts["is_mobile"] = True                       # Firefox has no mobile emulation in Playwright
    ctx = browser.new_context(**opts)
    ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)   # the stand-in: nothing leaves this machine
    page = new_page(ctx)
    try:
        page.goto(base + "#c=caffeine"); settle(page)
        hint = page.evaluate("() => document.getElementById('keys').textContent")
        if "one finger scrolls the page" not in hint or "Two fingers turn" not in hint:
            problems.append(f"touch: the hint does not speak of fingers: {hint!r}")
        if page.evaluate("() => getComputedStyle(document.getElementById('view')).touchAction") != "pan-y":
            problems.append("touch: the picture does not leave one-finger scrolling to the page (touch-action is not pan-y)")
        if BROWSER == "chromium":                      # a real one-finger swipe on the picture, through the DevTools protocol
            cdp = page.context.new_cdp_session(page)
            page.evaluate("() => { document.getElementById('view').scrollIntoView({ block: 'center' }); }")
            box = page.locator("#view").bounding_box()
            x, y0, y1 = box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.8, box["y"] + box["height"] * 0.2
            before = page.evaluate("() => [scrollY, window.molLab.viewer.camera.position.toArray()]")
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
            for k in range(1, 11):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (y1 - y0) * k / 10}]})
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            until(page, "y0 => scrollY > y0", before[0])  # the page scrolls (if it never does, that is reported below)
            frames(page)                                  # and the picture has drawn whatever the swipe did to it
            after = page.evaluate("() => [scrollY, window.molLab.viewer.camera.position.toArray()]")
            if after[0] <= before[0]:
                problems.append(f"touch: a one-finger swipe on the picture did not scroll the page (scrollY {before[0]} -> {after[0]})")
            if max(abs(a - b) for a, b in zip(after[1], before[1])) > 1e-6:
                problems.append("touch: a one-finger swipe turned the picture (one finger should scroll the page)")
            cdp.detach()
        small = page.evaluate("""() => [...document.querySelectorAll('#share button, #nav button, #numbers, #cite-copy, .foot-links a, #builtin')]
            .filter(b => b.getClientRects().length).map(b => { const r = (b.closest('label') || b).getBoundingClientRect(); return [b.id || b.textContent.trim(), r.width | 0, r.height | 0]; })
            .filter(([, w, h]) => w < 44 || h < 44)""")
        for who, bw, bh in small:
            problems.append(f"touch: {who!r} is {bw} x {bh}, under 44 x 44")
    except Exception as e:
        problems.append(f"touch: the state did not finish: {str(e).splitlines()[0]}")
    ctx.close()
    return problems, (0 if problems else 1), False, Counter()


# the page says motion is off (or on): the attribute the glyph field watches and the Motion button, both set by
# setMotion() in src/app.js in one task. Stillness is measured only after this
OFF = "() => document.documentElement.dataset.motion === 'off' && document.getElementById('motion').getAttribute('aria-pressed') === 'false'"
ON = "() => document.documentElement.dataset.motion === 'on' && document.getElementById('motion').getAttribute('aria-pressed') === 'true'"


def run_motion(browser, base):
    """With reduced motion off, the electrons move and a structure turns. One Motion control stops the model and the
    glyph background together, is remembered, follows a live change of the system setting, and turning by key stops
    the spin (B11, B26)."""
    problems, errors = [], []
    # service workers blocked, as in every run but the offline one (CHK-8: Playwright's default let sw.js register here)
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="no-preference", service_workers="block")
    ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)   # the stand-in: nothing leaves this machine
    page = new_page(ctx)
    page.on("pageerror", lambda e: errors.append(f"motion: page error: {e}"))
    page.on("console", lambda m: errors.append("motion: " + console_problem(m)) if console_problem(m) else None)
    try:
        motion_steps(page, base, problems)
    except Exception as e:
        problems.append(f"motion: the state did not finish: {str(e).splitlines()[0]}")
    ctx.close()
    return problems + errors, (0 if problems or errors else 1), False, Counter()


def motion_steps(page, base, problems):
    page.goto(base + "#e=C&v=atom"); settle(page)
    if not until(page, "() => window.molLab.viewer.phase > 0.1"):
        problems.append("motion: electrons did not move with motion on")
    page.goto(base + "#c=water"); page.reload(); settle(page)
    if not until(page, "() => Math.abs(window.molLab.viewer.root.rotation.y) > 0.05"):
        problems.append("motion: the molecule did not turn with motion on")
    # timed on purpose: stillness is what is measured, over 0.5 s, once the page has said motion is off
    still = lambda: page.evaluate("""() => new Promise(r => { const f = window.molLab.field(), y = window.molLab.viewer.root.rotation.y;
        setTimeout(() => r([window.molLab.field() - f, window.molLab.viewer.root.rotation.y - y]), 500); })""")
    # movement is waited for (it can be shown as soon as it happens); stillness is timed, since only time can show it
    if not until(page, "f0 => window.molLab.field() > f0", page.evaluate("() => window.molLab.field()")):
        problems.append("motion: the glyph background did not move with motion on")
    # turning by key stops the spin, and the Motion + Play controls say so
    page.focus("#view"); page.keyboard.press("ArrowLeft")
    if not until(page, OFF) or still()[1] != 0:
        problems.append("motion: turning the picture by key did not stop the spin (or Motion still says on)")
    if page.get_attribute("#play", "aria-pressed") != "false":
        problems.append("motion: Play button still says pressed after turning by key")
    # changing compound after a grab resumes the default animation automatically (unless Motion was explicitly paused)
    page.click('.chip[data-key="caffeine"]'); settle(page)
    if not until(page, ON) or not until(page, "y0 => window.molLab.viewer.root.rotation.y !== y0", page.evaluate("() => window.molLab.viewer.root.rotation.y")):
        problems.append("motion: changing compound after a key turn did not resume animation")
    # one control for both, remembered across a reload
    page.reload(); settle(page)
    if page.get_attribute("#motion", "aria-pressed") != "true":
        problems.append("motion: a turn by key was remembered as a choice to stop motion")
    page.click("#play")
    got = still() if until(page, OFF) else ["Motion still on", 0]
    if got != [0, 0]:
        problems.append(f"motion: with Play paused, the background drew {got[0]} frames and the model turned {got[1]:.3f}")
    page.click('.chip[data-key="water"]'); settle(page)
    if not page.evaluate(OFF) or still() != [0, 0]:
        problems.append("motion: explicit Pause did not stay paused when changing compound")
    page.reload(); settle(page)
    if not page.evaluate(OFF) or still() != [0, 0]:
        problems.append("motion: Motion off was not remembered after a reload")
    page.click("#play")
    if not until(page, ON) or not until(page, "y0 => window.molLab.viewer.root.rotation.y !== y0", page.evaluate("() => window.molLab.viewer.root.rotation.y")):
        problems.append("motion: Play button did not restart the model")
    # a live change of the system setting is followed, and wins over the old choice
    page.emulate_media(reduced_motion="reduce")
    if not until(page, OFF) or still() != [0, 0]:
        problems.append("motion: turning on Reduce motion in the system did not stop the page")


def run_ratio2(browser, base):
    """BUG-124: clicks on atoms at a device pixel ratio of 2 (a sharp screen, browser zoom), in a context made at that
    ratio (a DevTools override of a live page left later screenshots misread after the page scrolled). A phone and a
    desktop width; the same steps as pick-clicked and pick-stick-front, each asserting what was picked."""
    problems = []
    for w, h, addr, step in [(390, 844, "#smi=CCCC&seed=42", ("pickvisible", 3)), (1440, 900, "#smi=CCCC&seed=42", ("pickvisible", 3)),
                             (390, 844, "#smi=Cn1cnc2c1c(=O)n(C)c(=O)n2C&seed=42", ("pickstick", 1)), (1440, 900, "#smi=Cn1cnc2c1c(=O)n(C)c(=O)n2C&seed=42", ("pickstick", 1))]:
        ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, reduced_motion="reduce", service_workers="block")
        ctx.route("https://pubchem.ncbi.nlm.nih.gov/**", pubchem)
        page = new_page(ctx)
        try:
            page.goto(base + addr); settle(page)
            page.wait_for_function("() => window.molLab.viewer && window.molLab.viewer.atomBalls && window.molLab.viewer.renderer.getPixelRatio() === 2", timeout=TIMEOUT)
            problems += [f"ratio 2, {w} px, {step[0]}: {p}" for p in run_step(page, base, step)]
        except Exception as e:
            problems.append(f"ratio 2, {w} px, {step[0]}: did not finish: {str(e).splitlines()[0]}")
        ctx.close()
    return problems, (0 if problems else 1), False, Counter()


EXTRA = {"motion": run_motion, "offline": run_offline, "touch": run_touch, "ratio2": run_ratio2}


# One worker process: its own local server (own port) and its own browser, kept for every task it is given.
WORKER = {}


def worker_start():
    """A worker's browser. A launch that fails is recorded, never raised: a Pool whose initializer raises starts a new
    worker for ever and never returns (CHK-4). worker_task then answers NoStart, and main() ends the run with exit 3."""
    from multiprocessing.util import Finalize
    pw = sync_playwright().start()
    WORKER.update(pw=pw, base=serve())
    try:
        WORKER["browser"] = launch(pw)
    except NoStart as e:
        WORKER["nostart"] = str(e)
    Finalize(None, worker_stop, exitpriority=10)    # runs when the pool closes the worker normally: no browser left behind


def worker_stop():
    for k in ("browser", "pw"):
        try:
            WORKER[k].close() if k == "browser" else WORKER[k].stop()
        except Exception:
            pass


def do_task(browser, base, task):
    """One task: a combination (theme, font, size), an extra's name, or ("only", combination, state) for --only-state."""
    if isinstance(task, str):
        with watchdog(task, 4 * STALL):              # an extra is several states in a row
            return EXTRA[task](browser, base)
    if task[0] == "only":
        return run_combo(browser, base, task[1], chain(task[2]))
    return run_combo(browser, base, task)


def worker_task(task):
    if "nostart" in WORKER:
        return ("NOSTART", WORKER["nostart"])
    try:
        return do_task(WORKER["browser"], WORKER["base"], task)
    except Exception as e:                           # a crashed browser is a failure of the run, never a silent gap
        return [f"{task}: the worker failed: {str(e).splitlines()[0] if str(e) else type(e).__name__}"], 0, False, Counter()


def jobs_wanted(combos):
    """--jobs N; by default half the CPU count (each worker is a whole browser with a GPU process), at most the combinations."""
    if BROWSER != "chromium":
        return 1                                     # one combination (--smoke) and a browser that may fail to start: serial
    arg = next((a.split("=", 1)[1] for a in ARGS if a.startswith("--jobs=")), None)
    if arg is None and "--jobs" in ARGS:
        arg = ARGS[ARGS.index("--jobs") + 1]
    n = int(arg) if arg else max(1, (os.cpu_count() or 2) // 2)
    return max(1, min(n, combos + 1))


def task_target(task):
    """The --only-state name a task answers for (None for a task of the normal run)."""
    if isinstance(task, str):
        return "extra:" + task if STATE_ONLY else None
    return task[2] if task[0] == "only" else None


def main():
    # the problem lines carry “quotes”, ⁺ and Å: on Windows a pipe (the mutation gate reads this run through one) is in the
    # locale's code page, where printing them raised UnicodeEncodeError (0.4.0). Always UTF-8, whatever the platform
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    app_js = (ROOT / "src" / "app.js").read_text(encoding="utf-8")
    if WRONG_DRAWING and app_js.count(GUARD) != 1:
        print(f"INJECT 2 BROKEN: the guard {GUARD!r} is in src/app.js {app_js.count(GUARD)} times, not once; update GUARD")
        sys.exit(1)
    combos = [(t, f, s) for t in THEMES for f in FONTS for s in SIZES]
    if EXTRA_ONLY:
        assert all(e in EXTRA for e in EXTRA_ONLY), f"--extra must be one of {', '.join(EXTRA)}"
        combos = []
    tasks = [*combos, *(EXTRA_ONLY or EXTRA)]
    unknown = []
    if STATE_ONLY:                                   # --only-state: each named state's chain in every combination, alone
        names = {s[0] for s in STATES}
        unknown = [t for t in STATE_ONLY if not (t in names and t not in NOT_RUN) and not (t.startswith("extra:") and t[6:] in EXTRA)]
        tasks = [("only", c, t) for t in STATE_ONLY if t in names and t not in NOT_RUN for c in combos]
        tasks += [t[6:] for t in STATE_ONLY if t.startswith("extra:") and t[6:] in EXTRA]
    jobs = jobs_wanted(max(0, len(tasks) - 1) if STATE_ONLY else len(combos))
    problems, runs, stop, review = [], 0, False, Counter()
    failed_targets = set()

    def take(task, got):
        nonlocal runs, stop, review
        problems.extend(got[0]); runs += got[1]; stop = got[2]; review += got[3]
        if got[0] and task_target(task):
            failed_targets.add(task_target(task))

    if jobs == 1:                                    # the serial path: one browser, every combination in order
        with sync_playwright() as p:
            base = serve()
            try:
                browser = launch(p)
            except NoStart as e:
                no_start(e)
            for task in tasks:
                if stop:
                    break
                take(task, do_task(browser, base, task))
            browser.close()
    else:
        # worker processes, each with its own server and browser. Results are merged in the order of the task list, and
        # the printed lines are sorted, so the output is the serial run's whatever order the workers finish in.
        # A process pool that notices a dead worker (BUG-095): multiprocessing.Pool loses the task of a worker that exits
        # and waits for its answer for ever; ProcessPoolExecutor raises BrokenProcessPool. A worker exits that way only
        # through the watchdog, which has already printed the state that stopped answering.
        import multiprocessing as mp
        from concurrent.futures import ProcessPoolExecutor
        from concurrent.futures.process import BrokenProcessPool
        nostart = None
        with ProcessPoolExecutor(jobs, mp_context=mp.get_context("spawn"), initializer=worker_start) as pool:
            try:
                for task, got in zip(tasks, pool.map(worker_task, tasks)):
                    if isinstance(got, tuple) and got and got[0] == "NOSTART":
                        nostart = got[1]
                        pool.shutdown(wait=False, cancel_futures=True)
                        break
                    if stop:
                        continue
                    take(task, got)
            except BrokenProcessPool:
                for line in sorted(set(problems)):
                    print("FAIL", line)
                print(f"LAYOUT FAIL: a worker's {BROWSER} stopped answering and the run was ended (exit {STALLED})", flush=True)
                os._exit(STALLED)                    # the other workers' browsers go with the process
        if nostart:
            no_start(nostart)
    seen = sorted(set(problems))
    for line in seen:
        print("FAIL", line)
    if review:                                       # axe's "needs review": listed for a person to look at, not failures
        print("AXE NEEDS REVIEW: " + ", ".join(f"{k} x{n}" for k, n in sorted(review.items())))
    for t in STATE_ONLY:                             # one line per named target, read by tools/mutants.py
        print(f"ONLY {t}: {'unknown' if t in unknown else 'fail' if t in failed_targets else 'ok'}")
    combos = len(THEMES) * len(FONTS) * len(SIZES)
    print(f"{'LAYOUT FAIL' if seen or unknown else 'LAYOUT OK'}: {len(seen)} problems in {runs} page states ({combos} theme x font x size combinations, "
          f"{len(STATES)} states and {len(PAGES)} statement pages each, plus the motion, offline, touch and ratio-2 extras; {BROWSER})"
          + (f" [only: {', '.join(STATE_ONLY)}, each with the states it continues from]" if STATE_ONLY else "")
          + (" (stopped at the first failing state)" if stop else "")
          + "".join(f"\n  not run in {BROWSER}: {k}, {v}" for k, v in NOT_RUN.items()) + "".join(f"\n  in {BROWSER}: {n}" for n in ENGINE_NOTES) + ("" if AXE_ON else " [axe skipped: an injected run, and no kind it must report comes from axe]"))
    if INJECT_KIND in MUST_REPORT:
        kinds = {k: sum(1 for line in seen if line.split(": ", 1)[-1].startswith(k) or f": {k}" in line) for k in MUST_REPORT[INJECT_KIND]}
        ok = all(kinds.values())
        print(f"INJECT {INJECT_KIND} {'OK: failed as expected' if ok else 'BROKEN: the check did not report it'} "
              f"({len(seen)} problems: " + ", ".join(f"{n} {k!r}" for k, n in kinds.items()) + ")")
        sys.exit(0 if ok else 1)
    if unknown:
        print(f"unknown --only-state names: {', '.join(unknown)}")
        sys.exit(2)
    sys.exit(1 if seen else 0)


if __name__ == "__main__":
    main()
