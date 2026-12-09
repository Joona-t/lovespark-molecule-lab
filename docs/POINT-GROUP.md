# Point groups (0.7.0): the method, its tolerance, and what it does not do

`src/symmetry.js` names the point group of the molecule on screen, with its tolerance and its symmetry elements in
words: for example "Point group: C2v (tolerance 0.1 Å …). Symmetry elements: 1 C2 axis; 2 mirror planes containing the
main axis (σv)."

## The method

1. **Centre.** The atoms are centred on their centre of mass (standard atomic weights from `data/elements.json`; an
   isotope label uses its mass number). Every symmetry element of a molecule passes through this point.
2. **What counts as symmetric.** A symmetry operation (a rotation Cn, a reflection σ, an improper rotation Sn, the
   inversion i) is accepted when it moves every atom to within **0.1 Å** of an atom of the same element and isotope,
   each atom matched once. So a structure within 0.1 Å of a symmetric one is given that symmetry. 0.1 Å was chosen
   between two measured limits: a force-field minimum from this generator is within 0.02 Å of its ideal symmetry for
   every molecule in the tests (the largest measured: 0.0018 Å, C40H82), while an O–H of water stretched by 0.15 Å
   must lose its C2 and does (tests).
3. **Candidates from the atoms.** Atoms of one element at one distance from the centre (a shell) can only be swapped
   with each other. Candidate axes: the principal axes of inertia, the direction of each atom, the sum and the normal
   of each pair in a shell, and the centroid of each triple in a small shell (the C3 axes of an octahedron pass through
   faces, not atoms). Candidate mirror planes: the principal axes, each found axis, the perpendicular bisector of each
   pair in a shell, and the plane through each axis and each atom.
4. **Refined, then tested.** A candidate made from one or two atoms carries their error, so each is first matched at
   three times the tolerance, then re-estimated from every matched pair of atoms, and only the re-estimated element is
   tested at 0.1 Å. Without this, 0.03 Å of noise on benzene tilted its C2 axes enough to lose them (found by the test
   "0.03 Å of noise keeps the group"; mutant F103).
5. **Named.** The elements found are named by the standard decision tree for Schoenflies point groups (as taught in
   inorganic chemistry texts, for example Cotton, *Chemical Applications of Group Theory*, 3rd ed., 1990, chapter 3
   [not reread for this note]): linear (C∞v, D∞h by the inversion); two or more axes of order 3 or more (T, Td, Th, O,
   Oh, I, Ih); otherwise the principal axis Cn: with n C2 axes across it Dnh, Dnd or Dn, else Cnh, Cnv, S2n or Cn; no
   axis: Cs, Ci or C1.

Molecular symmetry finders such as pymatgen's `PointGroupAnalyzer` are described as working the same way (centre of
mass, a distance tolerance, the Schoenflies tree) [unverified: its source could not be fetched on 2026-12-09, and our
code was not compared with it].

## Tested answers

`tests/symmetry.test.mjs`, on geometries built by hand from their definitions and on the generator's own shapes (seed 42):
water C2v, ammonia C3v, methane Td, benzene D6h, ethane staggered D3d (eclipsed D3h), carbon dioxide D∞h, hydrogen
cyanide C∞v, sulfur hexafluoride Oh, CH2ClF Cs, CHFClBr C1, allene D2d, butane anti C2h (and its gauche conformer C2);
generated cyclohexane D3d and cubane Oh. The symmetry elements of water, ammonia, benzene, methane and SF6 are counted.
Page states `point-group-water`, `point-group-benzene`, `point-group-flat`, `point-group-crystal`. Mutants F101 to F103
and F107.

## What it does not do

Axes above C8 are not looked for (a molecule with a C9 or higher axis is given the highest found up to 8, and the page
says so). Flat drawings (PubChem's 2D records) get no point group: they are not 3D shapes. Structures with more than 300
atoms are not analysed. Crystals, gases and single atoms have no molecular point group here. The group is that of the one
conformer on screen, within 0.1 Å; it is not the symmetry of the molecule averaged over its motions, and a different
tolerance can give a different answer for a nearly symmetric shape.
