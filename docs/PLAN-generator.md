# Plan: the 3D structure generator (2026-12-09)

Joona, 2026-12-09: "build this out now i want the finished 3d molecule structure generator that scientists will use".
Research of record: `research/RESEARCH-generator.md`. Fable plans and verifies; Opus implements each change-set;
each is committed only after every gate passes on the MacBook and Ashley PC and the screenshots have been read.

## Decisions (Claude's engineering calls, with the reason)

- **Engine: OpenChemLib JS 9.26, vendored** (BSD-3-Clause). Pure JS, no eval, no WebAssembly, so the strict CSP stays.
  It gives SMILES and molfile V2000/V3000 in and out, a seeded conformer generator, and MMFF94/MMFF94s minimisation
  with energies. RDKit ETKDG is better evidenced but needs `'wasm-unsafe-eval'` and either our own emscripten build
  or a one-author binary: kept as the next step if OpenChemLib fails our own accuracy gate.
- **Generation runs in a module Web Worker** (`worker-src 'self'`), so a big molecule never freezes the page; the
  page shows a busy signal the checks wait on (as everywhere else).
- **Every structure says how it was made**: source (built-in, PubChem precomputed, generated here, imported file),
  method and version, force field, minimised or not, final energy and whether minimisation converged, seed,
  conformer rank, "in vacuo". PubChem shapes keep PubChem's own description (OMEGA, MMFF94s without electrostatics,
  not a stationary point).
- **No silent wrong answers.** After generation the R/S and E/Z in the 3D coordinates are compared with the input;
  a mismatch is refused, undefined stereo is reported ("this centre was not specified; one of its forms is shown").
  Atoms MMFF cannot type are refused with the reason, never drawn with guessed geometry. Metals and inorganic
  solids stay on the crystal path that exists.

## Change-sets

**E, v0.5.0: generate.** SMILES input in the same box (detected), plus "Generate here" on any PubChem result (its
SMILES rebuilt locally, shown beside PubChem's shape with the heavy-atom RMSD between them). Worker, provenance
card, MMFF94s minimisation with energy, stereo check, geometry audit shown on the page (bonds, angles, planarity,
clashes, Friedrich et al. thresholds). Gates: unit tests on the worker's pure functions; a reference gate that
generates the CCCBDB molecules already in `tools/reference/geometry.json` and fails above 0.05 Å or 3°; a geometry
audit over a fixed set of 100 SMILES (every one passes or is refused with a reason, rate locked); stereo retention
on a set with defined R/S and E/Z (100%); same seed gives the same coordinates; page states for each new surface
in all themes, fonts and widths; mutants for each new rule.

**F, v0.6.0: work with structures.** Conformer ensemble (count chosen, energies relative to the lowest, step
through them); dihedral measurement and the measurement table extended; import by file or drop: MOL/SDF V2000 and
V3000, XYZ, PDB small molecules (shown as imported, with the same audit); export: SDF/MOL, XYZ, PDB, and input
files for ORCA, Gaussian, Psi4 and NWChem (coordinates, charge, multiplicity, a clearly marked method line to edit);
PNG at a chosen size with a transparent background.

**G, v0.7.0: draw and analyse.** A 2D structure editor (OpenChemLib's own editor if its licence and CSP needs fit,
else our own small one) that feeds the generator; point group detection with its tolerance stated; MMFF94 partial
charges with colour by charge, labelled as force-field charges.

## Not in scope (with the reason)

Orbitals, densities and vibrations need a quantum code: we export input files for one instead. Proteins and
million-atom systems are Mol*'s job. An ensemble RMSD benchmark against crystal structures waits for a free,
independent reference set (COD feeds OpenChemLib's own torsion tables; Platinum's licence is unknown).
