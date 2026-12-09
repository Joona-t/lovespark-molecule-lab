# Bugs and iterations

A running log of every iteration and every defect found and fixed in Molecule Lab. Newest entries go at the end of each list.

## Iterations

### ITER-001 (2026-12-04): first build

The first build, on the bubblegum design system: the periodic table, the Bohr atom view, the "as found in nature" view, built-in compounds, PubChem lookups by name, `tools/build_data.py` and `tools/check_layout.py`.

### ITER-002 (2026-12-04): Korean themes and composition mode

Joona: "build it with glpyh grid korean themes, i want it to work by me typing any compositio nthen it compiles and shows me the molecules".

- Restyled with the Glyph Grid Studio themes and the live glyph field behind the page.
- Composition mode: a typed formula (`C2H6O`, `Ca(OH)2`, `CuSO4·5H2O`) is compiled to atom counts by `parseFormula` in `src/chem.js`. Every molecule with those counts is offered, built-ins first, then PubChem's formula search, at most 8.

### ITER-003 (2026-12-04): only the four Korean themes

Joona: "just the 4 korean themes glyph grid".

Glyph Cream and Glyph Basalt were removed. The themes are Seoul Y2K (default), Gingham Sticker, Holo Mochi and Neon Usagi.

### ITER-004 (2026-12-04): planned by Claude, implemented by Opus

Joona: "you plan and opus imlements".

One agent (model: Opus) implemented the planner's last stretch. Tokens: unknown.

- Fixed the "Build it" contrast failure at its source (BUG-008).
- Gave the formula in the "N matches for C2H6O" heading its own style (`.same-f`): mono font, no upper-casing, no letter spacing, subscripts like `.formula sub` (BUG-009).
- Shortened the search placeholder to "C2H6O, salt, iron" so it shows whole at 390 px in all three fonts (BUG-010).
- Fixed the glyph field's header comment, which still named the removed themes.
- Removed the copyright lines for fonts no longer shipped (Cinzel, EB Garamond, Comfortaa) from `fonts/OFL-theme-fonts.txt`. The licence text is unchanged.
- Fixed the title's focus ring crossing the kicker (BUG-011) and long names breaking mid-word (BUG-012), both found by looking at the screenshots.
- Added `start.sh`.
- Wrote `README.md`, `LICENSE`, `CREDITS.md`, this file, `.gitignore` and the three planning docs.
- Ran the unit tests, the full layout check and the injected-defect run, and looked at the screenshots by eye.
- The planner re-ran the unit tests, the quick check and the injected-defect run and reproduced the counts: 14 of 14, 0 problems in 252 page states, 16,875 injected problems.
- Round 2: the check's mock now serves the real flat record for copper sulfate pentahydrate, the check compares the drawn formula with the typed one, and the app refuses a drawing that does not match (BUG-013). PubChem names are shown in plain lower case (BUG-014). The element state text reads as plain words (BUG-015). The empty `docs/` folder was removed.
- Round 3: the planner committed round 2 (e0ced67) and tested it against real PubChem, which offered mixture records as isomers. The composition search now leaves mixtures out when a single molecule exists (BUG-016). `MOL_INJECT_DEFECT=2` replays the wrong-drawing case of BUG-013.

### ITER-005 (2026-12-04): 0.1.2, gates that can tell right from wrong

The planner's pre-public audit put 14 one-line mistakes into the code (wrong chemistry, removed guards, a wrong count) and ran the unit tests and `check_layout.py --quick`. 12 of the 14 survived (A7 and S2 were killed). The gates could not tell a right page from a wrong one. One agent (model: Opus) implemented change-set A from the planner's brief. Tokens: unknown.

- **The mutation gate:** `tools/mutants.py` holds the mutants as data (file, exact original text, replacement, expected count). It copies the repo to a temporary folder (never the working tree), checks that the unmutated copy passes, then puts in each mutant and runs the unit tests and, if they pass, `check_layout.py --smoke --fail-fast`. A mutant whose original text is no longer in its file stops the gate with an error, so the list cannot rot. Exit 1 if any mutant survives.
- **Mutants:** the audit's 14 (A1 to A7, S1, S2, V1 to V5, their texts moved to the 0.1.2 code) and 16 new ones in the code this change-set added or touched: formula limits (N1 to N3), structure-file checks (N4 to N6), routing (N7), timeout, retry and shared requests (N8 to N10), trying the next candidate (N11), the forget control (N12), the store's schema sweep and read check (N13, N14), and the scene counts themselves (N15, N16).
- **Before and after:** 2 of 14 killed before; 30 of 30 killed after (14 of 14 of the audit's), in about 5 minutes. No mutant was judged equivalent, and none was weakened.
- **Found while building it:** the first version of the `shared-requests` state pressed Enter three times and waited for three PubChem calls. A lookup that is overtaken while it reads the browser's store returns before it asks PubChem, so the count was 1 to 3 by timing. It failed 1 run in 6 and once killed a mutant for the wrong reason (N14 died in that state, not in `stored-rows`). Each Enter now waits for its own call before the next. 8 smoke runs in a row passed after the change. A gate that can fail by chance is a broken gate, so the reason a mutant dies is printed and was read for every mutant.
- `--smoke` (one theme, one font, one size, every state) and `--fail-fast` were added to `tools/check_layout.py` for the gate. A state that stops part-way (a wait that never ends) is now a reported problem naming the step, not a crash of the check.
- `tools/gates.sh` runs every gate in order with one summary line. `.github/workflows/check.yml` runs the same gates on Linux [unverified on Linux: it could not be run from here].

### ITER-006 (2026-12-04): 0.2.0, every number from a fetched source

Change-set B of the pre-public audit: the science auditor's 30 findings (A1 to A30) and two left over from change-set A. One agent (model: Opus) implemented it from the planner's brief. Tokens: unknown.

- **The reference pipeline:** `tools/fetch_reference.py` (network, run rarely; at most 2 requests a second per host, a generic user agent) fetches each source page into `tools/reference/pages/` (ignored by git: copyrighted pages are never committed) and writes our own derived files in `tools/reference/*.json`: each value with its source URL, citation, retrieval day and the sha256 of the page it was read from. `--pages` rebuilds them offline from the saved pages. `tools/build_data.py --offline` reads only `tools/cache/` and `tools/reference/`, and the "built" stamp includes the reference retrieval days, so the rebuild stays byte-identical across days and time zones. COD records (CC0) and PubChem answers are committed in `tools/cache/` with MANIFEST entries.
- **Sources:** CIAAW 2024 (atomic weights, isotopic compositions, radioactive elements), NIST ASD (lawrencium only), the Crystallography Open Database (18 records), Shannon 1976 via the Imperial College database, the IUPAC Red Book 2005 Table VI, Jmol's colours, LANL and Wikipedia pages for discovery years, crystal classes and phase notes. Full list in `CREDITS.md`.
- **Gates:** a new `tests/science.test.mjs` with one test per finding (30, every one failing on 0.1.2 and passing now); 13 new layout states (54 per theme, font and size); check 6b now parses the typed composition itself instead of comparing two texts the app wrote; the stand-in PubChem answers with connectivity, and C6H12O6 with PubChem's real 60 rows. 16 new mutants (B1 to B16), two of them in the data build: a mutant under `tools/` rebuilds `data/` in the copy first, and a build stopped by its own assertion kills it (B15: a wrong hcp volume is stopped by the 3% density assertion). A4, A6, V1 and V5 were moved to the new code.
- **Design decisions:** configurations are written in filling order (`[Rn] 7s2 5f14 7p1`), not NIST's n order, so all 118 share one form. Zinc sulfide uses Skinner 1961 (COD 9000107) by a written `prefer` override, because no record passed the temperature rule. Lawrencium's longest-lived isotope is 266 by CIAAW's stated half-lives. Arsenic and carbon show "Turns to gas at" in place of a melting point; carbon's PubChem melting and boiling points are dropped. Cerium stays fcc (the structure source lists it so).

### ITER-007 (2026-12-04): 0.3.0, accessibility to WCAG 2.2 AA

Change-set C of the pre-public audit: the accessibility auditor's findings marked C (B1 to B8, B10, B11, B13 to B22, B25 to B28) and two left over from change-sets A and B (the skip link's address, the page when the data cannot load). One agent (model: Opus) implemented it from the planner's brief. Tokens: unknown.

- **Gates in parallel first.** `tools/check_layout.py --jobs N` (default half the CPU count) runs the theme, font and size combinations in worker processes, each with its own local server and browser, and merges the results in the order of the task list; the printed lines are sorted as before. `--jobs 1` is the old serial path. `tools/mutants.py --jobs N` runs N mutants at once, each in its own copy of the repo. Proof on a copy of 0.2.0 with only the runner changed (8 cores, 4 jobs): the clean full run gave the same 1,944 page states and 0 problems; `MOL_INJECT_DEFECT=1` the same 42,112 problems, every line identical but one contrast value measured 4.31:1 where the serial run measured 4.30:1 (the same line, failing either way); `MOL_INJECT_DEFECT=2` byte-identical output; 5 full runs in a row all clean. Full check 500 s serial, 160 to 175 s with 4 jobs; each injected run about 305 s serial, 98 s with 4 jobs. CI runs both with `--jobs 4`.
- **Permanent checks:** axe-core 4.11.1 (copied from a local `node_modules`, `tools/vendor/` with its MPL-2.0 licence, provenance and `SHA256SUMS`, checked by `gates.sh` and CI) runs in every page state in every theme and size with the WCAG 2.0 to 2.2 A and AA tags and best practice; any violation fails, "needs review" items are counted and printed. After every click, key press and search the check asserts where focus is and that it is on screen. 23 new states (77 per combination): table keys, chips, view radios, Back, the turn buttons held down, the wheel, device pixel ratio 2, a lost and restored WebGL context, 450 atoms with Labels, six dark-atom crystals and molecules, shell rings and a cell outline measured on screenshots, forced colours, print and no WebGL. `run_motion` now also checks the Motion control, its memory across a reload, a live change of the system setting and that turning by key stops the spin. A unit test reads each category's corner mark from `styles.css` (`tests/a11y.test.mjs`). 20 new mutants (C1 to C20).

### ITER-008 (2026-12-04): 0.4.0, what a picture is, and how to share and cite it

Change-set D of the pre-public audit, planned by Claude, implemented by Opus: identity and limits of every PubChem record, Cite this, Bonds and angles, Numbers, an address that carries the view, Copy link, Save picture, Full screen, statement pages and a conformance report, Built-in only, an offline copy, a strict policy, and the project files (CITATION.cff, CHANGELOG, SECURITY, CONTRIBUTING, conduct, issue templates). Defects BUG-050 to BUG-066; BUG-058 is the planner's motion item (reported as "BUG-050", a number already used here).

