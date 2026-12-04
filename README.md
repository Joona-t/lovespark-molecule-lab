# Molecule Lab

Type a formula or a name and see the molecule in 3D.

Molecule Lab is a free web page from the LoveSpark suite. You type a composition such as `C2H6O`, `Ca(OH)2` or `CuSO4·5H2O`. The lab compiles it to atom counts and shows every molecule made of exactly those atoms, in 3D. A clickable periodic table shows each element as an atom and as it is found in nature.

No ads. No accounts. Nothing collected. MIT licensed.

Made by Joona and Claude.

## Open it

The page has no build step. It needs a small local web server, because browsers do not load ES modules from `file://`.

```sh
./start.sh
```

Then open the address it prints: `http://127.0.0.1:8765/`. The server only listens on this computer. Stop it with Ctrl+C.

## How typing works

The lab tries these in order and stops at the first that fits:

1. **An element.** An exact symbol (`Fe`, `Co`), an element name (`iron`) or an atomic number (`26`). Symbols are case sensitive: `Co` is cobalt, `CO` is carbon monoxide.
2. **A composition.** Anything that compiles as a formula: `C2H6O`, `CH3OCH3`, `Ca(OH)2`, `CuSO4·5H2O`, subscript digits too. A hydrate dot may be typed as `·`, `.`, `*` or `•`. A number in front (`2H2O`) is a count of molecules: one is drawn and the page says so. A formula typed in lower case (`h2o`) gets an offer to show `H2O`. `D` and `T` are not element symbols: type `heavy water` instead. The lab adds up the atoms, writes them in Hill order and gathers every molecule with that composition: the built-in crystals and compounds first, then PubChem's formula search. The first match that can be drawn is shown; all of them sit in a strip above the viewer. PubChem's names are written in the same plain lower case as the built-in ones (`dimethyl ether`, `D-glucose`, `iron(III) oxide`). A drawing whose atoms differ from the composition is never shown: the page says so instead. If a word made only of letters compiles but matches nothing (`BaCoN`), it is tried as a name next.
3. **A crystal** by name (`table salt`, `magnesium oxide`).
4. **A built-in compound** (`water`, `caffeine`).
5. **An earlier lookup** kept in this browser.
6. **A name on PubChem.** The lab asks PubChem for the compound's 3D shape. If PubChem has none, it uses the flat drawing.

If PubChem does not answer within 15 seconds, or says it is busy, the lab asks up to twice more before it says PubChem could not be reached. An answer that cannot be used (a drawing with no atoms, an unknown element, a bond to an atom that is not there) is never shown or kept, and the message says so.

A formula that does not compile gets a plain message that says where it went wrong. A formula longer than 200 characters, with brackets more than 10 deep, or with more than 10,000 atoms is refused with a message too.

## The three views

