#!/usr/bin/env python3
"""Mutation gate: do the unit tests and the layout check tell right from wrong?

    python3.13 tools/mutants.py              # every mutant; exit 1 if any survives
    python3.13 tools/mutants.py A3 V5        # only these
    python3.13 tools/mutants.py --jobs 4     # mutants at a time (default: half the CPU count; --jobs 1 is one after another)

Each mutant is one small, plausible mistake in the app (a flipped sign, a removed guard, a wrong count). For each, a
temporary copy of the repo is made (never the working tree), the mistake is put in, and the unit tests run; if they
pass, the layout check runs in --smoke --fail-fast mode (one theme, one font, one size, every state). A mutant is
killed when either fails, and survives when both pass. A mutant whose original text is no longer in its file is an
error, not a pass: the list must be updated with the code, so it cannot rot silently.

Before any mutant, the unmutated copy must pass both, or the gate stops (a red baseline would kill every mutant).
The copy is made under the system's temporary folder (set TMPDIR to choose it) and removed at the end. With --jobs N,
N copies are made and N mutants run at once, each in its own copy with its own browser and local server; results are
printed in the order of the list, whatever order they finish in.
"""
import glob, os, queue, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

# id, file, exact original text, replacement, how many times the original appears (all are replaced), what it breaks
MUTANTS = [
    # the audit's 14 (2026-12-04, at 0babd9d; texts updated to the 0.1.2 code)
    ("A1", "src/app.js", "turn !== S.turn", "false", 5, "every stale-answer guard removed"),
    ("A2", "src/app.js", "if (found.list.length) { await store.put(key, hill, found);", "if (!found.list.length) { await store.put(key, hill, found);", 1, "formula searches never kept"),
    ("A3", "src/app.js", "if (drawn !== C.hill) return {", "if (false) return {", 1, "a drawing of other atoms is shown (BUG-013)"),
    ("A4", "src/chem.js", "const x = k - 273.15", "const x = k + 273.15", 1, "Celsius off by 546 degrees"),
    ("A5", "src/chem.js", "(q > 0 ? '⁺' : '⁻')", "(q < 0 ? '⁺' : '⁻')", 1, "ion charge signs flipped"),
    ("A6", "src/app.js", "if (C.cands.length > 1) notes.unshift(areIsomers(C.cands)", "if (C.cands.length >= 1) notes.unshift(C.cands.length >= 1", 1, "one match called isomers"),
    ("A7", "src/app.js", "if (r.status === 404) return { list: [], more: false };", "if (r.status === 204) return { list: [], more: false };", 1, "no formula match read as PubChem down"),
    ("S1", "src/store.js", "b.saved - a.saved", "a.saved - b.saved", 1, "Your lookups oldest first"),
    ("S2", "src/store.js", "const row = memory.get(key) || (await run('readonly', s => s.get(key))) || null;", "const row = memory.get(key) || null;", 1, "nothing read back from IndexedDB"),
    ("V1", "src/viewer.js", "const ball = this.style === 'ball' || (m.hetero && !m.radii);", "const ball = this.style !== 'ball' || (m.hetero && !m.radii);", 1, "drawing styles swapped"),
    ("V2", "src/viewer.js", "if (this.labels && balls.length <= LABEL_LIMIT)", "if (this.labels && balls.length > LABEL_LIMIT)", 1, "labels never drawn on molecules"),
    ("V3", "src/viewer.js", "> Math.floor((i * m.z) / total);", ">= Math.floor((i * m.z) / total);", 1, "every nucleon proton-coloured"),
    ("V4", "src/viewer.js", "new THREE.InstancedMesh(this.sphere, material, list.length);", "new THREE.InstancedMesh(this.sphere, material, Math.min(1, list.length));", 1, "one sphere drawn for many"),
    ("V5", "src/viewer.js", "export const sticksFor = order => (order === 2 || order === 3 ? order : 1);", "export const sticksFor = order => 1;", 1, "double and triple bonds drawn single"),
    # 0.1.2: the code this change-set added or touched
    ("N1", "src/chem.js", "if (text.trim().length > chars)", "if (false)", 1, "formula length limit removed"),
    ("N2", "src/chem.js", "if (depth >= maxDepth) fail(", "if (false) fail(", 1, "bracket depth limit removed"),
    ("N3", "src/chem.js", "if (atoms > maxAtoms) tooMany();", "", 1, "total atom limit removed"),
    ("N4", "src/chem.js", "b.a >= n || b.b >= n || ", "", 1, "SDF bond index range not checked"),
    ("N5", "src/chem.js", " || !known.has(a.el)) throw", ") throw", 1, "SDF element symbol not checked"),
    ("N6", "src/chem.js", "if (![a.x, a.y, a.z].every(Number.isFinite))", "if (false)", 1, "SDF coordinates not checked"),
    ("N7", "src/app.js", "if (!S.sel) {", "if (true) {", 1, "every link without e, f or c replaces the selection with water"),
    ("N8", "src/app.js", "{ signal: AbortSignal.timeout(timeoutMs) }", "{}", 1, "no request timeout"),
    ("N9", "src/app.js", "if (res.status === 503 && attempt < retries)", "if (false)", 1, "no retry when PubChem is busy"),
    ("N10", "src/app.js", "if (!inflight.has(url)) inflight.set(", "inflight.set(", 1, "identical requests not shared"),
    ("N11", "src/app.js", "order = onward ?", "order = false ?", 1, "one candidate without a drawing hides the others"),
    ("N12", "src/app.js", "$('mine-shelf').hidden = !S.kept && !S.mine.length;", "$('mine-shelf').hidden = !S.mine.length;", 1, "formula searches can never be forgotten"),
    ("N13", "src/store.js", "if (c.value?.v !== SCHEMA) c.delete();", "", 1, "rows of an older schema kept"),
    ("N14", "src/store.js", "    check(row.model);\n", "", 1, "stored models not checked on reading"),
    ("N15", "src/viewer.js", "if (o.isSprite) { drawn.labels++; return; }", "if (o.isSprite) return;", 1, "stats: labels not counted"),
    ("N16", "src/viewer.js", "if (same(c, i, proton)) { drawn.protons++;", "if (same(c, i, proton)) { drawn.neutrons++;", 1, "stats: protons counted as neutrons"),
    # 0.2.0 (change-set B): the science and data fixes
    ("B1", "src/chem.js", "neutrons: e.isotope.A - e.z", "neutrons: Math.round(e.mass) - e.z", 1, "neutrons from the rounded average mass again (BUG-026)"),
    ("B2", "src/app.js", "[k, v.r]", "[k, 1]", 1, "every ion drawn the same size (BUG-030)"),
    ("B3", "src/viewer.js", "return ball ? m.radii[a.el] * 0.5 : m.radii[a.el];", "return m.radii[a.el] * 0.5;", 1, "ions at half size when space filling"),
    ("B4", "src/viewer.js", "const ball = this.style === 'ball' || (m.hetero && !m.radii);", "const ball = this.style === 'ball' || m.hetero;", 1, "a salt can never be space filled"),
    ("B5", "src/chem.js", "ions: charged >= 2,", "ions: model.atoms.some(a => a.q),", 1, "any charged atom read as a salt (nitrobenzene)"),
    ("B6", "src/chem.js", "return conns.size >= 2;", "return cands.length >= 2;", 1, "any two records called isomers"),
    ("B7", "src/chem.js", "if (conn && list.some(c => c.conn === conn)) continue;", "", 1, "one molecule listed once per record"),
    ("B8", "src/chem.js", "own(bySymbol, q).seq - own(bySymbol, p).seq", "own(bySymbol, p).seq - own(bySymbol, q).seq", 1, "binary formulas in the wrong order (ClNa)"),
    ("B9", "src/chem.js", "add(total, group(null, 0), part === 0 ? 1 : k ?? 1);", "add(total, group(null, 0), k ?? 1);", 1, "2H2O read as H4O2"),
    ("B10", "src/chem.js", "const DOTS = '·.*•⋅∙';", "const DOTS = '·.*';", 1, "the bullet as a hydrate dot refused"),
    ("B11", "src/chem.js", "'M  ISO': 'iso', ", "", 1, "isotope labels in a record ignored (heavy water)"),
    ("B12", "src/chem.js", "(Math.abs(q) > 1 ? supDigits(Math.abs(q)) : '')", "(Math.abs(q) > 1 ? String(Math.abs(q)) : '')", 1, "charge digits not superscript"),
    ("B13", "src/app.js", "if (elements && /^\\d+$/.test(typed)) {", "if (false) {", 1, "an atomic number typed is not an element"),
    ("B14", "src/chem.js", "m += (p.iso || e.mass) * p.n;", "m += e.mass * p.n;", 1, "an isotope label does not change the molar mass"),
    # in the data build (a mutant under tools/ rebuilds data/ in the copy first; a build that refuses to finish kills it)
    # change-set C (0.3.0, accessibility): each one a defect the audit found, put back
    ("C1", "index.html", 'role="img" aria-labelledby="view-name title" ', "", 1, "the 3D picture has no name (B1)"),
    ("C2", "src/app.js", "if (C && sameBuilt === C) {", "if (false) {", 1, "the list of matches rebuilt on a pick: focus lost (B2)"),
    ("C3", "src/app.js", "  live.textContent = live.textContent === text ? text + '\\u00a0' : text;", "", 1, "nothing announced after a click (B5)"),
    ("C4", "src/app.js", "if (S.sel !== before) focusTitle();", "focusTitle();", 1, "focus leaves the search box when nothing was found (B5)"),
    ("C5", "styles.css", "@media (forced-colors: active) {", "@media (forced-colors: none-such) {", 1, "no forced-colours styles (B10)"),
    ("C6", "src/boot.js", "m = localStorage.getItem('ml-motion');", "m = null;", 1, "the Motion choice is forgotten on reload (B11)"),
    ("C7", "src/viewer.js", "if (e.target === canvas && !e.ctrlKey && document.activeElement !== canvas) e.stopPropagation();", "", 1, "the wheel zooms the picture while scrolling past it (B16)"),
    ("C8", "src/app.js", "$('shot').hidden = false;", "", 1, "the printed page has no picture (B22)"),
    ("C9", "styles.css", "width: 7px; height: 7px; background: var(--ink); clip-path: var(--cue); }", "width: 7px; height: 7px; background: var(--ink); }", 1, "every category's corner mark the same square (B7)"),
    ("C10", "src/viewer.js", "uRim, 0.9 * smoothstep(", "uRim, 0.0 * smoothstep(", 1, "dark atoms without their light rim (B8)"),
    ("C11", "src/app.js", "$('cells-more').setAttribute('aria-disabled', S.cells >= CELLS_MAX);", "", 1, "the block-size button does not say it is at its limit (B18)"),
    ("C12", "src/app.js", "q.setAttribute('aria-invalid', 'true');", "", 1, "the search box not marked invalid (B12)"),
    ("C13", "src/app.js", "'56>': 57, ", "", 1, "the arrow key skips the lanthanides (B17)"),
    ("C14", "src/app.js", "const byHand = async fn => { pushNext = true;", "const byHand = async fn => { pushNext = false;", 1, "Back leaves the page instead of going to the last molecule (B20)"),
    ("C15", "src/viewer.js", "if (protons.length) this.spheres(protons, 'nucleons', this.plus);", "if (protons.length) this.spheres(protons, 'nucleons');", 1, "protons told from neutrons by colour only (B7)"),
    ("C16", "src/app.js", "    e.preventDefault();\n    const target = $('view').hidden", "    const target = $('view').hidden", 1, "the skip link changes the address (B6)"),
    ("C17", "src/app.js", "document.body.classList.add('no-3d');", "", 1, "dead viewer controls shown without WebGL (B13)"),
    ("C18", "src/viewer.js", "this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));", "", 2, "the picture blurred after browser zoom (B21)"),
    ("C19", "src/app.js", "onLost: lost => { $('lost').hidden = !lost; }", "onLost: () => {}", 1, "a lost picture is not explained (B14)"),
    ("C20", "src/app.js", "$('labels').setAttribute('aria-disabled', tooMany);", "", 1, "Labels above 400 atoms does nothing and does not say why (B19)"),
    ("C21", "src/app.js", "const work = d => { working += d;", "const work = d => { working = 0;", 1, "the page never says it is working, so the check's wait after a click is a race (BUG-049)"),
    ("B15", "tools/crystal.py", "math.sqrt(3) / 2 * a * a * a * c_over_a", "a * a * a * c_over_a", 1, "hcp cell volume wrong: the density assertion must stop the build"),
    ("B16", "tools/build_data.py", "row = min(rows, key=lambda r: (abs(ROMAN[r[\"cn\"]] - want), ROMAN[r[\"cn\"]]))", "row = rows[0]", 1, "ionic radius for the wrong coordination number"),
]
IGNORE = shutil.ignore_patterns(".git", "research", "node_modules", "__pycache__", ".DS_Store")


