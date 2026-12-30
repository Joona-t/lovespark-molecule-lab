# Molecule Lab

Type a formula or a name and see the molecule in 3D.

Molecule Lab is a free web page from the LoveSpark suite. You type a composition such as `C2H6O`, `Ca(OH)2` or `CuSO4·5H2O`. The lab compiles it to atom counts and shows every molecule made of exactly those atoms, in 3D. A clickable periodic table shows each element as an atom and as it is found in nature.

No ads. No accounts. Nothing collected. MIT licensed.

Made by Joona.

## Open it

The page has no build step. It needs a small local web server, because browsers do not load ES modules from `file://`.

```sh
./start.sh
```

Then open the address it prints: `http://127.0.0.1:8765/`. The server only listens on this computer. Stop it with Ctrl+C.

**Browsers.** The page needs JavaScript modules, and the 3D picture needs WebGL 2. Without JavaScript the page says so; if the modules cannot start, a message says what the browser lacks. Every page state is checked in Chromium (the full check) and in WebKit, Safari's engine (a smoke run of every state), each in the version Playwright 1.60 ships. A Firefox smoke run is in the gates and in CI, but Firefox could not start on the Mac where 0.4.0 was built (see `BUGS_AND_ITERATIONS.md`, ITER-008), so no Firefox result exists yet. Older browsers are not tested, and no minimum version is claimed.

**Offline.** After one visit, a service worker (`sw.js`) keeps a copy of the lab, so it opens without a connection; it always tries the network first, so a new version is used as soon as it is published.

## How typing works

The lab tries these in order and stops at the first that fits:

1. **An element.** An exact symbol (`Fe`, `Co`), an element name (`iron`) or an atomic number (`26`). Symbols are case sensitive: `Co` is cobalt, `CO` is carbon monoxide.
2. **SMILES** (0.5.0). Text that is plainly SMILES is generated in the browser (below). The rule, in `src/smiles.js`:
   - text that is not valid SMILES syntax is a formula or a name;
   - text that is plainly SMILES has a bond sign (`=`, `#`, `/`, `\`), `@`, a ring number, brackets or parentheses, a dot between pieces, an aromatic atom (`c1ccccc1`), or the same atom twice in a row (`CCO`: formulas count atoms with numbers, they do not repeat a symbol);
   - anything else that is valid SMILES (`CO`, `NO`, `CN`, `OCO`) is also a formula, and is read as a formula first: the message says so and offers **Read … as SMILES**; after that, it offers **Read … as a formula** back;
   - letters with a lower-case letter in them (other than `Cl` and `Br`) are a name, never SMILES (`bob`, `noon`). Element symbols and names come before all of this (`C` is carbon, `Co` cobalt).
3. **A composition.** Anything that compiles as a formula: `C2H6O`, `CH3OCH3`, `Ca(OH)2`, `CuSO4·5H2O`, subscript digits too. A hydrate dot may be typed as `·`, `.`, `*` or `•`. A number in front (`2H2O`) is a count of molecules: one is drawn and the page says so. A formula typed in lower case (`h2o`) gets an offer to show `H2O`. `D` and `T` are not element symbols: type `heavy water` instead. The lab adds up the atoms, writes them in Hill order and gathers every molecule with that composition: the built-in crystals and compounds first, then PubChem's formula search. The first match that can be drawn is shown; all of them sit in a strip above the viewer. PubChem's names are written in the same plain lower case as the built-in ones (`dimethyl ether`, `D-glucose`, `iron(III) oxide`). A drawing whose atoms differ from the composition is never shown: the page says so instead. If a word made only of letters compiles but matches nothing (`BaCoN`), it is tried as a name next.
4. **A crystal** by name (`table salt`, `magnesium oxide`).
5. **A built-in compound** (`water`, `caffeine`).
6. **An earlier lookup** kept in this browser.
7. **A name on PubChem.** The lab asks PubChem for the compound's 3D shape. If PubChem has none, it uses the flat drawing.

If PubChem does not answer within 15 seconds, or says it is busy, the lab asks up to twice more before it says PubChem could not be reached. An answer that cannot be used (a drawing with no atoms, an unknown element, a bond to an atom that is not there) is never shown or kept, and the message says so.

A formula that does not compile gets a plain message that says where it went wrong. A formula longer than 200 characters, with brackets more than 10 deep, or with more than 10,000 atoms is refused with a message too.

## The three views

- **The atom.** A Bohr model: protons and neutrons in the nucleus, electrons on rings, shell by shell. The nucleus is one real atom: the element's most common isotope (mercury-202, nickel-58), or for an element with no stable isotope the longest-lived one (CIAAW 2024). It is a teaching picture, and the page says so.
- **The pure element.** What the element is at room temperature and normal pressure: a metal crystal, a molecule such as O2 or S8, single atoms of a noble gas, graphite for carbon, the spiral chains of selenium and tellurium. Crystal cells come from published records (the Crystallography Open Database) or ASE, and each is checked against the element's density. You can grow a crystal block to 3 cells wide.
- **Molecules and crystals.** Compounds in ball and stick or space filling, with labels if you want them. Salts with lattice data are drawn as an ion crystal with each ion at its own size (Shannon's ionic radii). Quartz and graphite are drawn from their published cells.

Drag to turn. To zoom, scroll while the picture has focus or hold Ctrl and scroll; on a touch screen two fingers turn and pinch, and one finger scrolls the page (true from 0.4.0: before it, three.js's controls blocked one-finger scrolling over the picture).

## Shapes generated in the browser (0.5.0)

A SMILES, or **Generate here** on a PubChem 3D shape, makes a 3D shape in your browser, in a background thread, with OpenChemLib 9.26.0: its conformer generator builds one conformer (seeded, so the same SMILES and seed give the same coordinates), then the MMFF94s force field minimises it. **Generate here** reads the PubChem shape's structure (its stereo from the coordinates), generates the same molecule and shows the heavy-atom RMSD to PubChem's shape: the best rotation (Kabsch, by Horn's quaternion method, never a reflection), with equivalent atoms allowed to swap. Nothing is sent anywhere.

Every structure has a card, **How this shape was made**: the source, the method and its version, the force field, whether minimisation converged and its final energy, the seed, the stereo, the geometry check, and in so many words: in vacuo, one conformer, not a global minimum search. A link carries the SMILES and the seed; the citation names OpenChemLib, MMFF94s and both.

What it does not do, and what it refuses rather than guess:

- **One conformer, in vacuo.** No solvent and no search for the lowest-energy shape. A flexible molecule has many shapes; this is one (**Make conformers**, below, gives a sampled set).
- **Elements:** H, C, N, O, F, Si, P, S, Cl, Br and I only, the elements MMFF94 is made for. Metals, salts and boron are refused, with the reason.
- **One piece.** Separate pieces (`CCO.O`, `[Na+].[Cl-]`) are refused: one conformer cannot say where they sit relative to each other. Radicals are refused (MMFF94 has no parameters for them), and so are atoms MMFF94 cannot type (`O=O`).
- **At most 100 heavy atoms,** so the page stays responsive (PubChem itself computes 3D shapes only up to 50). A new request cancels one still running.
- **Stereo:** R/S and E/Z are read back from the 3D coordinates and compared with the SMILES; a mismatch is refused. A stereocentre or double bond the SMILES leaves open is drawn one way, and the page says which.
- **The force field's own gaps.** OpenChemLib 9.26.0 typed carbon dioxide's oxygens as carboxylate oxygens, so MMFF94s drew its C=O at 1.405 Å (experiment 1.162). Molecule Lab patches that one line of OpenChemLib (patch OCL-1, `vendor/openchemlib/PATCHES.md`; BUG-106), and CO2 is now drawn at 1.163 Å. MMFF94 itself has no parameters for the bonds in CS2, SO2, N2 and cyanogen's central C–C, and its fallback rule treats them as single bonds, so they still come out 0.16 to 0.36 Å too long. Every bond between heavy atoms that minimisation moves more than 0.15 Å from the generator's own starting length is refused, naming the bond and both lengths. Two strained cages (bicyclo[1.1.1]pentane, tetrahedrane) are refused by the same check.
- **The geometry check,** with Friedrich and others' limits (J. Chem. Inf. Model. 2017): a bond more than 0.2 Å from its ideal, an angle more than 12° from its ideal (16° at O, S and P), an aromatic ring more than 20° out of plane, or atoms four or more bonds apart overlapping by more than 30% of their van der Waals radii (Bondi's) refuses the shape. Ideal bonds are sums of Pyykkö's covalent radii (aromatic: the mean of single and double). Ideal angles are VSEPR's (109.47°, 120°, 180°), with our own additions, stated here because VSEPR has no number for them: the angle inside a ring of 3, 4 or 5 atoms is the ring's own (60°, 90°, 108°), and the other angles at such an atom are not checked (cubane's H–C–C is 125° by geometry alone); at an sp2 atom the angles outside its rings share what the ring leaves of 360° (furan's H–C–C, 126°); at an atom shared by two small rings only 3- and 4-ring angles are checked; divalent sulfur and trivalent phosphorus with lone pairs use 95.5°, the middle of their measured 92° to 99° (CCCBDB: H2S 92.1°, PH3 93.3°, thiophene 92.2°, dimethyl sulfide 98.9°); a nitrogen with three neighbours next to a double or aromatic bond is planar; a hydrogen on N or O close to N, O or F is a hydrogen bond, not a clash.
- **Known false refusals** in the fixed set (`tools/reference/generator-set.json`): metformin (an NH angle 15° from planar, as MMFF94s draws it) and the glycine zwitterion (its carboxylate's O–C–O, 133°). They are refused, not drawn wrong.

The gates: `tools/check_generator.mjs` compares water, ammonia, methane, ethanol and carbon dioxide with CCCBDB's experimental geometries (0.05 Å and 3°), runs the 126 fixed SMILES (108 drawn, 18 refused, each with its locked reason), and generates each drawn one twice to prove the same seed gives the same coordinates. Its fourth part (0.6.0) makes conformer ensembles of butane, cyclohexane, hexane, propanol, L-alanine, methylcyclohexane and ibuprofen (one stereocentre) twice each and fails unless the same seed gives the same ensemble, the energies are sorted, every kept conformer is at an MMFF94s minimum (its coordinates minimised again by a fresh force field converge and drop by less than 0.001 kcal/mol, and the energy and "converged" shown agree with that measurement), no two kept conformers are within 0.1 Å of each other (measured again by the gate, against its own stated cutoff), butane's lowest is anti and cyclohexane's lowest is a chair. `tools/vendor_openchemlib.sh PACKAGE_DIR` rebuilds the patched OpenChemLib from the npm package and compares it byte for byte.

## Conformers, measuring, and files in and out (0.6.0)

**Conformers.** On a generated shape, **Make conformers** asks OpenChemLib's conformer generator for 1 to 50 conformers (10 by default), seeded with the shape's seed: likely torsion sets first, then random ones. Each is minimised with MMFF94s and checked as a single shape is (atom typing, the bond cross-check, stereo, the geometry check); one that fails is dropped and counted. Duplicates are removed: a conformer within 0.1 Å heavy-atom RMSD of a lower one (best rotation, the molecule's own symmetries allowed to swap atoms; never a reflection, so mirror-image conformers such as butane's two gauche forms are both kept) is the same shape. Measured on the generator's own output, duplicates came out at 0.000 Å and distinct conformers at 0.459 Å or more, so the cutoff sits well inside the gap. The list gives each conformer's energy relative to the lowest kept (kcal/mol), its energy and whether minimisation converged; **Previous**, **Next** and the menu step through them, and each has its own link (`#smi=…&seed=…&conf=10&k=2`) that makes the same ensemble again and opens that conformer. The card says how many were requested, made, dropped, removed as duplicates and kept, the cutoff, and "a stochastic sample, not an exhaustive search". It runs in the worker; **Stop** cancels it.

**Dihedral angles.** **Bonds and angles** has a third table: every proper torsion A–B–C–D over each bond B–C, heavy atoms only unless the box asks for hydrogens too. The sign is IUPAC's: looking along B to C, positive when the near bond turns clockwise to cover the far one, −180° to 180° (`tests/structures.test.mjs` checks it analytically, ethane staggered at 60° and 180°, butane anti at 180°, cyclohexane's chair at ±55°).

