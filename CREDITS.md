# Credits and sources

Molecule Lab is made by Joona and Claude. It stands on the work below. Anything marked `[unverified]` was not confirmed from the files in this repo.

## Data

- **PubChem**, US National Library of Medicine, National Institutes of Health. Through PUG REST (`https://pubchem.ncbi.nlm.nih.gov/rest/pug`):
  - the element table (`periodictable/JSON`): names, symbols, categories, electron configurations, melting and boiling points, density and discovery, each checked in the build against the sources below;
  - computed 3D conformers (`compound/name/<name>/SDF?record_type=3d`) for the 40 built-in molecules that have one, and for anything looked up by name;
  - the formula search (`compound/fastformula/<formula>/property/Title,Charge,IsotopeAtomCount,CovalentUnitCount,ConnectivitySMILES/JSON`) behind the composition mode;
  - flat drawings (`record_type=2d`) when no 3D shape exists.
  Source: `tools/build_data.py`, `src/app.js`. Cached responses: `tools/cache/`.
- **Crystal structures and bond lengths for the elements**: the reference states in ASE, the Atomic Simulation Environment, copied to `tools/ase_reference_states.json`. They give the crystal type, cell edge and c/a ratio for the plain metal crystals (bcc, fcc, hcp, simple cubic), and the bond lengths used for H2 and F2, which PubChem keeps no 3D record for. ASE credits these values to Ashcroft and Mermin, *Solid State Physics* (1976): the comment above `reference_states` in `ase/data/__init__.py` reads "This data is from Ashcroft and Mermin." (read 2026-12-04). Those records do not state a temperature, and the page says so. Every element crystal is checked in the build: the density worked out from its cell must be within 3% of the listed density; where ASE's cell fails (carbon, sodium, rubidium, caesium) a COD record replaces it or the crystal is not drawn.
- **Crystal records (cells, atom positions, temperatures)**: the Crystallography Open Database (COD), CC0. Gražulis S et al., *Nucleic Acids Research* 40 (2012) D420–D427. Searched and fetched 2026-12-04 through the COD mirror at `qiserver.ugr.es`; the CIF files are in `tools/cache/cod-*.cif` and the chosen record, the rule that chose it and every candidate are in `tools/reference/crystals.json`. The records and the papers they come from:
  - sodium chloride, COD 4300180: Jürgens, Irran, Schneider, Schnick, *Inorganic Chemistry* 39 (2000) 665–670, doi:10.1021/ic991044f
  - potassium chloride, COD 9003112: Walker et al., *American Mineralogist* 89 (2004) 204–210
  - sodium fluoride, COD 1562978: Shirako et al., *Journal of Solid State Chemistry* 191 (2012) 167–174, doi:10.1016/j.jssc.2012.03.004
  - magnesium oxide, COD 9006456: Dubrovinsky and Saxena, *Physics and Chemistry of Minerals* 24 (1997) 547–550, doi:10.1007/s002690050070
  - zinc sulfide, COD 9000107: Skinner, *American Mineralogist* 46 (1961) 1399–1411
  - diamond, COD 9011997: Hom, Kiszenick and Post, *Journal of Applied Crystallography* 8 (1975) 457–458, doi:10.1107/S0021889875010965
  - alpha quartz, COD 2300370: Lignie et al., *Journal of Applied Crystallography* 45 (2012) 272–278, doi:10.1107/S0021889812003081
  - rubidium, COD 9012876: Kelly and Pearson, *Canadian Journal of Physics* 33 (1955) 17–24, doi:10.1139/p55-003
  - lithium fluoride (9008667), potassium bromide (9008650), caesium chloride (9008789), graphite (9008569), sodium (9008545), selenium (9008579), tellurium (9008580), lanthanum (9008525), praseodymium (9008527), neodymium (9008526): Wyckoff, *Crystal Structures*, volume 1 (1963)
- **Ionic radii**: Shannon RD, *Acta Crystallographica A* 32 (1976) 751–767, doi:10.1107/S0567739476001551, as tabulated by the Database of Ionic Radii (Atomistic Simulation Group, Imperial College London), read 2026-12-04. The rows used are in `tools/reference/ionic_radii.json`.
- **Atomic weights, isotopes and radioactive elements**: CIAAW (IUPAC Commission on Isotopic Abundances and Atomic Weights), Standard Atomic Weights 2024, Abridged Standard Atomic Weights 2024, Isotopic Compositions of the Elements 2024, and the list of radioactive elements with their most stable known isotopes; Prohaska T et al., *Pure and Applied Chemistry* 94 (2022) 573–600, doi:10.1515/pac-2019-0603. Read 2026-12-04 from `ciaaw.org`; the values used are in `tools/reference/atomic_weights.json` and `isotopes.json`.
- **Lawrencium's electron configuration**: NIST Atomic Spectra Database (version 5.12), Kramida A, Ralchenko Yu, Reader J and NIST ASD Team, doi:10.18434/T4W30F, read 2026-12-04. Only this one value is used; no NIST table is copied.
- **Element order in a binary formula (NaCl, not ClNa)**: IUPAC, *Nomenclature of Inorganic Chemistry: Recommendations 2005* (the Red Book), Table VI and rule IR-2.15.3.1. The order is in `tools/reference/element_sequence.json`.
- **Element colours**: Jmol's default ("CPK") element colours, `jmol.sourceforge.net`, read 2026-12-04 (`tools/reference/colours.json`). PubChem's colour is used only where Jmol has none.
- **Crystal classes of the elements**: Wikipedia, "Periodic table (crystal structure)", CC BY-SA 4.0, read 2026-12-04.
- **Discovery years**: Wikipedia, "Timeline of chemical element discoveries", CC BY-SA 4.0, read 2026-12-04. Used where PubChem's year differs from the timeline.
- **Melting and boiling notes** (arsenic sublimes, helium needs pressure to freeze, carbon's triple point): Los Alamos National Laboratory's periodic table pages for arsenic and helium; Wikipedia, "Carbon", "Helium" and "International Temperature Scale of 1990" (aluminium's freezing point, a fixed point of ITS-90), all read 2026-12-04. The sentence each note rests on is quoted in `tools/reference/phase_notes.json`.

Copies of these pages are kept out of the repository (`tools/reference/pages/` is ignored); only the values used, with their address, date and checksum, are committed. `tools/fetch_reference.py --pages` rebuilds the reference files from those copies.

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
