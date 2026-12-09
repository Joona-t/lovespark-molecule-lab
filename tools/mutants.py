#!/usr/bin/env python3
"""Mutation gate: do the unit tests and the layout check tell right from wrong?

    python3.13 tools/mutants.py                      # every mutant; exit 1 if any survives or any run is an ERROR
    python3.13 tools/mutants.py A3 V5                # only these
    python3.13 tools/mutants.py --jobs 4             # mutants at a time (default: half the CPU count; --jobs 1 is one after another)
    python3.13 tools/mutants.py --no-map             # ignore the kill map: every mutant through the full runs
    python3.13 tools/mutants.py --layout-timeout 600 # the cap in seconds on each of a mutant's layout runs (not the baseline's)

Each mutant is one small, plausible mistake in the app (a flipped sign, a removed guard, a wrong count). For each, a
temporary copy of the repo is made (never the working tree), the mistake is put in, and the unit tests run; if they
pass, the layout check runs in --smoke --fail-fast mode (one theme, one font, one size, every state). A mutant is
killed when either reports a failed assertion, and survives when both pass. A mutant whose original text is no longer in
its file is an error, not a pass: the list must be updated with the code, so it cannot rot silently.

A kill is a failed assertion and nothing else (0.4.0, CHK-5): unit tests that ended with exit 1 and at least one failing
test, or a layout run that ended with exit 1, "LAYOUT FAIL" and at least one "FAIL " line. A run that timed out (124), a
browser that could not start (exit 3), a crash, or output without its verdict line is an ERROR: it names the mutant and
fails the gate, and is never counted as a kill.

The kill map (tools/mutants-killmap.json, committed; 0.4.0, decision 15) records for each mutant what killed it last
time: a unit test file ("unit:tests/chem.test.mjs") or a page state ("state:NAME", run with the layout check's
--only-state, which also runs the states it continues from, in a fresh browser context). That one is run first, and a
mutant it kills is killed. A mutant it does not kill falls through to the full unit tests and the full smoke run, exactly
as without the map, and the map is updated. The map can only cost time, never report a kill that did not happen: every
unit test file passes on the unmutated copy (the baseline runs them all), and every state in the map is run on the
unmutated copy before any mutant; a state that does not pass there is not used this run. So a quick kill is always an
assertion that holds on the unmutated code and fails on the mutant.

Before any mutant, the unmutated copy must pass both, or the gate stops (a red baseline would kill every mutant).
The copy is made under the system's temporary folder (set TMPDIR to choose it) and removed at the end. With --jobs N,
N copies are made and N mutants run at once, each in its own copy with its own browser and local server; results are
printed in the order of the list, whatever order they finish in. Runs on Windows too (PowerShell, Python 3.11): files
are read and written as UTF-8 bytes, child output is decoded as UTF-8, and nothing here uses a POSIX signal or path.
"""
import glob, json, os, queue, re, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

