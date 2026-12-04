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

## Verification (2026-12-04, ITER-004)

All counts below were measured on 2026-12-04, after the last change of round 3.

- **Unit tests:** `node --test tests/*.test.mjs`: 17 tests, 17 pass, 0 fail.
- **Quick check before the round 1 fixes:** 14 problems in 252 page states, all of them "Build it" in Gingham Sticker (BUG-008).
- **Full check:** `python3.13 tools/check_layout.py --shots <dir>`: `LAYOUT OK: 0 problems in 756 page states (36 theme x font x size combinations, 21 states each)`.
- **Injected defects, run 1:** `MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 16979 problems in 252 page states`. 32 are "content cut off inside" (BUG-001) and 16,847 are "low contrast" (BUG-004).
- **Injected defects, run 2:** `MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick` exits 1: `LAYOUT FAIL: 48 problems in 252 page states`, 4 on `formula-hydrate` in each of the 12 combinations. The app refuses the wrong drawing, so the expected message, molecule and atom count are missing (BUG-013).
- **By eye:** every one of the 21 states at 1440 and 390 px in Seoul Y2K and Neon Usagi. Water, the formula states, the long-name lookup, iron at 3 cells and "not found" at 1440 and 390 px in Gingham Sticker and Holo Mochi. BUG-010's second fix, BUG-011 and BUG-012 came from this look. After round 2: the copper sulfate, C2H6O, C6H12O6 and oganesson states at 1440 and 390 px in Seoul Y2K and Neon Usagi.

RSI: about 1 hours of wall time for the Opus rounds, 5 full check runs -> top loss: the mocked PubChem hid two real behaviours (a wrong drawing, mixture records) until a live test -> fix: fixtures are now saved real responses (tools/cache/formula-C3H8O.json, 2d-cid-24463.sdf) and MOL_INJECT_DEFECT=2 replays the wrong-drawing case.
