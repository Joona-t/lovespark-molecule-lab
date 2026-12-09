# Credits and sources

Molecule Lab is made by Joona and Claude. It stands on the work below. Anything marked `[unverified]` was not confirmed from the files in this repo.

## Data

- **PubChem**, US National Library of Medicine, National Institutes of Health. Kim S, Chen J, Cheng T, et al. PubChem 2025 update. *Nucleic Acids Research* 53(D1) (2025) D1516–D1525, doi:10.1093/nar/gkae1059. Through PUG REST (`https://pubchem.ncbi.nlm.nih.gov/rest/pug`):
  - in the build (`tools/build_data.py`; responses cached in `tools/cache/`): the element table (`periodictable/JSON`): names, symbols, categories, electron configurations, melting and boiling points, density and discovery, each checked against the sources below; the computed 3D conformers of the built-in molecules (`compound/name/<name>/SDF?record_type=3d`; 40 of the 42 have one); and their IUPAC names and InChIKeys, all in one request (`compound/cid/<cid,cid,...>/property/IUPACName,InChIKey/JSON`);
  - from the page (`src/app.js`), only for what is not built in: a name (`compound/name/<name>/SDF?record_type=3d`, then `compound/name/<name>/SDF?record_type=2d` for a flat drawing when there is no 3D shape), a composition in Hill order (`compound/fastformula/<formula>/property/Title,Charge,IsotopeAtomCount,CovalentUnitCount,ConnectivitySMILES/JSON?MaxRecords=60`), a record by its number (`compound/cid/<cid>/SDF?record_type=3d`, then `compound/cid/<cid>/SDF?record_type=2d`), and the title, IUPAC name and InChIKey of a record just fetched (`compound/cid/<cid>/property/Title,IUPACName,InChIKey/JSON`).
  - The 3D shapes are PubChem3D computed conformers: Bolton EE, Chen J, Kim S, et al. PubChem3D: A new resource for scientists. *Journal of Cheminformatics* 3 (2011) 32, doi:10.1186/1758-2946-3-32. What the page says about them is quoted from PubChem's PubChem3D documentation, https://pubchem.ncbi.nlm.nih.gov/docs/pubchem3d (read 2026-12-04).
  - The citation the page offers ("Cite this") follows PubChem's citation guidelines, https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines (read 2026-12-04).
- **Crystal structures of the elements**: the reference states in ASE, the Atomic Simulation Environment, copied to `tools/ase_reference_states.json`. They give the crystal type, cell edge and c/a ratio for the plain metal crystals (bcc, fcc, hcp, simple cubic). ASE credits its list to Ashcroft and Mermin, *Solid State Physics* (1976): the comment above `reference_states` in `ase/data/__init__.py` reads "This data is from Ashcroft and Mermin." (read 2026-12-04). Those records do not state a temperature, and the page says so. Every element crystal is checked in the build: the density worked out from its cell must be within 3% of the listed density; where ASE's cell fails (carbon, sodium, rubidium, caesium) a COD record replaces it or the crystal is not drawn.
- **Bond lengths of H2 and F2**, which PubChem keeps no 3D record for: the experimental equilibrium bond lengths (CCCBDB marks them "re") H–H 0.741 Å and F–F 1.412 Å, from the NIST Computational Chemistry Comparison and Benchmark Database (CCCBDB, below), which cites Huber KP and Herzberg G, *Molecular Spectra and Molecular Structure IV: Constants of Diatomic Molecules* (Van Nostrand Reinhold, 1979), doi:10.1007/978-1-4757-0961-2, for both. Read 2026-12-04 from https://cccbdb.nist.gov/expgeom2x.asp?casno=1333740&charge=0 and https://cccbdb.nist.gov/expgeom2x.asp?casno=7782414&charge=0; the values, the page addresses and their checksums are in `tools/reference/geometry.json`. Until 0.4.0 these two came from ASE's reference states, whose source for them is not known.
- **Crystal records (cells, atom positions, temperatures)**: the Crystallography Open Database (COD), http://www.crystallography.net/. Gražulis S et al., *Nucleic Acids Research* 40 (Database issue) (2012) D420–D427, doi:10.1093/nar/gkr900. Searched and fetched 2026-12-04 through the COD mirror at `qiserver.ugr.es`; the CIF files are in `tools/cache/cod-*.cif` and the chosen record, the rule that chose it and every candidate are in `tools/reference/crystals.json`. Each record carries its own notice, which is kept in the file. The two records contributed to COD directly (4300180 and 1562978) say "All data on this site have been placed in the public domain by the contributors." The other sixteen came to COD from the American Mineralogist Crystal Structure Database or, for 2300370, from IUCr Journals, and say "The file may be used within the scientific community so long as proper attribution is given to the journal article from which the data were obtained." That is why each record below names its article, and why the page cites it beside the record. The records and the papers they come from:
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

- **The geometry check** (`docs/GEOMETRY-CHECK.md`, made by `tools/geometry_check.py`): experimental bond lengths and angles of five molecules from the NIST Computational Chemistry Comparison and Benchmark Database, NIST Standard Reference Database Number 101, Release 22, May 2022, Editor: Russell D. Johnson III, http://cccbdb.nist.gov/, doi:10.18434/T47C7Z, read 2026-12-04. Only the values are used (`tools/reference/geometry.json`); no table is copied. The five molecules' values are not shown on the page; the H2 and F2 bond lengths are (above).

Copies of these pages are kept out of the repository (`tools/reference/pages/` is ignored); only the values used, with their address, date and checksum, are committed. `tools/fetch_reference.py --pages` rebuilds the reference files from those copies.

## Code

- **three.js** 0.187.0 (`REVISION = '187'` in `vendor/three.core.js`), MIT licence, copyright the three.js authors. Licence: `vendor/THREE-LICENSE`. Vendored files: `three.module.js`, `three.core.js`, `OrbitControls.js`.

## Fonts

All under the SIL Open Font License 1.1. Each family's licence text is in `fonts/`, and `fonts/SOURCES.md` gives the upstream file, version, glyph count and what was changed.

- **Molecule Lab Text**: a Latin subset of Lexend 1.007, The Lexend Project Authors, renamed because Lexend's licence reserves the name "RevReading Lexend". `fonts/OFL-lexend.txt`.
- **Molecule Lab Display**: a Latin subset of Black Han Sans 1.001, The Black Han Sans Project Authors (Zess Type), renamed because its licence reserves the name "Black Han Sans(검은고딕)". `fonts/OFL-blackhansans.txt`.
- **Atkinson Hyperlegible** 1.006, Braille Institute of America, a Latin subset. `fonts/OFL-atkinson.txt`.
- **OpenDyslexic** 0.990, Abbie Gonzalez, the upstream files unchanged. `fonts/OFL-opendyslexic.txt`.

## Design

- **Themes and glyph field**: from Joona's own Glyph Grid Studio and 3D Agentic Studio (the four LoveSpark Korean themes: Seoul Y2K, Gingham Sticker, Holo Mochi, Neon Usagi). The glyph field (`src/glyph-field.js`) is ported from the studio, by way of lovespark.love.
- **The LoveSpark mascot** (`assets/mascot.png`): Sparky, LoveSpark's own artwork by Joona.
