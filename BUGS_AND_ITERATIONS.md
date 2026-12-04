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

## Verification (2026-12-04, ITER-004)

All counts below were measured on 2026-12-04, after the last change of round 3.

- **Unit tests:** `node --test tests/*.test.mjs`: 17 tests, 17 pass, 0 fail.
- **Quick check before the round 1 fixes:** 14 problems in 252 page states, all of them "Build it" in Gingham Sticker (BUG-008).
- **Full check:** `python3.13 tools/check_layout.py --shots <dir>`: `LAYOUT OK: 0 problems in 756 page states (36 theme x font x size combinations, 21 states each)`.
- **Injected defects, run 1:** `MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 16979 problems in 252 page states`. 32 are "content cut off inside" (BUG-001) and 16,847 are "low contrast" (BUG-004).
- **Injected defects, run 2:** `MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 48 problems in 252 page states`, 4 on `formula-hydrate` in each of the 12 combinations. The app refuses the wrong drawing, so the expected message, molecule and atom count are missing (BUG-013).
- **By eye:** every one of the 21 states at 1440 and 390 px in Seoul Y2K and Neon Usagi. Water, the formula states, the long-name lookup, iron at 3 cells and "not found" at 1440 and 390 px in Gingham Sticker and Holo Mochi. BUG-010's second fix, BUG-011 and BUG-012 came from this look. After round 2: the copper sulfate, C2H6O, C6H12O6 and oganesson states at 1440 and 390 px in Seoul Y2K and Neon Usagi.

RSI: about 1 hours of wall time for the Opus rounds, 5 full check runs -> top loss: the mocked PubChem hid two real behaviours (a wrong drawing, mixture records) until a live test -> fix: fixtures are now saved real responses (tools/cache/formula-C3H8O.json, 2d-cid-24463.sdf) and MOL_INJECT_DEFECT=2 replays the wrong-drawing case.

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

Not covered by any run: a real screen reader, a real phone, Windows High Contrast themes, a printer.

RSI (0.1.2): about 1 h 45 min of Opus plus a 19 min gate run -> top loss: the gates run 36 combinations one after another, and every change-set needs at least two passes -> fix: parallel workers in the layout check and the mutation gate, first task of change-set C, with proof that the results are identical.
RSI (0.2.0): about 1 h 20 min of Opus plus a 27 min gate run (54 states per combination now) -> top loss: the same serial gates, now 27 to 30 min a pass -> fix: as above, queued first in change-set C. Second loss: the first CI run failed in 15 s on an unsupported runner image -> fix: runner pinned to ubuntu-24.04; CI then passed on Linux in 1 h 7 min.