def run(cmd, cwd, timeout):
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        return r.returncode, r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        return 124, f"timed out after {timeout} s"


def gates(copy, build=False):
    """(unit tests passed, layout passed or None if not run, the last line of the deciding run). build: rebuild data/
    from the copy's tools first, for a mutant in the build; a build that stops on one of its assertions kills it."""
    if build:
        rc, out = run([PY, str(copy / "tools" / "build_data.py"), "--offline"], copy, 300)
        if rc:
            last = [l for l in out.strip().splitlines() if l.strip()]
            return False, None, f"data build: {last[-1] if last else rc}"
    rc, out = run(["node", "--test", *sorted(glob.glob(str(copy / "tests" / "*.test.mjs")))], copy, 120)
    if rc:
        fails = [l for l in out.splitlines() if l.startswith("✖") and "failing tests" not in l]
        return False, None, f"unit tests: {fails[0] if fails else out.strip().splitlines()[-1]}"
    rc, out = run([PY, str(copy / "tools" / "check_layout.py"), "--smoke", "--fail-fast", "--jobs", "1"], copy, 600)
    lines = [l for l in out.splitlines() if l.startswith(("FAIL ", "LAYOUT "))]
    return True, rc == 0, f"layout: {lines[0] if lines else out.strip().splitlines()[-1] if out.strip() else rc}"


