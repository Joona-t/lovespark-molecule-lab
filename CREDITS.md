# Credits and sources

Molecule Lab is made by Joona and Claude. It stands on the work below. Anything marked `[unverified]` was not confirmed from the files in this repo.

## Data

- **PubChem**, US National Library of Medicine, National Institutes of Health. Through PUG REST (`https://pubchem.ncbi.nlm.nih.gov/rest/pug`):
  - the element table (`periodictable/JSON`): names, symbols, masses, groups, electron configurations, melting and boiling points, density, discovery;
  - computed 3D conformers (`compound/name/<name>/SDF?record_type=3d`) for the 40 built-in molecules that have one, and for anything looked up by name;
  - the formula search (`compound/fastformula/<formula>/property/Title,Charge,IsotopeAtomCount/JSON`) behind the composition mode;
  - flat drawings (`record_type=2d`) when no 3D shape exists.
  Source: `tools/build_data.py`, `src/app.js`. Cached responses: `tools/cache/`.
- **Crystal structures and bond lengths for the elements**: the reference states in ASE, the Atomic Simulation Environment, copied to `tools/ase_reference_states.json`. They give the crystal type, cell edge and c/a ratio for 61 elements, and the bond lengths used for H2 and F2, which PubChem keeps no 3D record for. ASE credits these values to Ashcroft and Mermin, *Solid State Physics* (1976). ASE's source says so itself: the comment above `reference_states` in `ase/data/__init__.py` reads "This data is from Ashcroft and Mermin." (read 2026-12-04).
- **Salt cell edges**: the table "Lattice constants for various materials at 300 K" in Wikipedia's article "Lattice constant", fetched 2026-12-04. The 8 values are copied into `tools/build_data.py` with the row cited. Wikipedia text is under CC BY-SA 4.0 `[unverified]` for whether single numeric values need it.

## Code

- **three.js** 0.187.0 (`REVISION = '187'` in `vendor/three.core.js`), MIT licence, copyright the three.js authors. Licence: `vendor/THREE-LICENSE`. Vendored files: `three.module.js`, `three.core.js`, `OrbitControls.js`.

## Fonts

All under the SIL Open Font License 1.1. Licence texts are in `fonts/`.

- **Lexend**, The Lexend Project Authors. `fonts/OFL-theme-fonts.txt`.
- **Black Han Sans**, The Black Han Sans Project Authors (Zess Type). Latin subset. `fonts/OFL-blackhansans.txt`.
- **Atkinson Hyperlegible**, Braille Institute of America. `fonts/OFL-theme-fonts.txt`.
- **OpenDyslexic**, Abbie Gonzalez. `fonts/OFL-theme-fonts.txt`.

## Design

- **Themes and glyph field**: from Joona's own Glyph Grid Studio and 3D Agentic Studio (the four LoveSpark Korean themes: Seoul Y2K, Gingham Sticker, Holo Mochi, Neon Usagi). The glyph field (`src/glyph-field.js`) is ported from the studio, by way of lovespark.love.
- **The LoveSpark mascot** (`assets/mascot.png`): Sparky, from the LoveSpark suite.