- **New gates:** `tools/check_docs.py` (facts in the documents read from the code, the offline copy's file list), smoke runs in WebKit and Firefox (`--browser`), text spacing, 320 px reflow, 200% zoom, touch, `--slow` (CPU throttled 6 times, WebGL in software), `--state=` and `--extra=` to repeat one part, `MOL_TRACE=1` for per-state times. Mutants D1 to D14.
- **WebKit, the first run of another engine:** 337 problems at first, 0 at the end. Real defects in the page: BUG-059, BUG-060, BUG-061, BUG-063, BUG-065, BUG-066. In the check: BUG-064 and the engine notes the run prints.
- **Firefox:** in the gates and in CI, but it could not start in this sandbox (`sandbox_extension_issue_file_to_process … Operation not permitted`, then a timeout in the software compositor). The check now says so and exits 3. No Firefox result exists for 0.4.0.
- **Wide screens:** Facts runs across both columns. Empty space under the shorter column, measured at 1440 and 1920 px on water, iron (atom and crystal) and caffeine: 607 to 1,061 px before, 7 to 172 px after.

### ITER-009 (2026-12-09): 0.5.0, shapes generated in the browser

Change-set E, planned by Claude (Fable), implemented by an Opus subagent on the branch `feat/v0.5.0-generate`: OpenChemLib 9.26.0 vendored (BSD 3-Clause, checksums, no eval or WebAssembly), a module Web Worker that generates one seeded conformer and minimises it with MMFF94s, SMILES in the search box with a stated rule for text that is also a formula, Generate here with a symmetry-aware heavy-atom RMSD, a provenance card on every structure, refusals with reasons, and a geometry audit with Friedrich and others' limits. Defects BUG-106 to BUG-112.

- **New gates:** `tools/check_generator.mjs` (reference geometries, the fixed set of 126 SMILES, determinism) in `tools/gates.sh` (now 12 gates); `tests/generate.test.mjs` (18 tests); 11 page states; mutants F47 to F56; `tools/check_docs.py` checks every page's `worker-src 'self'`, how a worker is started, the files a worker names (offline copy) and the fixed set's counts in the README.
- **Proof the new checks fail on real defects:** the docs check failed 12 facts on the tree before the worker files were in sw.js and the statement pages had `worker-src` (each fixed after); the unit tests failed on BUG-107, the layout check on BUG-108 and the fixed set on BUG-110 to BUG-112 before their fixes, and the mutation gate's baseline failed on BUG-109 (the print sheet). The mutants' kills are in the verification below.
- **Open, for the planner:** carbon dioxide fails the reference gate, because the generator refuses it (BUG-106). The threshold was not loosened and the molecule was not taken out of the reference set.

### ITER-010 (2026-12-09): 0.6.0, structures for scientists

Change-set F, on the branch `feat/v0.6.0-structures`, implemented by an Opus subagent: conformer ensembles (OpenChemLib's ConformerGenerator, MMFF94s, symmetry-aware duplicate removal at 0.1 Å, chosen from measured gaps: duplicates 0.000 Å, distinct conformers 0.459 Å and more), a dihedral table with IUPAC's sign, measuring between picked atoms (clicks and typed names), opening MOL, SDF (V2000, V3000), XYZ and PDB files, an explicit MMFF94s minimisation of an opened file, saving SDF, MOL, XYZ, PDB and ORCA, Gaussian, Psi4 and NWChem inputs with provenance, and PNG at any size. New module `src/formats.js`. Defects BUG-116 to BUG-126.

- **New gates:** `tests/formats.test.mjs` (18 tests, fuzzing included) and `tests/structures.test.mjs` (9); `tools/check_generator.mjs` part 4; 28 page states and five new step kinds in `tools/check_layout.py` (upload through the file chooser, a drop, clicks on atoms in front, a real download read back by the page's own reader, a real PNG decoded); mutants F59 to F94.
- **Not done:** listed in the verification below.

### ITER-011 (2026-12-09): 0.7.0, draw a structure, its point group, its partial charges

Change-set G, on the branch `feat/v0.7.0-draw`, implemented by an Opus subagent: a 2D structure editor of our own (`src/editor.js` model, `src/draw.js` page; OpenChemLib's CanvasEditor checked and set aside for keyboard operation and names, `docs/EDITOR.md`), point-group detection at 0.1 Å (`src/symmetry.js`, `docs/POINT-GROUP.md`), and MMFF94 partial charges through patch OCL-2 with colour by charge, a legend in e and a per-atom list. Defects BUG-127 to BUG-134.

- **New gates:** `tests/symmetry.test.mjs` (6), `tests/charges.test.mjs` (3), `tests/editor.test.mjs` (9); 16 page states; mutants F100 to F119, one per new rule.
- **Not done:** listed in the verification below.

## Verification of 0.7.0 (2026-12-10, ITER-011)

Measured on this Mac, by Claude (the implementing agent). Firefox was not run (it cannot start on this Mac); WebKit was not run.

- **Unit tests:** 148 of 148 (18 new: symmetry 6, charges 3, editor 9). Charges on the unpatched OpenChemLib build: 0 of 3 pass ("getPartialCharges is not a function"). **Docs:** `DOCS OK` (187 states, 148 tests, 200 mutants). **Generator gate:** `GENERATOR OK`.
- **Layout, full, `--jobs 4`:** `LAYOUT OK: 0 problems in 6844 page states (36 combinations, 187 states and 3 statement pages each)`. Before the fixes, the 13 new states failed on real defects: Make 3D at 3.38:1 (BUG-130), the SVG hint off-screen in OpenDyslexic at 390 px in all four themes (BUG-131, 16 problems), focus left on Make 3D (BUG-132). After `draw-error` was tightened: that state 0 problems in all 36 combinations.
- **Mutation gate, whole, `--jobs 4`:** first run `198 of 200 killed, survived: F101 F114`: F101 (elements may swap) because the isotope test cannot catch it (H and D lie at different distances from the centre of mass), F114 because `draw-error` counted the atom's class, not the drawn ring. A test of H and F at mirror places with equal weights, and the state counting `.draw-over`, kill both; then `MUTANTS OK: 200 of 200 killed (693 s)`. F100 to F117: 9 killed by unit tests, 9 by page states.
- **Point groups and charges, values:** see `docs/POINT-GROUP.md` and `tests/charges.test.mjs` (water O −0.86, H +0.43; acetate O −0.90, C +0.906, CH3 −0.106; methylammonium N −0.853).
- **By eye:** the lab card with colour by charge (acetate) and the editor with L-alanine (hash drawn), kr-seoul and kr-neon, 1440 and 390 px.
- **Coordinator's two gaps, closed:** BUG-133 now has `draw-answer-order` (above). Drawing by pointer: `draw-pointer` (two atoms by clicks, the bond clicked twice: C=C) and `draw-pointer-shift` (two free atoms, a click and a Shift+click bond them: CC), real mouse clicks at points the check computes from the SVG's own geometry (the drawing area's box, each atom's drawn mark, each bond line through the SVG's screen matrix), never from the editor's hit test (BUG-124's lesson). The first run of `draw-pointer` failed on its own assumption (choosing O in the palette changes the selected atom, as designed), so it draws without the palette. Mutant F119 offsets the hit test by 0.6 bond lengths and is killed.
- **After the coordinator's two gaps (2026-12-10):** full layout check `LAYOUT OK: 0 problems in 6952 page states (36 combinations, 190 states and 3 statement pages each)`; unit tests 148 of 148; `DOCS OK` (190 states, 148 tests, 202 mutants); `GENERATOR OK`; `MUTANTS OK: 202 of 202 killed (692 s)`; the offline rebuild (`tools/build_data.py --offline` in a copy, as `tools/gates.sh` runs it) byte-identical to `data/` (data/version.json, edited by hand to 0.7.0, sha256 081768da… in both).
- **Not covered:** real screen readers; Firefox and WebKit.
- RSI: about 70 minutes of gate time -> top loss: a whole mutation rerun for two survivors that a mutant-first check of each new state would have caught in 8 minutes -> fix: run the new mutants alone (`mutants.py F100 ...`) before the whole gate, done for the rerun.

## Verification of 0.6.0 (2026-12-09, ITER-010)

Measured on this Mac, by Claude (the implementing agent). Firefox was not run (it cannot start on this Mac).

- **Unit tests:** 130 of 130 (28 new: `tests/formats.test.mjs` 18, `tests/structures.test.mjs` 10). **Docs:** `DOCS OK` (171 states, 130 tests, 178 mutants).
- **Generator gate:** `GENERATOR OK`, parts 1 to 4. Part 4 before and after, each defect put into a scratch copy: seed ignored (3 FAIL), conformers in the order made (7, butane not anti among them), cutoff 0 (27), highest energy first (11), duplicate check comparing nothing (26), duplicates without symmetry (6), dihedral without its sign (1, cyclohexane not a chair); all exit 1, and `GENERATOR OK` again on the restored copy. Conformers left unminimised were not caught at first (exit 0); BUG-123 closed it (54 and 27 FAIL lines).
- **Layout smoke, each theme, `--jobs 4`:** kr-seoul, kr-gingham, kr-holo, kr-neon: `LAYOUT OK: 0 problems in 177 page states` each. The first run failed `reflow-320-wide-font` in all four (BUG-121).
- **Mutation gate, whole, `--jobs 4`:** `MUTANTS OK: 177 of 177 killed (645 s)`; after BUG-123, `MUTANTS OK: 178 of 178 killed (556 s)`, F95 killed by the unit tests. The runs before it: a stale count on A8 (0.6.0 added six guards of its kind; ERROR, fixed), then `176 of 177, survived: F76` (BUG-122). F59 to F94 are 0.6.0's, one per new rule; 21 are killed by unit tests, 15 by page states.
- **After BUG-124 and BUG-125 (the coordinator's full run: 88 problems in 6243 states):** full layout check `python3.13 tools/check_layout.py --jobs 4`: `LAYOUT OK: 0 problems in 6340 page states (36 theme x font x size combinations, 173 states and 3 statement pages each, plus the motion, offline, touch and ratio-2 extras; chromium)` in 1114 s; unit tests 130 of 130; `DOCS OK`; `GENERATOR OK`; `MUTANTS OK: 181 of 181 killed (752 s)`. Firefox and WebKit were not run here (the Firefox pick was not reproduced).
- **After BUG-126:** full layout check: `LAYOUT OK: 0 problems in 6376 page states (36 theme x font x size combinations, 174 states and 3 statement pages each, plus the motion, offline, touch and ratio-2 extras; chromium)` in 1128 s; unit tests 130 of 130; `DOCS OK` (174 states, 130 tests, 182 mutants); `GENERATOR OK`; `MUTANTS OK: 182 of 182 killed (748 s)`.
- **Not covered:** real screen readers; Firefox; the six new stale-answer guards are mutated together as A8 (killed by `smiles-stale`), not one by one; the exports are checked against the manuals' syntax, not run in ORCA, Gaussian, Psi4 or NWChem; the four smoke runs were not repeated after BUG-123 (no page code changed: `src/generate.js` is untouched, only tests and the gate).
- RSI: about 75 minutes of gate time -> top loss: two whole-gate reruns caused by checks written against containers and counts (BUG-121, BUG-122) -> fix: assert on the named element (caption, `#prov-list`), done; next automation: none needed for counts (the gate already refuses a stale count before its baseline, in under a second, as it did for A8).

## Verification of BUG-113 to BUG-115 (2026-12-09)

Measured on this Mac, by Claude (the implementing agent).

- **Unit tests:** 102 of 102. **Docs:** `DOCS OK` (143 states, 102 tests, 141 mutants).
- **Generator gate:** `GENERATOR OK`; worst against CCCBDB bond 0.014 Å (CO2), angle 1.66° (ethanol); 108 drawn, 18 refused, as locked.
- **Layout smoke, each theme:** kr-seoul, kr-neon, kr-gingham, kr-holo: `LAYOUT OK: 0 problems in 149 page states` each.
- **The whole mutation gate (`tools/mutants.py --jobs 4`, every mutant):** first run 140 of 141 (F46 survived, see BUG-114); after F46 was retargeted, `MUTANTS OK: 141 of 141 killed` (483 s). The new and changed mutants killed by their own states: A1 (stale-answer), A8 (smiles-stale), C4 (not-found), C22 (generate-here-refused), F58 (smiles-refused-cs2), F46 (reflow-320-wide-font).

RSI: about 9 min per whole mutation gate -> top loss: running only the new mutants in 0.5.0 hid two count collisions until the coordinator ran the whole gate -> fix: the whole gate before reporting a change-set done.

## Verification of the BUG-106 fix, patch OCL-1 (2026-12-09)

Measured on this Mac after the patch, by Claude (the implementing agent).

- **Root cause proven** with a traced copy of the package's debug build: CO2's oxygens typed 32, C=O r0 1.405 Å / kb 5.129 (empirical rule), stretch energy 35.00 kcal/mol per bond at 1.163 Å; patched: typed 7, r0 1.176 Å / kb 14.916 (row 4-7), 0.18 kcal/mol. Linear O-C-O bend term in place both times (theta0 180°). N2 is unchanged (42-42, no row, r0 1.46 Å).
- **Generator gate:** `GENERATOR OK`. Worst against CCCBDB: water bond 0.011 Å / angle 0.50°, ammonia 0.007 / 0.67, methane 0.005 / 0.00, carbon dioxide 0.014 / 0.00 (was refused), ethanol 0.011 / 1.66. Fixed set relocked: 108 drawn, 18 refused (was 107 and 19): CO2 now drawn; CS2, SO2, N2 and cyanogen still refused by the cross-check (no MMFF94 bond parameter).
- **Unit tests:** 102 of 102 pass. The new "patch OCL-1" test fails on the unpatched file (18 of 19 in tests/generate.test.mjs).
- **Docs:** `DOCS OK` (141 states, 102 tests, 138 mutants). `tools/vendor_openchemlib.sh PACKAGE_DIR` rebuilds the patched file byte for byte.
- **Layout smoke, each theme:** kr-seoul, kr-neon, kr-gingham, kr-holo: `LAYOUT OK: 0 problems in 147 page states` each. The new state `smiles-co2` fails on the unpatched build (3 failures: provenance, 7 atoms not 3, address) and passes patched.
- **Mutants F47 to F57:** `MUTANTS OK: 11 of 11 killed` (161 s); F57 reverts the patch and is killed by the unit test.

RSI: about 60 s per generator gate -> top loss: the first diagnosis blamed "linear and cumulated groups" as one defect when it was one typing bug plus four parameter gaps -> fix: the trace prints types and parameters per bond, so each refusal now has its own cause on record.

## Verification of 0.5.0 (2026-12-09, ITER-009)

Measured on this Mac after the last change, by Claude (the implementing agent).

- **Unit tests:** 101 of 101 pass (83 at 0.4.0).
- **Docs:** `DOCS OK` (16 counts: 140 states, 101 tests, 137 mutants; the offline copy 34 files). Planted defects: README saying 108 drawn fails, index.html without `worker-src` fails.
- **Layout smoke, each theme (`--smoke --jobs 4 --theme`):** Seoul, Neon, Gingham, Holo: `LAYOUT OK: 0 problems in 146 page states` each. Not run: the full check, WebKit and Firefox smoke runs, the injected defects.
- **Mutants F47 to F56:** `MUTANTS OK: 10 of 10 killed` (314 s, 4 at a time); 7 by unit tests, 3 by page states (smiles-ethanol twice, smiles-cancel). The full mutation gate (137) was not run.
- **Generator gate (`node tools/check_generator.mjs`):** FAIL, 1 failure: carbon dioxide refused (BUG-106). Water, ammonia, methane and ethanol within 0.05 Å and 3°: worst bond 0.011 Å, worst angle 1.66°. Fixed set: 107 drawn, 19 refused, all as locked; every drawn one gave identical coordinates twice. Planted defects: the bond cross-check off gives 8 failures (CO2, CS2, cyanogen and tetrahedrane drawn; counts 111 and 15); an unseeded conformer fails determinism on every molecule.
- **By eye:** the provenance card after Generate here on caffeine, Seoul at 1440 px and Neon at 390 px.

RSI (0.5.0): about 60 s per generator gate run and 150 s per smoke run -> top loss: the fixed set's first run refused 41 of 125 SMILES, most of them right shapes judged by a ring-blind audit (BUG-110), found only because every refusal was read -> fix: the locked set now makes any change in what is drawn or refused fail the gate.

## Verification of 0.4.0 (2026-12-04, ITER-008)

Measured on this Mac (8 cores) after the last change.

- **Unit tests:** 69 pass, 0 fail (58 at 0.3.0).
- **Full check:** `LAYOUT OK: 0 problems in 3710 page states (36 theme x font x size combinations, 100 states and 3 statement pages each, plus offline and touch; chromium)`, 496 s with 4 jobs (0.3.0: 2,772 states, 333 s).
- **WebKit smoke:** `LAYOUT OK: 0 problems in 103 page states`, 100 s. Not run there, with the reason printed: the pixel-ratio state, forced colours; not asserted: focus after a mouse click, the clipboard read-back.
- **`--slow`, five full smoke runs in a row on the final code:** 5 of 5 `LAYOUT OK` (272, 273, 278, 290, 321 s). Earlier rounds: before the full-page capture was tiled by size, zoom-200 failed 5 of 5 (BUG-062); one round passed 4 of 5, and its fifth run failed once in back-button (a click on iron waited 60 s, the run took 549 s instead of about 320). That failure did not come back in 8 runs of the two Back states alone or in the 10 full runs after it; its cause is not known. The check now prints the last line of Playwright's call log with such a failure, so a repeat says why.
- **Mutation gate:** 81 of 81 killed (831 s, 4 at a time). Two mutants (N8, N15) had to be rewritten for 0.4.0's code, which the gate refused to run without (it errors when a mutant's text is gone).
- **Injected defects:** `MOL_INJECT_DEFECT=1` and `=2` both report what they must (256 s and 268 s).
- **`tools/gates.sh`:** 10 of 11 in 2,035 s. The one that fails is the Firefox smoke run: Firefox could not start in this sandbox ("sandbox_extension_issue_file_to_process … Operation not permitted", then a 90 s launch timeout). To get the result, run outside the sandbox: `python3.13 tools/check_layout.py --smoke --browser firefox`, or read the "Firefox and WebKit smoke" job in CI. The offline-rebuild gate now compares with a copy of `data/` taken just before, not with git's index, so it means the same before a commit as after.

**Final verification of 0.4.0 (2026-12-09, after BUG-095 to BUG-105), Claude's own runs:**
- Unit tests 83 of 83; `DOCS OK` (129 states, 83 tests, 127 mutants).
- MacBook `tools/gates.sh`: 10 of 11 in 2,544 s. Full check `LAYOUT OK: 0 problems in 4755 page states`; WebKit smoke OK; injected defects 1 and 2 OK; `MUTANTS OK: 127 of 127 killed` (553 s). Firefox cannot start in this Mac's sandbox (as above).
- Ashley PC (`pcgates`): Firefox smoke 0 problems in 133 page states, WebKit smoke 0 in 133, Chromium full 0 in 4,755 with 6 workers. A first full run with 10 workers failed 333 states, every one cascading from `net::ERR_ADDRESS_IN_USE` (Windows ran out of local ports with 10 browsers and their servers); with 6 workers it passed. Use 6 workers on that machine.
- Claude looked at the fixed states' screenshots: tables whole at 320 px in OpenDyslexic, labels on dark badges, the floor page without empty boxes.

RSI (0.4.0): about 2,035 s per gate pass (0.3.0: 1,189 s) for 34% more page states, two more engines' runs and 15 more mutants -> top loss: the mutation gate (831 s), each mutant a full smoke run -> fix: none yet; candidate is running each mutant only against the states that read its file, which needs a map from source to state that does not exist.

## Bugs

### BUG-001: the built-in shelf cut a row of chips in half

- **Root cause:** the shelf of built-in compounds had a fixed height and scrolled inside itself, so a row of chips was cut in half at the bottom edge.
- **Fix:** a collapsible list. It shows 8 chips, and "Show all N" opens the rest.
- **Caught by:** the "content cut off inside" check in `tools/check_layout.py`. `MOL_INJECT_DEFECT=1` puts the defect back to prove the check still fails on it.

### BUG-002: periodic-table cells ran out of their columns at 768 px

- **Root cause:** each cell had `aspect-ratio` plus a `min-height`, so at 768 px the cell grew wider than its grid column.
- **Fix:** removed `aspect-ratio` and set `min-width: 0` on the cells.
- **Caught by:** "control runs out of its box".

### BUG-003: a space-filling crystal spilled past the stage edge

- **Root cause:** changing the drawing style rebuilt the model without refitting the camera, so the bigger space-filling spheres ran past the edge of the stage.
- **Fix:** `Viewer.rebuild()` refits the view and keeps the camera angle.
- **Caught by:** `touchesEdge` in the 3D stats ("3D model touches the edge of its stage").

### BUG-004: a gloss layer washed out the text (old noir theme, since replaced)

- **Root cause:** a gloss layer over each card washed out headings to 1.4:1 and table text to 2 to 4:1. The CSS colours looked fine. Only the painted pixels showed it.
- **Fix:** the gloss layer was removed with the theme.
- **Caught by:** the pixel contrast test, which measures text against a screenshot. `MOL_INJECT_DEFECT=1` puts a haze back to prove it.

### BUG-005: the nucleus drew as a spiral worm

- **Root cause:** the nucleus particles were placed with golden-angle points along a line through the ball, which drew a spiral.
- **Fix:** R3 low-discrepancy points spread through a ball (`ballPoints` in `src/chem.js`).

### BUG-006: reduced motion made the contrast check flaky

- **Root cause:** the reduced-motion rule `transition-duration: .01ms` on `*` turned every colour change into a one-frame transition. A computed colour could lag what was painted, so the check reported 13 to 15 false contrast failures that changed from run to run.
- **Fix:** `transition: none` in the reduced-motion block. `settle()` in the check now also waits for running animations to finish.

### BUG-007: the contrast test mistook heavy type for its background

- **Root cause:** the contrast test took the median pixel of a text box as the background. Black Han Sans covers over half of its box, so the median pixel was the ink itself. That gave 3,724 false failures.
- **Fix:** the test now uses the contrast that at least a quarter of the box reaches.

### BUG-008: the Gingham ribbon slid over "Build it"

- **Symptom:** the layout check reported `low contrast: button.btn "Build it"` 14 times, all in Gingham Sticker: 2.81:1 at 768 px, 4.08:1 at 1440 px and 4.19:1 at 390 px. It only failed in the states that leave the page scrolled down after an earlier state (not found, offline, a formula that does not compile, no match).
- **Root cause:** not the button colours. The button paints `#b0124f` under white, which is 6.9:1. The Gingham ribbon (`body::before`) was `position: fixed` at the top of the window with `z-index: 60`. When the page was scrolled so the button sat at the top of the window, the ribbon's stripes covered the top of the text. It covered any other text scrolled under it in the same way. The planner's first guess (the theme tokens) was checked and ruled out by measuring the pixels.
- **Fix:** the ribbon is `position: absolute`, at the top of the page. It scrolls away with the page and never covers content. `styles.css`, the Gingham ribbon rule.
- **After:** "Build it" measures 6.90:1 painted in every state and screen size.
- **Caught by:** the pixel contrast test.

### BUG-009: the formula in the matches heading would be upper-cased

- **Root cause:** `.same-f`, the formula inside "2 matches for C2H6O", had no style of its own. It inherited the heading's `text-transform: uppercase` and letter spacing. Upper-casing a formula changes its meaning: `Co` (cobalt) becomes `CO` (carbon monoxide).
- **Fix:** `.same-f` sets `text-transform: none`, no letter spacing, the mono font, and styles its subscripts like `.formula sub`.

### BUG-010: the search placeholder was cut off on phones

- **Root cause:** "C2H6O, H2O, caffeine, iron…" measured 227 px (Lexend) and 218 px (Atkinson) in a field with 186 px between its paddings at 390 px wide. Less than that is really free: Chromium keeps room inside the field for the datalist picker (`list="known"`).
- **First try, wrong:** "C2H6O, water, iron…" (161 px by canvas measurement) still showed as "C2H6O, water, iror" in the 390 px screenshot. Measuring text width against the padding box missed the picker's room.
- **Fix:** "C2H6O, salt, iron": a formula, a name and an element. Checked by rendering the field at 390 px in all three fonts and looking at each one, not by arithmetic.
- **Lesson:** for text inside a form control, measure by rendering, not by the box size.

### BUG-011: the title's focus ring struck through the kicker

- **Found by:** looking at the screenshots (long-name, flat-salt, formula states, every theme and width). No check measures it: an outline is not text.
- **Root cause:** after a search the title takes focus, and keyboard focus shows a 3px ring. `#title` had `outline-offset: 4px` and the kicker sat right above it, so the ring ran through "COMPOUND".
- **Fix:** `outline-offset: 2px` on `#title` and 6px of room under `.lab-name .kicker`.

### BUG-012: long chemical names broke mid-word in the title

- **Found by:** looking at the 390 px screenshot of the long-name lookup: "(4-hydroxyphenyl)propano" / "ic acid".
- **Root cause:** a name like "(4-hydroxyphenyl)propanoic" has no break chance after the bracket, so `overflow-wrap: anywhere` had to split it mid-word.
- **Fix:** `breakable()` in `src/app.js` puts a `<wbr>` after each `)`, `]` and comma in the title. The text is unchanged; the name now wraps at the bracket.

### BUG-013: the check's mock showed table salt as copper sulfate, and nothing noticed

- **Symptom:** in the check, a search for `CuSO4·5H2O` drew one sodium and one chlorine atom ("ClNa") under "One match for CuH10O9S". It passed, because the state expected 2 atoms.
- **Root cause:** two gaps. The check's stand-in PubChem answered CID 24463 with the sodium chloride drawing. And neither the check nor the app compared the drawn formula with the typed composition, so a wrong drawing from PubChem itself would have been shown too.
- **Fix:**
  - The mock serves PubChem's real flat record, `tools/cache/2d-cid-24463.sdf` (PubChem has no 3D record for it: a 404). It has all 21 atoms: Cu 1, H 10, O 9, S 1. The state expects 21.
  - The check: for every composition state, the formula under the name must have the same atoms as the "matches for" heading.
  - The app: `pick()` in `src/app.js` compares the drawing's Hill formula with the composition before showing it, whether fetched or stored. A drawing that differs is not shown or stored; `#msg` says so, and what was on screen stays.
- **Proof the check bites:** with the mock pointed back at the sodium chloride drawing, the app refuses it (`PubChem's drawing of copper sulfate pentahydrate has the atoms ClNa, not CuH10O9S, so it is not shown.`) and the state fails. With the app's guard also turned off, the new assertion fails: `shows a molecule with the atoms ClNa under "matches for CuH10O9S"`. Both changes were put back.

### BUG-014: names mixed two styles of capitals

- **Root cause:** built-in names are lower case ("ethanol"), but PubChem titles arrive in title case ("Dimethyl Ether", "D-Glucose", "Beta-D-Fructopyranose"). Both went into the chips, the title, "Your lookups" and the address.
- **Fix:** `plainCase()` in `src/chem.js` lowers a word that is one capital and then lower case: three letters or more, or two letters that are not an element symbol ("An" becomes "an", "Co" is kept). Single letters (the D in D-glucose), all-capital tokens (TNT, III) and inner capitals stay. It is applied once, where PubChem's formula search results enter the app (`sameFormula()`). Everything after that uses the plain name. A link with the old casing still finds its molecule, because names are compared after `normalise()`.
- **Not migrated:** formula searches already stored in a browser (`f:` keys) keep the old casing. Nothing has been released, so none exist outside testing.

### BUG-015: "Expected to be a Gas"

- **Root cause:** PubChem's periodic table writes the state of the heaviest elements as "Expected to be a Gas" or "Expected to be a Solid", and `tools/build_data.py` copied it as is.
- **Fix:** `plain_state()` in `tools/build_data.py` lower-cases everything after the first letter. Rebuilt with `--offline`. Only the `state` field changed, in 9 elements (Ds, Rg, Cn, Nh, Fl, Mc, Lv, Ts, Og). `data/library.json` and `data/lattices.json` are byte-identical to before.

### BUG-016: mixture records offered as isomers

- **Found by:** the planner's live test against real PubChem. The check could not see it: its stand-in PubChem had no mixture rows.
- **Symptom:** typing `C3H8O` offered 7 molecules: isopropanol, 1-propanol and methoxyethane (the three real isomers), then "cyclopropane--water (1/1)", "water propylene" and "hydrogen acetone", and "methanidyl(dimethyl)oxidanium". The note under them called all 7 isomers.
- **Root cause:** a PubChem formula search matches any record whose atoms add up to the formula, including mixtures of two separate molecules. The app asked only for the title, charge and isotope count, so it could not tell a mixture from a molecule.
- **Fix:** the search also asks for `CovalentUnitCount`. `pickCandidates()` in `src/chem.js` does all the row filtering that `sameFormula()` did, plus one rule: when at least one record is a single unit, every record with more than one unit is left out. With no single unit at all (salts such as ClNa, 2 units; hydrates such as CuH10O9S, 7 units) they are kept. The rule runs before the cap of 8, so mixtures cannot push isomers out. A record without the field counts as one unit. "Methanidyl(dimethyl)oxidanium" is one unit and stays.
- **Stored searches:** saved under `f2:<formula>` now, so lists saved before the fix (`f:`) are ignored. `names()` in `src/store.js` skips every `f`, `f2`, ... key.
- **Fixture:** `tools/cache/formula-C3H8O.json` is PubChem's real response (2026-12-04, 60 rows). The three mixtures have 2 units each; 4 of the 60 rows survive. The unit tests run `pickCandidates()` on it. The check's mock gives every row a unit count and has one constructed mixture row under C2H6O; `formula-isomers` still shows exactly 2.

### BUG-017: the check could read a page before a name lookup had answered

- **Symptom:** one full run in round 3 failed once: `kr-gingham/atkinson/390x844/flat-salt-lookup: 3D model has 24 atoms, expected 2`. The 24 atoms were the caffeine from the state before. The three full runs before it passed.
- **Root cause:** a check fault. After pressing Enter, the check waited until `#msg` no longer ended with "…". A name lookup first reads the browser's store and only then says "Asking PubChem…", so in that gap the old message passed the wait and the check measured the previous molecule.
- **Fix:** the search form carries `aria-busy="true"` while a typed search runs (`src/app.js`, the submit handler), which also tells screen readers the answer is coming. The check waits for it to clear as well as for the message. Stricter, not looser.

### BUG-018: the layout check counted the model, not the picture

- **Problem:** 12 of 14 deliberate mistakes passed the unit tests and the layout check, among them every nucleon drawn as a proton, caffeine drawn as one sphere, double bonds drawn single, labels never drawn and the two drawing styles swapped. The README said the check caught "the wrong number of atoms"; it could not.
- **Root cause:** `Viewer.stats()` reported `atoms` and `bonds` from the model object the app handed to the viewer, so it agreed with the app whatever was drawn. The check never read `stats.labels`, `stats.style` or the bond count.
- **Fix:** `stats()` in `src/viewer.js` counts the scene under `this.root`: the instance count of every sphere mesh, each nucleon's instance colour (proton or neutron), the electron instances, the stick instances, the label sprites and the style the structure was built in. The model's numbers are kept apart under `model`. `tools/check_layout.py` asserts, in every state: spheres = atoms (and = the state's expected count); in the atom view protons = Z, electrons = Z and neutrons as worked out from `data/elements.json` by the check itself; sticks = 2 x the sum of bond orders in ball and stick and none in space filling, with the style read from the page's own buttons; one label per atom when the Labels button is pressed. New states: carbon dioxide (8 sticks for 2 double bonds), caffeine in space filling and with labels, the hydrogen atom.
- **Prevention:** the mutation gate (ITER-005). Every mutant of the viewer (V1 to V5) and of the counts themselves (N15, N16) is killed.

### BUG-019: typing "constructor" crashed the page

- **Problem:** typing `constructor`, `toString`, `__proto__`, `hasOwnProperty` or `valueOf` threw an error; the links `#e=constructor`, `#c=__proto__` and `#e=toString` left the title at "Loading…".
- **Root cause:** the element and compound tables (`S.by`, `S.byName`, `S.library.compounds`) were plain objects, so `S.by['constructor']` found `Object`'s constructor and the app treated it as an element.
- **Fix:** the three tables are made with `Object.create(null)` in `src/app.js` (compounds are copied into `S.compounds`), and `molarMass()` and `describe()` in `src/chem.js` look symbols up with `Object.hasOwn` (`own()`). `hillFormula()` and `parseFormula()` count into prototype-free objects too.
- **Prevention:** unit test "lookups by typed text find only real entries"; layout states `proto-typed`, `proto-element-link`, `proto-compound-link`. Any page error fails the check.

### BUG-020: stuck pages: "Loading…" for good, and the skip link replaced the molecule

- **Problem:** four ways to a stuck or wrong page. A first link that found nothing (`#c=nothingium`, `#f=Xe9`, or PubChem offline) left "Loading…" for good. A failed first route could never recover, because `hashchange` was only listened to after the first route finished. The skip link ("Skip to the 3D viewer", `#view`) fired `hashchange`, and `route()` fell through to water, replacing what was shown. A data file that failed to load left "Loading…" with no message.
- **Root cause:** `route()` treated every address without a known key as "show water", and `start()` had no error handling.
- **Fix:** in `src/app.js`, `start()` listens to `hashchange` before the first route, and catches a failed data load: the title says "Molecule Lab could not start" and `#msg` says why in a plain sentence. `route()` handles `e`, `f` and `c` each with its own message, leaves the page alone for an address with none of them, catches any error, and when a route ends with nothing on screen it shows water and keeps the message.
- **Prevention:** layout states `bad-first-link`, `skip-link`, `data-blocked` (with `data/library.json` refused) and the two prototype links; mutant N7.

### BUG-021: one candidate without a drawing hid every other match

- **Problem:** when PubChem had no drawing for the first molecule of a composition, or its drawing had other atoms, `pick()` stopped there: the strip of matches was never shown and the page stayed on the previous molecule, though the second match was fine.
- **Root cause:** `pick()` tried exactly one candidate.
- **Fix:** `compose()` calls `pick()` with `onward`: candidates are tried in order (then the ones before the wanted one) until one can be drawn, and the message names each one passed over ("PubChem has no drawing for ethanethiol." and the BUG-013 refusal). It stops early only when PubChem cannot be reached. A click on one chip still tries only that one. `drawingOf()` returns either the model or the reason.
- **Prevention:** layout states `formula-refused` and `formula-refused-click` on a constructed C2H6S search (no drawing, a caffeine drawing, then a correct one). They also kill mutant A3, the BUG-013 guard, in the normal run, which no state did before. Mutant N11.

### BUG-022: a formula could ask for 10^20 atoms or freeze the page

- **Problem:** `((((C9999)9999)9999)9999)9999` compiled to about 10^20 atoms, and 20,000 opening brackets in a link froze the page in recursion.
- **Root cause:** `parseFormula()` had no limits. The search box has `maxlength=120`, but links do not.
- **Fix:** `parseFormula()` in `src/chem.js` refuses more than 200 characters before any work, brackets more than 10 deep, and more than 10,000 atoms (checked as counts grow, so the big numbers are never built), each with a plain message. `FORMULA_LIMITS` holds the three numbers.
- **Prevention:** unit test "parseFormula: limits on length, bracket depth and atom count"; mutants N1 to N3.

### BUG-023: answers from PubChem were trusted as they came

- **Problem:** a structure file with no atoms, a coordinate that is not a number, a bond to an atom that is not there or an unknown element symbol was drawn or crashed the page. Messages showed raw exception text ("Could not reach PubChem (Cannot read properties of undefined…)") and called every failure "could not reach". A request PubChem never answered left the search busy for good. Three quick Enters sent 6 requests.
- **Root cause:** `parseSDF()` read fields without checking them, `fetch` had no timeout or retry, the error text was pasted into the message, and nothing shared identical requests.
- **Fix:** `parseSDF(text, known)` in `src/chem.js` throws `BadRecord` on zero atoms, a non-finite coordinate, a bond index out of range or to itself, a bond order that is not a whole number, a record cut short, or an element symbol not in the table; `checkModel()` holds those rules. `pickCandidates()` drops a row without a whole-number CID, so nothing odd reaches a PubChem address. In `src/app.js`, every PubChem request goes through `pug()`: a 15 s timeout (`AbortSignal.timeout`), up to two retries after a jittered wait on a timeout or a 503, and one shared request for identical asks already in flight. Failures are `Unreachable` ("Could not reach PubChem") or `Unreadable` ("PubChem's answer … could not be read"); no message carries exception text. The search form's `aria-busy` clears in a `finally`, after a caught error too.
- **Prevention:** unit tests for each refused record and for `checkModel()`/`checkCandidates()`; layout states `retry-503`, `timeout` and `shared-requests`, which count the requests that reach the stand-in PubChem; mutants N4 to N6 and N8 to N10.

### BUG-024: the browser's store kept what it should not, and could not forget what it kept

- **Problem:** rows of an older format (the `f:` lists of 0.1.0, BUG-016) stayed in the store for good. A stored model was shown without being checked. "Forget these" was hidden whenever only formula searches were stored, so they could never be removed. A formula search did not refresh "Your lookups" when it stored its list.
- **Root cause:** rows carried no version; `store.get()` returned whatever it found; the shelf showed only when there were names; `sameFormula()` stored without redrawing the shelf.
- **Fix:** in `src/store.js` every row carries `v: SCHEMA` (2). When the store opens, every row of another schema is deleted. `get(key, check)` deletes and ignores a row whose schema is wrong or whose model fails `check` (`checkModel` for compounds, `checkCandidates` for formula lists). `count()` counts both kinds. In `src/app.js` the shelf shows whenever anything is kept; the control reads "forget all" (its accessible name says "compounds and formula searches"), and with only formula searches kept a line says so. `sameFormula()` redraws the shelf after storing.
- **Prevention:** layout states `stored-rows` (old rows and a broken current row are seeded, then the store is read back directly from IndexedDB) and `forget-formula-only`; mutants N12 to N14.

### BUG-025: the data build was not reproducible, and the tools were not pinned

- **Problem:** `tools/build_data.py` stamped `data/*.json` with today's date, so an `--offline` rebuild differed by day and by time zone. Nothing recorded where each cached file came from or when. The vendored three.js files had no checksums, the check's Python packages no pinned versions, and the check always asked Chromium for Metal, which only exists on macOS.
- **Root cause:** `time.strftime("%Y-%m-%d")` at build time; no manifest; no checksum file.
- **Fix:** `tools/cache/MANIFEST.json` lists every cached file with its source URL, sha256 and retrieval day. For the 46 files already there the day is that of the commit that added them, marked "retrieved on or before". The build checks every cached file's sha256 and takes the stamp from the latest retrieval day it read; a fresh fetch records its UTC day. The ASE version behind `tools/ase_reference_states.json` is "not recorded": the repo's notes do not say which release the values came from. The unused `tools/cache/3d-nitrogen-dioxide.sdf` was removed. `vendor/SHA256SUMS` and `tools/vendor_three.sh` (which says how vendor/ was made from three@0.187.0 and checks it, without downloading). `tools/requirements-check.txt` pins Playwright 1.60.0 and Pillow 12.1.1. `check_layout.py` uses Metal on macOS and SwiftShader elsewhere.
- **Prevention:** `tools/gates.sh` and the CI workflow rebuild offline and run `git diff --exit-code data/`, and check `vendor/SHA256SUMS`. Proved here: byte-identical under `TZ=Etc/GMT+12` and `TZ=Etc/GMT-14`.

### BUG-026: the nucleus was an average, not an atom (A7)

- **Problem:** the atom view drew Z protons and round(average mass) − Z neutrons. For 12 elements that nuclide does not exist in nature (mercury showed 121 neutrons; no natural mercury atom has them), and for the 34 elements with no standard atomic weight it was a number from an isotope's mass to 9 digits.
- **Root cause:** `neutronsAverage()` in `src/chem.js` rounded the atomic weight; nothing said which isotope a nucleus is.
- **Fix:** `tools/fetch_reference.py` reads CIAAW's isotopic compositions 2024 and its list of radioactive elements into `tools/reference/isotopes.json`: the most abundant natural isotope, or the longest-lived of those CIAAW lists by stated half-life. The build stores `isotope {A, kind, abundance}` per element and asserts Z ≤ A ≤ 3Z and that a "most common" A is a natural isotope. `isotopeOf()` replaces `neutronsAverage()`; the facts say "122 (most common isotope, mercury-202)" or "longest-lived isotope".
- **Prevention:** unit test A7; `check_layout.py` works out the expected neutrons from `isotope.A` itself (`mercury-no-form` expects 80 + 122, `atomic-number` iron 26 + 30); mutant B1.

### BUG-027: atomic weights were PubChem's, without their kind or precision (A9, A18)

- **Problem:** weights were not the 2024 values (Zr, Gd, Lu revised), the 14 elements whose weight is an interval showed one value with no word about it, and radioactive elements showed an isotope mass to 9 digits as "Atomic mass". Molar masses always had 2 decimals (PbO 223.00, though lead is known to 0.1).
- **Root cause:** the build copied PubChem's `AtomicMass` column as it came.
- **Fix:** `tools/reference/atomic_weights.json` from CIAAW's abridged and standard atomic weights 2024 (Prohaska et al. 2022): value, uncertainty, interval for 14 elements, mass numbers and half-lives for 34. The build writes `massKind` (standard, interval, mass-number), `massText` ("[209]") and `massDecimals`. `molarMassText()` rounds to the least precise weight used, at most 2 decimals, and says "about" when a mass number or isotope label is used. A note gives the interval.
- **Prevention:** unit tests A9 and A18; build assertions that every element has a weight or a bracketed mass number.

### BUG-028: configurations: lawrencium wrong, and three ways of writing one (A8, A30)

- **Problem:** lawrencium showed PubChem's [Rn]5f14 6d1 7s2; NIST gives 7p1. Configurations were written in mixed order and spacing.
- **Root cause:** PubChem's text was shown unchecked and unnormalised.
- **Fix:** one cited override from the NIST Atomic Spectra Database (`tools/reference/configurations.json`, a single fact, no table copied). `normal_config()` writes every configuration in filling (Madelung) order with single spaces: `[Ar] 4s2 3d6`, `[Rn] 7s2 5f14 7p1`. Elements 109 to 118 carry a note that the configuration is calculated or predicted.
- **Prevention:** unit tests A8 and A30; a build assertion on lawrencium's shells (2, 8, 18, 32, 32, 8, 3).

### BUG-029: crystals drawn from values that do not match the element (A3, A4, A12, A13, A19, A20, A28, A29)

- **Problem:** carbon's view was diamond, though graphite is carbon at room temperature. Selenium and tellurium were drawn as close-packed metals (they are spiral chains), lanthanum, praseodymium and neodymium as plain hcp. Sodium, rubidium and caesium cells gave densities 3 to 6% off the listed values. Quartz and silica had no network view. Salt cell edges came from a Wikipedia table with trailing zeros dropped (6.6 for 6.600) and no temperature. Hexagonal crystals showed one edge; "bct" was not spelled out, and the "electrons are shared" note appeared for non-metals.
- **Root cause:** the lab could only draw five structure types from one edge, and nothing compared a drawn cell with the element's density.
- **Fix:** `tools/crystal.py` reads a CIF (cell, symmetry operators, sites) and expands one cell. `tools/fetch_reference.py` searches the Crystallography Open Database and chooses one record per crystal by a written rule (right space group, normal pressure, records outside 288 to 303 K dropped, a 1% median guard; prefer a stated temperature near 298 K and a stated uncertainty, else the Wyckoff record), kept in `tools/reference/crystals.json` with every candidate. `buildLattice()` has a `cell` type that tiles the cell and joins atoms within 1.15 times the shortest distance for each pair; `complete` adds the bonded neighbours just outside the block (every silicon shows its 4 oxygens). Graphite, quartz, selenium, tellurium and the double hexagonal lanthanides use it. The 8 salts and diamond take a, its uncertainty and temperature from their COD record, as text. Every drawn element crystal must give a density within 3% of the listed one or the build stops; sodium and rubidium now use COD cells, caesium has none that passes and is not drawn (the page says why). Hexagonal crystals show "a = …, c = …". The source line names the record and paper with a link, or says the ASE source states no temperature.
- **Prevention:** unit tests A3, A4, A12, A13, A19, A20, A28, A29; build assertions (density, graphite 3 neighbours, quartz Si 4 and O 2); layout states `quartz`, `graphite-carbon`, `selenium-chains`, `lanthanum-dhcp`; mutant B15 (a wrong hcp volume must stop the build).

### BUG-030: every ion was drawn the same size (A6)

- **Problem:** in a salt, sodium and chloride balls had the same radius, and the text said "atoms". A chloride ion is nearly twice as wide as a sodium ion.
- **Root cause:** the viewer had one radius table, the covalent one, and space filling was refused for salts because it would have been false.
- **Fix:** `tools/reference/ionic_radii.json` holds every row Shannon (1976) gives for each ion. The build takes the radius at the structure's coordination number (6 rock salt, 8 caesium chloride, 4 zinc blende), or the nearest listed one, and the page says when it had to (Cl⁻ in caesium chloride, S²⁻ in zinc blende). The viewer draws each ion at its radius, half size in ball and stick, full size in space filling, which salts now offer. Facts show the ions and their sizes; the text says "14 sodium ions and 13 chloride ions".
- **Prevention:** unit test A6; layout states `salt-ball-radii` and `salt-filled-radii`, which read each element's radius back from the drawn balls (`stats().drawn.radii`); mutants B2, B3, B4, B16.

### BUG-031: the words for a drawing did not match what it shows (A2, A5, A17, A27)

- **Problem:** any charge made a drawing "made of ions", so nitrobenzene and ozone were called salts. "Isomers" was said for any two records, including one molecule drawn twice. The built-in ozone and a typed "trioxygen" had different charges. An aromatic bond (order 4) was counted as a triple bond. Radicals were not mentioned.
- **Root cause:** the notes looked at single atoms, not at the pieces of the drawing; the formula search did not ask for connectivity; the build's SDF reader skipped `M  CHG`.
- **Fix:** `pieceFacts()` splits a drawing into pieces: "Made of ions" needs two charged pieces; formal charges inside a neutral piece, several neutral units, a metal drawn apart, and unpaired electrons (`M  RAD`) each get their own note. The formula search asks for `ConnectivitySMILES`; records with the same connectivity are merged, and "isomers" is said only for two or more single, uncharged molecules with different connectivity, otherwise "records with this composition". The build reads `M  CHG`, `M  ISO` and `M  RAD` as the page does. Order 4 counts as aromatic and draws one stick; an alternating ring gets a note that its electrons are shared evenly.
- **Prevention:** unit tests A2, A5, A17, A27; layout states `nitrobenzene` and `formula-isomers` (the stand-in PubChem now answers C6H12O6 with PubChem's real 60 rows); mutants A6, B5, B6, B7, V5.

### BUG-032: isotope labels and formula notation (A1, A10, A26)

- **Problem:** heavy water drew as plain water with water's mass. `2H2O` compiled to H4O2. `D2O` and `T2O` were "not element symbols" with no help. `•`, `⋅` and `∙` were refused as hydrate dots, and fractional hydrates, hyphens and `^` got generic errors. `h2o` found nothing, and `26` did not open iron.
- **Root cause:** `parseSDF()` ignored `M  ISO`; `parseFormula()` treated a leading number as a multiplier and knew only `·`, `.` and `*`.
- **Fix:** `parseSDF()` reads isotope labels into the atom; the formula is written with the mass number (²H₂O), the molar mass uses it and says "about", and a note explains the label. A leading number is a count of molecules: one is drawn and the message says so, and that a number in front is never a mass number here. D and T get a message naming deuterium or tritium and a button for heavy water. All five dots work; fractions, hyphens and `^` get specific messages. A lower-case formula is offered as its capitalised reading ("Did you mean H2O?"), and a whole number from 1 to 118 opens that element.
- **Prevention:** unit tests A1, A10, A26; layout states `heavy-water`, `formula-count`, `formula-lowercase`, `formula-deuterium`, `formula-hydrate-bullet`, `atomic-number`; mutants B9 to B11, B13, B14.

### BUG-033: Hill order shown as if it were the formula (A11)

- **Problem:** typing NaCl gave "compiles to ClNa"; built-in compounds showed CHNaO3 for baking soda and H2O4S for sulfuric acid.
- **Root cause:** Hill order is the search key, and it was also the only order the page wrote.
- **Fix:** a typed composition is shown as typed, with real subscripts. Built-in compounds carry a conventional formula in the library, checked against their atoms in the build. Other carbon-free binary compounds follow the Red Book 2005 element sequence (Table VI, IR-2.15.3.1; `tools/reference/element_sequence.json`); anything else in Hill order is labelled "Formula (Hill order)".
- **Prevention:** unit test A11; layout messages now read "CH3OCH3: 9 atoms, 46.07 g/mol (C2H6O in Hill order)"; the check's drawn-versus-typed test (6b) parses the typed text itself, dots and brackets included; mutant B8.

### BUG-034: element facts that were wrong or unlabelled (A14, A15, A16, A21 to A25)

- **Problem:** "As found in nature" for what is the standard state; "Group" holding the category; the nucleus "100,000 times smaller"; eight wrong discovery years (F, Al, Si, Ca, Ru, No, Rf, Bh) and "Ancient" where it is not; melting points for arsenic and carbon, which sublime, and for helium, which freezes only under pressure; aluminium's melting point not the ITS-90 value; gas densities without units or conditions; PubChem's "(predicted)" shown as a value; palladium's colour 5 hex digits and erbium without one.
- **Root cause:** PubChem's table was shown as it came, with labels written from memory.
- **Fix:** "The pure element" (at room temperature and normal pressure); separate Category, Group (1 to 18, none for the f-block) and Period rows; "tens of thousands of times smaller"; discovery years from the Wikipedia timeline with "first isolated" where it differs, and "Known since ancient times" only where the timeline dates it before AD 500; phase notes quoted from LANL and Wikipedia (`tools/reference/phase_notes.json`): arsenic and carbon "turn to gas at", helium needs 25 atm, aluminium 933.473 K; a build assertion that no melting point is above a boiling point without a note. Gas densities in g/L, with "at 0 °C and normal pressure" only when the value matches M / 22.414 L within 2% (all 11 do). Rf to Mt are "Expected to be solid". Colours from Jmol, PubChem's zero-padded where Jmol has none, asserted `#RRGGBB`, and the viewer falls back to grey on anything else. The noble-gas view says the atoms are drawn far closer than in the gas.
- **Prevention:** unit tests A14, A15, A16, A21 to A25.

### BUG-035: charge digits and negative zero (found by change-set A)

- **Problem:** `sup()` wrote plain digits for charges above 4 (`5⁺`), and `celsiusText()` printed "-0 °C" just below 273.15 K, with a hyphen for minus.
- **Root cause:** `sup()` mapped only a few charges; the Celsius value was rounded after the sign was chosen.
- **Fix:** `supDigits()` maps every digit to its superscript; `celsiusText()` rounds half away from zero, writes U+2212 for minus and never a negative zero.
- **Prevention:** unit test A30; mutant B12.

### BUG-036: the 3D picture had no name and could only be worked by hand gestures (B1, B3)

- **Problem:** the canvas was an image with no name, so a screen reader announced nothing. Turning needed a drag and zooming a pinch or the wheel; the hint promised gestures the device might not have.
- **Root cause:** the viewer was built for a mouse; the keyboard path existed but nothing else called it.
- **Fix:** the canvas is `role="img"`, named by a hidden "3D picture:" and the title (`aria-labelledby`), described by the description and the hint. Six native buttons under the stage (turn left and right, tilt up and down, zoom in and out, 44 px) call `Viewer.step()`, the keyboard's own code, and repeat while held (400 ms, then every 70 ms). The hint is written from `(any-pointer: fine)` and `(any-pointer: coarse)` and changes with them.
- **Prevention:** axe in every state; layout state `turn-buttons` (each button moves the camera and keeps focus; held for 0.9 s it turns at least 30 degrees); mutant C1.

### BUG-037: isomers read the same, and picking one destroyed focus (B2)

- **Problem:** ethanol and dimethyl ether had the same description (atom and bond counts). Picking the other match rebuilt the list, so focus fell to the page, and nothing was announced.
- **Root cause:** `describe()` counted; the list of matches was rebuilt on every draw.
- **Fix:** `joins()` in `src/chem.js` says what each atom other than hydrogen is bonded to; `describe()` includes it up to 10 such atoms (`JOINS_LIMIT`) and above that sums the bonds by kind, with every atom in a disclosure. The list is kept when the composition is the same and only `aria-current` moves; a status region says "Showing dimethyl ether, 2 of 2".
- **Prevention:** unit tests (ethanol and dimethyl ether differ; caffeine's summary and full list); layout state `formula-second-isomer` (focus stays on the button, the announcement, the description); mutants C2, C3.

### BUG-038: focus was lost, hidden or sent off-screen (B4, B5, B6, B18)

- **Problem:** the shown table cell looked focused when it was not; Enter on a table cell moved focus to the title off-screen; the block-size button at its limit was disabled, dropping focus; "forget all" removed the focused button; after a search on a phone the title sat above the viewport.
- **Root cause:** every draw moved focus to the title; limits used `disabled`; selection and focus shared one outline.
- **Fix:** focus moves only after a typed search that changed what is shown, after the final message, with `scroll-margin-top` and a scroll when the heading is not in view. Clicks keep focus and announce. Limits use `aria-disabled` and say why. Forget sends focus to the search box. After any of a person's own actions, the control they used is scrolled back into view if the redraw above it pushed it off screen (found by the full run: a click on neon in the table at 390 px with OpenDyslexic in Gingham Sticker). The shown cell has an inner ring (`aria-current`), focus a 3 px outline with a 2 px halo.
- **Prevention:** focus is asserted after every click, key and search in the check; state `table-enter` measures the outline and the inner ring at 3:1; `iron-crystal-3`, `forget-formula-only`; mutants C4, C11, C20.

### BUG-039: colour was the only cue (B7, B10)

- **Problem:** element categories and protons against neutrons differed only by colour, and Windows High Contrast erased the colours and every pressed state.
- **Root cause:** no second channel was designed; no forced-colours styles.
- **Fix:** a 7 px corner mark per category (`clip-path` shapes: circle, square, diamond, two triangles, plus, cross, hexagon, bar, star), the same mark in the legend; a "+" texture on protons and in the legend dot. An `@media (forced-colors: active)` block: current and pressed states in Highlight, categories and dots keep their colours with a CanvasText border, the stage stays dark with a border. Text sets `-webkit-text-fill-color` to the system colour it is painted in: Chrome forces `color` but reports the theme's fill colour (and paints it where `forced-color-adjust` is none), so axe measured Neon Usagi's light ink on white in forced colours (66 elements, found by the full run).
- **Prevention:** `tests/a11y.test.mjs` (10 distinct marks); check 5b (each category's drawn mark differs, the legend matches); the atom check counts marked protons; state `forced-colours`; mutants C5, C9, C15.

### BUG-040: dark atoms, shell rings and the cell outline below 3:1 against the stage (B8)

- **Problem:** iodine, bromine and nitrogen molecules reached 3:1 at 0% of their edge, iridium 16 to 19%, rubidium 25 to 33%; shell rings 14 to 70% and the cell outline 57% (measured on 0.2.0 by the new check).
- **Root cause:** element colours were drawn as they are, and rings and cell lines were thin translucent lines.
- **Fix:** a rim pass in the sphere and stick shaders (`onBeforeCompile`, a light colour mixed in at grazing angles), so element colours keep their meaning; rings and the cell outline are opaque tubes in light colours. Printing redraws with dark rims on white.
- **Prevention:** `picture_contrast()` in the check shoots the canvas with and without the picture and needs 90% of the edge at 3:1; states `rim-*`, `rings`, `cell-outline`, now 100% passing in all four themes; mutant C10.

### BUG-041: motion could not be stopped for good (B11, B26)

- **Problem:** the glyph background had no pause, the model's Motion was forgotten on reload, and a change of the system's reduced-motion setting was ignored until reload.
- **Fix:** one Motion control for both, saved as `ml-motion` and read in `src/boot.js` before the page draws; the system setting is the default and a live change is followed. Turning by key or button stops the spin, as a drag does.
- **Prevention:** `run_motion` in the check; mutant C6.

### BUG-042: errors and limits were not tied to the field (B15, B19, B27)

- **Problem:** a bad formula's position was computed then dropped and the field was not marked; Labels did nothing above 400 atoms without saying why; the search box cut long pastes silently.
- **Fix:** the formula is compiled before any request; the message names the character, the field gets `aria-invalid` and `aria-describedby="msg"`, and the fault is selected. Labels above 400 atoms is `aria-disabled` with a visible reason. The box takes 400 characters and says when that is reached.
- **Prevention:** states `formula-bad` (no request reaches PubChem, the selection) and `labels-limit` (a constructed 450-atom chain); mutants C12, C20.

### BUG-043: the viewer broke without WebGL, on a lost context, under the wheel and after zoom (B13, B14, B16, B21)

- **Problem:** without WebGL the dead canvas stayed focusable and its buttons toggled; a lost context left a blank stage; the stage captured the wheel and one-finger scrolling; the canvas kept its load-time pixel ratio.
- **Fix:** without WebGL the canvas and its controls are hidden and the skip link goes to the title. `webglcontextlost` shows a message and `webglcontextrestored` rebuilds the scene. The wheel zooms only with focus or Ctrl; touch uses `touch-action: pan-y` with two fingers to turn and pinch; the stage is capped at 70% of the viewport height. A `resolution` media query follows the pixel ratio (up to 2).
- **Prevention:** states `no-webgl`, `context-lost`, `wheel`, `pixel-ratio`, and the stage-height check; mutants C7, C17, C18, C19.

### BUG-044: the periodic table's keyboard model was thin (B17)

- **Problem:** no Home or End; the lanthanides and actinides were unreachable in reading order; names had no period or group; the scroller was always a tab stop.
- **Fix:** Home, End, Ctrl+Home, Ctrl+End; arrow keys jump from barium to lanthanum, lutetium to hafnium and back (and the same for the actinides); names carry period and group or "f-block"; the scroller is a tab stop only while it scrolls.
- **Prevention:** state `table-keys` (focus after each key); mutant C13.

### BUG-045: Back left the app (B20)

- **Root cause:** every selection replaced the history entry.
- **Fix:** a person's own picks push an entry, redraws replace; routing listens to `popstate`.
- **Prevention:** states `back-button`, `back-again`; mutant C14.

### BUG-046: printing gave a broken page (B22)

- **Fix:** an `@media print` block: white page, black text, no controls or background; the picture is redrawn at 1000 by 720 for paper (dark rims) into an image shown only in print, with the page's address.
- **Prevention:** state `print` (picture present and inked, white page, no control printed); mutant C8.

### BUG-047: smaller semantics, the skip link and the failed start (B28, and two left by change-sets A and B)

- **Problem:** an empty named list, `aria-label` on a paragraph, superscript charges read as digits, exclusive choices as toggles, "Show all" inside a heading, a new-tab link without warning. The skip link changed the address to `#view`, so a reload showed water. When the data could not load, a dead search form, table, chips and viewer buttons stayed.
- **Fix:** the legend is hidden when empty; the formula's name is a hidden span; charges carry words ("plus 1") for screen readers; the two views and two styles are native radio groups, the table and chips use `aria-current`; "Show all" sits beside its heading; new-tab links say "(opens in a new tab)". The skip link moves focus without navigating. A failed start shows the message and one Reload button and hides the rest.
- **Prevention:** axe in every state; states `skip-link` (address kept, focus on the picture) and `data-blocked` (only the message and Reload); mutant C16.

### BUG-048: two blind spots in the layout check (found by change-set C)

- **Problem:** the text checks counted the content of a closed `<details>` (Chrome keeps its boxes), and the painted-contrast measure failed a one-letter text node ("H" in H₂O) depending on where it fell on the pixel grid. A third, made while building this change-set and caught before it shipped: a state's clean-up steps ran before the contrast screenshot, so `no-webgl` was measured on the page after WebGL came back.
- **Root cause:** `shown()` looked only at display, visibility and opacity; the measured box was exactly the letter, which a dense letter can cover by a quarter.
- **Fix:** content of a closed `<details>` (other than its summary) is not shown; the measured box is widened by 2 px on each side; clean-up steps (`after`) run once every measurement and screenshot of the state is taken.
- **Prevention:** the `joins` disclosure is closed in every caffeine state; `MOL_INJECT_DEFECT=1` still reports the haze's low contrast.

### BUG-049: the check judged a picture before its answer had arrived (CI, 0.2.0)

- **Problem:** the CI run of 0.2.0 failed on 1 of 1,944 page states: after a click on the second isomer, `formula-second-isomer` found "ethanol" where "dimethyl ether" was expected. The app was right; the check looked too early.
- **Root cause:** a click on a "same composition" chip starts a fetch of that molecule's shape, and the page gave no signal that it was working: only a typed search set `aria-busy`. The check's click step waited for nothing at 0.2.0, and for two painted frames in the first draft of 0.3.0. Both are guesses at how long a fetch takes; on a slow runner the guess was wrong.
- **Why it was missed:** on the MacBook the answer always arrived within the two frames, so five local runs in a row were clean. The flake only showed on the Linux runner, about seven times slower per state.
- **Fix:** `byHand()` in `src/app.js` now owns one busy signal: the status line and the search form are `aria-busy` from the moment a person starts anything (a search, a pick from the strip, a chip) until its answer is shown. Screen readers gain the same thing the check does: the final answer, not each step. The check's click and key steps wait for that signal.
- **Prevention:** `formula-second-isomer` now holds the shape request back and asserts the status line is busy, and the check's idle test false, for as long as it is on its way; `pick-is-busy` asserts the signal is set in the same task as the click; mutant C21 (the signal never set) is killed. CI is split into four jobs side by side, since one job had reached 59 of its 90 minutes.

### BUG-050: one finger on the picture did not scroll the page (0.3.0's claim was false)

- **Problem:** 0.3.0's README and hint said "one finger scrolls the page" on a touch screen. It did not: a one-finger swipe on the picture moved neither the page nor the model.
- **Root cause:** three.js's OrbitControls sets `touch-action: none` on the canvas as an inline style when it is created (`vendor/OrbitControls.js:507`), which overrides the stylesheet's `pan-y`. The 0.3.0 check read the stylesheet's intent, not the computed value, and never swiped.
- **Fix:** `src/viewer.js` sets `canvas.style.touchAction = 'pan-y'` right after the controls are made, so the browser keeps vertical panning and the controls keep two-finger turn and pinch.
- **Prevention:** `run_touch` in the layout check reads the computed `touch-action` and, in Chromium, sends a real one-finger swipe over the picture through the DevTools protocol and asserts the page scrolled and the camera did not move. It failed on the unfixed code (both assertions).

### BUG-051: font subsets shipped under their upstream names, one of which its licence reserves (C17)

- **Problem:** 0.3.0 shipped Latin subsets of Lexend and Black Han Sans under their own family names, and OpenDyslexic files (version 0.920) that matched no upstream file.
- **Root cause:** the subsets were cut without reading each family's upstream licence; the copy Google Fonts ships of Black Han Sans has no Reserved Font Name line, the upstream one does ("Black Han Sans(검은고딕)"), and Lexend's reserves "RevReading Lexend". The OFL forbids a modified version (a subset is one) from using a reserved name. Nothing recorded where each file came from.
- **Fix:** the subsets were renamed to Molecule Lab Text and Molecule Lab Display with `tools/rename_font.mjs` (name table only; every other table keeps its bytes). OpenDyslexic was replaced by the upstream files, unchanged. Each family's upstream licence text is beside its files.
- **Prevention:** `fonts/SOURCES.md` records each file's source, version, glyph count, sha256 and licence, read from the files with `node tools/rename_font.mjs --names`. `sw.js` and `styles.css` name only the shipped files; the docs gate checks that every relative link resolves.

### BUG-052: regular-expression lookbehind in the page code (C11)

- **Problem:** `breakable()` in `src/app.js` and `typedParts()` in `src/chem.js` used a lookbehind (`(?<=...)`). A browser without lookbehind (Safari before 16.4) cannot parse the module at all, so nothing on the page would start, with no message.
- **Root cause:** the browser floor was never written down, so no check knew what syntax was allowed; and a module that fails to parse gives the page no chance to say why.
- **Fix:** both regular expressions were rewritten without lookbehind, with the same tokens (the character before a digit run is checked in code, as `typedParts` already did). `src/floor.js`, a classic script that runs even when the modules cannot, shows a message when the app did not start; `<noscript>` covers JavaScript switched off.
- **Prevention:** a unit test (`tests/share.test.mjs`) fails on any lookbehind in `src/`; it found the one in `chem.js` after `app.js` had been fixed by hand. The README states the floor (JavaScript modules, WebGL 2) and that older versions are not tested.

### BUG-053: documents that did not match the code (C14, C15)

- **Problem:** the README gave 78 page states (100 at 0.4.0), said a lookup sends "only the typed name or formula" (it also asks for a record's identifiers, and like every request shows PubChem the IP address and `Origin`), and said Firefox and Safari were not run at all. The credits link opened raw Markdown and left the app.
- **Root cause:** documents were edited by hand after the code, and no gate compared them.
- **Fix:** the README and the statements were corrected against the code. The credits, privacy and accessibility statements are pages (`tools/build_pages.py`, from their Markdown), styled and themed like the app, behind the same security policy.
- **Prevention:** `tools/check_docs.py` (a gate in `tools/gates.sh` and in CI's quick job) reads the README's counts, the PubChem property requests, the versions, relative links and README commands from the code and data and fails on any difference, and fails when a generated page is stale. It failed on the real stale count ("README says 78 ... give 100") before the README was fixed. (As first written this entry said it compared each documented PubChem request; it compared only the `property/…/JSON` ones. BUG-067.)

### BUG-054: "opens offline" with nothing to open it (C10)

- **Problem:** the README said lookups open offline next time, but the page itself (HTML, scripts, data, fonts) was never kept, so with no connection nothing loaded.
- **Root cause:** the claim described the IndexedDB store of lookups and forgot that the app shell is needed to read it.
- **Fix:** `sw.js`, a service worker: same-origin GET only, network first (a new version is used as soon as it is served), the shell cached under a versioned name, old caches deleted on activation. PubChem answers are never put in it.
- **Prevention:** `run_offline` in the layout check allows the service worker (every other state blocks it, so a cache can never stand in for the files under test), loads the page, goes offline, reloads, and asserts the lab and a statement page still open. The unit tests check that `sw.js`'s version matches `package.json`.

### BUG-055: security policy slack and a global in production (C24)

- **Problem:** the policy allowed `img-src blob:` though nothing used it, had no `form-action` and no referrer policy, and `window.molLab` (the check's handle on the viewer) existed for every visitor. (`data:` is used: the picture redrawn for printing is a PNG data URL, `printSheet` in `src/app.js`, so it stays.)
- **Root cause:** the policy was written once, broad, and never narrowed; the handle was added for the check without a condition.
- **Fix:** `img-src 'self' data:` (the print picture), `form-action 'self'`, `<meta name="referrer" content="no-referrer">`; `window.molLab` is defined only when `navigator.webdriver` is true (an automated browser).
- **Prevention:** `tests/a11y.test.mjs` already fails on inline script or style; the statement pages are written by `tools/build_pages.py` with the same policy, and `--check` keeps them so.

### BUG-056: a shared link lost its block size (found while building 0.4.0)

- **Problem:** in the first build of 0.4.0, opening `#e=Fe&v=form&b=3` after another state drew iron at 1 cell (9 atoms, not 91) and rewrote the address without `b=3`, in about one run in three.
- **Root cause:** the route drew the element at the default block size, which wrote the address, and only then applied the link's block size and drew again. Whether the second draw happened before the check looked depended on timing.
- **Fix:** the link's block size is held in `S.linkCells` and taken by the element or crystal selection itself, so the first and only draw uses it and the address is written once, right.
- **Prevention:** the `link-block` state (atom count from the scene, and the address) after `link-restores` in every combination.

### BUG-057: three blind spots in the layout check (found by change-set D)

- **Problem:** the full-screen state reported low contrast for page text hidden behind the full-screen picture; a checkbox inside a 44 px label was reported as a 22 px target; a state that opens a disclosure closed it when the previous state had left it open.
- **Root cause:** `shown()` did not know about the top layer; the target-size rule measured the input, not the label that is its target; the check's click step toggled instead of setting a state.
- **Fix:** content outside `document.fullscreenElement` is not shown; a checkbox in a label is measured as the label (at least 44 px) with the box itself at least 24 px; an `open` step opens a disclosure only if it is closed.
- **Prevention:** the `full-screen`, `builtin-only` and `measure-flat` states run in every combination.

### BUG-058: the motion check judged before the page had heard the change (CI, 0.3.0)

Reported by the planner as "BUG-050"; that number was already taken in this change-set (the touch-action defect), so it is logged here.

- **Problem:** the CI run of 0.3.0 failed in the mutation gate's baseline with "turning on Reduce motion in the system did not stop the page". It passed on the MacBook.
- **Root cause:** `run_motion` in `tools/check_layout.py` changed the setting, paused a guessed 100 to 600 ms (`wait_for_timeout`), and then measured 0.5 s of stillness. On the MacBook the page heard the change 22 to 24 ms later; with the CPU throttled 6 times and WebGL in software, 136 to 641 ms later (5 runs, page clock). When the page heard it after the pause, the 0.5 s window caught the background still moving. Six other steps paused and then judged in the same way (media, the wheel, a window resize, the text-spacing overrides, full screen, the touch swipe).
- **Why it was missed:** BUG-049 fixed the same class for clicks only; the other pauses were never measured against a slow machine, and the Mac is about seven times faster per state than the Linux runner.
- **The app side:** checked, and not at fault. Once `data-motion` is `off` the glyph field's queued frame returns before drawing (`loop()` reads `still()` first, `src/glyph-field.js`) and the viewer's queued frame does not advance (`frame()` reads `moving()`, `src/viewer.js`); the one still frame `start()` draws runs in the same task that sets the attribute. Measured: 0 frames and 0 turn in the 0.5 s after the signal, 10 of 10 runs, normal and slow. No trailing frame, so no app change.
- **Reproduced:** with `--slow` (below), the old step (200 ms pause, then judge) failed 1 of 10 runs on caffeine ("2 frames"), 0 of 10 on water (the page the check's motion run uses), and 0 of 20 at normal speed. `--smoke --extra=motion --slow` with the old waits passed 8 of 8 runs (3 with the CPU throttled only, 5 with WebGL in software as well): the failure is real but rare on this Mac.
- **Fix:** every pause before a judgement now waits on what the page sets: `data-motion` and the Motion button's `aria-pressed` (both set by `setMotion()` in one task), the emulated media matching and the print picture shown or hidden, the picture's drawing buffer matching the stage (`SIZED`), the page scrolled or the camera moved. A wait that never comes is capped (15 s, 60 s with `--slow`) and reported as the problem it is. Three timed pauses remain, each measuring time, each commented: the button held 0.9 s, the 120 ms the busy signal must hold, the 0.5 s of stillness; the 25 ms poll for a held request is a poll on the check's own side.
- **Prevention:** `--slow` (CPU throttled 6 times through the DevTools protocol, WebGL in software as on CI) and `--extra=NAME`, so the proof can be repeated: `--smoke --slow` five times in a row (results in ITER-008).

### BUG-059: in Safari a request that timed out was never retried (found by the WebKit run)

- **Problem:** in WebKit the `timeout` state saw 1 request for a PubChem lookup that never answers, not 3; a person on Safari got no retries, and "no connection" where the truth is "timed out".
- **Root cause:** `request()` in `src/app.js` decided "timed out" from the error's name. For a fetch aborted by `AbortSignal.timeout`, Chromium rejects with the `TimeoutError` itself; WebKit 26.4 rejects with an `AbortError` ("Fetch is aborted") while `signal.reason` is the `TimeoutError` (measured side by side, `cs-d/wkabort.py`).
- **Why it was missed:** only Chromium ran.
- **Fix:** "timed out" is read from the signal (`signal.aborted && signal.reason.name === 'TimeoutError'`) as well as from the error.
- **Prevention:** the `timeout` state in the WebKit smoke run.

### BUG-060: the Theme and Font menus were 26 pixels tall in Safari (found by the WebKit run)

- **Problem:** WebKit drew both `<select>` menus 26 px tall on every page, under the 44 px target the page holds itself to (and the check's minimum).
- **Root cause:** WebKit draws a native menu control and ignores `min-height` on it (computed 18 px, not the stylesheet's 40 px).
- **Fix:** `appearance: none` and an arrow drawn with two gradients in the ink colour, so the menu takes the page's own size in every engine; under forced colours (which drop gradient backgrounds) the system's own menu comes back.
- **Prevention:** the target-size rule in the WebKit smoke run, in every state and statement page.

### BUG-061: in Safari, Enter did not search for a name in the suggestion list (found by the WebKit run)

- **Problem:** typing "water", "glucose" or any of the 172 names in the search box's suggestion list (`datalist`) and pressing Enter did nothing in WebKit; a second Enter searched. Chromium searched on the first.
- **Root cause:** WebKit spends the Enter on closing the suggestion list when the text matches a suggestion; the form's implicit submission never happens (keydown arrives, no submit: `cs-d/enter_probe.py`).
- **Why it was missed:** only Chromium ran; and in WebKit a search that changes nothing leaves focus in the box, which the check also expects when a search finds nothing new, so most states passed by accident. `stale-answer` failed only because its "wait for water" was met by the page's starting title.
- **Fix:** `src/app.js`: an Enter whose keydown led to no submit submits on its keyup (after the browser's own handling and any chosen suggestion); a submit clears the mark, so Chromium is unchanged.
- **Prevention:** every search and type step in the check now asserts one Enter gave exactly one search (`window.molLab.submits`, defined only under automation): it catches a lost Enter and a double search, in every engine.

### BUG-062: a page taller than 8192 px could not be photographed in software WebGL, and that ended every state after it (found by --slow)

- **Problem:** the first five `--smoke --slow` runs each stopped at `reflow-320` with "Unable to capture screenshot", and the 2 states after it and the statement pages were never judged.
- **Root cause:** two. SwiftShader (the software WebGL that CI's Linux runner and `--slow` use) has a largest texture of 8192 px; caffeine at 320 px wide, with both disclosures open, is 10,452 px tall, and a full-page screenshot is one texture (Metal on the Mac allows 16,384, so it passed there). And the painted-contrast measurement and the screenshots ran outside the state's `try`, so one failed capture ended the whole combination.
- **Why it was missed:** the 320 px state is new in 0.4.0, and it had run only on the Mac's GPU.
- **Fix:** `full_shot()` reads the renderer's largest texture from the page and, when the page is taller, takes it in 4,000 px clipped tiles stitched together (tiles paint the page's fixed background against each clip, as a phone scrolling does; the single shot is kept wherever it fits, so results on the Mac are unchanged). It decides beforehand, not by trying: a first version tried the single shot and tiled on failure, and the failed attempt took the GPU process down, after which Chromium blocked WebGL for the page ("Web page caused context loss and was blocked"), so the next state, `zoom-200`, failed in 5 of 5 slow runs. A measurement or screenshot that fails is now that state's problem ("could not be measured"), and the states after it still run.
- **Prevention:** `--slow` uses SwiftShader as CI does, and the `reflow-320` state runs in it.

### BUG-063: in Safari, a restored picture logged an error for every freed buffer (found by the WebKit run)

- **Problem:** the context-lost state failed in WebKit with "WebGL: INVALID_OPERATION: delete: object does not belong to this context".
- **Root cause:** on `webglcontextrestored` the viewer rebuilt the model, and `rebuild()` freed the old model's own geometries and materials. Their buffers belonged to the lost context. Chromium ignores a delete of such an object; WebKit logs one error per object.
- **Fix:** `src/viewer.js` frees the model's own objects in the `webglcontextlost` handler (`clear()`), where WebGL calls on the lost context are silent no-ops; the restore builds anew. `moving()` is false while the context is lost, so the frame loop never touches the electrons `clear()` removed.
- **Prevention:** the WebKit smoke run in `tools/gates.sh` and CI fails on any console error in this state.

### BUG-064: two ways the check made WebKit fail where the page did not (found by the WebKit run)

- **Problem:** in WebKit, bad-first-link failed once with a page error ("… due to access control checks") and the offline extra failed every time with "Page.reload: WebKit encountered an internal error".
- **Root cause:** (1) each state did `goto(base + hash)` then `reload()`. From the page before, the goto is only a hash change: the app started that state's lookup, and the reload cancelled it. WebKit reports a cancelled cross-origin request in the words of an access-control failure [unverified: inferred from the message and the sequence, not from WebKit's source], and Playwright passes it on as a page error. Whether it showed depended on whether the stand-in's answer came before the reload. (2) Under Playwright's offline emulation (`set_offline`) WebKit fails every navigation Playwright starts, even one the service worker answers. Probe: `page.reload` and `page.goto` failed, and with the site's server really shut down, `page.reload` loaded a new page served by the worker (caffeine, controller present).
- **Fix:** (1) a state with an address loads `about:blank` and then the address: one fresh load, no work started and then cancelled. (2) The offline extra serves its own copy of the site and shuts that server down, a real outage, and refuses PubChem. The offline and touch and motion contexts now also have the PubChem stand-in (built-ins make no request, so none had reached PubChem).
- **Prevention:** the WebKit smoke run in the gates. The access-control error did not reproduce in 30 probe loads, so its cause is reasoning from the sequence above, not a reproduction.

### BUG-065: in Safari a chosen segment could show dark words on a dark pill, or white on white (found by the WebKit run)

- **Problem:** after Back, "The atom" and "Ball and stick" were painted at 1.78:1 in WebKit; with the words' colour moved to the span, 13 states then showed white words on the light pill (1.00:1).
- **Root cause:** the pill was styled by `.seg label:has(input:checked)`. In WebKit 26.4 the label's `:has()` match and what its child span showed did not always follow the radio's state (on a fresh load with a radio set by the app, and after Back) [the WebKit bug behind it is not identified]. Chromium always matched.
- **Fix:** `styles.css`: the pill is the span after the radio, `.seg input:checked + span`, for the chosen state, the focus ring (`:focus-visible + span`) and the disabled state; no `:has()` is left in the stylesheet. Forced colours use the same selector.
- **Prevention:** painted contrast and axe in the WebKit smoke run.

### BUG-066: offline, the statement pages opened without their script (found by the WebKit run)

- **Problem:** with no network, privacy.html opened but `src/page.js` (its theme and font setting) failed to load. `sw.js` said "tools/check_docs.py checks … that every file in SHELL exists": it did not.
- **Root cause:** `src/page.js` came in 0.4.0 with the statement pages and was never added to `SHELL`. Chromium hid it: a failed script is a console line with "ERR_FAILED", which the check drops, and the offline extra listened only for page errors. WebKit reported it as a page error.
- **Fix:** `src/page.js` is in `SHELL`.
- **Prevention:** `tools/check_docs.py` section 7: every SHELL file exists and every file a page loads (scripts, stylesheets, images, imports followed through, the fonts styles.css names, the data the app fetches; 28 files) is in SHELL; it failed with exactly this line before the fix. The offline extra reports every request to the site that fails after the outage (failed before the fix: "src/page.js did not load with no network"). Mutant D14 removes it again.

### BUG-067: the docs check compared a fraction of what it said it compared (T2, CHK-3)

- **Problem:** `tools/check_docs.py` said it checked "every fact the documents state about the code", and the README and BUG-053 repeated it. Two reviewers broke facts in copies of the tree: a new PubChem request (`…/synonyms/TXT`, `…/xrefs/…/JSON`), a new `localStorage` key, a privacy page naming a key the code does not use, a new host in the policy's `connect-src`, the no-referrer line removed, "250 page states" in the conformance report and "41 of the 42" in the credits. It printed `DOCS OK` on every one.
- **Root cause:** section 2 collected only `property/…/JSON` from the code, so the SDF, fastformula and any new request shape were never compared; counts were read only from the README (`claim()` searched one file); storage keys, the database name, the policy and the referrer line were not read at all. The docstring was written for the check that was planned, not the one that was built.
- **Why it was missed:** the check was proved on the one stale count that prompted it and on four facts it already read; nobody broke a fact it did not read.
- **Fix:** the check now follows every argument of `pug()` in `src/*.js` through constants, `+`, template parts, ternaries and the callers of the enclosing function (so `sdf('cid/' + c.cid)` and `sdf(cid != null ? 'cid/' + cid : 'name/' + …)` give all four SDF shapes), and compares the set both ways with `PRIVACY.md` and, with the build's requests, `CREDITS.md`; a `fetch()` it cannot follow, or the PubChem address outside `PUG`, fails. It compares the `localStorage` keys, IndexedDB names and cache name with `PRIVACY.md`, the `connect-src` hosts with what `PRIVACY.md`, `SECURITY.md` and `README.md` say, and the no-referrer line on every page while those documents say no `Referer` is sent. Counts are swept in every current document (page states, statement pages, unit tests, mutants, elements, PubChem 3D records, salts) and compared with the code: the tests `node --test` reports, `MUTANTS` read with `ast`, `STATES`, `PAGES`, `data/`. Each failure names the file, the line and the number to write. The docstring lists exactly what is compared, and the README says the same. Writing out every request found two real gaps: neither page wrote out the `record_type=2d` requests by name or by number in full.
- **Prevention:** 27 facts were broken one at a time, each in a fresh copy of the tree with the statement pages rebuilt, and the check failed on all 27, naming the fact and the fix: a new request in `sdf()`, the fastformula, SDF, property and build request shapes changed, a request in `PRIVACY.md` the code does not make, a `fetch()` around `pug()`, a new `localStorage` key, a key renamed in `PRIVACY.md`, the database renamed, `sessionStorage` used, a new `connect-src` host, `SECURITY.md` dropping PubChem, the no-referrer line removed from `index.html` and from the statement pages' template, a test added, the README's test count, the conformance report's state count, a state removed, the statement-page count, a mutant removed, the README's mutant count, "41 of the 42", "39 computed 3D conformers", the roadmap's element count, the README's state sentence deleted, and the repository address. A section whose source disappears fails as "gone blind" rather than passing.

### BUG-068: H2 and F2 were drawn at lengths with no known source, shown with a digit the source did not have (T6, CHEM-1)

- **Problem:** the page drew H2 at 0.74 Å and F2 at 1.42 Å from ASE's reference states, credited them to Ashcroft and Mermin, and showed them as 0.740 and 1.420 Å. The experimental F–F length is 1.412 Å (CCCBDB, from Huber and Herzberg 1979), 0.008 Å away, and the repository's own research notes say no source was found for the two diatomic values.
- **Root cause:** `tools/build_data.py` took any ASE entry marked `diatom`; ASE's one comment crediting Ashcroft and Mermin sits above its whole list and was read as covering these two values.
- **Why it was missed:** the geometry check compared only the five PubChem conformers; the two built-in molecules with no PubChem record were never set against experiment.
- **Fix:** `tools/geometry_check.py --fetch` reads the CCCBDB experimental pages for H2 (CAS 1333-74-0) and F2 (7782-41-4), as it does for the five molecules, and records the row as printed (`rHH | 0.741 | 1 | 2 | 1979HUB/HER | re`, `rFF | 1.412 | 1 | 2 | 1979HUB/HER | re`), the address, the day and the page's sha256 in `tools/reference/geometry.json`. `tools/build_data.py` builds both molecules from those values and stores, with each, the value as a string, its number of decimals (3), its kind, the source and the reference (`bondLength` in `data/library.json`). `docs/GEOMETRY-CHECK.md` lists both with the length drawn. `CREDITS.md` cites CCCBDB and Huber and Herzberg. The page now says so too (integration pass): `fromArrays` carries `bondLength`, the source line gives the value and links the CCCBDB page, Cite this cites CCCBDB with Huber and Herzberg as the value's source, and the table shows the source's decimals (`bondLength.digits`); unit test "CHEM-1" in `tests/share.test.mjs`, page states `bond-length-h2` and `bond-length-f2`, mutants F18 to F20.
- **Prevention:** the geometry report measures the drawn length from `data/library.json` and prints it beside the CCCBDB value with the source's decimals, and `--check` fails when the two drift apart in the document.

### BUG-069: the COD records were credited as CC0; their own files say otherwise (T3)

- **Problem:** `CREDITS.md`, `tools/fetch_reference.py` and `data/lattices.json` called the COD records CC0, and the fetch script said PubChem's answers "are public". 16 of the 18 committed CIF files say "The file may be used within the scientific community so long as proper attribution is given to the journal article from which the data were obtained."; the other two say "All data on this site have been placed in the public domain by the contributors." None says CC0.
- **Root cause:** the licence was taken from COD's general description and never read from the files committed.
- **Why it was missed:** no step read the header of a committed file.
- **Fix:** the credits, the fetch script, the build's source line in `data/lattices.json` and the citation in `tools/reference/crystals.json` (regenerated with `fetch_reference.py --pages`, only the citation changed) now say each record is under the notice in its own file; `CREDITS.md` quotes both notices and names which records carry which. The PubChem comment now says what the research notes record: no single licence. `PRE-PUBLIC-CHECKLIST.md` puts the "scientific community" question to Joona; the stale Wikipedia "Lattice constant" item, a source no longer used, is gone (T10).
- **Prevention:** the checklist item; the credits quote the files' own words, which `grep -n "may be used within" tools/cache/cod-*.cif` reproduces.

### BUG-070: the privacy statement promised more than Built-in only does, and left out the history and the shared origin (T1, T4, RT-4)

- **Problem:** the page said "nothing is sent anywhere" and the statements "stops every request", while the hosting server is asked for the page on every visit and the PubChem, COD and GitHub links stayed live. `PRIVACY.md` said lookups are kept "for this site only", but on a GitHub project page the origin is shared, and a page under another project path read the lab's IndexedDB and turned PubChem back on (reviewer's probe). It also left out that every lookup is in the browser's history, which Forget all does not clear.
- **Root cause:** the statements described the switch's intent, not the requests the code makes; storage was described by site, not by origin; the address that carries each lookup came in 0.4.0 after `PRIVACY.md` was written.
- **Why it was missed:** the docs check did not read the statements' claims about requests, and no state opened a second page on the same origin.
- **Fix:** every document now says "nothing is sent to PubChem" (decision 1); `PRIVACY.md` names the hosting server, the record links and GitHub, and when each is contacted; it says storage belongs to the origin, what a shared host can read, and that the history keeps each lookup. `PRE-PUBLIC-CHECKLIST.md` asks Joona to host on an origin of its own before promising otherwise. The page's own note and links were changed in the same round (decisions 1 and 2; BUG-074, BUG-075).
- **Prevention:** the docs check compares the request shapes, keys, database, cache name and policy hosts with `PRIVACY.md` (BUG-067).

### BUG-071: the accessibility documents described focus and pointer behaviour the code does not have (T5, T7)

- **Problem:** `ACCESSIBILITY.md` and the conformance report said only a typed search moves focus, and rated 2.5.2 Supports because "buttons act on click". The offer button, Forget all and the skip link also move focus, and the six turn and zoom buttons act on `pointerdown`.
- **Root cause:** the rows were written from the design, not read from the handlers.
- **Why it was missed:** the layout check asserts where focus goes after each action, but nothing compares those assertions with the statements' wording.
- **Fix:** both documents list each deliberate focus move and why; 2.5.2 is now Partially Supports, with the reason (first step on the press; the step can be undone, but completion is not on the up-event).
- **Prevention:** none automatic: a statement of behaviour is not a fact the docs check can read. The integration pass may make 2.5.2 true in the code instead (first step on release).

### BUG-072: the geometry check compared ethanol's anti rotamer with PubChem's gauche one as like for like (CHEM-2)

- **Problem:** `docs/GEOMETRY-CHECK.md` set CCCBDB's ethanol (H–O–C–C 180.0°, anti) against the bundled PubChem conformer (−60.9°, gauche) and took its largest angle difference, 2.2°, from the C–O–H row; the three experimental C–H rows were each counted against one PubChem mean, as three comparisons.
- **Root cause:** the tool measured bonds and angles but never the torsion that tells the two rotamers apart.
- **Why it was missed:** the numbers looked close, so the structures were taken to be the same form.
- **Fix:** `tools/geometry_check.py` works out the H–O–C–C torsion of both structures (connectivity from CCCBDB's own coordinate rows), names each rotamer, shows the angles at the O and at the carbon bonded to it marked "different rotamers: not compared", and leaves them out of the summary; a kind of coordinate is counted once. The summary is now 12 kinds compared, largest angle difference 0.7° (was 16 and 2.2°).
- **Prevention:** the torsion line is printed for any molecule with an H–O–C–C chain, so a new molecule of the same kind gets the same test.

### BUG-073: a typed composition was shown as the formula of the molecule picked from it (decision 3)

- **Problem:** after typing `CH3OCH3` and picking ethanol, the heading and Facts said "Ethanol CH3OCH3": dimethyl ether's condensed formula beside ethanol's name. All eight screenshot readers saw it.
- **Root cause:** `draw()` in `src/app.js` set the compound's formula to the typed text whenever a composition was on screen (`typedNodes(C.typed)`), so every candidate wore the search text.
- **Why it was missed:** the layout check compared the strip with the drawn model's atoms and stopped reading the header ("since 0.2.0 it repeats the typed text"); a typed formula that is one isomer's condensed formula was never tried with the other isomer picked.
- **Fix:** `moleculeFormula()` in `src/chem.js` gives every molecule its own formula (built-in: its own; PubChem: Red Book order for a binary compound, else Hill order, labelled); the typed text appears only in the "matches for" strip and the message. Formulas are set in the text font, where O does not read as 0 (decision 5).
- **Prevention:** a unit test (both candidates of CH3OCH3 show C2H6O); page states `isomer-formula-ethanol` and `isomer-formula-ether` assert the header's formula and Facts; mutant F3 puts the typed text back. Section 6c of the layout check now compares the header's formula with the atoms drawn in every state that shows a compound.

### BUG-074: a link could name any record anything, and keep it under that name (decision 2, RT-1, RT-8)

- **Problem:** `#c=ibuprofen&cid=8254` showed dimethyl ether titled "ibuprofen", cited it as ibuprofen, and stored it under "ibuprofen", so a later typed "ibuprofen" (even with Built-in only on) showed the wrong molecule. A link could also carry a name of any length to PubChem.
- **Root cause:** `lookup()` fetched by the link's cid and then `store.put(normalise(typed), typed, model)` and `selectCompound(typed, …)`: the name from the address was trusted as the record's name and its storage key. `decodeView()` had no length limit.
- **Why it was missed:** the `link-cid` state used a made-up name with a stand-in record and asserted the title was the made-up name: it asserted the defect.
- **Fix:** `openRecord()`: a link with a cid shows the record under PubChem's own title (the property request now asks for `Title`), or "PubChem compound <n>"; it is kept under `cid:<n>`, never under the link's name. `decodeView()` drops a name over 400 characters and the page says so.
- **Prevention:** `link-cid` now expects PubChem's title ("Dimethyl Ether", from the stand-in's real row); new states `link-name-not-kept`, `link-names-disagree`, `link-name-not-stored` and `link-too-long`; mutants F4 (kept under the link's name), F29 (shown under it) and F9 (no length limit).

### BUG-075: Built-in only did not stop what was already on its way, and did not last (decision 1, RT-2, RT-3, RT-6, RT-7)

- **Problem:** (a) turning the switch on during a lookup that was retrying let two more requests reach PubChem; (b) `?pubchem=off` was lost on the first link to a statement page and back; (c) with storage blocked the choice reset on reload without a word; (d) the note said "nothing is sent anywhere" while the PubChem and COD record links stayed live.
- **Root cause:** the switch was checked once in `pug()`, never in the retry loop, and nothing aborted a fetch; the choice was read only from the current address and never written to links; `save()` swallowed the failure; `sourceOf()` and `crystalSource()` never looked at the switch.
- **Why it was missed:** every state turned the switch on while nothing was in flight, never left the page, and never ran with storage blocked; the note's wording was never checked against what the page fetches.
- **Fix:** one AbortController per attempt; the switch is checked before every attempt and after each retry wait, and turning it on aborts every request and ends every wait (`stopRequests()`). `?pubchem=off` is saved and carried on every in-site link (`carryChoice()`, `src/page.js`) and in the address; a link without it does not turn lookups back on; with storage blocked the note says the address carries the choice. Record links are plain text with the reason while the switch is on. The note says "nothing is sent to PubChem" and that the site's own server still serves the page.
- **Prevention:** page states `builtin-stops-held` (a request held at the stand-in when the switch goes on) and `builtin-stops-retry` (the switch turned on while the page reports a retry waiting, `molLab.net.pausing`), each asserting no request after the switch; `builtin-remembered`, `builtin-link-keeps-off`, `builtin-carried` (to the privacy page and back), `builtin-storage-blocked`, `builtin-record-links`, `builtin-record-links-back`, `builtin-cod-link`; mutants F1, F2, F5, F6, F14, F22, F30, F31.

### BUG-076: the Bonds and Angles tables broke words in the middle on narrow screens (decision 4)

- **Problem:** "singl/e", "Lengt/h", "Ato/m", "Coordinati/on" at 320 px, under text spacing and at 200%; number headers sat left of right-aligned numbers.
- **Root cause:** `.mtable th, td { overflow-wrap: anywhere }` with long cell text ("carbon 1 – nitrogen 2") squeezed the short columns until words broke; only the last `td` was right-aligned.
- **Why it was missed:** no check looked for a word broken across lines; the screenshot readers saw it in every theme.
- **Fix:** short names ("C1 – N2", as on the picture), cells that never wrap inside a word, each table in its own sideways scroller (a tab stop only while it scrolls), `.num` on numeric headers and cells.
- **Prevention:** the layout check's new problem kind "a word is broken across lines" (BUG-082), on in every state; page state `reflow-320-wide-font` (the Bonds table at 320 px in OpenDyslexic, the widest font); mutant F12 puts `overflow-wrap: anywhere` back and is caught there ("a word is broken across lines"). In the default font the short names fit without squeezing, so `reflow-320` alone did not catch F12: it survived the first mutation run of the integration pass.

### BUG-077: zinc and cadmium were said to have 12 nearest neighbours (CHEM-3, decision 8)

- **Problem:** the table read "Zinc, nearest neighbour at 2.66 Å, coordination number 12"; only 6 are at 2.66 Å, 6 more at 2.91 Å.
- **Root cause:** `crystalNeighbours()` counted every drawn bond (hcp draws both shells) as nearest neighbours.
- **Why it was missed:** unit tests covered cubic metals and salts only, where every bond has one length.
- **Fix:** bonds are grouped into shells (lengths within 2% are one shell); the table has a row per shell, and a line says zinc has 6 at 2.66 Å and 6 at 2.91 Å.
- **Prevention:** a unit test for Zn and Cd (6 + 6), Mg (12) and Fe (8); page state `zinc-shells`; mutant F7.

### BUG-078: a malformed stored record could print 0° and NaN° angles (CHEM-4)

- **Problem:** a bond listed twice, or two bonded atoms on one spot, passed `checkModel()`, and `measure()` printed 0° and "NaN°".
- **Root cause:** `checkModel()` rejected only a bond from an atom to itself.
- **Why it was missed:** the unit tests fed the check only records that PubChem or the build had produced; none was built to be wrong in these two ways.
- **Fix:** it also rejects a duplicate bond (the same unordered pair) and bonded atoms closer than 0.1; the table prints "—" for a value that is not a number.
- **Prevention:** a unit test; mutant F8.

### BUG-079: labels piled up in Space filling, and atom numbers were 14 px across on a phone (decision 6)

- **Problem:** labels of hidden atoms showed through and overprinted each other; numbered labels were about 14 px across at 390 px.
- **Root cause:** every label was drawn at the radius of its space-filling ball, with only the GPU depth test, so labels of buried atoms were half-visible and neighbours' labels overlapped; there was no on-screen minimum size.
- **Why it was missed:** the check counted labels made, one per atom, never which were seen or how large.
- **Fix:** `placeLabels()` in `src/viewer.js`: each label sits on the visible part of its ball, is hidden when no part of it shows (tested against every ball) and when it would cover a nearer label; labels are at least 32 px across; space-filling labels are sized for the label, not the ball. `stats()` reports `labelsShown`.
- **Prevention:** the check asserts `labelsShown` against the labels made in every state; page states `labels-fill-phone` (some hidden, none on another) and `labels-numbers-phone` (every shown label 32 px or more); mutants F10 and F11.

### BUG-080: share buttons gave no visible answer; Cite this printed the local address; test globals for everyone; non-Latin file names; menus clipped; sources run together; Forget all gave no busy signal (RT-5, RT-9, RT-10, decisions 7, 12, 13, 14)

- **Problem:** Copy link, Save picture and Full screen spoke only to screen readers, and a refused clipboard neither showed nor selected the link; a local copy cited `127.0.0.1`; `window.molLabField` existed and `window.molLabTune` was honoured for every visitor; "α-pinene" saved as "-pinene"; "Gingham Sticke" at 390 px; "Open the record Ion sizes:" ran together; `#forget` awaited without `byHand()` (10 of 36 Windows runs saw focus still on the button).
- **Root cause:** each share result was written only to the `.sr` live region; the citation used `location.href`; the globals had no automation gate; the file name used ASCII `\w`; the two menus were forced to equal halves; the second source was a text node after the link; the handler predates the busy signal.
- **Why it was missed:** the states asserted the announcement, never what is seen; every run was served from 127.0.0.1 and nobody read the citation's address; no state picked a long menu choice on a phone.
- **Fix:** a visible status line beside the buttons and a selected read-only link field; `citeAddress()` gives the repository and says the copy ran locally; both globals behind `navigator.webdriver`; `pictureName()` with `\p{L}\p{N}`; menus wrap before they clip; the second source on its own line; every awaiting handler through `byHand()`.
- **Prevention:** unit tests for `citeAddress`, `pictureName`, the globals' gate and "no async handler outside byHand"; page states `copy-link`, `save-picture`, `full-screen-off` (the line is visible), `copy-link-refused`, `full-screen-refused`, `cite-pubchem` (the repository, never 127.0.0.1) and `menus-narrow`, with the check's new "a menu cuts off its choice" in every state; mutants F13, F24 to F28, F32.

### BUG-081: the layout check's click step skipped a control that was not on the page (CHK-1)

- **Problem:** `cite-crystal` passed with "Cite this" hidden for every crystal (the reviewer's repro: `$('cite').hidden = !!S.shown.spec;` at the start of `drawCite()`, then `LAYOUT OK`). Two states had clicks that had never happened: `mercury-no-form` and `quartz` clicked `#style-ball`, which is hidden for an atom and for quartz.
- **Root cause:** the click step was `if page.locator(arg).is_visible(): ...` with no else branch, so a hidden target was skipped in silence; the citation and the Bonds and Angles text were read with `textContent`, which the app fills whether the disclosure is shown or not. Problems found by a state's "after" steps were thrown away.
- **Why it was missed:** the skip predates 0.4.0 (it was there at 0.3.0), and no check of the check ever clicked a hidden control on purpose.
- **Fix:** `tools/check_layout.py`: a hidden click target is a problem ("<sel> is not on the page, so it could not be clicked"); the citation and the measurement are read only when shown and open; `cite-crystal` and `cite-pubchem` expect `#cite` and `#cite-text` visible; "after" steps report what they find; `mercury-no-form` lost its dead click and asserts the style control is hidden, `quartz` lost its dead click.
- **Prevention:** the reviewer's mutant is F17 in the mutation gate; it fails `cite-crystal`.

### BUG-082: no check that a word in a table, button or heading is broken across lines (decision 4)

- **Problem:** the tables broke words in the middle (BUG-076); every reader of the screenshots saw it, no check did.
- **Root cause:** the check asked only that text stay inside its box; a broken word is inside its box and on nothing else, so no rule fired.
- **Why it was missed:** the problem kinds were chosen from layout faults seen before; a word split inside its own cell had not been one.
- **Fix:** `tools/check_layout.py` section 4b: in `td, th, caption, button, summary, h1`-`h6`, every word (a run of letters, marks and digits; a decimal number is one word) whose letters are painted on more than one line is "a word is broken across lines". On in every state.
- **Prevention:** on the tree before BUG-076's fix it reported 15 broken words in `reflow-320`; mutant F12 keeps it honest.

### BUG-083: the mutation gate counted a run with no verdict as a kill (CHK-5)

- **Problem:** a layout run that timed out (124), a browser that could not start (exit 3) or a crash counted as "killed"; so did unit tests that timed out.
- **Root cause:** `killed = not unit_ok or layout_ok is False`, where `layout_ok = rc == 0`: any non-zero exit was a kill.
- **Why it was missed:** the gate was only ever run where every run finished; nothing made one time out on purpose.
- **Fix:** `tools/mutants.py`: a kill is exit 1 with a failing test (unit) or exit 1 with "LAYOUT FAIL" and at least one "FAIL " line (layout); anything else is an ERROR that names the mutant and fails the gate. Child output is decoded as UTF-8 and files are read and written as UTF-8 bytes (Windows). A kill map (`tools/mutants-killmap.json`) runs last time's killer first; it is used only for states that pass on the unmutated copy.
- **Prevention:** 13 verdict cases (run in the CHECKS work folder), and a run with `--layout-timeout 5` that prints ERROR for the mutant and `MUTANTS FAIL` instead of a kill.

### BUG-084: a Chromium that could not start made a parallel layout run hang (CHK-4)

- **Problem:** with more than one job, a Chromium that could not start made `tools/check_layout.py` run until CI's job limit, with no "could not start" line.
- **Root cause:** only Firefox and WebKit launches were in a try; Chromium's raised inside the Pool initializer, and a Pool whose initializer raises starts a new worker for ever.
- **Why it was missed:** the exit-3 path was written and tested for Firefox and WebKit only (0.4.0), which run serially.
- **Fix:** every engine's launch is in one try that raises `NoStart`; a worker records it instead of raising; the parent terminates the pool and exits 3 with "LAYOUT FAIL: chromium could not start". The serial path does the same.
- **Prevention:** with no browsers installed (`PLAYWRIGHT_BROWSERS_PATH` at an empty folder): exit 3 in under 1 s with `--jobs 2` and `--jobs 1` (the old check: exit 124 at a 30 s cap, 172 launch errors logged).

### BUG-085: the local rebuild gate rewrote data/ (CHK-6)

- **Problem:** `tools/gates.sh`'s rebuild gate, run twice after a hand edit in `data/`, failed and then passed, and the hand edit was gone.
- **Root cause:** it rebuilt `data/` in the working tree and deleted its only copy of what was there.
- **Why it was missed:** the gate was only ever run on a tree whose data reproduced.
- **Fix:** the build runs in a copy of the repo (without `.git` and `research/`) and that copy's `data/` is compared with the tree's; the tree is never written. CI compares with `git status --porcelain --untracked-files=all -- data/`, so a file the build adds is seen too.
- **Prevention:** old gate "exit 1, then exit 0, hand edit lost"; new gate "exit 1, then exit 1, hand edit kept" (script in the CHECKS work folder).

### BUG-086: the offline and motion extras checked less than they said (CHK-7, CHK-8)

- **Problem:** the offline extra's wait for a controlling service worker returned as soon as `ready` settled, so control was never asserted, and an older version's offline copy was never shown to be deleted; the motion extra let the service worker register, recorded no page errors, and was never counted as a page state.
- **Root cause:** `wait_for_function` on a promise returns when the promise settles, even on `false`; `run_motion` created its context with Playwright's default `service_workers="allow"` and attached no listener.
- **Why it was missed:** both paths were only run on a working app.
- **Fix:** the offline extra plants an older version's copy, waits for `ready`, then for `navigator.serviceWorker.controller` (a problem if it never comes), asserts the older copy is gone and every file of `SHELL` in sw.js is in the offline copy before the site goes away. The motion extra blocks service workers, reports page and console errors through the same filter as every state, and counts as a page state when clean.
- **Prevention:** with `clients.claim()` removed from sw.js, the new check reports "the service worker is active but does not control the page"; with the last SHELL file left out, "1 of the 29 files in sw.js's SHELL are not in the offline copy"; mutant F16 keeps the old copy and is caught by the offline extra.

### BUG-087: fixed caps that --slow did not scale (CHK-9)

- **Problem:** the pixel-ratio, lost-context and restored-context waits had a fixed 3 s cap, the held-request poll 5 s, Save picture's download and the offline wait 15 s, while every other wait follows `TIMEOUT` (60 s under `--slow`).
- **Root cause:** written before `TIMEOUT` was scaled (the same class as BUG-049 and BUG-058).
- **Why it was missed:** `--slow` was proved on the states that had failed under it; a cap that a passing state never reaches does not show up.
- **Fix:** each uses `TIMEOUT`; the held-request poll has a deadline of `TIMEOUT`. The two deliberate timings (120 ms busy hold, 0.9 s button hold) keep their comments.
- **Prevention:** `grep -n "timeout=[0-9]" tools/check_layout.py` finds only the browser launch cap (90 s).

### BUG-088: CI actions pinned to moving tags (CHK-10)

- **Problem:** `actions/checkout@v4`, `actions/setup-node@v4`, `actions/setup-python@v5`: a moved tag changes what the gate runs.
- **Root cause:** the workflow was written with the tags the actions' own READMEs show.
- **Why it was missed:** nothing read the workflow for supply-chain pinning until the review.
- **Fix:** each pinned to the commit of a release, read from the action's own repository (checkout v4.4.0 `11d5960a`, setup-node v4.4.0 `49933ea5`, setup-python v5.6.0 `a26af69b`; each the commit its major tag points to today, so nothing that runs changes).
- **Prevention:** none automatic; the version is in a comment beside each SHA.

### BUG-089: Built-in only could not be turned off for good at the site's root, and with storage blocked a reload claimed the choice was kept (found in the integration pass)

- **Problem:** at the site's root (`/?pubchem=off#c=water`) unticking Built-in only left `?pubchem=off` in the address, so a reload, or a later link that read the stored choice, turned it on again. With storage blocked, a reload of an address carrying `?pubchem=off` dropped the sentence that says the browser keeps nothing.
- **Root cause:** `carryChoice()` rewrote the address from the path's last part only; at the root that is empty, so the new address was "#c=water", and a fragment-only address keeps the old query. `builtinChoice()` saved the choice from the address without recording that the save failed.
- **Why it was missed:** the fixer's probe opened `index.html`, whose last path part is not empty; the integration pass's states run at the root and showed it: `builtin-record-links` failed only when run after `builtin-storage-blocked`.
- **Fix:** `carryChoice()` rewrites the whole path; `builtinChoice()` sets `S.choiceKept` from the save.
- **Prevention:** page states `builtin-switched-off` and `builtin-storage-blocked`; mutants F23 and F22.

### BUG-090: a review by other agents found 35 defects in work the implementer had reported as passing every gate (class)

- **Problem:** change-set D was reported done with every gate green: 3,710 page states, 81 of 81 mutants killed, the docs check passing. A review by other agents, each finding confirmed by a second agent, found 35 defects in it, including wrong chemistry on screen: ethanol shown with dimethyl ether's formula (BUG-073), zinc given 12 nearest neighbours (BUG-077), H2 and F2 at lengths with no known source (BUG-068). None of the 3,710 states saw them.
- **Root cause:** each gate checked what its author thought to assert, against the author's own expectation of the behaviour. The page states measured layout and counted what was drawn, but where a state asserted words it asserted the words the implementer expected, so a wrong expectation passed as truth (`link-cid` asserted the RT-1 defect itself); the composition check deliberately skipped the header's formula; the docs check compared a fraction of what it said it compared (BUG-067); the mutation gate could only kill mutants of code the states read; and a step that could not run (a hidden click) or a run with no verdict counted as a pass or a kill (BUG-081, BUG-083).
- **Why it was missed:** "passes every gate" was taken as "correct". No one but the implementer had read the screenshots or tried adversarial inputs (a link whose name and number disagree, the switch turned on mid-retry, storage blocked, a 320 px table) before reporting done.
- **Fix:** every defect in this round is fixed at its source (BUG-067 to BUG-089), and each has a page state or unit test written to fail on it.
- **Prevention:** only checks that exist and were seen to fail on the defect: the mutation gate's 34 F mutants (F1 to F32 for the review's defects, F33 and F34 for BUG-091 and BUG-092), each one of these defects put back and each killed by an assertion in the integration pass (none by a timeout), and the ones the gate's unit tests killed first (F1, F2, F3, F7, F9, F20, F28) also run alone against the page state named for them, each failing there on an assertion (F8 and F13 are unit-test mutants by design); D8 retargeted at the switch (BUG-093); the corrected `link-cid` (fails on F29); `isomer-formula-ethanol` (fails on F3); `zinc-shells` (F7); `bond-length-h2` (F18, F19); the broken-word problem kind (F12); the click step that reports a hidden control (F17, `cite-crystal`); the docs check, which caught 27 of 27 facts broken in copies of the tree (BUG-067). Not automatic: a review of the screenshots by readers other than the implementer, which is what found the chemistry; it stays a step of every change-set.

### BUG-091: the layout check called a Bonds table that scrolls sideways "cut off" and never asked whether it could be reached

- **Problem:** the integration pass's full run failed `zoom-200` in OpenDyslexic at 390 px in all four themes: "text runs out of its box: th.num "Distance"" and "td.num "2.82 Å"". The table was in its own sideways scroller (BUG-076's fix) and scrolled as it should; nothing was cut off.
- **Root cause:** the check measures each piece of text against its box (`BOXES` in `tools/check_layout.py`). The periodic table's scroller had its own box (`[data-scroll-x] .ptable`); the Bonds and Angles tables' scrollers, new in 0.4.0, had none, so their text was measured against the card. Nothing checked the other half either: that a scroller which scrolls can be reached from the keyboard and has a name.
- **Why it was missed:** the scrollers were added in the fix round, and only the smoke run (one font, 1440 px) and single states were run on them; the widest font at 200% is reached only by the full run.
- **Fix:** `[data-scroll-x] .mtable` is a box of its own, as the periodic table is; a new problem kind (2b) reports a scroller that scrolls but is not a tab stop or has no name.
- **Prevention:** mutant F33 (the Bonds scroller never made a tab stop) is killed in `reflow-320-wide-font` ("a scroller that scrolls is not a tab stop"); the full run passes `zoom-200` in every font.

### BUG-092: a page that could not start still showed an empty periodic table that scrolled but could not be reached

- **Problem:** with the lab's script unable to run (the browser floor, `floor`), the page said "Molecule Lab could not start" but still showed the Periodic table section: its hint "Pick an element", and an empty 756 px grid in a sideways scroller that no key could reach. Seen at 390 and 768 px in all 24 combinations of those sizes by BUG-091's new rule.
- **Root cause:** `src/floor.js` showed the message and changed the title, but left every part of the page that only the lab's script fills; the scroller's tab stop is also set by that script.
- **Why it was missed:** nothing checked a scroller's reach before BUG-091, and at 1440 px the empty grid fits.
- **Fix:** `src/floor.js` hides the periodic table's section when the lab did not start.
- **Prevention:** `floor` asserts `#ptable-scroll` is gone; mutant F34 (the hiding line removed) is killed there ("#ptable-scroll should be gone and is still on the page"); the 2b rule reports any scroller left unreachable.

### BUG-093: two Built-in only checks in the request path could no longer change anything, and the mutant on one survived

- **Problem:** the integration pass's mutation run: D8 (the Built-in only check at the top of `pug()` removed) SURVIVED, 114 of 115 killed.
- **Root cause:** BUG-075's fix added the same check as the first statement of `request()`, which `pug()` calls synchronously, so the older check in `pug()` could not change any outcome. The check inside `request()`'s `catch` (throw SwitchedOff instead of Unreachable) was dead as well: nothing tells the two errors apart, and the message comes from `noPubChem()`, which reads the switch.
- **Why it was missed:** the fix round added the check where it was needed without asking whether the old one still did anything; the mutation gate is what asks, and it had not been run on the finished fix.
- **Fix:** both dead checks are deleted; the one check before every attempt in `request()` stays (mutant F1). D8 now puts back the defect it is named for, at its source: the switch is not read when it is clicked (`S.builtinOnly = false`).
- **Prevention:** D8 is killed in `builtin-stops-held` ("1 requests reached PubChem after Built-in only was turned on, expected 0"); F1 in `builtin-stops-retry`.

### BUG-094: the layout check's Firefox exception for a request the stand-in refuses could never match

- **Problem:** the first Firefox smoke run to reach the end (on the Windows machine, integration pass) failed `offline` and `formula-offline` on "console error: [JavaScript Error: "Cross-Origin Request Blocked: ... (Reason: CORS request did not succeed)..."]", for requests the stand-in PubChem refuses on purpose.
- **Root cause:** `console_problem()` let the line through only when the text started with "Cross-Origin Request Blocked". Playwright's Firefox delivers it wrapped in `[JavaScript Error: "..."]`, so the test was never true.
- **Why it was missed:** the exception was written for decision 14 on a Mac where Firefox cannot start; its handoff said it was unconfirmed, and no Firefox run had finished anywhere.
- **Fix:** the wrapper is taken off before the test; the rest is as narrow as before: Firefox only, that reason only, and only for a URL the stand-in aborted.
- **Prevention:** the real line from the failed run was fed to `console_problem()`: passed for the aborted URL; still reported with another reason, another URL, or in another browser. The Firefox smoke run on the Windows machine is the gate that shows it in place.

### BUG-095: a browser that stopped answering hung the layout check for good, with no verdict

- **Problem:** the WebKit smoke run of the finished fix round, on the Windows machine, printed its last line 3 minutes in and then nothing for 42 minutes; its content process was gone, the Python and driver processes still waited. The same run on the tree one change earlier passed in 296 s.
- **Root cause:** Playwright's `evaluate` has no timeout of its own, so a call to a page whose process has died or whose script never yields waits for ever; the per-state `try` only handles calls that end. In the parallel path, `multiprocessing.Pool` loses the task of a worker that exits and waits for its answer for ever too (Claude, checking the hung run by its live processes and log).
- **Why it was missed:** every wait the check makes was capped (BUG-049, BUG-058), so "every wait has a cap" was taken as "the run always ends"; nothing had ever frozen a page under the check.
- **Fix:** a watchdog per state, statement page and extra (`watchdog` in `tools/check_layout.py`): past ten times the cap on one wait (150 s, 600 s with `--slow`; an extra four times that), it prints the state's name and "LAYOUT FAIL", and ends the process with exit 4, which the mutation gate counts as an ERROR, never a kill. The worker pool is `ProcessPoolExecutor`, which raises when a worker dies; the run then ends with exit 4 as well.
- **Prevention:** shown on a copy whose page locks its own script right after loading `#e=constructor`: the check without the watchdog was still waiting after 300 s; with it, the serial path and the worker pool each ended in 150 s with exit 4 and "the browser stopped answering" in `proto-element-link`. The cause of WebKit's own crash on Windows is not known: the rerun on Windows is the gate that shows whether it repeats.

### BUG-096: zinc's picture joined two distances while its note said the sticks join nearest neighbours

- **Problem:** after BUG-077, zinc's table said "6 neighbours at 2.66 Å and 6 at 2.91 Å, only the first 6 are its nearest neighbours", while the note under the picture still said "The sticks join nearest neighbours", and the picture draws a stick to all 12 (Claude, reading the after-fix screenshots).
- **Root cause:** the hexagonal builder joins every atom up to the longer of the two distances (`buildHcp`, `neighbours(atoms, Math.max(a, between), …)`); the note was one fixed sentence for every metal, written when every metal was taken to have one shell.
- **Why it was missed:** BUG-077's fix changed the table and its assertion, not the other place that says what the sticks are; `zinc-shells` read the table only.
- **Fix:** the note is made from the same shells as the table: "Each atom has a stick to 12 others: 6 neighbours at 2.66 Å and 6 at 2.91 Å. Only the first 6 are its nearest neighbours." A metal with one shell (magnesium: 12 within 2%) keeps "The sticks join nearest neighbours".
- **Prevention:** `zinc-shells` asserts the note and that the old sentence is gone (both fail on the old note); mutant F36.

### BUG-097: Your lookups showed the same compound twice, once as typed and once as opened from a link

- **Problem:** "dimethyl ether" and "Dimethyl Ether" side by side on the shelf, both opening record 8254 (Claude, reading the after-fix screenshots).
- **Root cause:** BUG-074's fix keeps a record opened from a link under `cid:<n>` with PubChem's title, never under the link's name; a typed lookup of the same compound is kept under its typed name, so one compound had two rows and the shelf listed every row.
- **Why it was missed:** the new states asserted what the link must not store (the link's name), not what the shelf then shows; nothing asserted one chip per compound.
- **Fix:** `entries()` in `src/store.js` leaves out a `cid:` row when a typed lookup holds the same record. Typed names are all kept, synonyms too: "ethanol" and "ethyl alcohol" are both something the person typed. (A first version that kept one row per record hid typed synonyms; the `two-lookups` state failed on it.)
- **Prevention:** a problem kind on in every state, "Your lookups show the same compound more than once": 26 problems on the old shelf in the smoke run, 0 on the fixed one; mutant F35.

### BUG-098: at 320 px in OpenDyslexic the Bonds and Angles tables looked cut off, with nothing saying they scroll

- **Problem:** in `reflow-320-wide-font` the last column of both tables ended at the card's edge: "Lengt", "Siz", "1.228" without "Å", "119.5" without "°", in all four themes. The tables were keyboard-reachable sideways scrollers (BUG-076, BUG-091), so nothing was lost, but nothing on screen said there was more (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** each table was 27 px (bonds) and 24 px (angles) wider than its scroller at 320 px in OpenDyslexic, measured in Chromium: 8 px of padding on each side of each of three cells. The scroller had a name for a screen reader and a tab stop, and no cue for the eye.
- **Why it was missed:** the layout check measures text against the scroller's table, where it fits (BUG-091's rule), and asks that a scroller that scrolls be reachable; nothing asked whether it had to scroll, or whether a sighted reader could tell that it did.
- **Fix:** at 400 px and narrower the table cells have 4 px of side padding and none at the table's outer edges (`styles.css`), so both of caffeine's tables fit at 320 px in all three fonts. A table that still cannot fit (sucrose's angles, "O10 – C11 – H12", 19 px over) shows "Scroll sideways to see the rest of the table." just above it, only while it is wider than its scroller (`scroller()` in `src/app.js`, which now also watches the table, so a new font is noticed).
- **Prevention:** `reflow-320-wide-font` asserts both tables fit and that the cue matches the overflow; a new state, `table-scroll-cue` (sucrose, 320 px, OpenDyslexic), asserts a table overflows there and shows the cue and a tab stop. On the old tree both failed ("at 320 px both Bonds and angles tables should fit the card", "a table wider than its card should say it scrolls sideways"). Mutants F37 (the narrow padding removed) and F38 (the cue never shown); F33 now aims at the new line.

### BUG-099: a salt's legend said "Chlorine ions" while its description and Facts said chloride

- **Problem:** sodium chloride's legend read "Sodium ions (14 drawn)" and "Chlorine ions (13 drawn)", under a description of "13 chloride ions" and Facts of Cl⁻ (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)). Every salt drawn had it: chlorine, fluorine, bromine, oxygen and sulfur named as ions.
- **Root cause:** the legend was made from the element's name plus " ions" (`legend = drawn.map(...)` in `draw()`), while `data/lattices.json` carries each salt's ion names (`ionNames`: sodium and chloride, magnesium and oxide, zinc and sulfide) and the description already used them.
- **Why it was missed:** `cite-crystal` asserted the citation, not the legend; no state read the legend of a salt.
- **Fix:** a salt's legend takes its names from `ionNames`: "Chloride ions", "Fluoride ions", "Bromide ions", "Oxide ions", "Sulfide ions"; cations keep the element's name ("Sodium ions", "Caesium ions").
- **Prevention:** `cite-crystal` asserts "Sodium ions (14 drawn)", "Chloride ions (13 drawn)" and no "Chlorine" in the legend (both failed on the old tree); mutant F39.

### BUG-100: "C1 is carbon 1" on H2, F2 and water, which have no carbon

- **Problem:** the "Bonds and angles" note said "Atoms are named by symbol and number, as on the picture: C1 is carbon 1 in the description above" on every molecule, F2, H2 and water included (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** the example was one fixed sentence in `drawMeasure()`, written with caffeine in view.
- **Why it was missed:** the states on H2, F2 and water asserted the table rows, not the sentence above them.
- **Fix:** `nameExample()` in `src/chem.js` names the shown molecule's first atom other than hydrogen (its first atom when all are hydrogen) from the same labels the table uses: "F1 is fluorine 1", "H1 is hydrogen 1", "O is the only oxygen, so it has no number", "O1 is oxygen 1" on caffeine. "In the description above" is gone: caffeine's description summarises by kind and names no atom.
- **Prevention:** `bond-length-f2`, `bond-length-h2` and `measure-water` assert their own example (all three failed on the old tree); a unit test for six molecules, none of which may say carbon; mutant F40.

### BUG-101: a page that could not start still showed an empty Facts card, an empty version bar and dead controls

- **Problem:** in the browser-floor state (`floor`) the page said "Molecule Lab could not start" but still showed the Facts card with only its headings, an empty rounded version bar, the search card, an empty stage, the viewer's buttons (Motion looked switched on) and the theme and font menus, none of which did anything (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** BUG-092's fix hid the periodic table only; everything else that only the lab's script fills or drives stayed.
- **Why it was missed:** `floor` asserted the message, the title and the periodic table, the one part a rule had already flagged.
- **Fix:** `src/floor.js` marks the page `data-floor`; `styles.css` then hides the theme and font menus, the search card, the Facts card, the stage and its controls, the keys line and the version line, and lets the title card run the full width.
- **Prevention:** `floor` asserts `.facts`, `#ver`, `.find`, `#viewer-box`, `.tools` and `.prefs` are gone (six problems on the old tree); mutant F41.

### BUG-102: "Cite this" addresses broke in the middle of words on a phone

- **Problem:** at 390 px the citation's addresses wrapped as "…/compoun" / "d/2519#section=3D-Conformer" and "cod/43001" / "80.html" (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** an address is one long word with no break opportunity, so the browser broke it wherever the line ran out.
- **Why it was missed:** the broken-word rule (BUG-082) looks at table cells, buttons, summaries and headings, not paragraphs; no citation state ran on a phone.
- **Fix:** `addressBreaks()` in `src/share.js` cuts each address after every run of `/ # = ? & . -`; `drawCite()` puts a `<wbr>` between the pieces. No character is inserted: Copy citation copies `citeFor()`'s text, and a `<wbr>` adds nothing to a selection.
- **Prevention:** two new states at 390 px, `cite-phone` (caffeine) and `cite-crystal-phone` (sodium chloride), assert no word in Cite this is broken across lines (both failed on the old tree); a unit test that the pieces join back to each line exactly, break only after those characters, and that the copied text has no soft hyphen, zero-width space or joiner; mutants F42 (the `<wbr>`s removed) and F43 (a zero-width space added to the pieces).

### BUG-103: white atom labels on white hydrogens and grey carbons were hard to read in Space filling

- **Problem:** in `labels-fill-phone` white "C", "N" and "O" labels with a thin dark edge sat on the white hydrogen or grey carbon beside their own atom, and were hard to read (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** a label's colours were chosen from its own atom's colour (dark letters on a light atom, white on a dark one), but in Space filling a label often lies over a neighbour of another colour; the 9 px outline was too thin to carry the contrast. Measured on the screenshot with the check's painted-contrast measure: 5 labels under 4.5:1, the lowest 3.38:1.
- **Why it was missed:** the label states asserted placement (no two labels on each other, some hidden) and size, never contrast; the painted-contrast measure ran on page text only.
- **Fix:** every label is white letters on a near-black rounded badge (`#1e0912`, 19:1 against white) the size of the box `placeLabels()` keeps apart, now a little larger so the letters sit inside it; so badges never overlap, and a label reads the same on any sphere. The check's copy of that box follows it.
- **Prevention:** `labels-fill-phone` measures every shown label on the screenshot against the colour of its letters (`label_contrast`, 4.5:1): all 18 at 19.04:1 after; on the old tree the state failed because the old labels did not record their letters' colour, and with that colour patched in by the old rule it measured 3.38, 3.45, 3.53, 4.02 and 4.48:1. Mutant F44 (the badge removed).

### BUG-104: ethanol's formula said "Formula", dimethyl ether's same formula "Formula (Hill order)"

- **Problem:** after a typed CH3OCH3, ethanol's Facts said "Formula: C2H6O" and dimethyl ether's "Formula (Hill order): C2H6O", the same formula in the same order under two labels, on the page whose point is that the two share it (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** `moleculeFormula()` labelled by where a formula came from, not by what it is: a built-in's own formula was always "Formula", a PubChem record's was labelled by its order. Ethanol is built in, dimethyl ether comes from PubChem. The unit test for decision 3 asserted the two labels as they were.
- **Why it was missed:** the states and the test asserted each label alone, never that two molecules of the same kind agree.
- **Fix:** a built-in's formula is labelled "Formula (Hill order)" when it is written in Hill order (ethanol, caffeine, CO2), and "Formula" when it is written another way (H2SO4, H2CO3) or in Red Book order (H2O).
- **Prevention:** `isomer-formula-ethanol` and `isomer-formula-ether` both assert "Formula (Hill order)" and no plain "Formula" (the ethanol state failed on the old tree); the decision 3 unit test asserts the same label for both, and a new test covers ethanol, caffeine, water and sulfuric acid; mutant F45.

### BUG-105: the search box's example was cut to "C2H6O, salt, iro" at 320 px

- **Problem:** at 320 px in OpenDyslexic the placeholder "C2H6O, salt, iron" lost its last letter (found by the screenshot readers (second pass, 4 Sonnet agents, 12 of 12 planted defects caught)).
- **Root cause:** the field's 16 px side padding and the space Chromium keeps for the suggestion list's arrow (`list="known"`) left 9 px too little for the example in the widest font.
- **Why it was missed:** the check measures text in elements, and a placeholder is not an element's text.
- **Fix:** at 400 px and narrower the field's side padding is 10 px; the example stays as it is (a formula, a name and an element).
- **Prevention:** `reflow-320-wide-font` puts the example into the field as its value and asserts the field does not scroll (it scrolled by 9 px on the old tree); mutant F46.

### BUG-106: OpenChemLib 9.26.0's MMFF94s draws carbon dioxide with a C=O of 1.405 Å

- **Problem:** minimised with MMFF94s (and MMFF94s+), CO2's C=O came out 1.405 Å against 1.162 Å measured (CCCBDB); CS2's C=S 1.798 Å, SO2's S=O 1.658 Å, N2 1.460 Å, cyanogen's C–C 1.551 Å, OCS's C=S 1.798 Å. Some passed the 0.2 Å audit's ideal and would have been drawn as if right.
- **Root cause, CO2:** OpenChemLib's MMFF atom typer, `Atom.java:888` (`isCarboxylateO = nOtoS == 2;`), types a terminal oxygen as carboxylate (32) whenever its carbon carries two terminal oxygens, without asking that the carbon have three neighbours; CO2's oxygens became 32 instead of O=C (7). MMFF94 has no 4-32 bond row, so the empirical rule gave r0 1.405 Å, kb 5.129; the 4-7 row (r0 1.176 Å, kb 14.916) was never used. Proven with a traced debug build: types, parameters and every energy term before and after (`vendor/openchemlib/PATCHES.md`).
- **Root cause, the others:** not a typing defect. MMFF94's bond table has no row for CS2 (4-72), SO2 (32-74), N2 (42-42) or cyanogen's C–C (4-4, bond type 1); the empirical rule has no bond-order term, so these come out as single bonds.
- **Why it was missed:** found by the reference gate (CO2 against CCCBDB) on its first run; nothing in the audit compares minimised bonds with anything but a covalent-radius sum.
- **Fix:** (1) at the source: patch OCL-1, one condition added to the compiled OpenChemLib (`isCarboxylateO = nOtoS == 2 && degree(mol, nbr) == 3`), applied only by `tools/patch_openchemlib.py` and rebuilt byte for byte by `tools/vendor_openchemlib.sh`; CO2 is drawn at 1.163 Å, worst bond 0.014 Å and angle 0.00° against CCCBDB. (2) Kept as a second guard: every bond between two heavy atoms is measured before and after minimisation, and a move of more than 0.15 Å (`BOND_SHIFT`) refuses the shape, naming the bond and both lengths; it refuses CS2, SO2, N2 and cyanogen. The largest legitimate move seen was methyl azide's N=N, 0.094 Å. Bonds to hydrogen are not compared (BUG-111).
- **Prevention:** the unit test "patch OCL-1" (fails on the unpatched file); the unit tests refuse S=C=S and N#N; the fixed set locks CO2 as drawn and CS2, SO2, N2 and cyanogen as refused (108 drawn, 18 refused); the page states `smiles-co2` and `smiles-refused-cs2`; mutants F50 (cross-check off) and F57 (patch reverted). Upstream report drafted in `docs/upstream/openchemlib-mmff-issue.md`, not filed (Joona's call).

### BUG-107: Generate here lost every stereocentre (the molfile said racemic)

- **Problem:** Generate here on L-alanine made a SMILES with no stereo, so the generated shape's configuration was the generator's choice, not PubChem's.
- **Root cause:** `toMolfile` wrote the counts line's chiral flag as 0, and OpenChemLib reads a molfile with flag 0 as racemic: it perceives each centre from the coordinates but writes no `@` for it.
- **Why it was missed:** found by the unit test "Generate here: a molfile is read with its stereo from the coordinates" on its first run.
- **Fix:** the chiral flag is 1: 3D coordinates give the absolute configuration.
- **Prevention:** that unit test (stereo checked 1, drawn S); mutant F54.

### BUG-108: a generated shape crashed the page when Bonds and angles was open

- **Problem:** with Bonds and angles open, a SMILES search set the title and then stopped: the old molecule stayed in the picture and the message said something went wrong.
- **Root cause:** `draw()` passes the viewer a model built from the selection, and that model did not carry the generator's record (`gen`), which the table's sentence reads.
- **Why it was missed:** found by the page state `smiles-ethanol`, which follows a state with the disclosure open.
- **Fix:** the viewer's model carries `gen`.
- **Prevention:** `smiles-ethanol` and `smiles-cite`.

### BUG-109: the print sheet printed the Generate here button

- **Problem:** printing a PubChem molecule printed a button.
- **Root cause:** the print rule hides each control by name, and the new button and its hint were not in it.
- **Why it was missed:** found by the mutation gate's baseline run of the `print` state.
- **Fix:** `#gen-here` and `#gen-here-hint` are hidden in print.
- **Prevention:** the `print` state, which fails on any control printed.

### BUG-110: the geometry audit refused furan, thiophene, serotonin, norbornane and penicillin G

- **Problem:** the first run of the fixed set refused 41 of 125 SMILES; many were right shapes judged against the wrong ideal angle: furan's exocyclic H–C–C (134° against 120°), thiophene's C–S–C (91.8° against 108°), norbornane's bridge (93.5°), dimethyl sulfide's C–S–C, cubane's H–C–C.
- **Root cause:** the ideal angle was VSEPR's alone, which has no number for rings or for sulfur and phosphorus with lone pairs.
- **Why it was missed:** found by the fixed set on its first run.
- **Fix:** ring-aware ideals, each stated in the README: the angle inside a ring of 3 to 5 atoms is the ring's own; at an sp2 atom the angles outside its rings share what the ring leaves of 360°; an atom shared by two small rings is checked only on 3- and 4-ring angles; divalent S and trivalent P with lone pairs use 95.5°, the middle of CCCBDB's 92° to 99°. After: 107 drawn, 19 refused, every refusal read by Claude.
- **Prevention:** the fixed set's locked outcomes; unit tests for H2S at its measured 92.1°; mutants F49 and F56. Known false refusals left as they are, in the README: metformin, the glycine zwitterion.

### BUG-111: the bond cross-check refused aspirin, testosterone and formaldehyde

- **Problem:** the first version of BUG-106's check refused molecules whose C–H bonds minimisation moved from about 0.93 Å to 1.09 Å.
- **Root cause:** the generator places hydrogens at rough lengths; correcting them is what minimisation is for.
- **Fix:** only bonds between heavy atoms are compared.
- **Prevention:** the fixed set (aspirin, testosterone and formaldehyde are refused if the check comes back).

### BUG-112: every ion was refused as unreadable

- **Problem:** acetate, methylammonium, guanidinium and methanesulfonate were refused with "unbalanced atom charge".
- **Root cause:** OpenChemLib's `validate()` checks valences and then that the charges add up to zero.
- **Fix:** only that last complaint is let pass; a bad valence is still refused.
- **Prevention:** the unit test "ions are structures too"; the fixed set's charged entries.


### BUG-113: the mutation gate refused to run: the generator's code repeated the text of mutants A1 and C4

- **Problem:** `tools/mutants.py` stopped before any mutant: "ERROR A1: its original text is in src/app.js 10 times, not 8" and "ERROR C4: … 2 times, not 1" (found by the coordinator's full mutation run).
- **Root cause:** `generateFrom` added two stale-answer guards written like the lookups' (`turn !== S.turn`), and the Generate here click handler copied the search's `if (S.sel !== before) focusTitle();`. The count check did its job; the 0.5.0 runs had named mutants (F47 to F56), never the whole list.
- **Why it was missed:** only the new mutants were run; the whole gate, where every count is checked, was not.
- **Fix:** the same rules, kept apart so each mutant breaks one behaviour. A1 ("every stale-answer guard of the lookups", 8 sites) and C4 (focus after a search that found nothing) are unchanged. The generator's guards are written `S.turn !== turn` and get their own mutant A8, killed by the new state `smiles-stale` (a composition chip clicked while a shape is generated: the chip's molecule must stay, the late shape must not be drawn). Generate here's handler is written `before !== S.sel` and gets C22, killed by the new state `generate-here-refused` (focus stays on the button when the shape is refused). No count was bumped.
- **Prevention:** the whole mutation gate runs before this branch is reported done (below).

### BUG-114: SMILES could not be discovered from the search card

- **Problem:** the card said "Type a composition or a name" and the example was "C2H6O, salt, iron": nothing on the page said SMILES could be typed.
- **Root cause:** 0.5.0 added the SMILES reading to the search and the README, not to the card.
- **Fix:** the heading "Type a composition, a name or SMILES", the example "H2O, salt, CCO" (a formula, a name, a SMILES string), and the field's label names SMILES with an example. The first try, "C2H6O, salt, CCO", is 205.6 px wide in OpenDyslexic against 199.3 px for the old example, and BUG-105's check (`reflow-320-wide-font`, PLACEHOLDER_WHOLE) failed on it at 320 px; "H2O, salt, CCO" is 178.9 px and passes.
- **Prevention:** PLACEHOLDER_WHOLE, which caught the first try. Mutant F46 survived the whole gate after the change: it removed the 400 px padding rule, and the narrower example no longer needs that rule to fit, so the defect it planted no longer existed. F46 now plants the first try ("C2H6O, salt, CCO"), the real defect the check failed on; the padding rule stays and leaves the example more room.

### BUG-115: a refused input left the previous molecule on screen, unlabelled

- **Problem:** in `smiles-refused-cs2` S=C=S was refused and the viewer still showed the earlier OCO under "Compound · shape generated here": it could be taken for CS2's shape (found by the coordinator reading the screenshots).
- **Root cause:** a refusal changes only the message; the picture, title and provenance stay as they were, which is the lab's rule for every failure ("a failure leaves the screen as it was"), but the message did not say so.
- **Choice:** keep the picture and say so, rather than clear the viewer. The message that gives the refusal now ends "Still showing the previous molecule, OCO." (after Generate here: "Still showing PubChem's shape of nitrogen."), in the same live region, so a screen reader hears it with the refusal. Clearing would throw away the earlier result the person may be comparing against, would differ from every other failure in the lab, and after Generate here would remove the very record being examined; the title above the picture still names OCO, and now the message ties the two together.
- **Prevention:** `smiles-refused-cs2`, `smiles-refused-metal` and `generate-here-refused` assert the line; mutant F58 removes it.
### BUG-116: the conformer gate's duplicate check moved with the generator's own cutoff

- **Problem:** part 4 of `tools/check_generator.mjs` checked "no two kept conformers within the cutoff" against `CONFORMER_RMSD`, imported from `src/geometry.js`. With that constant set to 0 (a deliberate defect: every duplicate kept), the gate still printed `GENERATOR OK`.
- **Root cause:** a check that reads the value it is checking cannot fail when that value is wrong.
- **Fix:** the gate holds the stated cutoff itself (`DUPLICATE_RMSD = 0.1`, the number the README and the card state), measures every pair again with `heavyRMSD`, and fails if the generator's constant differs. On the same defect it now fails 27 times.
- **Prevention:** every part-4 check was run against a deliberate defect in a scratch copy before it was counted (verification of 0.6.0 below).

### BUG-117: a planar molecule in a 3D file would have been refused as a flat drawing

- **Problem:** the first reader refused any file whose z coordinates were all 0 as "a flat (2D) drawing". Benzene, formaldehyde or a methyl radical laid in the xy plane of a real 3D file have every z at 0 too.
- **Root cause:** the absence of z was taken as the sign of a drawing; a molfile says what it is in its own program line (columns 21-22, `2D` or `3D`).
- **Fix:** a molfile marked `2D` is refused (line 2); any other file with every z at 0 is read and the page says the atoms lie in one plane. Unit test `refusals name the line and the reason`; mutant F69.
- **Prevention:** the plane case is a unit test.

### BUG-118: an SDF of three records was counted as four

- **Problem:** `parseMolfile` counted the records after the first `$$$$` and added one if anything followed it, so a file of three records said "4 records".
- **Root cause:** the text after the first terminator, not the last, was tested for a trailing record.
- **Fix:** the text after the last `$$$$`. Found by the first run of `tests/formats.test.mjs`; mutant F62 removes the count.

### BUG-119: the measurement line was a second live region

- **Problem:** the picked-atom result (`#pick-out`) was written as `role="status" aria-live="polite"`; the a11y unit test ("one live region") failed, 4 against 3.
- **Root cause:** a new status line added its own live region instead of using the page's one (`#live`, `announce()`).
- **Fix at the source:** `#pick-out` is plain text, described by the input; the result is said through `announce()`. The test was not changed.

### BUG-120: two quantum-chemistry lines followed memory, not the manuals read

- **Problem:** the first Gaussian writer used `#P` and the Psi4 writer `set reference uks` for open shells. Neither is in the manual pages fetched for `docs/EXPORT-FORMATS.md` (the route page documents "#" as the start of the route; the Psi4 pages show `set reference uhf` for an open-shell atom).
- **Root cause:** written before the cited pages were reread line by line.
- **Fix:** `# B3LYP/Def2SVP Opt` and `set reference uhf`, each with its quotation in `docs/EXPORT-FORMATS.md`. That Psi4 runs UHF as unrestricted Kohn-Sham for a DFT method is marked [unverified] there.

### BUG-121: the 320 px table check counted tables instead of naming them

- **Problem:** the first four-theme smoke run of 0.6.0 failed `reflow-320-wide-font` in every theme: "at 320 px both Bonds and angles tables should fit the card". Both tables fit (264 of 264 px, measured); the new dihedral table made three, and `TABLES_FIT` asked for exactly two.
- **Root cause:** the check identified the bond and angle tables by their count, so any new table broke it. The dihedral table itself is 379 px in OpenDyslexic against a 264 px card: four atom names do not fit, and it scrolls with its visible cue (SCROLL_CUE passes), the lab's design for a wide table since BUG-098.
- **Fix (stricter, not looser):** `TABLES_FIT` finds the two tables by their captions, requires both to fit, and requires all three tables to be there. Mutants F37 and F46 (the BUG-098 and BUG-105 defects) were run again against the new check.

### BUG-122: the card's "stochastic sample" line was checked where the list also said it

- **Problem:** the whole mutation gate ended `176 of 177 killed, survived: F76`. F76 removes "A stochastic sample, not an exhaustive search" from the provenance card, and `conformers-butane` still passed.
- **Root cause:** the state looked for the words anywhere in `#prov`, and the conformer list under the card (inside `#prov`) says them too, so the card could lose them unseen.
- **Fix:** the state asks for the words in the card itself (`#prov-list`) and, separately, in the list (`#conf-list`). F76 is killed (`#prov-list should say 'A stochastic sample, not an exhaustive search'`).
- **Prevention:** a text the brief requires in one place is asserted on that element, not on a container that holds two copies.

### BUG-123: no gate failed when conformers were left unminimised

- **Problem:** the brief requires every kept conformer to be minimised with MMFF94s. With minimisation skipped for conformers (a deliberate defect in a scratch copy), `tools/check_generator.mjs` part 4 still printed `GENERATOR OK` (exit 0), and no unit test failed. Reported as not covered in the first 0.6.0 report; the coordinator asked for it closed.
- **Root cause:** part 4 checked the ensemble's order, duplicates and shapes, and read "converged" from the generator's own report; nothing measured whether a kept conformer was at a minimum.
- **Fix:** part 4 now minimises each kept conformer's exact coordinates again with a fresh MMFF94s force field (OpenChemLib exposes no gradient, so the energy drop of a second minimisation stands in for it). It fails unless that converges and lowers the energy by less than 0.001 kcal/mol, the shown energy is the energy at those coordinates, and the shown "converged" matches the measurement. Ibuprofen (one stereocentre) joins the ensemble set. A unit test does the same on butane and ibuprofen, written separately from the gate, so mutant F95 can be killed by the mutation gate, which runs unit tests and not the generator gate.
- **Before and after:** on the real code the largest drop is 1.6e-9 kcal/mol (ibuprofen). Minimisation skipped and shown as converged: the gate exits 1 with 54 FAIL lines (butane's conformer 1 drops 3.20 kcal/mol, cyclohexane's 55.7), and the unit test fails. Skipped and shown as not converged: exit 1, 27 FAIL lines. The restored copy: `GENERATOR OK`.

### BUG-124: picking atoms: a click on a bond picked the atom behind it, and the check clicked off the screen

- **Problem:** the coordinator's full runs. Chromium, 24 times at 390 and 768 px: `pick-clicked: the state did not finish at step 1 ('pickvisible', 3): Page.evaluate: TypeError: Cannot read properties of null (reading 'kind')`. Firefox on Windows: `clicked atoms [0, 1, 2]; the page picked [7, 1, 2]`.
- **Root cause, the page (`src/viewer.js` `atomAt`, 0.6.0 as first committed):** the ray was tested against the balls alone, `const hit = ray.intersectObject(this.atomMesh, false)[0];`. The sticks are drawn but were not in the test, so a click on a stick drawn in front of a ball picked the ball behind it, an atom that is not what the pointer is on. Front-most among balls was right (three.js sorts hits nearest first), and the canvas mapping was right: the canvas fills the stage, `getBoundingClientRect` gives its CSS box, and the device pixel ratio only scales the drawing buffer, which the ray does not use.
- **Root cause, the check (`tools/check_layout.py` `pickvisible`):** the helper chose atoms with the viewer's own `atomPoint` and `atomAt`, so it could not catch a wrong hit test. It never brought the picture into view: at 390 px the picture's atoms are at y 1063 to 1109 in an 844 px window (measured), the clicks fell outside the page, nothing was picked, and the state's `window.molLab.pick.kind` threw. It also clicked fractional points on atoms whose centre was only just in front, so a browser that rounds pointer coordinates can land on the neighbour. That is the likely cause of Firefox's [7, 1, 2] [unverified: Firefox cannot run on this Mac].
- **Fix, the page:** `atomAt` meets balls, sticks and cell tubes with one ray, and picks an atom only when its ball is the nearest surface. A click on a stick picks nothing.
- **Fix, the check:** `PICK_GEOMETRY` works out the scene itself, from the camera, the root's matrix and the balls and bonds as drawn, and uses no viewer hit-testing code. It scrolls the picture into view (and back after) and chooses atoms whose centre is seen with 3 px to spare from every other ball and stick, at least 5 px across, inside the window and under no other element. Atoms with another atom behind them on the ray come first, and clicks are at whole pixels. Fewer than asked is a clear failure, never a click. `pick-stick-front` (new) clicks a single bond in front of a ball, turning the molecule with the arrow keys until one is found, and nothing may be picked. The `ratio2` extra repeats both at a device pixel ratio of 2 at 390 and 1440 px, in contexts made at that ratio. A DevTools override of a live page left the later screenshots misread after the page scrolled ("Build it" 1.12:1, measured twice); a new context has no such override.
- **Proof:** mutant F96 (the old balls-only ray) fails `pick-stick-front`; F97 (the farthest hit) fails `pick-clicked` ("clicked atoms [1, 3, 6]; the page picked [2, 13, 0]"). `pick-clicked` passes at 390, 768 and 1440 px in every font, and the ratio-2 extra passes.

### BUG-125: structure menus cut off their choice in OpenDyslexic

- **Problem:** the full check in all four themes at 390, 768 and 1440 px: `#png-size "2× the picture on screen" (291 px in 284)`, `#conf-pick "2: +0.78 kcal/mol" (186 px in 185)`, `"1: 0.00 kcal/mol" (176 px in 174)`. The smoke run (one font) never saw them.
- **Root cause:** these menus were left to the browser's own width for a drawn menu (`appearance: none`), which came out 1 to 7 px narrower than their bold text in OpenDyslexic. Windows draws that font wider than this Mac does, so any fixed width would only just fit here.
- **Fix:** `fitMenus()` in `src/app.js` sets each structure menu's width from its widest option, measured in the menu's own font. It runs when the options change, when the font or theme changes, and when a web font finishes loading; `max-width: 100%` still keeps it inside its card. The PNG sizes are now "1×", "2×", "4×" and "A width", under the label "Size, times the picture on screen".
- **Proof:** with the width line removed (mutant F98), `menus-structures-dyslexic` (new; cyclohexane's one conformer, the exact case) fails `#conf-pick "1: 0.00 kcal/mol" (176 px in 174)`; with it, it passes. The full check was run before this report (verification below).

### BUG-126: an open Export pushed the picture's own controls away from it

- **Problem:** found by the coordinator reading the screenshots (kr-seoul 1440 `conformers-butane`, kr-gingham 1440 `export-quantum`). Export sat between the share buttons and the picture's help text and display controls (Ball and stick, Space filling, Labels, Motion, Reset view). Opened, its panel (file menu, charge, multiplicity, method note, Save file, the PNG options) put those controls 726 to 1298 px below the picture they work (measured: 1440, 768 and 390 px, three fonts).
- **Root cause:** 0.6.0 put the Export block next to the share buttons, by kind (saving), not by what the reader needs next to the picture; no check measured where the controls end up with Export open.
- **Choice:** everything that operates or reads the picture stays together directly under it: the turn and zoom buttons and Copy link, Save picture and Full screen (inside the viewer box, as before), then the help text, the display controls, Measure between atoms and the colour legend. Export follows them, before the description and the tables. Saving a file is done after looking and measuring, and Export no longer pushes anything away from the picture. No CSS reorders the page and no element has a positive tabindex, so the tab order and the screen-reader reading order follow the visual order.
- **Prevention:** step `controlsnear` in `export-open-controls-near` (new): with Export open on an ORCA input, Ball and stick must come before the Export panel in the page's order and end at most 420 px below the picture (221 to 370 px measured with the new order; 390 px in OpenDyslexic is the most). Mutant F99 moves Export back: both assertions fail in every font at 390, 768 and 1440 px (726 to 1298 px).

### BUG-127: point groups: nearly symmetric benzene lost its C2 axes

- **Problem:** found by the new test "0.03 Å of noise keeps the group": benzene shaken by 0.03 Å came out C6h, not D6h. Two causes, each measured: candidate axes were merged when within 6°, and a principal axis of a symmetric top points anywhere in its degenerate plane, so it stood 5° from a C2 and hid it (the C2 at 30° and 90° were never tried); and an axis made from one or two atoms carries their error (0.03 Å on an atom 1.4 Å out tilts it about 1°, which moves an atom 2.5 Å out by 0.1 Å under a C2).
- **Fix:** candidates are kept apart only within 0.5°; each is matched loosely (3 × tolerance), re-estimated from every matched pair, and only then tested at 0.1 Å (`src/symmetry.js`, `refineAxis`, `refineNormal`).
- **Prevention:** the noise test on twelve molecules; mutant F103 removes the refinement.

### BUG-128: the editor: a stereocentre drawn without a wedge was refused

- **Problem:** found by `tests/editor.test.mjs` (alanine drawn with no wedge): OpenChemLib's `validate()` throws "Over- or under-specified stereo feature" for a molfile stereocentre with no wedge, while the same molecule typed as SMILES without @ is accepted. The drawing was refused instead of left open.
- **Fix:** `smilesOfDrawing` lets that one message pass when no wedge or hash is drawn at all; with a wedge drawn it still refuses (an over-specified centre is a real error).
- **Prevention:** the test; mutant F111.

### BUG-129: the editor's molfiles did not read back as written

- **Problem:** found by the molfile round-trip test: `loadMolfile` rescaled every file to a median bond of exactly 1 (the editor's own were 0.99998 after 4 decimals, so every atom moved by 3e-5), read "-0.0000" as −0, and a cut-off file whose last line is empty was read as an atom of no element instead of refused.
- **Fix:** only a file more than 5% from bond length 1 is rescaled; −0 is read as 0; a line shorter than its fields is refused with its line number.
- **Prevention:** the round-trip test (coordinates within the format's 5e-5) and the cut-off file test.

### BUG-130: Make 3D, unavailable, failed contrast

- **Problem:** found by the layout check (`draw-empty`, `draw-undo`, `draw-error`): the unavailable Make 3D was the pink button at 60% opacity, 3.38:1 for its white text (needs 4.5:1).
- **Fix:** an unavailable Make 3D is drawn as the page's other unavailable controls are (sheet background, muted text, dashed border).
- **Prevention:** those states, in every theme.

### BUG-131: the empty drawing's hint ran off a phone screen in OpenDyslexic

- **Problem:** found by the layout check: "Empty: press Enter or click to add an atom" is SVG text, which does not wrap; at 390 px in OpenDyslexic it ran 41 px past both edges (all four themes).
- **Fix:** the SVG says only "Empty"; the how-to is in `#draw-said` and `#draw-keys`, which wrap.
- **Prevention:** `draw-empty` and `draw-undo` in every font and size.

### BUG-132: after Make 3D, focus stayed on the button

- **Problem:** found by the layout check's focus test (`draw-make-3d`): the new shape was drawn but focus stayed on Make 3D, far from the title that names it.
- **Fix:** as Generate here: focus moves to the title when a shape was drawn, and stays on Make 3D after a refusal.
- **Prevention:** the state's focus expectation.

### BUG-133: the editor's worker could pair an answer with the wrong question

- **Problem:** found by reading the code before it ran: `src/draw.js` kept one waiting slot, so a second question asked before the first answer arrived would take the first answer as its own, and the SMILES box showed the drawing as it was before (two keys pressed at once: the drawing CC, the box C).
- **First fix, not enough:** a queue in the order asked. It holds only while answers arrive in order; the coordinator asked for a check that delivers them out of order, and on that the queue gives each question the other's answer (mutant F118).
- **Fix:** every question carries an id, the worker (`src/generate-worker.js`) sends it back, and the answer goes to the question with that id; each caller still numbers its questions and drops an answer when a newer one was asked.
- **Prevention:** page state `draw-answer-order`: two Enters in one task (two questions before any answer), the answers delivered out of order through the page's own hook (`window.molLabDrawReorder`, webdriver only; no timed wait), and a log of what each question got. On a scratch copy with the old single-slot code it fails three ways ("SMILES from the drawing: C", each answer to its own question, the box should show CC); on the id pairing it passes in all 36 combinations. Mutant F118 puts the queue back and is killed by it.

### BUG-134: a charge of −0.57 e was written "−0.570 e"

- **Problem:** seen in the first page run: the per-atom list chose 2 or 3 decimals from a floating-point remainder.
- **Fix:** three decimals with a last zero dropped (MMFF94's increments have at most three).
- **Prevention:** `charge-colour` asserts "O −0.86 e" and "H1 +0.43 e".

## Verification (2026-12-04, ITER-004)

All counts below were measured on 2026-12-04, after the last change of round 3.

- **Unit tests:** `node --test tests/*.test.mjs`: 17 tests, 17 pass, 0 fail.
- **Quick check before the round 1 fixes:** 14 problems in 252 page states, all of them "Build it" in Gingham Sticker (BUG-008).
- **Full check:** `python3.13 tools/check_layout.py --shots <dir>`: `LAYOUT OK: 0 problems in 756 page states (36 theme x font x size combinations, 21 states each)`.
- **Injected defects, run 1:** `MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 16979 problems in 252 page states`. 32 are "content cut off inside" (BUG-001) and 16,847 are "low contrast" (BUG-004).
- **Injected defects, run 2:** `MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 48 problems in 252 page states`, 4 on `formula-hydrate` in each of the 12 combinations. The app refuses the wrong drawing, so the expected message, molecule and atom count are missing (BUG-013).
- **By eye:** every one of the 21 states at 1440 and 390 px in Seoul Y2K and Neon Usagi. Water, the formula states, the long-name lookup, iron at 3 cells and "not found" at 1440 and 390 px in Gingham Sticker and Holo Mochi. BUG-010's second fix, BUG-011 and BUG-012 came from this look. After round 2: the copper sulfate, C2H6O, C6H12O6 and oganesson states at 1440 and 390 px in Seoul Y2K and Neon Usagi.

RSI: about 1 hours of wall time for the Opus rounds, 5 full check runs -> top loss: the mocked PubChem hid two real behaviours (a wrong drawing, mixture records) until a live test -> fix: fixtures are now saved real responses (tools/cache/formula-C3H8O.json, 2d-cid-24463.sdf) and MOL_INJECT_DEFECT=2 replays the wrong-drawing case.

## Verification of 0.3.0 (2026-12-04, ITER-007)

Measured on this Mac (8 cores), 4 jobs, after the last change.

- **Unit tests:** 58 pass, 0 fail (53 at 0.2.0).
- **Full check:** `LAYOUT OK: 0 problems in 2772 page states (36 theme x font x size combinations, 77 states each)`, 333 s. axe-core: 0 violations; "needs review" printed by the check: color-contrast (gradient and canvas backgrounds, measured instead by the painted-pixel check) and skip-link (the target is the canvas, which axe cannot see as on screen until focused).
- **axe before and after**, the same 6 pages (water, iron atom, iron crystal, caffeine, salt, C2H6O) in 4 themes and 3 sizes: 0.2.0 had role-img-alt on 72 of 72 page loads (the unnamed canvas); 0.3.0 none.
- **Picture edge at 3:1** (share of edge pixels, 1440 px, four themes) on 0.2.0: iodine, bromine and nitrogen 0%, iridium 16 to 19%, rubidium 25 to 33%, caesium chloride 27 to 29%, shell rings 14 to 70%, cell outline 57%. 0.3.0: all pass the 90% line.
- **Injected defects:** `MOL_INJECT_DEFECT=1` reports 59,485 problems (101 cut off, 59,059 low contrast), `MOL_INJECT_DEFECT=2` 180 (84 wrong drawings): both OK.
- **Mutation gate:** 66 of 66 killed in 429 s, 4 at a time.
- **`tools/gates.sh`:** 8 of 8 in 1,189 s (0.2.0: about 27 minutes serial with 54 states per combination).
- **Not tested:** real screen readers, Firefox, Safari, real phones, Windows High Contrast themes (Chromium's forced-colours emulation only), a real printer.

RSI (0.3.0): about 1,190 s per gate pass with 43% more page states and 20 more mutants -> top loss: the injected-defect runs (207 and 220 s) now run axe on pages with tens of thousands of expected problems -> fix: none yet; candidate is running axe only in the clean full run, decided by Claude since it changes what the injected runs check.

## Audit run log (2026-12-04)

Pre-public audit, `docs/AUDIT-2026-12-04.md`. Agents and what they cost:

| Run | Agent | Tokens | Wall time | Verified by |
|---|---|---|---|---|
| Audit A, science and data | fable-auditor | not recorded | about 20 min | Claude re-ran its checks by script |
| Audit B, views and accessibility | fable-auditor | 233,718 | 22 min | Claude read the cited code; colour and contrast measurements not re-measured |
| Audit C, tests and trust | fable-auditor | 209,332 | 22 min | Claude read the cited code; mutant survivals reproduced by `tools/mutants.py` |
| Research, tools institutions use | Sonnet reader | not recorded | 18 min | 214 quotations checked by `research/check_quotes.py` |
| Research, data standards and licences | Sonnet reader | 97,001 | 28 min | 326 quotations checked by the same script |
| Fix set A (0.1.2) | Opus | 333,914 | about 1 h 45 min | Claude's own `tools/gates.sh` run, live PubChem, screenshots |
| Fix set B (0.2.0) | Opus | 225,239 | about 1 h 20 min | Claude's own `tools/gates.sh` run, data spot-check by script, live PubChem, screenshots |
| Fix set C (0.3.0) | Opus | 308,029 | about 1 h 40 min | Claude's own `tools/gates.sh` run (8 of 8), live PubChem, screenshots; CI then failed on Linux (fixed in 0.4.0, BUG-058) |
| Fix set D (0.4.0, first pass) | Opus | 289,124 | about 5 h 30 min | not accepted as delivered: reviewed by the next row |
| Review of set D (workflow, 16 agents) | Opus reviewers on claims, runtime attack, chemistry and the checks, each finding re-run by an Opus agent told to refute it; 8 Sonnet screenshot readers with planted defects among the pictures | 2,811,197 | 12.5 min | 35 of 35 findings confirmed by the refuting agents, 0 refuted; the Sonnet readers caught 13 of 16 planted defects; Claude re-read RT-1, CHEM-3 and CHK-1 in the code |
| Fix round on set D (workflow, 4 agents) | 3 Opus fixers on separate files (app, checks, documents), then 1 Opus integration pass | 1,070,899 | about 4 h | the integration pass's own runs (80 tests, 4,647 states, 115 of 115 mutants, Windows Chromium and Firefox); then Claude's own pass: BUG-095 to BUG-097 found by reading the screenshots and the hung WebKit run, and the verification below |
| Second screenshot-reader pass (workflow `wf_72f86e0b-4ea`) | 4 Sonnet readers on 260 final screenshots with 12 planted semantic defects (mutants F3, F35, F36 shot on the Windows machine) | 991,499 | 3.8 min | 12 of 12 planted caught; findings re-read by Claude; fixed as BUG-098 to BUG-105 |
| Fix of the readers' findings | 1 Opus agent | 280,702 | 34 min | its own before/after runs, then Claude's gate runs above |
| Browser runs on the Windows machine | `pcgates` (copies the working tree to a Windows 11 machine with 12 threads and runs the check there) | none (no model) | 5 to 17 min a run | the run's own verdict line and exit code |

Not covered by any run: a real screen reader, a real phone, Windows High Contrast themes, a printer.

RSI (0.1.2): about 1 h 45 min of Opus plus a 19 min gate run -> top loss: the gates run 36 combinations one after another, and every change-set needs at least two passes -> fix: parallel workers in the layout check and the mutation gate, first task of change-set C, with proof that the results are identical.
RSI (0.2.0): about 1 h 20 min of Opus plus a 27 min gate run (54 states per combination now) -> top loss: the same serial gates, now 27 to 30 min a pass -> fix: as above, queued first in change-set C. Second loss: the first CI run failed in 15 s on an unsupported runner image -> fix: runner pinned to ubuntu-24.04; CI then passed on Linux in 1 h 7 min.