def one(mid, f, old, new, what, copies):
    """Put one mutant into a free copy, run the gates, put the copy back: (killed, the line to print)."""
    copy = copies.get()
    try:
        path = copy / f
        original = path.read_text()
        path.write_text(original.replace(old, new))
        t0 = time.time()
        build = f.startswith("tools/")
        unit_ok, layout_ok, why = gates(copy, build)
        path.write_text(original)
        if build:                                                  # put the unmutated data back for the next mutant
            rc, out = run([PY, str(copy / "tools" / "build_data.py"), "--offline"], copy, 300)
            if rc:
                raise RuntimeError(f"the unmutated build fails after {mid}: {out.strip().splitlines()[-1:]}")
        killed = not unit_ok or layout_ok is False
        return killed, f"{'killed  ' if killed else 'SURVIVED'} {mid:<4} {what:<62} {time.time() - t0:5.1f} s  {why if killed else ''}"[:220]
    finally:
        copies.put(copy)


def main():
    args = sys.argv[1:]
    jobs = max(1, (os.cpu_count() or 2) // 2)
    if "--jobs" in args:
        i = args.index("--jobs"); jobs = max(1, int(args[i + 1])); del args[i:i + 2]
    pick = set(args)
    chosen = [m for m in MUTANTS if not pick or m[0] in pick]
    if pick - {m[0] for m in MUTANTS}:
        sys.exit(f"unknown mutant ids: {sorted(pick - {m[0] for m in MUTANTS})}")
    jobs = min(jobs, len(chosen))
    start = time.time()
    with tempfile.TemporaryDirectory(prefix="molecule-lab-mutants-") as tmp:
        copy = Path(tmp) / "repo0"
        shutil.copytree(ROOT, copy, ignore=IGNORE)
        # every original text must still be in its file the stated number of times
        stale = [(mid, f, n, (copy / f).read_text().count(old)) for mid, f, old, new, n, _ in chosen if (copy / f).read_text().count(old) != n]
        for mid, f, n, got in stale:
            print(f"ERROR {mid}: its original text is in {f} {got} times, not {n}: update the mutant list")
        if stale:
            sys.exit(1)
        unit_ok, layout_ok, why = gates(copy)
        if not (unit_ok and layout_ok):
            print(f"ERROR baseline: the unmutated copy fails ({why}); fix that first")
            sys.exit(1)
        print(f"baseline: unit tests and layout smoke pass ({time.time() - start:.0f} s); {jobs} at a time", flush=True)
        copies = queue.Queue()
        copies.put(copy)
        for k in range(1, jobs):                                   # one copy per mutant running at once, from the baseline copy
            other = Path(tmp) / f"repo{k}"
            shutil.copytree(copy, other)
            copies.put(other)
        survived = []
        with ThreadPoolExecutor(jobs) as ex:
            futures = [(m[0], ex.submit(one, m[0], m[1], m[2], m[3], m[5], copies)) for m in chosen]
            for mid, fut in futures:                               # printed in list order
                try:
                    killed, line = fut.result()
                except RuntimeError as e:
                    sys.exit(f"ERROR: {e}")
                if not killed:
                    survived.append(mid)
                print(line, flush=True)
    total = len(chosen)
    print(f"{'MUTANTS OK' if not survived else 'MUTANTS FAIL'}: {total - len(survived)} of {total} killed"
          + (f", survived: {' '.join(survived)}" if survived else "") + f" ({time.time() - start:.0f} s, {jobs} at a time)")
    sys.exit(1 if survived else 0)


if __name__ == "__main__":
    main()