- **The atom.** A Bohr model: protons and neutrons in the nucleus, electrons on rings, shell by shell. The nucleus is one real atom: the element's most common isotope (mercury-202, nickel-58), or for an element with no stable isotope the longest-lived one (CIAAW 2024). It is a teaching picture, and the page says so.
- **The pure element.** What the element is at room temperature and normal pressure: a metal crystal, a molecule such as O2 or S8, single atoms of a noble gas, graphite for carbon, the spiral chains of selenium and tellurium. Crystal cells come from published records (the Crystallography Open Database) or ASE, and each is checked against the element's density. You can grow a crystal block to 3 cells wide.
- **Molecules and crystals.** Compounds in ball and stick or space filling, with labels if you want them. Salts with lattice data are drawn as an ion crystal with each ion at its own size (Shannon's ionic radii). Quartz and graphite are drawn from their published cells.

Drag to turn. To zoom, scroll while the picture has focus or hold Ctrl and scroll; on a touch screen two fingers turn and pinch, and one finger scrolls the page. The buttons under the picture turn, tilt and zoom (hold one to keep going), and on the focused picture the arrow keys turn, `+` and `−` zoom and `0` resets.

## Accessibility

Aimed at WCAG 2.2 level AA. What is built in (0.3.0):

- **The picture has words.** The 3D picture is an image named after what it shows (`role="img"`, labelled "3D picture:" and the title). Under it a description counts the atoms and bonds and says what each atom is bonded to, so ethanol and dimethyl ether read differently; for larger molecules the bonds are summed by kind and every atom is listed in a disclosure.
- **Nothing needs dragging.** Six buttons turn, tilt and zoom; they repeat while held. The hint under them lists only what works on the device in use.
- **Focus stays where you acted.** Picking an element, a chip, a view or another match keeps focus on that control and a status message says what is shown ("Showing dimethyl ether, 2 of 2"). Only a typed search moves focus, to the title, fully in view. A control at its limit says so and keeps focus. After "forget all", focus goes to the search box. The skip link moves focus to the picture (or the title) and leaves the address alone.
- **Colour is never the only cue.** Each element category has its own corner mark (circle, square, diamond, triangles, plus, cross, hexagon, bar, star) on the table and in the legend; protons carry a "+" in the atom view. Dark atoms get a light rim, and shell rings and cell outlines are solid tubes, at 3:1 or more against the stage in every theme.
- **Errors say where.** A formula that does not compile is caught before anything is sent; the message names the character ("the 5th character"), the field is marked invalid and the fault is selected.
- **The periodic table** moves by arrow keys in reading order through the lanthanides and actinides; Home and End go to the ends of a row, Ctrl+Home and Ctrl+End to hydrogen and oganesson. Each element's name gives its period and group.
- **Motion** has one control for the model and the glyph background, is remembered in this browser, starts off when the system asks for reduced motion, and follows a change of that setting. Turning the model stops its spin.
- **Windows High Contrast (forced colours):** pressed and current states use system colours, categories keep their colours, the stage stays dark with a border.
- **Also:** Back returns to the previous molecule; the picture stays sharp after browser zoom; without WebGL, or when the graphics driver drops the picture, the page says so and hides what cannot work; printing gives a white sheet with the picture redrawn for paper, the facts and the page's address; the search box takes 400 characters.

The layout check runs axe-core 4.11.1 on every page state in every theme and size (zero violations), checks where focus is after every action, and measures the picture's edge against the stage on screenshots.

**Not tested:** real screen readers (VoiceOver, NVDA, JAWS, TalkBack), Firefox and Safari (the checks run Chromium only), real phones and tablets (only emulated sizes), Windows High Contrast themes themselves (only Chromium's forced-colours emulation), and a real printer (only print emulation).

## Themes and fonts

Four themes, the LoveSpark Korean set from Glyph Grid Studio: Seoul Y2K (the default), Gingham Sticker, Holo Mochi and Neon Usagi (dark). A slow glyph field is drawn behind the page in every theme. It stands still if your system asks for reduced motion.

Three font choices: the theme font (Black Han Sans headings with Lexend body text), OpenDyslexic and Atkinson Hyperlegible. Your choice of theme and font is kept in this browser.

## Privacy

- Nothing is collected. There is no analytics and no account.
- A lookup sends only the typed name or formula to PubChem, the open chemistry database of the US National Institutes of Health. Nothing else leaves your computer.
- Lookups are cached in this browser's IndexedDB, so they open offline next time. "Forget all" removes them, compounds and formula searches alike.
- The page's security policy only allows its own files and PubChem.

## For developers

Run every gate, in order, with one summary line at the end:

```sh
tools/gates.sh
```

It runs the unit tests, the offline rebuild (which must leave `data/` byte-identical), the checksums of the vendored three.js and axe-core, a search for local paths, the full layout check, both injected-defect runs and the mutation gate. The sections below run them one at a time.

Rebuild the data in `data/`:

```sh
python3 tools/build_data.py            # fetches what tools/cache/ lacks from PubChem (kept under 3 requests a second)
python3 tools/build_data.py --offline  # rebuilds from tools/cache/ only, no network
```

`tools/cache/MANIFEST.json` lists every cached file with its source URL, its sha256 and the day it was retrieved. The build stops if a cached file no longer matches its sha256, and stamps `data/*.json` with the latest retrieval day of the files it read, so an offline rebuild gives the same bytes on any day and in any time zone.

Run the unit tests:

```sh
node --test tests/*.test.mjs
```

Run the layout check. It needs Python 3.13 with the versions in `tools/requirements-check.txt` (Playwright and Pillow). It serves the repo itself and answers PubChem requests from `tools/cache/` and constructed stand-ins, so nothing leaves the machine.

```sh
python3.13 tools/check_layout.py               # every theme, font and screen size, 78 page states each
python3.13 tools/check_layout.py --jobs 4      # 4 combinations at a time (default: half the CPU count; --jobs 1 is serial)
python3.13 tools/check_layout.py --quick       # theme font only
python3.13 tools/check_layout.py --smoke       # one theme, one font, one size: every state in under a minute
python3.13 tools/check_layout.py --shots DIR   # also saves screenshots to DIR
```

It fails on axe-core violations (WCAG 2.0 to 2.2 A and AA, and best practice; axe's "needs review" items are counted and printed), focus that is not where it should be after an action, sideways scroll, content cut off inside a box, text or controls running out of their card, text on text, small tap targets, low contrast measured on the painted pixels, a 3D picture that is missing or cut off, and a 3D scene that does not draw what the page says. The scene is counted from what is drawn, not from the model: one sphere per atom; in the atom view as many protons and electrons as the atomic number, and the right number of neutrons; two sticks per bond order in ball and stick and none in space filling; one label per atom when Labels is on. Each state also checks its message, title, list of matches, address, facts and notes, "Your lookups", and how many requests reached the stand-in PubChem (retries, timeouts and shared requests).

To prove the check still catches real defects, run it with past bugs put back. Each run passes only when the check reports the problems that defect must cause, and prints `INJECT 1 OK` or `INJECT 2 OK`; `BROKEN` means the check has gone blind to it:

```sh
MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick   # a shelf that cuts chips in half, and a haze that washes out text
MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick   # the app's guard against wrong drawings removed, and PubChem
                                                                # answering copper sulfate with the sodium chloride drawing
```

The mutation gate puts small mistakes into a temporary copy of the app, one at a time (a flipped sign, a removed guard, a wrong count), and runs the unit tests and the smoke check on each. Every mistake must be caught:

```sh
python3.13 tools/mutants.py            # --jobs N runs N mutants at once, each in its own copy
```

`tools/vendor/` holds the check's copy of axe-core 4.11.1 (MPL-2.0, with its licence files and `SHA256SUMS`). It is a test tool and is never served to the page.

`tools/vendor_three.sh` says how `vendor/` was made from three.js 0.187.0 and checks it against `vendor/SHA256SUMS`.

## Honest limits

- 43 of the 118 elements have no "pure element" view. For 23 of them nothing is known about the solid (most are made a few atoms at a time), 18 have a crystal type the lab does not draw yet, caesium has no record whose cell matches its density, and mercury is a liquid. The atom view works for all 118.
- Only 8 salts have lattice data (plus diamond, graphite and quartz). Other salts come from PubChem as a flat drawing laid in space, and the page says so.
- The composition search offers at most 8 molecules for one composition. It only lists named, neutral compounds and leaves out isotope-labelled records. Mixtures of separate molecules (PubChem lists "cyclopropane--water (1/1)" under C3H8O) are left out whenever a single molecule has the composition. Salts and hydrates, which are several units by nature, are kept.
- Charges are not supported in formulas. Type the neutral composition.
- The plain metal crystals from ASE (Ashcroft and Mermin) state no temperature, and some of their cell edges are given to fewer digits than the measurement had (niobium 3.30 Å). The page says where a value comes from.
- The 3D shapes are computed conformers from PubChem, not measurements. Real molecules bend and vibrate.
- The Bohr atom is a model. Real electrons form clouds, and the nucleus is drawn far too big.

## Licence

MIT. See `LICENSE`. Data, fonts and libraries keep their own terms: see `CREDITS.md`.