# id, file, exact original text, replacement, how many times the original appears (all are replaced), what it breaks
MUTANTS = [
    # the audit's 14 (2026-12-04, at 0babd9d; texts updated to the 0.1.2 code)
    ("A1", "src/app.js", "turn !== S.turn", "false", 8, "every stale-answer guard of the lookups removed (the generator's two are A8)"),
    ("A8", "src/app.js", "S.turn !== turn", "false", 8, "the stale-answer guards on the worker's answers removed (a shape, conformers, an opened file, a minimisation; 0.6.0 added six): a late shape is drawn over a chip clicked meanwhile (smiles-stale)"),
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
    ("N8", "src/app.js", "timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);", "timer = setTimeout(() => { timedOut = true; }, timeoutMs);", 1, "no request timeout"),
    ("N9", "src/app.js", "if (res.status === 503 && attempt < retries)", "if (false)", 1, "no retry when PubChem is busy"),
    ("N10", "src/app.js", "if (!inflight.has(url)) inflight.set(", "inflight.set(", 1, "identical requests not shared"),
    ("N11", "src/app.js", "order = onward ?", "order = false ?", 1, "one candidate without a drawing hides the others"),
    ("N12", "src/app.js", "$('mine-shelf').hidden = !S.kept && !S.mine.length;", "$('mine-shelf').hidden = !S.mine.length;", 1, "formula searches can never be forgotten"),
    ("N13", "src/store.js", "if (c.value?.v !== SCHEMA) c.delete();", "", 1, "rows of an older schema kept"),
    ("N14", "src/store.js", "    check(row.model);\n", "", 1, "stored models not checked on reading"),
    ("N15", "src/viewer.js", "if (o.isSprite) { drawn.labels++; if", "if (o.isSprite) { if", 1, "stats: labels not counted"),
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
    ("C22", "src/app.js", "await generateHere(); if (before !== S.sel) focusTitle();", "await generateHere(); focusTitle();", 1, "focus leaves Generate here when it was refused (generate-here-refused)"),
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
    # change-set D (0.4.0): the address, the citation, the measurement, sharing, Built-in only, offline, touch
    ("D1", "src/share.js", "if (cells > 1 && cells <= CELLS_MAX) h.set('b'", "if (cells > 1) h.set('b'", 1, "a link carries a block size the page cannot draw"),
    ("D2", "src/share.js", "if (what.dim !== 2) lines.push(PUBCHEM3D_PAPER);", "lines.push(PUBCHEM3D_PAPER);", 1, "a flat drawing is cited as a PubChem3D shape"),
    ("D3", "src/share.js", "`Retrieved ${exact ? '' : 'on or before '}${date}.`", "`Retrieved ${date}.`", 1, "a retrieval date the build only bounds is cited as exact"),
    ("D4", "src/chem.js", "const many = kinds.get(k) > 1;", "const many = kinds.get(k) >= 1;", 1, "the table numbers atoms the description does not (\"oxygen 1\")"),
    ("D5", "src/chem.js", "degrees: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI", "degrees: (Math.asin(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI", 1, "every bond angle wrong"),
    ("D6", "src/chem.js", "lengths[b.a].push(d); lengths[b.b].push(d);", "lengths[b.a].push(d);", 1, "a crystal's coordination number counted from one end of each bond"),
    ("D7", "src/app.js", "S.cells = S.linkCells; S.linkCells = 1;", "S.cells = 1; S.linkCells = 1;", 2, "a shared link's block size is lost (BUG-056)"),
    ("D8", "src/app.js", "    S.builtinOnly = $('builtin').checked;\n", "    S.builtinOnly = false;\n", 1, "Built-in only still sends requests to PubChem: the switch is not read (builtin-stops-held)"),
    ("D9", "src/viewer.js", "canvas.style.touchAction = 'pan-y';", "", 1, "one finger on the picture does not scroll the page (BUG-050)"),
    ("D10", "src/app.js", "if (model.cid) model.ids = await identifiers(model.cid);", "", 1, "a looked-up molecule shows no IUPAC name or InChIKey"),
    ("D11", "sw.js", "if (hit) return hit;", "", 1, "the offline copy is kept but never used (BUG-054)"),
    ("D12", "src/app.js", "g.fillText(t, 32, H + 22 + i * 40, W - 64);", "", 1, "a saved picture's caption strip is blank"),
    ("D13", "src/app.js", "$('search').addEventListener('submit', () => { enterPending = false;", "$('search').addEventListener('submit', () => {", 1, "one Enter searches twice (BUG-061's fix without its guard)"),
    ("D14", "sw.js", "'src/floor.js', 'src/page.js',", "'src/floor.js',", 1, "the offline copy leaves out the statement pages' script (BUG-066)"),
    # the 0.4.0 fix round: each a defect the review found, put back (integration pass). The page state named in each
    # comment is the one written to catch it; the kill map records what actually did
    ("F1", "src/app.js", "    if (S.builtinOnly) throw new SwitchedOff();                       // checked before every attempt, retries included\n", "", 1, "a retry waiting when Built-in only is turned on is still sent (builtin-stops-retry)"),
    ("F2", "src/app.js", "if (S.builtinOnly) stopRequests();", "if (false) stopRequests();", 1, "Built-in only does not stop a lookup already on its way (builtin-stops-held)"),
    ("F3", "src/app.js", "const own = moleculeFormula(m, S.by);", "const own = S.comp ? { parts: [...S.comp.shown.matchAll(/([A-Z][a-z]?)(\\d*)/g)].map(x => ({ el: x[1], n: +(x[2] || 1) })), label: 'Formula' } : moleculeFormula(m, S.by);", 1, "the typed CH3OCH3 shown as ethanol's formula (isomer-formula-ethanol)"),
    ("F4", "src/app.js", "await store.put(recordKey(cid), title, model);", "await store.put(normalise(name), name, model);", 1, "a link's name kept as the record's name (link-name-not-stored)"),
    ("F5", "src/app.js", "box.replaceChildren(...(S.builtinOnly", "box.replaceChildren(...(false", 1, "record links stay links with Built-in only on (builtin-record-links)"),
    ("F6", "src/app.js", "a.setAttribute('href', withChoice(h, S.builtinOnly));", "a.setAttribute('href', h);", 1, "?pubchem=off lost on the links to the statement pages (builtin-carried)"),
    ("F7", "src/chem.js", "if (last && d <= last.d * (1 + SHELL_TOL)) last.n++", "if (last) last.n++", 1, "zinc's two neighbour shells counted as one of 12 (zinc-shells)"),
    ("F8", "src/chem.js", "if (pairs.has(pair)) throw", "if (false) throw", 1, "a bond listed twice passes the model check (unit test)"),
    ("F9", "src/share.js", "if (v != null && v.length > NAME_MAX)", "if (false)", 1, "a 401-character name in a link is looked up (link-too-long)"),
    ("F10", "src/viewer.js", "sp.visible = !hidden;", "sp.visible = true;", 1, "labels of hidden atoms show through (labels-fill-phone)"),
    ("F11", "src/viewer.js", "export const LABEL_MIN_PX = 32;", "export const LABEL_MIN_PX = 0;", 1, "atom numbers 14 px across on a phone (labels-numbers-phone)"),
    ("F33", "src/app.js", "if (wide) box.tabIndex = 0; else box.removeAttribute('tabindex');", "box.removeAttribute('tabindex');", 1, "a Bonds table that scrolls sideways cannot be reached from the keyboard (table-scroll-cue; zoom-200 before BUG-098 made the tables fit at 320 px)"),
    ("F34", "src/floor.js", "if (pt && pt.parentNode) pt.parentNode.hidden = true;", "", 1, "a page that could not start still shows the empty periodic table (floor)"),
    ("F35", "src/store.js", "return kept.filter(r => !(r.key.startsWith('cid:') && typed.has(r.model?.cid)))", "return kept.filter(r => true)", 1, "a record opened from a link listed again beside the typed lookup of the same compound (every state)"),
    ("F36", "src/app.js", "const joins = shells.length > 1", "const joins = false && shells.length > 1", 1, "zinc's note says its sticks join nearest neighbours while they join two distances (zinc-shells)"),
    # the screenshot readers' second pass (BUG-098..105): each defect a reader saw on a screenshot, put back
    ("F37", "styles.css", "  .mtable th, .mtable td { padding-left: 4px; padding-right: 4px; }\n  .mtable :is(th, td):first-child { padding-left: 0; } .mtable :is(th, td):last-child { padding-right: 0; }\n", "", 1, "the Bonds tables 27 px too wide at 320 px in OpenDyslexic, cut at the card's edge (reflow-320-wide-font)"),
    ("F38", "src/app.js", "cue.hidden = !wide;", "cue.hidden = true;", 1, "a table cut at the card's edge says nothing about scrolling (table-scroll-cue)"),
    ("F39", "src/app.js", "const ionName = s => (salt && sel.type === 'lattice' ? cap(sel.l.ionNames[sel.l.ions.indexOf(s)]) : null);", "const ionName = s => null;", 1, "the salt legend says chlorine ions, not chloride ions (cite-crystal)"),
    ("F40", "src/app.js", "${nameExample(m, S.by)}", "C1 is carbon 1 in the description above", 1, "the naming example names carbon on F2, H2 and water (bond-length-f2)"),
    ("F41", "src/floor.js", "document.documentElement.setAttribute('data-floor', '');", "", 1, "a page that could not start shows an empty Facts card and version bar (floor)"),
    ("F42", "src/app.js", "...addressBreaks(t).flatMap((piece, i) => (i ? [el('wbr'), text(piece)] : [text(piece)]))", "text(t)", 1, "a citation address breaks inside a word on a phone (cite-phone)"),
    ("F43", "src/share.js", "return [0, ...cuts].map((at, k) => line.slice(at, cuts[k] ?? line.length));", "return [0, ...cuts].map((at, k) => line.slice(at, cuts[k] ?? line.length) + (k < cuts.length ? '\\u200b' : ''));", 1, "a zero-width space put into the citation's address pieces (unit test)"),
    ("F44", "src/viewer.js", "g.fillStyle = LABEL_BADGE; g.beginPath(); if (g.roundRect) g.roundRect(64 - w / 2, 66 - h / 2, w, h, 16); else g.rect(64 - w / 2, 66 - h / 2, w, h); g.fill();", "", 1, "atom labels without their badge: white letters on white hydrogens (labels-fill-phone)"),
    ("F45", "src/chem.js", "return { parts: written, label: formulaText(written) === formulaText(d.parts) ? label : 'Formula' };", "return { parts: written, label: 'Formula' };", 1, "ethanol's C2H6O says Formula, dimethyl ether's Formula (Hill order) (isomer-formula-ethanol)"),
    # F46 used to remove the 400 px padding rule, which cut "C2H6O, salt, iron" (BUG-105). The example "H2O, salt, CCO"
    # (BUG-114) is 20 px narrower and fits without that rule, so F46 now plants BUG-114's own first try, which the same
    # check failed on: "C2H6O, salt, CCO", 205.6 px in OpenDyslexic
    ("F46", "index.html", 'placeholder="H2O, salt, CCO"', 'placeholder="C2H6O, salt, CCO"', 1, "the search box's example too wide at 320 px in OpenDyslexic (BUG-114's first try; reflow-320-wide-font)"),
    # ---- 0.5.0 (change-set E): the generator
    ("F47", "src/geometry.js", "if (got !== want) mismatches.push({ kind, where, want, got });", "", 1, "a drawn R where the input says S is not a mismatch: the stereo check sees nothing (unit test)"),
    ("F48", "src/geometry.js", "if (dev > AUDIT.bond) problems.push(", "if (dev > 2 * AUDIT.bond) problems.push(", 1, "the audit lets a bond 0.21 to 0.4 A off its ideal through (unit test)"),
    ("F49", "src/geometry.js", "const tol = ['O', 'S', 'P'].includes(atoms[i].el) ? AUDIT.angleOSP : AUDIT.angle;", "const tol = ['S', 'P'].includes(atoms[i].el) ? AUDIT.angleOSP : AUDIT.angle;", 1, "oxygen held to 12 degrees, not Friedrich's 16 (unit test)"),
    ("F50", "src/generate.js", "if (moved && moved.shift > BOND_SHIFT) {", "if (moved && moved.shift > 1) {", 1, "BUG-106's second guard off: CS2 drawn with the empirical rule's 1.798 A C=S (unit test, smiles-refused-cs2)"),
    ("F58", "src/app.js", "+ ' ' + stillShowing(opts.from);", ";", 1, "a refusal does not say the picture is the previous molecule (BUG-115; smiles-refused-cs2)"),
    ("F57", "vendor/openchemlib/openchemlib.js", "t.D[lt]==6&&(K=Pn==2&&t.e[lt]+It(t,lt)==3,", "t.D[lt]==6&&(K=Pn==2,", 1, "patch OCL-1 reverted: CO2's oxygens typed as carboxylate, C=O minimised to 1.405 A (unit test)"),
    ("F51", "src/app.js", "      ['What it is', 'In vacuo, one conformer, not a global minimum search.']];", "      ];", 1, "the provenance card does not say it is one conformer in vacuo (smiles-ethanol)"),
    ("F52", "src/app.js", "generator.terminate(); generator = null; GEN.cancelled++;", "GEN.cancelled++;", 1, "a new request does not cancel the running one: the old answer is drawn under the new title (smiles-cancel)"),
    ("F53", "src/smiles.js", "    || (k > 0 && t.kind === 'atom' && tokens[k - 1].kind === 'atom' && tokens[k - 1].text === t.text));", "    );", 1, "CCO read as a formula first, not plainly SMILES (unit test)"),
    ("F54", "src/geometry.js", "${pad(model.bonds.length, 3)}  0  0  1  0", "${pad(model.bonds.length, 3)}  0  0  0  0", 1, "Generate here loses every stereocentre: the molfile says racemic (unit test)"),
    ("F55", "src/share.js", "h.set('smi', smi); h.set('seed', String(validSeed(String(seed)) ?? SEED_DEFAULT));", "h.set('smi', smi);", 1, "a shared link without its seed cannot draw the same coordinates (smiles-ethanol)"),
    ("F56", "src/geometry.js", "if (shape === 'lone-pair-SP') return LONE_PAIR_SP;", "if (shape === 'lone-pair-SP') return 109.47;", 1, "H2S's measured 92 degrees refused as 17 degrees off tetrahedral (unit test)"),
    ("F12", "styles.css", "white-space: nowrap; overflow-wrap: normal; word-break: normal; vertical-align: top; }", "white-space: normal; overflow-wrap: anywhere; word-break: normal; vertical-align: top; }", 1, "table cells break words at 320 px (reflow-320-wide-font)"),
    ("F13", "src/glyph-field.js", "if (navigator.webdriver) window.molLabField = stats;", "window.molLabField = stats;", 1, "a test-only global for every visitor (unit test)"),
    ("F14", "src/app.js", "S.choiceKept = save('ml-pubchem', S.builtinOnly ? 'off' : 'on');", "S.choiceKept = true;", 1, "Built-in only not kept: a link without ?pubchem=off turns lookups back on (builtin-link-keeps-off)"),
    ("F15", "src/floor.js", "if (f) f.hidden = false;", "", 1, "a browser below the floor gets no message (floor)"),
    ("F16", "sw.js", "keys.filter(k => k.startsWith('molecule-lab-') && k !== CACHE)", "keys.filter(k => false)", 1, "an older version's offline copy is never deleted (offline extra)"),
    ("F17", "src/app.js", "function drawCite() {", "function drawCite() { $('cite').hidden = !!S.shown.spec;", 1, "Cite this hidden for every crystal, CHK-1's mutant (cite-crystal)"),
    ("F18", "src/app.js", "fmt(b.length, m.bondLength ? m.bondLength.digits : 3)", "fmt(b.length, m.bondLength ? 2 : 3)", 1, "a measured bond length shown with fewer decimals than its source (bond-length-h2)"),
    ("F19", "src/app.js", ", bondLength: c.bondLength || null };", " };", 1, "the bond length's source not carried to the page (bond-length-h2)"),
    ("F20", "src/share.js", "lines.push(`Bond length ${b.value} Å (${b.kind === 're' ? 'equilibrium, re' : b.kind}): ${b.source}. URL: ${b.url}. Retrieved ${b.retrieved}.`);", "lines.push('Bond length: Ashcroft and Mermin, Solid State Physics (1976), as given in the reference states of ASE, the Atomic Simulation Environment.');", 1, "H2 and F2 cited to Ashcroft and Mermin again (unit test)"),
    ("F21", "src/app.js", ", and contains only atom types recognized by the MMFF94s force field”", "”", 1, "PubChem's 3D limits quoted in part (flat-why)"),
    ("F22", "src/app.js", "{ S.choiceKept = save('ml-pubchem', 'off'); return true; }", "{ save('ml-pubchem', 'off'); return true; }", 1, "with storage blocked, the page claims to keep the choice (builtin-storage-blocked)"),
    ("F23", "src/app.js", "const here = location.pathname + location.search + location.hash", "const here = location.pathname.split('/').pop() + location.search + location.hash", 1, "turning Built-in only off leaves ?pubchem=off in the address (builtin-switched-off)"),
    ("F24", "src/app.js", "if (await copyText(location.href, null)) { shareSay('Link copied'); return; }", "if (await copyText(location.href, null)) { announce('Link copied'); return; }", 1, "Copy link answers only a screen reader (copy-link)"),
    ("F25", "src/app.js", "box.value = location.href; box.hidden = false; box.focus(); box.select();", "box.value = location.href; box.hidden = false;", 1, "a refused clipboard leaves the link unselected (copy-link-refused)"),
    ("F26", "src/app.js", "catch (err) { console.warn(err); shareSay('Full screen is not available here'); }", "catch (err) { console.warn(err); }", 1, "a refused full screen says nothing (full-screen-refused)"),
    ("F27", "src/app.js", "shareSay(await savePicture() ? 'Picture saved as a PNG file'", "announce(await savePicture() ? 'Picture saved as a PNG file'", 1, "Save picture answers only a screen reader (save-picture)"),
    ("F28", "src/share.js", "return local ? { address: repo, local: true }", "return false ? { address: repo, local: true }", 1, "a copy run locally cites 127.0.0.1 (cite-pubchem)"),
    ("F29", "src/app.js", "const title = model.ids?.title || `PubChem compound ${cid}`;", "const title = name;", 1, "a link shows its record under the link's name (link-cid)"),
    ("F30", "src/app.js", "try { return localStorage.getItem('ml-pubchem') === 'off'; }", "try { return false; }", 1, "the kept choice is never read (builtin-link-keeps-off)"),
    ("F31", "src/page.js", "if (off || stored === 'off') {", "if (false) {", 1, "a statement page drops ?pubchem=off from its links (builtin-carried)"),
    ("F32", "styles.css", ".prefs { width: 100%; flex-wrap: wrap; } .pref { flex: 1 1 auto; }", ".prefs { width: 100%; } .pref { flex: 1 1 0; }", 1, "the theme menu cuts off its choice on a phone (menus-narrow)"),
    # ---- 0.6.0 (change-set F): conformers, dihedrals, picking, files in and out; one per new rule
    ("F59", "src/formats.js", "export const BOND_FACTOR = 1.2;", "export const BOND_FACTOR = 1.0;", 1, "XYZ bonds perceived at 1.0 times the covalent radii: water's O-H missed (unit test)"),
    ("F60", "src/formats.js", "const x = num(l.slice(0, 10)), y = num(l.slice(10, 20)), z = num(l.slice(20, 30));", "const x = num(l.slice(0, 10)), y = num(l.slice(10, 20)), z = num(l.slice(20, 29));", 1, "a V2000 z coordinate read one column short (unit round trip)"),
    ("F61", "src/formats.js", "order.set(pair, Math.min(3, Math.max(order.get(pair) || 0, n)));", "order.set(pair, 1);", 1, "PDB CONECT double bonds read as single (unit test)"),
    ("F62", "src/formats.js", "const records = ends.length ? ends.length + (after.trim() ? 1 : 0) : 1;", "const records = 1;", 1, "an SDF's other records not counted, so not said (unit test, import-sdf)"),
    ("F63", "src/formats.js", "return [String(model.atoms.length), oneLine(comment), ...model.atoms.map(a => `${a.el.padEnd(2)} ${pad(f6(a.x), 12)}", "return [String(model.atoms.length), oneLine(comment), ...model.atoms.map(a => `${a.el.padEnd(2)} ${pad(a.x.toFixed(3), 12)}", 1, "XYZ written with 3 decimals: the round trip misses 1e-4 A (unit test, export-structures)"),
    ("F64", "src/formats.js", "`${charge} ${mult}`, xyzBlock(model), '', ''].join('\\n');", "`${charge} ${mult}`, xyzBlock(model), ''].join('\\n');", 1, "a Gaussian input without its closing blank line (unit test, export-quantum)"),
    ("F65", "src/formats.js", "    : odd ? `it has an odd number of electrons (${electrons})`", "    : false ? `it has an odd number of electrons (${electrons})`", 1, "an odd-electron molecule written as a singlet without asking (unit test)"),
    ("F66", "src/formats.js", "  if (!multAllowed(model, mult)) throw", "  if (false) throw", 1, "a multiplicity the electrons do not allow is written (unit test)"),
    ("F67", "src/formats.js", "return [String(model.atoms.length), oneLine(comment),", "return [String(model.atoms.length), '',", 1, "an XYZ file without its provenance line (unit test, export-structures)"),
    ("F68", "src/formats.js", "return [`# ${oneLine(comment)}`, `# ${safeTitle(title)}`, `# ${QM_WARNING}`, `! ${QM_DEFAULT.functional}", "return [`# ${oneLine(comment)}`, `# ${safeTitle(title)}`, `! ${QM_DEFAULT.functional}", 1, "an ORCA input whose method line is not marked to be edited (unit test, export-quantum)"),
    ("F69", "src/formats.js", "if (code === '2D') throw", "if (false) throw", 1, "a molfile marked 2D opened as a 3D structure (unit test)"),
    ("F70", "src/app.js", "bytes = pngWithText(new Uint8Array(await blob.arrayBuffer()), 'Comment', text);", "bytes = new Uint8Array(await blob.arrayBuffer());", 1, "a PNG without its provenance (png-save)"),
    ("F71", "src/viewer.js", "if (transparent) { g.putImageData(img, 0, 0); return out; }", "if (false) { g.putImageData(img, 0, 0); return out; }", 1, "Transparent background ignored (png-transparent-width)"),
    ("F72", "src/app.js", "} else { w = Math.round(sw * Number(choice)); h = Math.round(sh * Number(choice)); }", "} else { w = Math.round(sw); h = Math.round(sh); }", 1, "2x and 4x saved at the screen's size (png-save)"),
    ("F73", "src/geometry.js", "      if (r <= cutoff) { dup = k; break; }", "      if (r <= -1) { dup = k; break; }", 1, "no conformer is ever a duplicate (unit test, conformers-cyclohexane)"),
    ("F74", "src/generate.js", "made.sort((p, q) => p.energy - q.energy || p.made - q.made);", "made.sort((p, q) => p.made - q.made);", 1, "conformers listed in the order made, not by energy (unit test, conformers-butane)"),
    ("F75", "src/share.js", "if (validConf(conf) && validConf(k)) {", "if (false) {", 1, "a conformer's link does not say which conformer (unit test, conformers-butane)"),
    ("F76", "src/app.js", "      rows[rows.length - 1] = ['What it is', 'A stochastic sample, not an exhaustive search:", "      rows[rows.length - 1] = ['What it is', 'The ensemble:", 1, "the card does not say the ensemble is a sample (conformers-butane)"),
    ("F77", "src/app.js", "  const k = c.index - 1 + d;", "  const k = c.index - 1;", 1, "Next and Previous do not step (conformers-step)"),
    ("F78", "src/geometry.js", "const near = neighbours(model), out = [], keep = i => !heavy || model.atoms[i].el !== 'H';", "const near = neighbours(model), out = [], keep = i => true;", 1, "the dihedral table lists hydrogens by default (unit test, dihedral-table)"),
    ("F79", "src/geometry.js", "  return Math.atan2(dot(cross(u, v), w), dot(v, w)) * DEG;", "  return -Math.atan2(dot(cross(u, v), w), dot(v, w)) * DEG;", 1, "dihedral sign opposite to IUPAC's (unit test)"),
    ("F80", "src/app.js", "const i = by.get(w.toLowerCase());", "const i = by.get(w);", 1, "typed atom names are case sensitive and never match (pick-typed)"),
    ("F81", "src/app.js", "viewer.onPick = ok ? pickAtom : null;", "viewer.onPick = null;", 1, "clicking atoms picks nothing (pick-clicked)"),
    ("F82", "src/formats.js", "    const n = 5 + i, l = lines[4 + i];", "    const n = 4 + i, l = lines[4 + i];", 1, "a bad atom line reported one line early (unit test, import-refused)"),
    ("F83", "src/app.js", "const refuse = why => { say(`Not opened: ${file.name}. ${why} ${stillShowing()}`, 'bad');", "const refuse = why => { say(`Not opened: ${file.name}. ${why}`, 'bad');", 1, "a refused file does not say the picture is the previous one (import-refused)"),
    ("F84", "src/app.js", "${mn ? 'minimised in this browser' : 'coordinates as given, not minimised'}", "${mn ? 'minimised in this browser' : 'coordinates as given'}", 1, "the card does not say an imported file is not minimised (import-sdf)"),
    ("F85", "src/app.js", "selectCompound(`${sel.name} (minimised)`, model, false);", "selectCompound(sel.name, model, false);", 1, "the minimised structure is not labelled as minimised (import-minimise)"),
    ("F86", "src/app.js", "    if (S.sel?.model?.imp) { shareSay(", "    if (false) { shareSay(", 1, "Copy link on an imported file copies a link that cannot open it (import-no-link)"),
    ("F87", "src/app.js", "  if (sh.spec) return 'A crystal is a pattern", "  if (false) return 'A crystal is a pattern", 1, "a crystal offered as a molecule file (export-crystal)"),
    ("F88", "src/app.js", "    if (!mult) { exportSay(", "    if (false) { exportSay(", 1, "a radical's input saved without its multiplicity chosen (export-radical-asks)"),
    ("F89", "src/app.js", "  $('imp-min').hidden = !imp || m.imp.bondsPerceived;", "  $('imp-min').hidden = !imp;", 1, "Minimise offered on an XYZ file without bond orders (import-xyz-drop)"),
    ("F90", "src/app.js", "  $('conf-stop').addEventListener('click', () => { stopGenerator(); $('conf-run').focus(); });", "  $('conf-stop').addEventListener('click', () => { $('conf-run').focus(); });", 1, "Stop does not stop the conformer run (conformers-stop)"),
    ("F91", "src/app.js", "const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); byHand(() => openFile(f));", "const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault();", 1, "a file dropped on the picture is not opened (import-xyz-drop)"),
    ("F92", "src/app.js", "if (!(Number.isInteger(count) && count >= 1 && count <= CONF_MAX)) {", "if (!(Number.isInteger(count) && count <= CONF_MAX)) {", 1, "a count of 0 conformers is sent to the generator (conformers-bad-count)"),
    ("F93", "src/formats.js", "    if (!(order >= 1 && order <= 4)) throw new FormatError(n, `bond ${i + 1} has type", "    if (!(order >= 1 && order <= 8)) throw new FormatError(n, `bond ${i + 1} has type", 1, "a V2000 query bond (type 8) read as a bond (unit test)"),
    ("F94", "src/app.js", "  if (m.imp) return [document.createTextNode(`3D shape: the file ${m.imp.name}, opened in this browser (nothing was uploaded)", "  if (m.imp) return [document.createTextNode(`3D shape: the file ${m.imp.name}", 1, "the source line does not say the file stayed in the browser (import-sdf)"),
    ("F95", "src/generate.js", "let rc = ff.minimise({ maxIts: maxIters }), attempts = 1;", "let rc = what === 'conformer' ? 0 : ff.minimise({ maxIts: maxIters }), attempts = 1;", 1, "conformers kept without MMFF94s minimisation and shown as converged (unit test; generator gate part 4)"),
    ("F96", "src/viewer.js", "const solid = this.root.children.filter(o => o === this.atomMesh || o.userData.part === 'sticks' || o.userData.part === 'cell');", "const solid = [this.atomMesh];", 1, "a click on a stick picks the ball behind it, BUG-124 (pick-stick-front)"),
    ("F97", "src/viewer.js", "const hit = ray.intersectObjects(solid, false)[0];", "const hit = ray.intersectObjects(solid, false).at(-1);", 1, "a click picks the farthest ball on the ray, not the front one (pick-clicked)"),
    ("F98", "src/app.js", "    s.style.width = `${Math.ceil(need + extra) + 4}px`;", "", 1, "menus left to the browser's own width, cut off in OpenDyslexic, BUG-125 (menus in the full check)"),
    ("F99", "index.html", '    <p id="keys" class="hint"></p>\n    <div class="tools" role="group" aria-label="Viewer controls">\n      <fieldset id="styles" class="seg">\n        <legend class="sr">Drawing style</legend>\n        <label><input type="radio" name="style" id="style-ball" value="ball" checked><span>Ball and stick</span></label>\n        <label><input type="radio" name="style" id="style-fill" value="fill"><span>Space filling</span></label>\n      </fieldset>\n      <div id="cells" class="stepper" role="group" aria-label="Size of the crystal block" hidden>\n        <button type="button" id="cells-less" aria-label="Smaller block">−</button>\n        <output id="cells-n" aria-live="polite">1 cell</output>\n        <button type="button" id="cells-more" aria-label="Bigger block">+</button>\n      </div>\n      <button type="button" class="tog" id="labels" aria-pressed="false" aria-describedby="labels-why">Labels</button>\n      <button type="button" class="tog" id="numbers" aria-pressed="false" hidden>Numbers</button>\n      <button type="button" class="tog" id="charge-colour" aria-pressed="false" aria-describedby="charge-why" hidden>Colour by charge</button>\n      <button type="button" class="tog" id="motion" aria-pressed="true">Motion</button>\n      <button type="button" class="tog" id="reset">Reset view</button>\n    </div>\n    <p id="labels-why" class="hint" hidden></p>\n    <p id="charge-why" class="hint" hidden></p>\n    <div id="pick" class="pick" hidden>\n      <label for="pick-atoms" class="pick-l">Measure between atoms</label>\n      <div class="field-row">\n        <input id="pick-atoms" type="text" placeholder="C1 C2 C3 C4" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="pick-hint pick-out">\n        <button type="button" class="tog" id="pick-clear">Clear</button>\n      </div>\n      <p id="pick-hint" class="hint">Click 2, 3 or 4 atoms on the picture, or type their names as Numbers shows them: 2 atoms give a distance, 3 an angle, 4 a dihedral.</p>\n      <p id="pick-out" class="pick-out"></p>\n    </div>\n    <ul id="legend" class="legend" aria-label="What the colours mean"></ul>\n    <p id="charge-note" class="hint" hidden>MMFF94 force-field partial charges, not measured, not a quantum-chemical population analysis. In units of the elementary charge e; values beyond ±1 e are drawn in the end colours.</p>\n    <details id="charges" class="joins" hidden>\n      <summary>Every atom’s partial charge</summary>\n      <ul id="charges-list" class="charges-list"></ul>\n    </details>\n    <!-- 0.6.0: Export after everything that operates or reads the picture (turn and zoom, share, help, display\n         controls, measuring, the legend), so an open Export never pushes them away from it (BUG-126) -->\n    <details id="export" class="joins export" hidden>\n      <summary>Export</summary>\n      <p id="export-what" class="hint"></p>\n      <div id="export-files">\n      <div class="field-row">\n        <label for="export-format">File</label>\n        <select id="export-format">\n          <option value="sdf">SDF (.sdf)</option><option value="mol">MOL file (.mol)</option><option value="xyz">XYZ (.xyz)</option><option value="pdb">PDB (.pdb)</option>\n          <option value="orca">ORCA input (.inp)</option><option value="gaussian">Gaussian input (.gjf)</option><option value="psi4">Psi4 input (.dat)</option><option value="nwchem">NWChem input (.nw)</option>\n        </select>\n      </div>\n      <div id="spin-row" class="field-row" hidden>\n        <p id="export-charge"></p>\n        <label for="export-mult">Multiplicity</label>\n        <select id="export-mult" aria-describedby="spin-why"></select>\n      </div>\n      <p id="spin-why" class="hint" hidden></p>\n      <p id="qm-note" class="hint" hidden>The input file’s method line (B3LYP/def2-SVP, geometry optimisation) is a common default, marked in the file to be edited: it was not chosen for your problem.</p>\n      <button type="button" class="tog" id="export-save">Save file</button>\n      </div>\n      <h3 class="h-small export-h">Picture as PNG</h3>\n      <div class="field-row">\n        <label for="png-size">Size, times the picture on screen</label>\n        <select id="png-size"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option><option value="w">A width</option></select>\n        <label for="png-width" id="png-width-label" hidden>Width in pixels</label>\n        <input id="png-width" type="number" min="64" max="8192" step="1" value="2400" inputmode="numeric" hidden>\n      </div>\n      <label class="check"><input type="checkbox" id="png-clear"><span>Transparent background</span></label>\n      <button type="button" class="tog" id="png-save">Save PNG</button>\n      <p id="export-status" class="hint share-status" hidden></p>\n    </details>\n', '    <details id="export" class="joins export" hidden>\n      <summary>Export</summary>\n      <p id="export-what" class="hint"></p>\n      <div id="export-files">\n      <div class="field-row">\n        <label for="export-format">File</label>\n        <select id="export-format">\n          <option value="sdf">SDF (.sdf)</option><option value="mol">MOL file (.mol)</option><option value="xyz">XYZ (.xyz)</option><option value="pdb">PDB (.pdb)</option>\n          <option value="orca">ORCA input (.inp)</option><option value="gaussian">Gaussian input (.gjf)</option><option value="psi4">Psi4 input (.dat)</option><option value="nwchem">NWChem input (.nw)</option>\n        </select>\n      </div>\n      <div id="spin-row" class="field-row" hidden>\n        <p id="export-charge"></p>\n        <label for="export-mult">Multiplicity</label>\n        <select id="export-mult" aria-describedby="spin-why"></select>\n      </div>\n      <p id="spin-why" class="hint" hidden></p>\n      <p id="qm-note" class="hint" hidden>The input file’s method line (B3LYP/def2-SVP, geometry optimisation) is a common default, marked in the file to be edited: it was not chosen for your problem.</p>\n      <button type="button" class="tog" id="export-save">Save file</button>\n      </div>\n      <h3 class="h-small export-h">Picture as PNG</h3>\n      <div class="field-row">\n        <label for="png-size">Size, times the picture on screen</label>\n        <select id="png-size"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option><option value="w">A width</option></select>\n        <label for="png-width" id="png-width-label" hidden>Width in pixels</label>\n        <input id="png-width" type="number" min="64" max="8192" step="1" value="2400" inputmode="numeric" hidden>\n      </div>\n      <label class="check"><input type="checkbox" id="png-clear"><span>Transparent background</span></label>\n      <button type="button" class="tog" id="png-save">Save PNG</button>\n      <p id="export-status" class="hint share-status" hidden></p>\n    </details>\n    <p id="keys" class="hint"></p>\n    <div class="tools" role="group" aria-label="Viewer controls">\n      <fieldset id="styles" class="seg">\n        <legend class="sr">Drawing style</legend>\n        <label><input type="radio" name="style" id="style-ball" value="ball" checked><span>Ball and stick</span></label>\n        <label><input type="radio" name="style" id="style-fill" value="fill"><span>Space filling</span></label>\n      </fieldset>\n      <div id="cells" class="stepper" role="group" aria-label="Size of the crystal block" hidden>\n        <button type="button" id="cells-less" aria-label="Smaller block">−</button>\n        <output id="cells-n" aria-live="polite">1 cell</output>\n        <button type="button" id="cells-more" aria-label="Bigger block">+</button>\n      </div>\n      <button type="button" class="tog" id="labels" aria-pressed="false" aria-describedby="labels-why">Labels</button>\n      <button type="button" class="tog" id="numbers" aria-pressed="false" hidden>Numbers</button>\n      <button type="button" class="tog" id="charge-colour" aria-pressed="false" aria-describedby="charge-why" hidden>Colour by charge</button>\n      <button type="button" class="tog" id="motion" aria-pressed="true">Motion</button>\n      <button type="button" class="tog" id="reset">Reset view</button>\n    </div>\n    <p id="labels-why" class="hint" hidden></p>\n    <p id="charge-why" class="hint" hidden></p>\n    <div id="pick" class="pick" hidden>\n      <label for="pick-atoms" class="pick-l">Measure between atoms</label>\n      <div class="field-row">\n        <input id="pick-atoms" type="text" placeholder="C1 C2 C3 C4" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="pick-hint pick-out">\n        <button type="button" class="tog" id="pick-clear">Clear</button>\n      </div>\n      <p id="pick-hint" class="hint">Click 2, 3 or 4 atoms on the picture, or type their names as Numbers shows them: 2 atoms give a distance, 3 an angle, 4 a dihedral.</p>\n      <p id="pick-out" class="pick-out"></p>\n    </div>\n    <ul id="legend" class="legend" aria-label="What the colours mean"></ul>\n    <p id="charge-note" class="hint" hidden>MMFF94 force-field partial charges, not measured, not a quantum-chemical population analysis. In units of the elementary charge e; values beyond ±1 e are drawn in the end colours.</p>\n    <details id="charges" class="joins" hidden>\n      <summary>Every atom’s partial charge</summary>\n      <ul id="charges-list" class="charges-list"></ul>\n    </details>\n', 1, "Export back between the share buttons and the display controls: an open Export pushes them away from the picture, BUG-126 (export-open-controls-near)"),
    # ---- 0.7.0 (change-set G): the 2D editor, point groups, MMFF94 charges; one per new rule
    ("F100", "vendor/openchemlib/openchemlib.js", ",o.getPartialCharges=function(){return Array.from(V$(Ku(bl,this.t),this.a.b))}", "", 1, "patch OCL-2b taken out: the force field's charges cannot be read (unit test, charges)"),
    ("F101", "src/symmetry.js", "if (used[j] || list[j].kind !== list[i].kind) continue;", "if (used[j]) continue;", 1, "a symmetry operation may swap atoms of different elements (unit test, symmetry: CH2ClF, CHFClBr)"),
    ("F102", "src/symmetry.js", "if (perpTo(main) >= n) {", "if (perpTo(main) > n) {", 1, "n C2 axes across the main axis no longer make a D group: benzene is called C6h (unit test; point-group-benzene)"),
    ("F103", "src/symmetry.js", "const u = refineAxis(u0, n);", "const u = u0;", 1, "candidate axes not re-estimated from every matched pair: a shape 0.03 A from symmetric loses axes (unit test, symmetry)"),
    ("F104", "src/app.js", "const v = Math.max(-1, Math.min(1, q || 0));", "const v = Math.max(-1, Math.min(1, -(q || 0)));", 1, "colour by charge with the sign flipped: oxygen drawn blue (charge-colour)"),
    ("F105", "index.html", "MMFF94 force-field partial charges, not measured, not a quantum-chemical population analysis.", "Partial charges.", 1, "the charges are not said to be force-field values (charge-colour)"),
    ("F106", "src/app.js", "$('charge-note').hidden = $('charges').hidden = !show;", "$('charge-note').hidden = $('charges').hidden = show;", 1, "the per-atom charge list hidden while the colours show (charge-colour)"),
    ("F107", "src/app.js", "on = model.kind === 'structure' && !spec && model.atoms.length >= 2;", "on = model.kind === 'structure' && !spec && model.atoms.length >= 20;", 1, "no point group for small molecules (point-group-water)"),
    ("F108", "src/editor.js", "if (this.snapshot() !== before) { this.past.push(before);", "if (this.snapshot() !== before) {", 1, "an edit is not recorded, so Undo cannot take it back (unit test, editor; draw-undo)"),
    ("F109", "src/editor.js", "return need == null ? 0 : Math.max(0, need - bondOrders);", "return need == null ? 0 : Math.max(0, need - bondOrders - 1);", 1, "one hydrogen too few shown on every atom (unit test, editor; draw-from-smiles)"),
    ("F110", "src/editor.js", "const chiral = this.bonds.some(o => o.stereo) ? 1 : 0;", "const chiral = 0;", 1, "a drawn wedge written with the chiral flag 0, so it is read as racemic, BUG-107 (unit test, editor)"),
    ("F111", "src/generate.js", "const open = !wedges && ", "const open = false && ", 1, "a drawing with no wedge at a stereocentre refused instead of left open (unit test, editor)"),
    ("F112", "src/draw.js", "if (e.shiftKey) selectBond(d.bondBetween(t.from, t.to), t.from); else selectAtom(t.to);", "selectAtom(t.to);", 1, "Shift+arrow selects an atom, not a bond: no bond can be reached by keyboard (draw-keyboard)"),
    ("F113", "src/draw.js", "const off = d.empty || !!st.why || st.pending || !st.smiles;", "const off = d.empty || st.pending;", 1, "Make 3D offered for a drawing OpenChemLib refused (draw-error)"),
    ("F114", "src/draw.js", "if (over.has(i)) g.append(", "if (false) g.append(", 1, "the atom with too many bonds is not marked on the drawing (draw-error)"),
    ("F115", "src/app.js", "if (opts.drawn) gen.drawn = true;", "", 1, "a shape made from the editor is said to come from a typed SMILES (draw-make-3d)"),
    ("F116", "src/viewer.js", "const atomColor = i => (m.atomColors ? safeColor(m.atomColors[i]) : colorOf(m.atoms[i].el));", "const atomColor = i => colorOf(m.atoms[i].el);", 1, "Colour by charge changes the legend but not the picture (charge-colour)"),
    ("F117", "src/generate.js", "const energy = energyOf(conf, table), charges = chargesOf(conf, table);", "const energy = energyOf(conf, table), charges = undefined;", 1, "the generator returns no charges, so none can be shown (unit test, charges)"),
    ("F118", "src/draw.js", "    const k = data.id;", "    const k = pending.keys().next().value;", 1, "editor answers paired in the order asked (the first BUG-133 fix), not by id: an answer delivered out of order goes to the wrong question (draw-answer-order)"),
    ("F119", "src/draw.js", "const p = pt.matrixTransform(ctm.inverse()), x = p.x / UNIT, y = -p.y / UNIT;", "const p = pt.matrixTransform(ctm.inverse()), x = p.x / UNIT + 0.6, y = -p.y / UNIT;", 1, "the pointer's hit test offset by 0.6 bond lengths: a click on a bond or atom misses it (draw-pointer, draw-pointer-shift)"),
    ("B15", "tools/crystal.py", "math.sqrt(3) / 2 * a * a * a * c_over_a", "a * a * a * c_over_a", 1, "hcp cell volume wrong: the density assertion must stop the build"),
    ("B16", "tools/build_data.py", "row = min(rows, key=lambda r: (abs(ROMAN[r[\"cn\"]] - want), ROMAN[r[\"cn\"]]))", "row = rows[0]", 1, "ionic radius for the wrong coordination number"),
]
IGNORE = shutil.ignore_patterns(".git", "research", "node_modules", "__pycache__", ".DS_Store")


