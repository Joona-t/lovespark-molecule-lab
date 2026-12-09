# Files in and out (0.6.0)

What Molecule Lab reads and writes, the syntax each writer follows, and where that syntax is documented. Every file is
read and written in the browser (`src/formats.js`); nothing is uploaded. The manual pages below were fetched on
2026-12-09 and their text is kept in `research/raw/qm-*.html`; the quotations are from those copies.

## Reading

| Format | What is read | Bonds | Refused |
|---|---|---|---|
| MOL, SDF (CTfile V2000 and V3000) | the first record; an SDF's other records are counted and the page says how many | as given (types 1 to 4) | a query bond type, an atom or bond line missing or malformed, no `M  END`, a file whose program line says `2D` |
| XYZ | the first frame (element, x, y, z in Å; extra columns left out) | perceived: two atoms closer than 1.2 times the sum of their single-bond covalent radii (Pyykkö) are bonded, every bond single | a missing count, a line without three numbers, a symbol that is not an element |
| PDB | ATOM and HETATM of the first model, the first alternate location of each atom; the element from columns 77-78, else from the atom name | CONECT; a partner listed twice is a double bond, three times a triple (Open Babel's convention); atoms in no CONECT record are perceived as XYZ | more than 10,000 atoms (pointed to Mol*, https://molstar.org/viewer/), a CONECT to an atom not in the file |

A file that cannot be read is refused with its line number and the reason, and the picture before it stays (the
message says which). `tests/formats.test.mjs` checks each refusal's line, and feeds every reader each file cut short
every 7 characters and 300 randomly damaged copies: each answer is a structure or a refusal, never a crash, within
500 ms.

What the lab does with an opened file: the coordinates are drawn as given, the card says "Imported file NAME,
coordinates as given, not minimised", the geometry check runs (its verdict is shown, the file is not refused for it),
and R/S and E/Z are read from the coordinates by OpenChemLib (not for XYZ or perceived bonds: they depend on bond
orders). **Minimise with MMFF94s** makes a new structure, labelled as minimised; it needs every hydrogen in the file
and bond orders, so it is not offered for XYZ.

## Writing

Every file starts with a provenance comment in the format's own comment syntax: the source (the SMILES and seed, the
conformer, the PubChem record or the file it came from), the method, the energy when the lab computed one, the
Molecule Lab version and the date.

| Format | Provenance | Precision | Notes |
|---|---|---|---|
| MOL (V2000; V3000 past 999 atoms or bonds) | header line 3, cut to 80 characters | 4 decimals (10.4 columns) | charges (`M  CHG`), isotopes (`M  ISO`), radicals (`M  RAD`); chiral flag 1 (the coordinates give the configuration) |
| SDF | the molfile's line 3, and the whole text as the data item `MOLECULE_LAB_PROVENANCE` | 4 decimals | one record |
| XYZ | the comment line (line 2) | 6 decimals | no bonds, no charges (the format has none) |
| PDB | `REMARK 999` lines (free text), `COMPND` the title, `AUTHOR` the lab | 3 decimals (8.3 columns) | one residue `UNL` in chain A, all `HETATM`; CONECT for every bond, a double bond listed twice; refused past 99,999 atoms |

Round trips (`tests/formats.test.mjs`, and the layout check's `export-structures` state on the page's own downloads):
MOL, SDF and XYZ read back give the same atoms and coordinates within 1e-4 Å. PDB's columns hold 3 decimals, so a PDB
round trip gives exactly the coordinates rounded to 3 decimals (up to 5e-4 Å away), not 1e-4 Å.

### The four quantum-chemistry inputs

Each is a starting point to edit, not a calculation chosen for anyone's problem. The method line is the same in all
four, a common default: **B3LYP with the def2-SVP basis set, a geometry optimisation**. A comment in each file says
"EDIT THE METHOD: B3LYP/def2-SVP, geometry optimisation, is a common default, not chosen for your problem.", and the
page says the same beside the menu. Coordinates are in Å, the default unit of all four programs.

Charge and multiplicity are computed from the structure (`spinState` in `src/formats.js`): the charge is the sum of the
formal charges, the electrons the sum of the atomic numbers minus the charge. With an even number of electrons and no
radical marked, the multiplicity is 1 (singlet). The page asks, and Save refuses until it is chosen, when the
structure marks a radical, has an odd number of electrons, or has a transition metal; it offers only multiplicities
the electron count allows. **Not detected:** a molecule whose ground state is not a singlet although its electrons
are even and none is marked (oxygen, O2, is a triplet). The page says so under the menu.

**ORCA 6.0.** Manual: https://www.faccts.de/docs/orca/6.0/manual/ ; input structure:
https://www.faccts.de/docs/orca/6.0/manual/contents/structure.html ; coordinates:
https://www.faccts.de/docs/orca/6.0/manual/contents/input.html and
https://www.faccts.de/docs/orca/6.0/manual/contents/detailed/coords.html .
- Comments: "Comments in the file start by a “#”." (structure.html)
- Keyword line: `! B3LYP def2-SVP Opt`, as the manual's own examples (`! BP86 def2-SVP`, `! HF def2-TZVP`).
- Coordinates: "* xyz Charge Multiplicity Atom1 x1 y1 z1 ... *"; "The default is to specify the coordinates in Ångströms" (input.html).
- ORCA's `B3LYP` is the TurboMole definition of the functional; Gaussian's is ORCA's `B3LYP/G`. The two give slightly different energies.

