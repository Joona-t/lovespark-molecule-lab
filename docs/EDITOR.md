# The 2D structure editor (0.7.0): why our own, and what it does

Decision, 2026-12-09: Molecule Lab draws structures in an editor of its own (`src/editor.js` for the model,
`src/draw.js` for the page), not OpenChemLib's `CanvasEditor`, although `CanvasEditor` is already in the vendored build.

## What was checked in OpenChemLib's editor

OpenChemLib 9.26's `CanvasEditor` (in `vendor/openchemlib/openchemlib.js`, BSD-3-Clause, no extra size) was read for
what the brief requires: fully keyboard-operable with the selection announced, WCAG 2.2 AA, themeable, inside the page's
Content Security Policy (`style-src 'self'`, no inline styles).

| Need | CanvasEditor 9.26 | Ours |
|---|---|---|
| Keyboard | The drawing canvas takes focus (`tabIndex = 0`), but its keys act on the atom under the mouse pointer: with no pointer there is no atom to act on. The toolbar is a second canvas with no focusable parts. Fails WCAG 2.1.1 (Keyboard). | Every action is a key and a button: arrows select atoms, Shift+arrows bonds; letters set elements; Enter, 1 2 3, + −, W, Delete, Ctrl+Z. |
| Name, role, value | Canvas only: no ARIA role, name or state on any tool or atom. Fails WCAG 4.1.2. | The drawing is `role="application"` with a description; the selection is said in words (`#draw-said`, and once through the page's one live region); buttons say pressed or unavailable (`aria-pressed`, `aria-disabled`). |
| Themes | Colours are fixed in its canvas drawing code, so it cannot follow the four themes or forced colours. | SVG with CSS classes: the theme's own `--ink`, `--hot`, `--bad`; forced colours use system colours. |
| CSP | `registerCustomElement` adds its stylesheet with `innerHTML` (a `<style>` element), which `style-src 'self'` blocks. | No inline style: one stylesheet, CSSOM only where the app already uses it. |
| Thread | Runs on the main thread with the DOM (as an editor must). | Same; OpenChemLib's reading of the drawing runs in a worker. |

The two failures that decide it are keyboard operation and names: they are in the editor's design (canvas widgets acted
on by pointer position), not in a setting, so they could not be patched with a text replacement as OCL-1 and OCL-2 were.

## What ours does

- Atoms: C N O S P F Cl Br I H from the palette or a key; charge from −3 to +3; implicit hydrogens written on
  heteroatoms and on charged or lone carbons (OH, NH₂, CH₄), from the usual valences (`implicitH`). A carbon with bonds
  and no charge is a corner, as chemists draw it.
- Bonds: single, double, triple; a single bond can be a wedge or a hash, narrow end at the atom it is drawn from.
- Rings: benzene (as a Kekulé structure; OpenChemLib reads it as aromatic), cyclohexane, cyclopentane, alone or hung on
  the selected atom.
- Undo and redo of every step, up to 200.
- SMILES both ways: the drawing is written as a V2000 molfile and OpenChemLib, in the editor's own worker, reads it and
  writes its isomeric SMILES into the box; a SMILES typed in the box and "Draw this SMILES" is laid out in 2D by
  OpenChemLib and replaces the drawing (one undo step).
- Stereo only from what is drawn: wedges and hashes (the molfile's chiral flag is 1 when one is drawn, so it is read
  as absolute, not racemic: BUG-107), or @ and / \ in a typed SMILES. A stereocentre with neither is left open, and
  the generator says which way it drew it.
- Make 3D hands the SMILES to the page's generator (`generateFrom`), so a drawn molecule gets the same provenance card,
  stereo check, geometry audit and refusals as a typed SMILES; the card says it came from the editor.
- A drawing OpenChemLib does not accept (a carbon with five bonds) is not sent: the reason is said, the atom is marked,
  and Make 3D says why it cannot run.

## What it does not do

No dragging of atoms or bonds, no free-hand bond angles (new atoms are placed 120° along a chain, or in the widest gap),
no clean-up or re-layout of a hand drawing, no elements beyond the palette (type them in a SMILES), no radicals, isotopes,
query features, reactions, R-groups or V3000 output, and no copy and paste of drawings. Hydrogens drawn as atoms are
kept as drawn.

## Tests

`tests/editor.test.mjs`: adding and removing atoms and bonds, renumbering, undo and redo, bond order and stereo,
hydrogens, rings, the molfile round trip, the SMILES round trip for eight molecules through OpenChemLib (compared by
canonical ID code), stereo from a wedge and a hash (the two enantiomers of alanine), and what is refused. Page states in
`tools/check_layout.py`: `draw-empty`, `draw-keyboard` (keyboard only), `draw-pointer` and `draw-pointer-shift` (real
mouse clicks at points computed from the SVG's geometry), `draw-from-smiles`, `draw-undo`, `draw-make-3d`, `draw-error`,
`draw-answer-order` (two answers from the worker delivered out of order: each goes to its own question, by id). Mutants
F108 to F115, F118 and F119.