KILLMAP = ROOT / "tools" / "mutants-killmap.json"
LAYOUT_TIMEOUT = 600                                   # seconds for each of a mutant's layout runs (--layout-timeout)
UNIT_TIMEOUT = 120
ENV = {**os.environ, "PYTHONIOENCODING": "utf-8"}       # the child's output is UTF-8 on every platform


def run(cmd, cwd, timeout):
    """(exit code, output). 124 when the cap was reached: never a verdict, the caller makes it an ERROR."""
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, timeout=timeout, env=ENV)
        return r.returncode, (r.stdout + r.stderr).decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        return 124, f"timed out after {timeout} s"


def last(out):
    lines = [l for l in out.strip().splitlines() if l.strip()]
    return lines[-1] if lines else "(no output)"


def unit_verdict(rc, out):
    """("pass" | "killed" | "error", the line that says why, the first failing test file or None). Killed only on exit 1
    with a failing test reported by node's test runner."""
    fails = re.search(r"^(?:ℹ|#) fail (\d+)\s*$", out, re.M)
    if rc == 0 and fails and fails.group(1) == "0":
        return "pass", "", None
    if rc == 1 and fails and int(fails.group(1)) > 0:
        where = re.search(r"^test at (.+?):\d+:\d+\s*$", out, re.M)
        names = [l for l in out.splitlines() if l.startswith("✖") and "failing tests" not in l]
        return "killed", f"unit tests: {names[0] if names else fails.group(0)}", ("tests/" + Path(where.group(1).replace("\\", "/")).name) if where else None
    return "error", f"unit tests: exit {rc}: {last(out)}", None