```
# Molecule Lab 0.6.0, 2026-12-09. Source: ... Method: ... Energy: ...
# acetate
# EDIT THE METHOD: B3LYP/def2-SVP, geometry optimisation, is a common default, not chosen for your problem.
! B3LYP def2-SVP Opt

* xyz -1 1
C      0.821818     0.442216     0.251704
...
*
```

**Gaussian 16.** Input: https://gaussian.com/input/ ; route section: https://gaussian.com/route/ ; molecule
specification: https://gaussian.com/molspec/ ; units: https://gaussian.com/units/ ; basis sets:
https://gaussian.com/basissets/ ; DFT: https://gaussian.com/dft/ .
- Comments: "Comments begin with an exclamation point ( ! ), which may appear anywhere on a line. Separate comment lines may appear anywhere within the input file." (input)
- Route: "initiated by a pound sign (#) as the first non-blank character of a line", and "must be terminated by a blank line" (route): `# B3LYP/Def2SVP Opt`. `Def2SVP` is the basis keyword on the basis-sets page.
- Title section: required, blank-line terminated (input). The title is the structure's name with anything but letters, digits, spaces and `- , . ( ) +` replaced, and the page keeps comments out of it.
- Molecule specification: "The first line of the molecule specification section specifies the net electric charge (a signed integer) and the spin multiplicity" (molspec); Å is the default unit (units).
- The input ends with a blank line, which the molecule specification needs (input, "Final blank line?").

```
! Molecule Lab 0.6.0, 2026-12-09. Source: ... Method: ... Energy: ...
! EDIT THE METHOD: B3LYP/def2-SVP, geometry optimisation, is a common default, not chosen for your problem.
# B3LYP/Def2SVP Opt

acetate

-1 1
C      0.821818     0.442216     0.251704
...

```

**Psi4 (manual, master).** Molecule: https://psicode.org/psi4manual/master/psithonmol.html ; input:
https://psicode.org/psi4manual/master/psithoninput.html ; basis sets:
https://psicode.org/psi4manual/master/basissets_tables.html ; functionals:
https://psicode.org/psi4manual/master/dft_byfunctional.html ; optimisation:
https://psicode.org/psi4manual/master/opt.html .
- Comments: `#`, as in the manual's examples (`energy('scf') # on H2`, psithonmol); Psithon is Python-based. The manual pages read do not say it in words [unverified as a sentence; shown in the examples].
- Molecule block: `molecule { 0 1 ... }` with the charge and multiplicity line first; "By default, Ångström units are used; this is changed by adding a line that reads units spec" (psithonmol). The lab writes `units angstrom` anyway.
- `set basis def2-svp` (def2-SVP is in the Karlsruhe table), `optimize('b3lyp')` (B3LYP in the functional table).
- An open shell gets `set reference uhf`, the manual's own example for an open-shell atom (`set reference uhf` for H, psithonmol). That Psi4 runs that as unrestricted Kohn-Sham for a DFT method is [unverified] from the pages read.

**NWChem.** Getting started: https://nwchemgit.github.io/Getting-Started.html ; title:
https://nwchemgit.github.io/TITLE.html ; charge: https://nwchemgit.github.io/Charge.html ; geometry:
https://nwchemgit.github.io/Geometry.html ; basis: https://nwchemgit.github.io/Basis.html and
https://nwchemgit.github.io/AvailableBasisSets.html ; DFT:
https://nwchemgit.github.io/Density-Functional-Theory-for-Molecules.html ; task: https://nwchemgit.github.io/TASK.html .
- Comments: "# (the hash or pound symbol) is the comment character." (Getting Started)
- `title "..."`: "If the string contains white space, it must be surrounded by double quotes." (TITLE)
- `charge -1`: "CHARGE <real charge default 0>" (CHARGE)
- `geometry units angstroms ... end` (the manual's examples write `units angstroms` and `units angstrom`).
- `basis spherical` with `* library def2-svp`: the BASIS directive's form is "[(spherical || cartesian) default cartesian]" (Basis), and the library table lists def2-svp as a spherical set for H to La (AvailableBasisSets; a heavier element needs another basis); the DFT page's own example writes `basis spherical * library aug-cc-pvdz end`.
- `dft xc b3lyp mult 1 end`: "MULT <integer mult default 1>" (DFT, "ODFT and MULT: Open shell systems").
- `task dft optimize`: "TASK <string theory> [<string operation default energy>]" (TASK).

## What the exports do not do

- No method is chosen for a problem: the B3LYP/def2-SVP line is a placeholder to edit, in every input.
- No solvent, no dispersion correction, no frequency job, no memory or processor settings, no checkpoint files.
- Multiplicity is not detected for even-electron molecules whose ground state is not a singlet (O2).
- XYZ carries no bonds or charges; PDB holds 3 decimals and at most 99,999 atoms; MOL's header line holds 80
  characters of provenance (the SDF data item holds all of it).
- A crystal, an atom view, a gas and a flat drawing have no structure file: the page says why and offers the PNG.
- Nothing is checked by running the programs: the inputs are checked against the manuals' syntax only (unit tests and
  the layout check's `export-quantum` state), not by ORCA, Gaussian, Psi4 or NWChem themselves.

## The PNG

**Save PNG** draws the picture again offscreen (a WebGL render target with 4 samples of antialiasing, never the page's
own canvas) at 1×, 2× or 4× the picture's size on screen, or at a width in pixels (64 to 8192, the height keeping the
picture's shape), up to the graphics card's largest render buffer. It uses the colours for paper (as Save picture and
printing) and the labels as shown. **Transparent background** leaves everything outside the molecule clear. A `tEXt`
chunk named `Comment` carries the same provenance line as the structure files (PNG specification, 11.3.4.3).
