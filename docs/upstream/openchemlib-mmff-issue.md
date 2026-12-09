# Draft: MMFF94 types the oxygens of CO2 as carboxylate oxygens (O2CM, 32) instead of O=C (7)

Status: draft, not filed. Filing it publishes something; that is Joona's decision.
Where it would go: https://github.com/Actelion/openchemlib/issues (the Java source; openchemlib-js is built from it).

---

**Summary.** In `com.actelion.research.chem.forcefield.mmff.type.Atom`, a terminal oxygen on a carbon that carries
two terminal oxygens is typed 32 (O2CM, carboxylate oxygen) whatever that carbon's degree. Carbon dioxide's oxygens
are therefore 32. MMFF94 has no bond parameter for types 4-32, the empirical rule is used, and the C=O is minimised
to 1.405 Å (experiment 1.162 Å). MMFF94's bond table has the row for this bond, 4-7 (r0 1.176 Å, kb 14.916).

**Version.** openchemlib-js 9.26.0 (npm). The line is unchanged in the Java source on master
(`src/main/java/com/actelion/research/chem/forcefield/mmff/type/Atom.java`, line 888 on 2026-12-09).

**Reproduction** (Node 18+, `npm install openchemlib@9.26.0`):

```js
import { readFileSync } from 'node:fs';
import { Resources, Molecule, ConformerGenerator, ForceFieldMMFF94 } from 'openchemlib';
Resources.register(readFileSync('node_modules/openchemlib/dist/resources.json', 'utf8'));
const mol = new ConformerGenerator(42).getOneConformerAsMolecule(Molecule.fromSmiles('O=C=O'));
const ff = new ForceFieldMMFF94(mol, 'MMFF94s');
console.log('start energy', ff.getTotalEnergy());          // 69.997 kcal/mol at C=O 1.163 A
ff.minimise({ maxIts: 4000 });
const d = Math.hypot(mol.getAtomX(0) - mol.getAtomX(1), mol.getAtomY(0) - mol.getAtomY(1), mol.getAtomZ(0) - mol.getAtomZ(1));
console.log('C=O after minimisation', d);                   // 1.405 A
```

Expected: oxygen type 7, C=O stretch parameters from the 4-7 row, a minimum near 1.16-1.18 Å.

**Cause.** `Atom.java:888`:

```java
if (mol.getAtomicNo(nbr) == 6) {
    isCarboxylateO = nOtoS == 2;
```

then `if (isCarboxylateO || isNitroO || ...) return 32;` is reached before `if (isCarbonylO || ...) return 7;`.

**Suggested fix.** A carboxylate carbon has three neighbours:

```diff
-    isCarboxylateO = nOtoS == 2;
+    isCarboxylateO = nOtoS == 2 && degree(mol, nbr) == 3;
```

With this change (applied to the compiled 9.26.0 build) CO2's oxygens are typed 7, the start energy of the same
conformer is 0.367 kcal/mol, and the C=O minimises to 1.163 Å. Acetate, formate, acetic acid and carbonic acid give
identical energies before and after.

**Note.** RDKit's MMFF typer has the same condition (`Code/GraphMol/ForceFieldHelpers/MMFF/AtomTyper.cpp`,
`isCarboxylateO = (nObondedToCorNorS == 2);`); whether RDKit types CO2 the same way was not run.