def layout_verdict(rc, out, only=None):
    """("pass" | "killed" | "error", why, the state that failed or None). Killed only on exit 1 with "LAYOUT FAIL" and at
    least one "FAIL " line (and, for an --only-state run, that state's own "ONLY NAME: fail" line)."""
    fails = [l for l in out.splitlines() if l.startswith("FAIL ")]
    verdict = re.search(r"^LAYOUT (OK|FAIL): ", out, re.M)
    mark = re.search(rf"^ONLY {re.escape(only)}: (\w+)$", out, re.M) if only else None
    if rc == 0 and verdict and verdict.group(1) == "OK" and not fails and (not only or (mark and mark.group(1) == "ok")):
        return "pass", "", None
    if rc == 1 and verdict and verdict.group(1) == "FAIL" and fails and (not only or (mark and mark.group(1) == "fail")):
        return "killed", f"layout: {fails[0]}", only or killer_state(fails)
    return "error", f"layout: exit {rc}: {last(out)}", None


def killer_state(fails):
    """The page state named by the first problem line of a --smoke --fail-fast run, as --only-state spells it."""
    for l in fails:
        m = re.match(r"FAIL [^/ ]+/[^/]*/\d+x\d+/([^:/]+): ", l)
        if m and not m.group(1).startswith("page:"):
            return m.group(1)
        m = re.match(r"FAIL (offline|touch|motion): ", l)
        if m:
            return "extra:" + m.group(1)
    return None


