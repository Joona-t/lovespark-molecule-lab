# Patches to OpenChemLib 9.26.0

`vendor/openchemlib/openchemlib.js` is `package/dist/openchemlib.js` of the npm package `openchemlib@9.26.0` with the
patches below, applied only by `tools/patch_openchemlib.py` (each patch is one exact text replacement that must be found
exactly once). `tools/vendor_openchemlib.sh PACKAGE_DIR` rebuilds the file from the package and compares it byte for
byte. `resources.json` and `LICENSE` are unchanged.

| file | sha256 |
|---|---|
| package/dist/openchemlib.js (unpatched) | `2d7fb693bc4ee83dbc8d3a2fd3cd7edcc0195ac2af3b5daac948b4f99cede4b3` |
| vendor/openchemlib/openchemlib.js (patched) | `b030aabf78152bdf3b2e21e3274c7fd40fb620b47469a789c710ee08a76b30e6` |

## OCL-1: carbon dioxide's oxygens typed as carboxylate oxygens (BUG-106)

**Defect.** MMFF94 atom typing of a terminal oxygen bonded to carbon. OpenChemLib's Java source,
`src/main/java/com/actelion/research/chem/forcefield/mmff/type/Atom.java:888` (Actelion/openchemlib, last change to the
file 8eb4f82, 2019-05-16):

```java
// If ipso neighbour is a Carbon.
if (mol.getAtomicNo(nbr) == 6) {
    isCarboxylateO = nOtoS == 2;
```

`nOtoS` counts the terminal oxygens on that carbon. A carboxylate carbon has three neighbours (R, O, O), but the rule
does not ask, so the two oxygens of O=C=O also count as carboxylate oxygens and the typer returns 32 (O2CM) before it
reaches the carbonyl rule that would return 7 (O=C) (Atom.java:950-961, "if (isCarboxylateO || isNitroO ...) return 32;").
MMFF94's bond table has no row for types 4 (sp carbon) and 32, so OpenChemLib falls back to MMFF's empirical rule
(covalent radii and electronegativities, no bond order) and gets r0 1.405 Å, kb 5.129 md/Å. The row MMFF94 does have
for an sp carbon double-bonded to O=C oxygen is `0,4,7,14.916,1.176` (bond.csv in resources.json).

**Patch.** One condition: the carbon must have three neighbours, counting implicit hydrogens (the same `degree` helper
the typer already uses, Atom.java:1499). In Java:

```diff
-                            isCarboxylateO = nOtoS == 2;
+                            isCarboxylateO = nOtoS == 2 && degree(mol, nbr) == 3;
```

In the minified build (`t.e[lt]` is the neighbour's explicit connections, `It(t,lt)` its implicit hydrogens; checked
against the debug build's `degree(mol, atom) { return mol.getAllConnAtoms_0(atom) + mol.getImplicitHydrogens_1(atom); }`):

```diff
-t.D[lt]==6&&(K=Pn==2,H=dt(t,Q1(t,e,lt))==2,
+t.D[lt]==6&&(K=Pn==2&&t.e[lt]+It(t,lt)==3,H=dt(t,Q1(t,e,lt))==2,
```

Why a patch to the compiled build and not a wrapper: the atom types are computed inside `ForceFieldMMFF94`'s
constructor and the public API (`Molecule`, `ConformerGenerator`, `ForceFieldMMFF94`) offers no way to set or override
an MMFF atom type or a bond parameter. A wrapper would have to rebuild the force field's internal term list through
minified private fields, which is a larger and more fragile edit than one condition at the line that is wrong.

**Proof** (seed 42, MMFF94s; the debug build of the same package with a trace, before and after):

| | O type | C=O r0, kb | C=O stretch energy at the generated 1.163 Å | minimised C=O | start energy |
|---|---|---|---|---|---|
| unpatched | 32 | 1.405 Å, 5.129 (empirical rule) | 34.998 kcal/mol each | 1.405 Å | 69.997 kcal/mol |
| patched | 7 | 1.176 Å, 14.916 (row 4-7) | 0.183 kcal/mol each | 1.163 Å | 0.367 kcal/mol |

"Minimised" is the generator's result (`src/generate.js`, with its nudged restarts). A bare `minimise()` from the exactly
linear start stops at once in both builds (return code 2, the line search fails) and leaves 1.163 Å, which is why the
restarts exist.

The O-C-O bend uses MMFF's linear term (`isLinear` true for type 4, `143.9325 * ka * (1 + cos theta)`), theta0 180°,
before and after (ka 0.594 unpatched, 0.710 patched). Carboxylates are unchanged: acetate's and formate's start energies
are the same to four decimals in both builds (26.1132 and 18.2126 kcal/mol), and so are acetic acid, carbonic acid,
ketene, ethenedione, methyl isocyanate (NaN in both: a separate matter, not drawn), CS2, SO2, N2 and cyanogen.

**Not fixed by this patch, and why.** CS2 (types 4 and 72; RDKit's typer, `AtomTyper.cpp` around line 1925, would give
the sulfur 16 [unverified, not run]), SO2 (32 and 74), N2 (42 and 42) and cyanogen's central C–C (4 and 4, bond type 1)
have no row in MMFF94's bond table either way; the empirical rule then treats them as single bonds. That is a gap in
MMFF94's parameters, not a typing defect, and the generator refuses them with its bond cross-check (`BOND_SHIFT`).

**Tests.** `tests/generate.test.mjs`, "patch OCL-1": fails on the unpatched file (checked: 18 of 19 pass, this one
fails), passes on the patched one. Mutant F57 reverts the patch. The reference gate (`tools/check_generator.mjs`)
compares CO2 with CCCBDB at 0.05 Å and 3°.

## OCL-2: the force field's partial charges, made readable (0.7.0)

**Not a defect: a missing door.** MMFF94 computes a partial charge on every atom for its electrostatic term
(`com.actelion.research.chem.forcefield.mmff.type.Charge.getCharges`, Halgren 1996's bond-charge-increment rule), but
OpenChemLib's JavaScript `ForceFieldMMFF94` exposes only `size`, `getTotalEnergy` and `minimise` (its `.d.ts`), so the
charges it already has cannot be read. Two text replacements open them, computing nothing new:

- **OCL-2a** keeps the parameter table's name on the wrapper (`this.t=e` in the constructor `sv(t,e,A)`).
- **OCL-2b** adds `getPartialCharges()`, which calls the minified `Charge.getCharges` (`V$`) on the force field's own
  `MMFFMolecule` (`this.a.b`) with its own tables (`Ku(bl,this.t)`) and returns a plain array, one charge per atom, in e.

**Proof.** `tests/charges.test.mjs` checks nine molecules against charges worked out by hand from the charge rule and
MMFF94's own rows (water, ammonia, methane, methanol, formaldehyde, CF4, benzene, methylammonium, acetate), and that
they add up to the formal charge. On the unpatched file all three tests fail with
"getPartialCharges is not a function" (checked: 0 of 3 pass); on the patched file 3 of 3 pass. Mutant F100 removes
OCL-2b's method.