**Measuring between atoms.** Click 2, 3 or 4 atoms on the picture (a press that does not drag; the atom whose ball is the nearest thing under the pointer, so a click on a bond drawn in front of an atom picks nothing), or type their names as **Numbers** shows them (`C1 C2 C3 C4`, any case) and press Enter: 2 give a distance, 3 an angle, 4 a dihedral. The result is written under the box and said by the page's status line; picked atoms get a halo. A name that is not there is said, with an example.

**Opening a file.** **Open a structure file**, or drop one on the picture: MOL and SDF (V2000 and V3000, the first record), XYZ (bonds perceived from covalent radii, and said so) or PDB (small molecules: ATOM, HETATM and CONECT). It is read in the browser and never uploaded. The coordinates are drawn as given; the card says "Imported file NAME, coordinates as given, not minimised", the geometry check runs and its verdict is shown (the file is not refused for it), and R/S and E/Z are read from the coordinates. **Minimise with MMFF94s** makes a new structure, labelled as minimised; the file's own coordinates stay as they were. A file that cannot be read is refused with its line number and reason; a protein over 10,000 atoms is pointed to Mol*. A link cannot carry a file, and Copy link says so.

**Saving files.** **Export** (after the picture's own controls, its legend and Measure between atoms, so an open Export never pushes those away from the picture) saves SDF, MOL, XYZ or PDB, and input files for ORCA, Gaussian, Psi4 and NWChem, each with a comment naming the source, method, energy, Molecule Lab version and date. The quantum-chemistry inputs carry the charge and the multiplicity computed from the structure (asked for when a radical, an odd electron count or a transition metal leaves it open) and a method line, B3LYP/def2-SVP geometry optimisation, marked in the file as a common default to edit, not chosen for anyone's problem. **Save PNG** draws the picture at 1×, 2× or 4× its size on screen or at a width in pixels, optionally on a transparent background, with the labels as shown and the provenance in the PNG's text. `docs/EXPORT-FORMATS.md` gives each format's syntax with the manual pages it follows.

What these do not do:

- **Conformers are a sample.** A conformation the generator did not reach is not listed; nothing guarantees the global minimum. All in vacuo, MMFF94s only.
- **Exports choose no method.** No solvent, dispersion, frequencies, memory or processor settings; the inputs are checked against the manuals' syntax, not run in the programs.
- **Multiplicity is not detected** for an even-electron molecule whose ground state is not a singlet (O2 is a triplet): choose it in the menu.
- **XYZ** has no bonds or charges: stereo is not perceived and minimising is not offered for it. **PDB** holds 3 decimals, so its round trip is within 5e-4 Å, not 1e-4 Å (MOL, SDF and XYZ are within 1e-4 Å).
- **No structure file** for a crystal, an atom, a gas or a flat drawing; the page says why and offers the PNG.
- **Imported files** are not kept in the browser and have no link.

## Drawing, point groups and partial charges (0.7.0)

**Draw a structure.** Under the search box, **Draw a structure** opens a 2D editor: pick an element from the palette, click to add atoms (a click on the selected atom grows a bonded one, Shift+click bonds two atoms), click a bond to select it and again to make it double or triple, add a benzene, cyclohexane or cyclopentane ring, change charges, draw wedges and hashes, delete, undo and redo. Everything is a key too: in the drawing the arrow keys select atoms, Shift+arrows bonds, Enter adds an atom, letters set elements (L for Cl, B for Br), 1 2 3 set the bond order, + and − the charge, W a wedge or hash, Ctrl+Z undo; the selection is written under the drawing and said to screen readers. Hydrogens are written on heteroatoms (OH, NH₂). The SMILES box under it follows the drawing (OpenChemLib reads the drawing in a worker in the browser), and **Draw this SMILES** draws a typed one. **Make 3D** sends the SMILES to the same generator as a typed SMILES, with the same checks, stereo comparison and refusals; the card says the shape came from the editor. Stereo comes only from what is drawn (wedges, hashes) or typed (@, / \); a centre without it is left open and the generator says which way it drew it. Why this editor and not OpenChemLib's: `docs/EDITOR.md`.

**Point group.** Under the description of every molecule on screen: its point group and symmetry elements in words, for example "Point group: C2v (tolerance 0.1 Å …). Symmetry elements: 1 C2 axis; 2 mirror planes containing the main axis (σv)." The atoms are centred on their centre of mass, and an operation counts when it moves every atom to within 0.1 Å of an atom of the same element. The method and its tests (water C2v to SF6 Oh, on hand-built and generated shapes): `docs/POINT-GROUP.md`.

**Colour by charge.** On a shape generated or minimised in the browser, **Colour by charge** colours each atom by its MMFF94 partial charge, red negative and blue positive, with a legend in units of e and every atom's charge listed in words. These are MMFF94 force-field partial charges (bond-charge increments on the formal charges, Halgren 1996), not measured, not a quantum-chemical population analysis; they are what MMFF94's electrostatic term uses. OpenChemLib computes them but did not expose them, so patch OCL-2 opens them (`vendor/openchemlib/PATCHES.md`); `tests/charges.test.mjs` checks nine molecules against values worked out by hand from MMFF94's parameter rows.

What these do not do:

- **The editor** has no dragging, free-hand bond angles or clean-up, no elements beyond the palette (type them in a SMILES), no radicals, isotopes, query features or reactions, and no copy and paste of drawings. A drawing is not kept when the page is closed.
- **Point groups** are those of the one conformer on screen within 0.1 Å, not of the molecule averaged over its motions. Axes above C8 are not looked for; flat drawings and structures over 300 atoms get none.
- **Charges** are shown only for shapes generated or minimised here: PubChem's shapes, the built-in ones and files as given have none in the page. They depend on the bonds, not on the shape, so every conformer of a molecule has the same charges; they are not dipoles, electrostatic potentials or charges from any quantum method.

## What a picture is, and how to share it

- **Where it comes from.** A molecule from PubChem shows its PubChem CID (linked to its record, as plain text while Built-in only is on), its IUPAC name, its InChIKey and the day it was retrieved. A computed 3D shape carries PubChem's own words on what such shapes are and are not. A crystal names its paper and its Crystallography Open Database record.
- **Cite this** gives a citation for what is on screen, with a copy button.
- **Bonds and angles** lists every bond length and angle as a table, each atom named by symbol and number (C1 is carbon 1; the page's example is the molecule's own first atom, such as F1 on F2); **Numbers** (under Labels) puts the same names on the picture. At 320 px both tables fit the card in every font; a table that is still wider (sucrose's angles) scrolls sideways in its own box, says so in a line above it, and never breaks a word. A flat drawing gets no table (its lengths are drawing units, and the page says so). A crystal gives each element's neighbours, one row per distance (distances within 2% count as one): zinc and cadmium have 6 at one distance and 6 a little further, and the first row is the coordination number. H2 and F2 are drawn at their measured bond lengths from NIST CCCBDB, shown with the decimals the source gives. `docs/GEOMETRY-CHECK.md` compares the built-in shapes with experiment.
- **The address** carries what is shown and how (the record, ball and stick or space filling, labels or numbers, the block size), so a copied link opens the same picture. **Copy link**, **Save picture** (a PNG with a caption naming the molecule, its source and the version) and **Full screen** sit beside the picture.
- **Built-in only** (the switch under the search box, or `?pubchem=off` in the address): nothing is sent to PubChem. It stops a lookup already on its way, shows the PubChem and COD record links as plain text, and rides on every link between the lab and its statement pages as `?pubchem=off`; only the switch turns lookups back on. The site's own server still serves the page. The buttons under the picture turn, tilt and zoom (hold one to keep going), and on the focused picture the arrow keys turn, `+` and `−` zoom and `0` resets.

## Accessibility

Aimed at WCAG 2.2 level AA. The statement is `accessibility.html` (from `ACCESSIBILITY.md`), and the criterion-by-criterion report is `docs/ACCESSIBILITY-CONFORMANCE.md`. What is built in:

- **The picture has words.** The 3D picture is an image named after what it shows (`role="img"`, labelled "3D picture:" and the title). Under it a description counts the atoms and bonds and says what each atom is bonded to, so ethanol and dimethyl ether read differently; for larger molecules the bonds are summed by kind and every atom is listed in a disclosure.
- **Nothing needs dragging.** Six buttons turn, tilt and zoom; they repeat while held. The hint under them lists only what works on the device in use.
- **Focus stays where you acted.** Picking an element, a chip, a view or another match keeps focus on that control and a status message says what is shown ("Showing dimethyl ether, 2 of 2"). A typed search and the "Did you mean H2O?" button move focus to the title, fully in view. A control at its limit says so and keeps focus. After "forget all", focus goes to the search box. When the browser refuses Copy link, focus goes to a box holding the link, selected. The skip link moves focus to the picture (or the title) and leaves the address alone. The arrow keys move it through the periodic table.
- **Colour is never the only cue.** Each element category has its own corner mark (circle, square, diamond, triangles, plus, cross, hexagon, bar, star) on the table and in the legend; protons carry a "+" in the atom view. Dark atoms get a light rim, and shell rings and cell outlines are solid tubes, at 3:1 or more against the stage in every theme.
- **Errors say where.** A formula that does not compile is caught before anything is sent; the message names the character ("the 5th character"), the field is marked invalid and the fault is selected.
- **The periodic table** moves by arrow keys in reading order through the lanthanides and actinides; Home and End go to the ends of a row, Ctrl+Home and Ctrl+End to hydrogen and oganesson. Each element's name gives its period and group.
- **Motion** has one control for the model and the glyph background, is remembered in this browser, starts off when the system asks for reduced motion, and follows a change of that setting. Turning the model stops its spin.
- **Windows High Contrast (forced colours):** pressed and current states use system colours, categories keep their colours, the stage stays dark with a border.
- **Also:** Back returns to the previous molecule; the picture stays sharp after browser zoom; without WebGL, or when the graphics driver drops the picture, the page says so and hides what cannot work; printing gives a white sheet with the picture redrawn for paper, the facts and the page's address; the search box takes 400 characters.

- **0.4.0:** Copy link, Save picture and Full screen are native buttons at least 44 pixels square that say what they did; the Bonds and angles tables have captions and header cells; the text-spacing overrides, a 320 pixel window and 200% zoom are checked states.

The layout check runs axe-core 4.11.1 on every page state in every theme and size (zero violations, no rules turned off), checks where focus is after every action, and measures the picture's edge against the stage on screenshots.

**Not tested:** real screen readers (VoiceOver, NVDA, JAWS, TalkBack), real phones and tablets (only emulated sizes and touch), Safari itself (WebKit is run, Safari is not), Firefox (its smoke run has not yet run to the end anywhere), Windows High Contrast themes themselves (only Chromium's forced-colours emulation), and a real printer (only print emulation). Firefox and WebKit run a smoke pass of every state in one theme, font and size, not the full matrix.

## Themes and fonts

Four themes, the LoveSpark Korean set from Glyph Grid Studio: Seoul Y2K (the default), Gingham Sticker, Holo Mochi and Neon Usagi (dark). A slow glyph field is drawn behind the page in every theme. It stands still if your system asks for reduced motion.

Three font choices: the theme font (headings in Molecule Lab Display, made from Black Han Sans, and text in Molecule Lab Text, made from Lexend; renamed to stay clear of the names their licences reserve, "Black Han Sans(검은고딕)" and "RevReading Lexend", see `fonts/SOURCES.md`), OpenDyslexic and Atkinson Hyperlegible. Your choice of theme and font is kept in this browser.

## Privacy

The full statement is `privacy.html` (from `PRIVACY.md`). In short:

- Nothing is collected. There is no analytics, no cookie and no account.
- A lookup sends PubChem, the open chemistry database of the US National Institutes of Health, the typed name or formula, or a record's number, and then asks for that record's title, IUPAC name and InChIKey. Like any web request it also shows PubChem your IP address and this site's address (the `Origin` header); the page sends no `Referer`. With Built-in only on, nothing is sent to PubChem; the site's own server still serves the page, and a PubChem, COD or GitHub link you open is a visit to that site.
- Lookups are kept in this browser's IndexedDB, so they open offline next time. "Forget all" removes them, compounds and formula searches alike. The offline copy of the lab is in the browser's Cache Storage. The address shows what is on screen, so each lookup is also in the browser's history, which "Forget all" does not clear.
- What the browser keeps belongs to the site's origin: on a host shared with other pages (a GitHub Pages project page), those pages can read it too.
- A SMILES or **Generate here** is worked out in your browser (a Web Worker running the site's own OpenChemLib); nothing about it is sent anywhere.
- A file you open is read in your browser and never uploaded; conformers, minimising and every file you save are made in your browser too.
- The page's security policy allows connections only to its own site and to PubChem.

## Researching your own compounds (offline and self-hosted)

To work on private or unpublished compounds without sending queries to PubChem:

1. **In the browser right away (no setup):** turn on **Built-in only: never ask PubChem** (or open `?pubchem=off`), then type a SMILES string, sketch in **Draw a structure** → **Make 3D**, or open/drop a `.mol`, `.sdf`, `.xyz` or `.pdb` file. Everything runs locally in your browser via OpenChemLib and MMFF94s.
2. **Run locally, 100% offline:** clone this repository, start the local static server, and open `http://127.0.0.1:8765/?pubchem=off`:

```sh
./start.sh
```

3. **Bundle your own compound library:** built-in molecules live in `data/library.json`, built by `tools/build_data.py`.
   - To pre-cache additional public compounds once on a build machine (so end-users never query PubChem live), add `(name, pubchem_name, formula)` tuples to `LIBRARY` in `tools/build_data.py`, fetch once, and rebuild offline thereafter:

```sh
python3 tools/build_data.py            # fetch new LIBRARY entries into tools/cache/ and rebuild data/
python3 tools/build_data.py --offline  # rebuild data/ strictly offline from tools/cache/ and tools/reference/
```

   - For private structures that should never touch PubChem, add your own entries directly to `data/library.json` (matching its `name`, `formula`, `atoms`, `bonds` and `origin` fields), or load local `.mol`, `.sdf`, `.xyz` or `.pdb` files in your self-hosted copy.
4. **Host it yourself:** serve the folder on your own intranet, private static host or air-gapped machine. For a browser-enforced lock, remove PubChem from `connect-src` in `index.html`.

## For developers

Run every gate, in order, with one summary line at the end:

```sh
tools/gates.sh
```

It runs the unit tests, the offline rebuild (run in a copy of the repo, whose `data/` must come out byte-identical to this one's; the working tree is never written), the checksums of the vendored three.js and axe-core, a search for local paths, the docs check, the generator gate, the full layout check, a smoke run in Firefox and in WebKit, both injected-defect runs and the mutation gate.

The docs check compares a listed set of facts with the code and the data, and fails on any that differ, printing the file and the value to write: the counts the current documents state (page states, unit tests, mutants, elements, salts, PubChem 3D records), every PubChem request shape against the privacy and credits pages, the storage keys and database names against the privacy page, the security policy's connection hosts and the no-referrer line, the version in every file that names it, relative links and the commands below. Its docstring lists exactly what it compares; any other sentence is not checked. It also fails if a statement page or `docs/GEOMETRY-CHECK.md` is not what its script writes:

```sh
python3 tools/check_docs.py
node tools/check_generator.mjs          # the generator: reference geometries, the fixed SMILES, same seed same coordinates, ensembles
node tools/make_fixtures.mjs            # rewrites tests/fixtures/, the structure files the tests and the layout check open
python3 tools/build_pages.py           # credits.html, privacy.html and accessibility.html from their Markdown
python3 tools/geometry_check.py --check
``` The sections below run them one at a time.

Rebuild the data in `data/`:

```sh
python3 tools/build_data.py            # fetches what tools/cache/ lacks from PubChem (kept under 3 requests a second)
python3 tools/build_data.py --offline  # rebuilds from tools/cache/ only, no network
```

`tools/cache/MANIFEST.json` lists every cached file with its source URL, its sha256 and the day it was retrieved. The build stops if a cached file no longer matches its sha256, and stamps `data/*.json` with the latest retrieval day of the files it read, so an offline rebuild gives the same bytes on any day and in any time zone.

Run the unit tests (148 unit tests in `tests/`):

```sh
node --test tests/*.test.mjs
```

Run the layout check. It needs Python 3.13 with the versions in `tools/requirements-check.txt` (Playwright and Pillow). It serves the repo itself and answers PubChem requests from `tools/cache/` and constructed stand-ins, so nothing leaves the machine.

```sh
python3.13 tools/check_layout.py               # every theme, font and screen size, 190 page states each, plus the statement pages
python3.13 tools/check_layout.py --jobs 4      # 4 combinations at a time (default: half the CPU count; --jobs 1 is serial)
python3.13 tools/check_layout.py --quick       # theme font only
python3.13 tools/check_layout.py --smoke       # one theme, one font, one size: every state in under a minute
python3.13 tools/check_layout.py --shots DIR   # also saves screenshots to DIR
python3.13 tools/check_layout.py --smoke --browser webkit    # the smoke run in WebKit (or firefox)
python3.13 tools/check_layout.py --smoke --slow              # every page 6 times slower (CPU throttled, WebGL in software), as CI's runner
python3.13 tools/check_layout.py --smoke --only-state stale-answer   # one state and the states it continues from, in a fresh
                                                                    # browser context (repeatable; --state= is the same; extra:offline
                                                                    # runs one extra); prints "ONLY stale-answer: ok", "fail" or "unknown"
python3.13 tools/check_layout.py --theme kr-neon                # one theme (repeatable); CI runs the full check as one job per theme
MOL_TRACE=1 python3.13 tools/check_layout.py --smoke        # print each state's name and time as it starts
```

`--slow` is how a wait is proved not to be a guess: the check waits on what the page itself sets (its busy signal, `data-motion`, the Motion button's state, the picture's drawing buffer), never a fixed pause before it judges. The only timed pauses left measure time itself (a button held 0.9 s, 0.5 s of stillness, the busy signal holding for 120 ms), and each says so.

In WebKit the run prints what it leaves out, and why: the device-pixel-ratio state and the one-finger swipe (they need the DevTools protocol), forced colours (Windows only), focus after a mouse click (WebKit, as Safari, does not focus a button on a click), and reading the clipboard back (Playwright allows it only in Chromium).

It fails on axe-core violations (WCAG 2.0 to 2.2 A and AA, and best practice; axe's "needs review" items are counted and printed), focus that is not where it should be after an action, a control a step means to press that is not on the page, sideways scroll, content cut off inside a box, text or controls running out of their card, text on text, a word broken across lines in a table, button or heading, a menu that cuts off its choice, small tap targets, low contrast measured on the painted pixels, a 3D picture that is missing or cut off, and a 3D scene that does not draw what the page says, or a compound whose formula beside its title differs from the atoms drawn. The scene is counted from what is drawn, not from the model: one sphere per atom; in the atom view as many protons and electrons as the atomic number, and the right number of neutrons; two sticks per bond order in ball and stick and none in space filling; one label per atom when Labels is on. Each state also checks its message, title, list of matches, address, facts and notes, "Your lookups", and how many requests reached the stand-in PubChem (retries, timeouts and shared requests).

To prove the check still catches real defects, run it with past bugs put back. Each run passes only when the check reports the problems that defect must cause, and prints `INJECT 1 OK` or `INJECT 2 OK`; `BROKEN` means the check has gone blind to it:

```sh
MOL_INJECT_DEFECT=1 python3.13 tools/check_layout.py --quick   # a shelf that cuts chips in half, and a haze that washes out text
MOL_INJECT_DEFECT=2 python3.13 tools/check_layout.py --quick   # the app's guard against wrong drawings removed, and PubChem
                                                                # answering copper sulfate with the sodium chloride drawing
```

The mutation gate puts small mistakes into a temporary copy of the app, one at a time (a flipped sign, a removed guard, a wrong count; 202 mutants), and runs the unit tests and the smoke check on each. Every mistake must be caught:

```sh
python3.13 tools/mutants.py            # --jobs N runs N mutants at once, each in its own copy
python3.13 tools/mutants.py F3 D8      # only these; --no-map ignores the kill map; --layout-timeout S caps each layout run
```

A kill is a failed assertion and nothing else: unit tests that end with a failing test, or a layout run that ends with `LAYOUT FAIL` and at least one `FAIL` line. A run that times out, a browser that cannot start or a crash is printed `ERROR`, never counted as a kill, and fails the gate. The kill map (`tools/mutants-killmap.json`, rewritten by the gate) records what killed each mutant last time; that test file or page state (with `--only-state`) is run first, and only states that pass on the unmutated copy are used, so the map saves time and cannot invent a kill.

`tools/vendor/` holds the check's copy of axe-core 4.11.1 (MPL-2.0, with its licence files and `SHA256SUMS`). It is a test tool and is never served to the page.

`tools/vendor_three.sh` says how `vendor/` was made from three.js 0.187.0 and checks it against `vendor/SHA256SUMS`.

## Honest limits

- 43 of the 118 elements have no "pure element" view. For 23 of them nothing is known about the solid (most are made a few atoms at a time), 18 have a crystal type the lab does not draw yet, caesium has no record whose cell matches its density, and mercury is a liquid. The atom view works for all 118.
- Only 8 salts have lattice data (plus diamond, graphite and quartz). Other salts come from PubChem as a flat drawing laid in space, and the page says so.
- The composition search offers at most 8 molecules for one composition. It only lists named, neutral compounds and leaves out isotope-labelled records. Mixtures of separate molecules (PubChem lists "cyclopropane--water (1/1)" under C3H8O) are left out whenever a single molecule has the composition. Salts and hydrates, which are several units by nature, are kept.
- Charges are not supported in formulas. Type the neutral composition.
- The plain metal crystals from ASE (Ashcroft and Mermin) state no temperature, and some of their cell edges are given to fewer digits than the measurement had (niobium 3.30 Å). The page says where a value comes from.
- The 3D shapes are computed conformers from PubChem, or one conformer generated in the browser, not measurements. Real molecules bend and vibrate.
- The generator refuses CS2, SO2, N2 and cyanogen (MMFF94 has no parameters for their bonds and its fallback makes them single bonds, BUG-106), metformin and the glycine zwitterion (the geometry check), and anything outside its elements, one piece and 100 heavy atoms. The fixed set's results are in `tools/reference/generator-set.json`.
- The Bohr atom is a model. Real electrons form clouds, and the nucleus is drawn far too big.

## Licence

MIT. See `LICENSE`. Data, fonts and libraries keep their own terms: see `CREDITS.md` (or `credits.html`). The mascot, Sparky, is LoveSpark's own artwork by Joona.

To cite Molecule Lab itself, see `CITATION.cff`. To report a problem, see `CONTRIBUTING.md`; for a security problem, `SECURITY.md`. Changes by version: `CHANGELOG.md`.