def unit_cmd(copy, files=None):
    return ["node", "--test", *(str(copy / f) for f in files)] if files else ["node", "--test", *sorted(glob.glob(str(copy / "tests" / "*.test.mjs")))]


def layout_cmd(copy, only=None):
    return [PY, str(copy / "tools" / "check_layout.py"), "--smoke", "--jobs", "1", *(["--only-state", only] if only else ["--fail-fast"])]


def gates(copy, build=False, hint=None, timeout=LAYOUT_TIMEOUT):
    """("killed" | "survived" | "error", why, what killed it as the map spells it, or None). build: rebuild data/ from the
    copy's tools first, for a mutant in the build; a build that stops on one of its assertions (exit 1) kills it.
    hint: the kill map's entry, run first."""
    if build:
        rc, out = run([PY, str(copy / "tools" / "build_data.py"), "--offline"], copy, 300)
        if rc == 1:
            return "killed", f"data build: {last(out)}", None
        if rc:
            return "error", f"data build: exit {rc}: {last(out)}", None
    if hint and hint.startswith("unit:"):
        v, why, _ = unit_verdict(*run(unit_cmd(copy, [hint[5:]]), copy, UNIT_TIMEOUT))
        if v != "pass":
            return ("killed" if v == "killed" else "error"), why + " (kill map)", hint
    if hint and hint.startswith("state:"):
        v, why, _ = layout_verdict(*run(layout_cmd(copy, hint[6:]), copy, timeout), only=hint[6:])
        if v != "pass":
            return ("killed" if v == "killed" else "error"), why + " (kill map)", hint
    v, why, where = unit_verdict(*run(unit_cmd(copy), copy, UNIT_TIMEOUT))
    if v != "pass":
        return ("killed" if v == "killed" else "error"), why, (f"unit:{where}" if where else None)
    v, why, where = layout_verdict(*run(layout_cmd(copy), copy, timeout))
    if v == "pass":
        return "survived", "", None
    return ("killed" if v == "killed" else "error"), why, (f"state:{where}" if where else None)


