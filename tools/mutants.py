#!/usr/bin/env python3
"""Mutation gate: do the unit tests and the layout check tell right from wrong?

    python3.13 tools/mutants.py              # every mutant; exit 1 if any survives
    python3.13 tools/mutants.py A3 V5        # only these

Each mutant is one small, plausible mistake in the app (a flipped sign, a removed guard, a wrong count). For each, a
temporary copy of the repo is made (never the working tree), the mistake is put in, and the unit tests run; if they
pass, the layout check runs in --smoke --fail-fast mode (one theme, one font, one size, every state). A mutant is
killed when either fails, and survives when both pass. A mutant whose original text is no longer in its file is an
error, not a pass: the list must be updated with the code, so it cannot rot silently.

Before any mutant, the unmutated copy must pass both, or the gate stops (a red baseline would kill every mutant).
The copy is made under the system's temporary folder (set TMPDIR to choose it) and removed at the end.
"""
import glob, os, shutil, subprocess, sys, tempfile, time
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
    ("V2", "src/viewer.js", "if (this.labels && balls.length <= 400)", "if (this.labels && balls.length > 400)", 1, "labels never drawn on molecules"),
    ("V3", "src/viewer.js", "> Math.floor((i * m.z) / total);", ">= Math.floor((i * m.z) / total);", 1, "every nucleon proton-coloured"),
    ("V4", "src/viewer.js", "new THREE.InstancedMesh(this.sphere, this.solid, list.length);", "new THREE.InstancedMesh(this.sphere, this.solid, Math.min(1, list.length));", 1, "one sphere drawn for many"),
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
    ("N16", "src/viewer.js", "if (same(c, i, proton)) drawn.protons++;", "if (same(c, i, proton)) drawn.neutrons++;", 1, "stats: protons counted as neutrons"),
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
    rc, out = run([PY, str(copy / "tools" / "check_layout.py"), "--smoke", "--fail-fast"], copy, 600)
    lines = [l for l in out.splitlines() if l.startswith(("FAIL ", "LAYOUT "))]
    return True, rc == 0, f"layout: {lines[0] if lines else out.strip().splitlines()[-1] if out.strip() else rc}"


def main():
    pick = set(sys.argv[1:])
    chosen = [m for m in MUTANTS if not pick or m[0] in pick]
    if pick - {m[0] for m in MUTANTS}:
        sys.exit(f"unknown mutant ids: {sorted(pick - {m[0] for m in MUTANTS})}")
    start = time.time()
    with tempfile.TemporaryDirectory(prefix="molecule-lab-mutants-") as tmp:
        copy = Path(tmp) / "repo"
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
        print(f"baseline: unit tests and layout smoke pass ({time.time() - start:.0f} s)")
        survived = []
        for mid, f, old, new, n, what in chosen:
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
                    sys.exit(f"ERROR: the unmutated build fails after {mid}: {out.strip().splitlines()[-1:]}")
            killed = not unit_ok or layout_ok is False
            if not killed:
                survived.append(mid)
            print(f"{'killed  ' if killed else 'SURVIVED'} {mid:<4} {what:<62} {time.time() - t0:5.1f} s  {why if killed else ''}"[:220])
    total = len(chosen)
    print(f"{'MUTANTS OK' if not survived else 'MUTANTS FAIL'}: {total - len(survived)} of {total} killed"
          + (f", survived: {' '.join(survived)}" if survived else "") + f" ({time.time() - start:.0f} s)")
    sys.exit(1 if survived else 0)


if __name__ == "__main__":
    main()
