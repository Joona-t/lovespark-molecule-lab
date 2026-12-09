# Changelog

Each version, newest first. The full record of what was found and fixed, with root causes, is `BUGS_AND_ITERATIONS.md`.
Dates are the day each version was committed. Versions are not tagged yet.

## 0.7.0 (2026-12-09)

Change-set G: draw a structure, its point group, its partial charges.

- **Draw a structure:** a 2D editor of our own (`src/editor.js`, `src/draw.js`; OpenChemLib's CanvasEditor was checked and fails keyboard operation and names, `docs/EDITOR.md`). Element palette, bonds and their order, charges, wedges and hashes, benzene, cyclohexane and cyclopentane rings, delete, undo and redo, implicit hydrogens written on the drawing; every action by keyboard, the selection said in words. The SMILES follows the drawing both ways through OpenChemLib in the editor's own worker. **Make 3D** runs the page's generator, so drawn molecules get its provenance, stereo check, audit and refusals; the card says "from a drawing in the editor". A drawing OpenChemLib refuses (a carbon with five bonds) says why and marks the atom.
- **Point group** of every molecule on screen, with its tolerance (0.1 Å after centring on the centre of mass) and its symmetry elements in words (`src/symmetry.js`, `docs/POINT-GROUP.md`).
- **Colour by charge:** MMFF94 partial charges for generated, conformer and minimised shapes, a legend in e and every atom's charge in words, labelled "MMFF94 force-field partial charges, not measured, not a quantum-chemical population analysis". OpenChemLib patch OCL-2 opens the charges its force field already computes.
- Gates: `tests/symmetry.test.mjs`, `tests/charges.test.mjs`, `tests/editor.test.mjs` (18 tests: thirteen known point groups on hand-built and generated shapes, nine molecules' charges worked out by hand from MMFF94's rows, the editor's model, undo, the molfile and SMILES round trips and stereo); 16 new page states (the editor empty, by keyboard, by mouse, by mouse with Shift, from a SMILES, undo, Make 3D, the error state, answers out of order; point groups; colour by charge on, off and unavailable); mutants F100 to F119.

## 0.6.0 (2026-12-09)

Change-set F: structures for scientists. Conformers, dihedrals, measuring between atoms, and structure files in and out.

- **Conformers.** On a generated shape, **Make conformers** (1 to 50, default 10, seeded) runs OpenChemLib's conformer ensemble in the worker, minimises each with MMFF94s, drops duplicates by symmetry-aware heavy-atom RMSD under 0.1 Å, and lists them by energy relative to the lowest, with convergence. **Previous**, **Next** and a menu step through them; each has its own link (`conf` and `k` after the SMILES and seed). The card states the count requested, made, dropped, removed and kept, the cutoff, and "a stochastic sample, not an exhaustive search". **Stop** cancels.
- **Dihedral angles:** a third table in Bonds and angles (heavy atoms by default, hydrogens on request), IUPAC's sign convention stated.
- **Measuring between atoms:** click 2, 3 or 4 atoms, or type their names: a distance, an angle or a dihedral, written and said.
- **Open a structure file** (button or drop on the picture): MOL and SDF V2000 and V3000, XYZ (bonds perceived from covalent radii, said), PDB small molecules. Read in the browser. "Coordinates as given, not minimised"; the geometry check and stereo perception run; **Minimise with MMFF94s** makes a new, labelled structure. Malformed files are refused with the line number and reason; proteins over 10,000 atoms are pointed to Mol*.
- **Export:** SDF, MOL (V3000 past 999 atoms), XYZ, PDB, and ORCA, Gaussian, Psi4 and NWChem inputs with the charge and multiplicity computed from the structure (asked for when ambiguous) and a method line marked as a default to edit. Every file carries a provenance comment. `docs/EXPORT-FORMATS.md` cites each program's manual.
- **Save PNG** at 1×, 2×, 4× or a width in pixels, optionally transparent, drawn offscreen, with the provenance in a PNG text chunk.
- Gates: `tests/formats.test.mjs` and `tests/structures.test.mjs` (27 tests: readers, writers, round trips, refusals with line numbers, fuzzing, dihedral known answers, dedupe, multiplicity, the PNG chunk, the conformer link); `tools/check_generator.mjs` part 4 (ensembles; every kept conformer measured at an MMFF94s minimum); 28 new page states with new steps (upload, drop, clicks on atoms, real downloads read back); mutants F59 to F99. Export sits after the picture's controls, legend and measuring, so an open Export never pushes them away from the picture (BUG-126). A click picks the atom whose ball is nearest under the pointer, and a click on a bond in front of an atom picks nothing (BUG-124); the structure menus are as wide as their widest choice in the font in use (BUG-125). `tools/make_fixtures.mjs` writes the test files.

## 0.5.0 (2026-12-09)

Change-set E: shapes generated in the browser.

- **SMILES in the search box.** Text that is plainly SMILES (a bond sign, `@`, a ring number, brackets, a dot, an aromatic atom, or the same atom twice in a row) is generated in the browser. Text that is both a formula and SMILES (`CO`, `NO`, `OCO`) is read as a formula first, and the message says so and offers the SMILES reading, and back. The rule is in the README and `src/smiles.js`.
- **The search card names SMILES:** "Type a composition, a name or SMILES", with the example "H2O, salt, CCO" (a formula, a name, a SMILES string), whole at 320 px in every font (BUG-114).
- **The generator:** OpenChemLib 9.26.0 (BSD 3-Clause, vendored with checksums and one patch, OCL-1) builds one seeded conformer and minimises it with MMFF94s, in a Web Worker (`worker-src 'self'` added to every page's policy). A new request cancels one still running. Nothing is sent anywhere.
- **Generate here** on a PubChem 3D shape generates the same molecule and shows the heavy-atom RMSD to PubChem's shape (symmetry-aware, best rotation without reflection).
- **How this shape was made:** a card on every structure, with the source, method and version, force field, convergence and final energy, seed, stereo, the geometry check, and "In vacuo, one conformer, not a global minimum search." The link carries the SMILES and the seed; the citation names OpenChemLib and MMFF94s.
- **Refused, never guessed:** a stereo mismatch between the SMILES and the 3D shape, elements outside H C N O F Si P S Cl Br I, separate pieces, radicals, atoms MMFF94 cannot type, more than 100 heavy atoms, a failed geometry check (Friedrich and others' limits), and a bond MMFF94s moves more than 0.15 Å from the generator's own length (CS2, SO2, N2 and cyanogen, whose bonds MMFF94 has no parameters for; BUG-106). A refusal says which molecule is still on screen ("Still showing the previous molecule, OCO."; after Generate here, "Still showing PubChem's shape of nitrogen."), so the picture is never taken for the refused input (BUG-115).
- **OpenChemLib patched (OCL-1):** OpenChemLib 9.26.0 typed carbon dioxide's oxygens as carboxylate oxygens (MMFF 32), so its C=O took an estimated 1.405 Å. One condition added to the compiled build (`tools/patch_openchemlib.py`, `vendor/openchemlib/PATCHES.md`) types them O=C (7); CO2 is drawn at 1.163 Å (experiment 1.162). A draft upstream report is in `docs/upstream/openchemlib-mmff-issue.md`, not filed.
- Gates: `tools/check_generator.mjs` (reference geometries from CCCBDB at 0.05 Å and 3°, 126 fixed SMILES with locked results, the same seed giving the same coordinates) in `tools/gates.sh`; 19 new unit tests; 14 new page states; mutants F47 to F58, A8 and C22 (the generator's stale-answer guards and Generate here's focus, split from A1 and C4 when the new code repeated their text: BUG-113).

## 0.4.0 (2026-12-04)

Change-set D of the pre-public audit: what a picture is, and how to share and cite it.

- Every PubChem molecule shows its CID, IUPAC name, InChIKey and the day it was retrieved; the note on computed shapes quotes PubChem's own words on their limits. A **Cite this** box gives the citation, with a copy button. Crystals cite their paper and COD record.
- **Bonds and angles**: every bond length and angle as a table, each atom named by symbol and number as on the picture (C1); **Numbers** puts the same names on the picture. Crystals give each element's neighbours, one row per distance. `docs/GEOMETRY-CHECK.md` compares the built-in shapes with experiment (CCCBDB).
- The address carries the record, style, labels and block size. **Copy link**, **Save picture** (a PNG with a caption strip) and **Full screen**.
- Statement pages: `credits.html`, `privacy.html`, `accessibility.html`, made from their Markdown by `tools/build_pages.py`. `docs/ACCESSIBILITY-CONFORMANCE.md`.
- **Built-in only** (a switch, or `?pubchem=off`): nothing is sent to PubChem. The site's own server still serves the page; `PRIVACY.md` names everything that is still contacted, and when. A service worker keeps an offline copy of the lab.
- Fonts: the Lexend and Black Han Sans subsets are renamed to stay clear of the names their licences reserve ("RevReading Lexend", "Black Han Sans(검은고딕)"), OpenDyslexic is the upstream file unchanged; `fonts/SOURCES.md`.
- One finger on the picture scrolls the page on a touch screen (0.3.0 said so, but three.js's controls blocked it).
- Safari (WebKit) fixes found by the new WebKit run: Enter in the search box did nothing when the text matched a suggestion; a request that timed out was not retried and was reported as "no connection"; the Theme and Font menus were 26 pixels tall; a chosen segment (The atom, Ball and stick) could be painted with its words the colour of its pill; a picture restored after a lost graphics context logged an error per freed buffer.
- Offline, the Credits, Privacy and Accessibility pages now open with their script (it was missing from the offline copy).
- On wide screens Facts runs across both columns under the table and the lab, so the page no longer has 600 to 1,060 pixels of empty space under the periodic table.
- H2 and F2 are drawn at their experimental bond lengths from NIST CCCBDB (0.741 Å and 1.412 Å, Huber and Herzberg 1979), not ASE's 0.74 and 1.42, whose source is not known (BUG-068).
- `CREDITS.md` credits each COD record under the notice in its own file, not as CC0 (BUG-069). `PRIVACY.md` names what is still contacted with Built-in only on, the browser history, and what a shared host can read (BUG-070). The focus and pointer rows of the accessibility statement and conformance report match the code (BUG-071). `docs/GEOMETRY-CHECK.md` names ethanol's two rotamers and compares only like with like (BUG-072).
- `data/version.json` carries the repository's address, for the citation of a copy run locally.
- After a typed composition, each molecule shows its own formula (ethanol is C2H6O, never the typed CH3OCH3), set in the text font so O never reads as 0 (BUG-073).
- A shared link names its record by PubChem's own title and keeps it under the record's number, never under the name in the link; a name over 400 characters in a link is not looked up (BUG-074).
- Built-in only stops a lookup already on its way and any retry waiting, rides on every link to the statement pages and back, holds with storage blocked (the address carries it), shows record links as plain text, and is turned off only by the switch (BUG-075, BUG-089).
- Bonds and angles: atoms named "C1 – N2", no word broken on a phone, each table in its own sideways scroller, numbers right-aligned (BUG-076). Zinc and cadmium: 6 neighbours at one distance and 6 a little further, never 12 nearest (BUG-077). A stored record with a bond listed twice is refused (BUG-078).
- Labels in Space filling no longer pile up, and atom numbers are at least 32 px across (BUG-079).
- Copy link, Save picture and Full screen show what happened beside the buttons; a refused clipboard shows the link selected; a copy run locally cites the repository; the test-only globals exist only under automation; saved pictures keep non-Latin names; the menus wrap before they clip; Forget all says it is busy until done (BUG-080).
- The layout check: a control a step cannot press is a problem (BUG-081); a word broken across lines is a problem (BUG-082); a menu that cuts off its choice and a compound whose header formula differs from the atoms drawn are problems; 26 new page states. The mutation gate: a run with no verdict is an ERROR, never a kill, and a kill map runs last time's killer first (BUG-083); 32 new mutants, one per defect of this round. A Chromium that cannot start ends the run with exit 3 (BUG-084); the rebuild gate never writes `data/` (BUG-085); the offline and motion extras check what they say (BUG-086); every wait follows `--slow` (BUG-087); CI's actions are pinned to commits and the full run is one job per theme (BUG-088).
- A review by other agents found 35 defects in this version after it passed every gate; what that means for the gates is BUG-090.
- The layout check measures text in the Bonds and Angles scrollers against their table, as in the periodic table's, and reports a scroller that scrolls but cannot be reached from the keyboard (BUG-091).
- A browser that cannot run the lab sees the message without an empty periodic table under it (BUG-092).
- Built-in only is checked in one place, before every attempt of every request; two checks that could no longer change anything are gone (BUG-093).
- The layout check reads Firefox's console wording for a request the stand-in refuses as Firefox writes it (BUG-094).
- The layout check ends with exit 4 and names the state when a browser stops answering, instead of waiting for ever (BUG-095).
- Zinc's note says its sticks join two distances, as the picture and the table show (BUG-096).
- Your lookups shows a compound once, not again when the same record was opened from a link (BUG-097).
- At 320 px both Bonds and Angles tables fit the card in every font; a table that is still wider says so in a line above it (BUG-098).
- A salt's legend names its ions as ions: chloride, fluoride, bromide, oxide and sulfide ions (BUG-099).
- The naming example in Bonds and angles is the shown molecule's own atom ("F1 is fluorine 1"), not carbon on every molecule (BUG-100).
- A page that could not start shows only its message, with no empty Facts card, version bar or dead controls (BUG-101).
- Cite this addresses wrap only after / # = ? & . -, never inside a word; the copied citation is unchanged (BUG-102).
- Atom labels are white letters on a dark badge, readable on any sphere (BUG-103).
- A formula in Hill order is labelled "Formula (Hill order)" whether it is built in or from PubChem (BUG-104).
- The search box shows its whole example at 320 px (BUG-105).
- These eight were found by the screenshot readers' second pass, after every gate had passed.
- Gates: `tools/check_docs.py` (extended in BUG-067 to every request shape, storage key, policy host, the no-referrer line and the stated counts); text spacing, 320 px reflow, 200% zoom and touch states; `--slow`, and waits on the page's own signals instead of timed pauses.

## 0.3.0 (2026-12-04)

Usable without a mouse, without colour and without sight of the picture (WCAG 2.2 AA work, change-set C): a text description of every picture, keyboard turning and zoom, focus that stays where you acted, a corner mark per element category, forced colours and print, a Motion control. axe-core runs in every page state.

## 0.2.0 (2026-12-04)

The chemistry the page states is true, and every value names its source (change-set B): atomic weights and isotopes from CIAAW, crystal cells from the Crystallography Open Database, ion sizes from Shannon 1976, a reference pipeline that records where each value came from.

## 0.1.2 (2026-12-04)

Gates that see what is drawn (change-set A): the mutation gate, `--smoke` and `--fail-fast` in the layout check, `tools/gates.sh`, the CI workflow; a page that cannot get stuck on a slow or failed request.

## 0.1.1 (2026-12-04)

Mixture records are left out of a composition's matches when a single molecule exists.

## 0.1.0 (2026-12-04)

First version: the periodic table, the Bohr atom, built-in compounds and crystals, PubChem lookups by name, and composition mode (type `C2H6O`, see every molecule with those atoms in 3D).