def one(mid, f, old, new, what, copies, hint, timeout):
    """Put one mutant into a free copy, run the gates, put the copy back: (verdict, what killed it, the line to print)."""
    copy = copies.get()
    try:
        path = copy / f
        original = path.read_bytes()
        path.write_bytes(original.decode("utf-8").replace("\r\n", "\n").replace(old, new).encode("utf-8"))
        t0 = time.time()
        build = f.startswith("tools/")
        verdict, why, killer = gates(copy, build, hint, timeout)
        path.write_bytes(original)
        if build:                                                  # put the unmutated data back for the next mutant
            rc, out = run([PY, str(copy / "tools" / "build_data.py"), "--offline"], copy, 300)
            if rc:
                raise RuntimeError(f"the unmutated build fails after {mid}: {last(out)}")
        label = {"killed": "killed  ", "survived": "SURVIVED", "error": "ERROR   "}[verdict]
        return verdict, killer, f"{label} {mid:<4} {what:<62} {time.time() - t0:5.1f} s  {why}"[:240]
    finally:
        copies.put(copy)


def read_map():
    try:
        got = json.loads(KILLMAP.read_text(encoding="utf-8"))
        return {k: v for k, v in got.get("killed_by", {}).items() if isinstance(v, str) and v.startswith(("unit:", "state:"))}
    except (OSError, ValueError, AttributeError):
        return {}                                              # no map, or an unreadable one: every mutant takes the full path


