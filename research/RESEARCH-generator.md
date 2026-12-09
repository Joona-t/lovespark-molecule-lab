# Research: making Molecule Lab a 3D structure generator scientists will use (2026-12-09)

Joona, 2026-12-09: "build this out now i want the finished 3d molecule structure generator that scientists will use".

Read by three reading agents (Sonnet), not by Claude directly. Every quotation in `READING-NOTES-gen-libs.md`, `READING-NOTES-gen-needs.md` and `READING-NOTES-gen-validate.md` is checked against its saved full text by `check_quotes.py` (1,072 of 1,072 found on 2026-12-09). What each reader read in full, in part or not at all is listed at the end. This file is Claude's synthesis; each claim names the source keys in those notes.

## 1. What scientists expect, and what Molecule Lab lacks

Today the page shows PubChem's precomputed shapes. PubChem's authors say those are OMEGA conformers minimised with MMFF94s without electrostatics, in vacuo, "not stationary points on a potential energy hypersurface", made for similarity search and limited to H, C, N, O, F, Si, P, S, Cl, Br, I and 50 heavy atoms (pubchem3d2011). A scientist who needs a structure the page does not have, or needs to know how a structure was made, has nothing.

The tools researchers use for small molecules are builders, not only viewers ("The field of molecular graphics is dominated by viewers with little or no editing capabilities", avogadro2012). From the builders' own papers, ranked by how many sources name the need (needs report, ranked gaps):

1. 3D from SMILES or a drawn structure, in the browser, with stereochemistry kept.
2. Force-field optimisation (MMFF94, UFF for other elements) with the energy shown.
3. A provenance label on every structure: source, method, force field, minimised or not, conformer rank, in vacuo; unsupported cases refused or flagged.
4. Editing: atoms and bonds, automatic hydrogens, bond orders, fragments.
5. Measurements including dihedrals; setting a bond, angle or torsion.
6. Conformer search with energies, stepping through conformers.
7. Import and export: MOL/SDF, XYZ, PDB, CML, input files for quantum codes (Gaussian, ORCA, Psi4, NWChem).
8. Publication images: chosen size, transparent background, labels.
9. Shareable, reproducible state and a citation (the page already has links and "Cite this").
10. Point group detection. 11. Partial charges and colour by charge. 12. Isomer and conformation analysis, RMSD superposition. 13. Orbitals, density and vibrations (need computed data: out of scope without a quantum code). 14. Teaching extras. 15. Scripting.

No survey of research chemists on structure builders exists; the one user survey (edu-survey2013) is about viewers in biochemistry teaching. The ranking is by how often the builders' authors name a feature, not by measured demand.

## 2. Which engine

| Candidate | 3D generation | Force field | Licence | Browser cost | Verdict |
|---|---|---|---|---|---|
| OpenChemLib JS 9.26 | ConformerGenerator: rigid fragments joined at rotatable bonds with COD torsion statistics; one conformer or many, seeded | MMFF94, MMFF94s, MMFF94s+ with energy and minimise | BSD-3-Clause | 1.10 MB JS (0.34 MB gzip) plus 1.35 MB resources.json; no eval, no WebAssembly, no worker | **Chosen** |
| RDKit ETKDG (own wasm build, or megane-rdkit 0.1.0) | ETKDG, best evidence in benchmarks | MMFF94, MMFF94s, UFF | BSD-3 (plus Eigen MPL-2, Boost, zlib notices) | 1.0 MB gzip wasm; needs `'wasm-unsafe-eval'` and a worker | Runner-up: a build chain or a one-author binary |
| Official @rdkit/rdkit | none (2D coordinates only) | none | BSD-3 | 2.4 MB gzip | No 3D |
| Open Babel (wasm) | yes | MMFF94, UFF, GAFF | GPL-2.0 | large | Licence incompatible with shipping inside an MIT app |
| 3Dmol.js, NGL, Mol* | none | none | BSD-3 / MIT | | Viewers only |
| sci-form, chematic | ETKDG ports | UFF / MMFF94 | MIT / Apache | small / 4.4 MB | Months old, one author, no independent validation |

(libs findings 1-27.) OpenChemLib's limits: its authors aim at "organics chemistry and small molecules" (metals and most inorganics are out); MMFF atom typing throws on what it cannot type; undefined stereocentres are resolved at random; no published accuracy benchmark exists (libs 14-21). Every free generator fails on some strained rings, and the dangerous failure is a silent wrong answer, not a refusal (strained2026): output stereo must be checked against the input.

## 3. How we prove the geometry is right (validate findings)

- **Geometry audit (no reference needed).** Friedrich et al.'s benchmark counts as an error a bond more than 0.2 Å from ideal, an angle more than 12° from VSEPR (16° for O, S, P), an aromatic ring more than 20° out of plane, a clash above 30% of the van der Waals radii for atoms 1-4 or further apart; it found real violations in free generators' output (validate 7).
- **Against experiment.** NIST CCCBDB experimental geometries (six heavy atoms or fewer). Single-structure means for free methods are 0.049-0.060 Å bond error and 2.5-2.9° angle error (validate 6), so a gate at 0.05 Å and 3° per molecule maximum is strict but justified for small rigid molecules. CCCBDB's terms for bulk copying are not established: keep single cited values, as the repo already does (validate 14).
- **Stereo retention.** R/S and E/Z in the generated coordinates must match the input; undefined stereo must be reported, never silently chosen (validate gate C; libs 14).
- **Not a one-pose RMSD to a crystal.** One pose per molecule reaches 1.0 Å for only about 20% of flexible molecules, because the crystal conformer is one of many (validate 6); best-of-ensemble RMSD is the field's measure (about 80% within 1.0 Å at 250 conformers for RDKit ETKDG). COD-based sets are not independent of OpenChemLib (its torsions come from COD), and the Platinum set's licence was not established: an ensemble benchmark is deferred until a free, independent set is found.
- **Force field implementation.** The MMFF94 validation suite (761 molecules) proves a force-field implementation; its redistribution in an MIT repo is not established, so it can be run locally from a download, not committed (validate 11).

## 4. What was read

See the three reports' source lists, kept in the notes files. Not read anywhere: the primary ETKDG and ETKDGv3 papers, Halgren's MMFF94 papers, Ebejer 2012 (paywalled; their numbers come second-hand through Friedrich's benchmark and dissertation), Hanson 2010 (Jmol) and the JSmol paper, the DataWarrior paper on OpenChemLib's method, the Platinum dataset's licence, NIST SRD 101's terms.