def write_map(entries):
    """Written only when it changed, sorted, with no times in it, so a run that changes nothing leaves the file alone."""
    body = {"about": "What killed each mutant last time (tools/mutants.py runs it first). Written by tools/mutants.py; a wrong "
                     "entry only costs time: see the docstring.", "killed_by": dict(sorted(entries.items()))}
    text = json.dumps(body, indent=1, ensure_ascii=False) + "\n"
    try:
        if KILLMAP.read_text(encoding="utf-8") == text:
            return False
    except OSError:
        pass
    KILLMAP.write_bytes(text.encode("utf-8"))
    return True


def main():
    args = sys.argv[1:]
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    jobs = max(1, (os.cpu_count() or 2) // 2)
    if "--jobs" in args:
        i = args.index("--jobs"); jobs = max(1, int(args[i + 1])); del args[i:i + 2]
    timeout = LAYOUT_TIMEOUT
    if "--layout-timeout" in args:
        i = args.index("--layout-timeout"); timeout = float(args[i + 1]); del args[i:i + 2]
    use_map = "--no-map" not in args
    args = [a for a in args if a != "--no-map"]
    pick = set(args)
    chosen = [m for m in MUTANTS if not pick or m[0] in pick]
    if pick - {m[0] for m in MUTANTS}:
        sys.exit(f"unknown mutant ids: {sorted(pick - {m[0] for m in MUTANTS})}")
    jobs = min(jobs, len(chosen))
    start = time.time()
    kmap = read_map() if use_map else {}
    with tempfile.TemporaryDirectory(prefix="molecule-lab-mutants-") as tmp:
        copy = Path(tmp) / "repo0"
        shutil.copytree(ROOT, copy, ignore=IGNORE)
        # every original text must still be in its file the stated number of times
        text = lambda f: (copy / f).read_bytes().decode("utf-8").replace("\r\n", "\n")
        stale = [(mid, f, n, text(f).count(old)) for mid, f, old, new, n, _ in chosen if text(f).count(old) != n]
        for mid, f, n, got in stale:
            print(f"ERROR {mid}: its original text is in {f} {got} times, not {n}: update the mutant list")
        if stale:
            sys.exit(1)
        uv, uwhy, _ = unit_verdict(*run(unit_cmd(copy), copy, UNIT_TIMEOUT))
        lv, lwhy, _ = layout_verdict(*run(layout_cmd(copy), copy, LAYOUT_TIMEOUT)) if uv == "pass" else (None, "", None)
        if uv != "pass" or lv != "pass":
            print(f"ERROR baseline: the unmutated copy does not pass ({uwhy if uv != 'pass' else lwhy}); fix that first")
            sys.exit(1)
        # the map's states, each run alone on the unmutated copy: only those that pass there may decide a kill
        wanted = sorted({v[6:] for m, v in kmap.items() if v.startswith("state:") and m in {c[0] for c in chosen}})
        usable = set()
        if wanted:
            cmd = [PY, str(copy / "tools" / "check_layout.py"), "--smoke", "--jobs", str(jobs)] + [a for w in wanted for a in ("--only-state", w)]
            rc, out = run(cmd, copy, LAYOUT_TIMEOUT)
            usable = {w for w in wanted if re.search(rf"^ONLY {re.escape(w)}: ok$", out, re.M)}
            if rc not in (0, 1, 2):                            # the run itself broke: use no state from the map this time
                usable = set()
                print(f"kill map: its states could not be checked on the unmutated copy (exit {rc}: {last(out)}); every mutant takes the full path")
        dropped = [w for w in wanted if w not in usable]
        kmap_now = {m: v for m, v in kmap.items() if not v.startswith("state:") or v[6:] in usable}
        print(f"baseline: unit tests and layout smoke pass ({time.time() - start:.0f} s); {jobs} at a time; kill map: "
              f"{sum(1 for c in chosen if c[0] in kmap_now)} of {len(chosen)} mutants have an entry"
              + (f" (not used this run, failing or unknown on the unmutated copy: {', '.join(dropped)})" if dropped else ""), flush=True)
        copies = queue.Queue()
        copies.put(copy)
        for k in range(1, jobs):                                   # one copy per mutant running at once, from the baseline copy
            other = Path(tmp) / f"repo{k}"
            shutil.copytree(copy, other)
            copies.put(other)
        survived, errors, new_map = [], [], dict(kmap)
        with ThreadPoolExecutor(jobs) as ex:
            futures = [(m[0], ex.submit(one, m[0], m[1], m[2], m[3], m[5], copies, kmap_now.get(m[0]), timeout)) for m in chosen]
            for mid, fut in futures:                               # printed in list order
                try:
                    verdict, killer, line = fut.result()
                except RuntimeError as e:
                    sys.exit(f"ERROR: {e}")
                if verdict == "survived":
                    survived.append(mid)
                    new_map.pop(mid, None)
                elif verdict == "error":
                    errors.append(mid)
                elif killer:
                    new_map[mid] = killer
                print(line, flush=True)
    total = len(chosen)
    if use_map and write_map(new_map):
        print(f"kill map updated: {KILLMAP.relative_to(ROOT).as_posix()}")
    ok = not survived and not errors
    print(f"{'MUTANTS OK' if ok else 'MUTANTS FAIL'}: {total - len(survived) - len(errors)} of {total} killed"
          + (f", survived: {' '.join(survived)}" if survived else "") + (f", ERROR (no verdict, not a kill): {' '.join(errors)}" if errors else "")
          + f" ({time.time() - start:.0f} s, {jobs} at a time)")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
