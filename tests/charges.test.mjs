// 0.7.0 (change-set G): MMFF94 partial charges, against values worked out here by hand from MMFF94's charge rule and its
// parameter rows, not against a number remembered from somewhere.
//
// The rule (Halgren, J. Comput. Chem. 17 (1996) 520-552, as implemented in OpenChemLib's
// com.actelion.research.chem.forcefield.mmff.type.Charge.getCharges, read 2026-12-09):
//   q_i = (1 - M_i u_i) q0_i + u_i * sum over neighbours k of q0_k + sum over neighbours k of w_ki
// q0 a formal charge (a carboxylate oxygen carries -1/2), M_i the number of neighbours MMFF's type i expects (crd),
// u_i its formal-charge adjustment (fcadj), and w_ki the bond-charge increment (bci): for a bond between types a < b
// with row value bci, the atom of type b gains bci and the atom of type a loses it. When u_i is 0, a negatively charged
// neighbour's formal charge is shared out: q0_i += q0_k / (2 * neighbours of k).
//
// The rows used, as written in MMFF94's MMFFCHG.PAR ("MMFF BOND-CHARGE INCREMENTS - Rev: 26-OCT-94") and MMFFPBCI.PAR,
// read in RDKit's copy of those files (Code/ForceField/MMFF/Params.cpp, defaultMMFFChg, defaultMMFFPBCI and
// defaultMMFFProp; fetched 2026-12-09 through a web reader, each row then checked against OpenChemLib's own
// resources.json, bci.csv and pbci.csv, where every one is the same):
//   bci  0 1 5 0.0000   (CR-HC)    0 1 6 -0.2800 (CR-OR)    0 6 21 0.4000 (OR-HOR)   0 8 23 0.3600 (NR-HNR)
//        0 31 70 -0.4300 (HOH-OH2) 0 3 5 0.0600 (C=O-HC)    0 3 7 -0.5700 (C=O-O=C)  0 1 11 -0.3400 (CR-F)
//        0 5 37 -0.1500 (HC-CB)   0 37 37 0.0000 (CB-CB)    0 1 34 -0.5030 (CR-NR+)  0 34 36 0.4500 (NR+-HNR+)
//        0 1 41 0.1060 (CR-CO2M)  0 32 41 0.6500 (O2CM-CO2M)
//   pbci/fcadj  32: fcadj 0.500   41: fcadj 0.000   34: fcadj 0.000
//   crd  32: 1   41: 3   34: 4
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, chargesOf, register } from '../src/generate.js';
import * as OCL from '../vendor/openchemlib/openchemlib.js';

register(readFileSync(new URL('../vendor/openchemlib/resources.json', import.meta.url), 'utf8'));
const byElement = r => {                                            // the charges grouped by element, each group sorted
  const out = {};
  r.model.atoms.forEach((a, i) => { (out[a.el] ||= []).push(r.charges[i]); });
  for (const k of Object.keys(out)) out[k].sort((x, y) => x - y);
  return out;
};
const close = (got, want, what) => assert.ok(Math.abs(got - want) < 1e-4, `${what}: ${got} should be ${want}`);

// [SMILES, { element: [charges, ascending] }, the hand derivation]
const HAND = [
  ['O', { O: [-0.86], H: [0.43, 0.43] }, 'water, O type 70 (OH2), H type 31 (HOH): O = 2 x (-0.43) = -0.86; each H = +0.43'],
  ['N', { N: [-1.08], H: [0.36, 0.36, 0.36] }, 'ammonia, N 8 (NR), H 23 (HNR): N = 3 x (-0.36) = -1.08; each H = +0.36'],
  ['C', { C: [0], H: [0, 0, 0, 0] }, 'methane, C 1, H 5: bci 1-5 is 0, so every charge is 0'],
  ['CO', { C: [0.28], O: [-0.68], H: [0, 0, 0, 0.4] }, 'methanol: C = +0.28 (1-6) + 3 x 0 (1-5); O = -0.28 - 0.40 = -0.68; HO = +0.40 (6-21); HC = 0'],
  ['C=O', { C: [0.45], O: [-0.57], H: [0.06, 0.06] }, 'formaldehyde, C 3, O 7, H 5: C = +0.57 - 2 x 0.06 = +0.45; O = -0.57; each H = +0.06'],
  ['FC(F)(F)F', { C: [1.36], F: [-0.34, -0.34, -0.34, -0.34] }, 'tetrafluoromethane, C 1, F 11: C = 4 x 0.34 = +1.36; each F = -0.34'],
  ['c1ccccc1', { C: Array(6).fill(-0.15), H: Array(6).fill(0.15) }, 'benzene, C 37, H 5: each C = -0.15 (5-37) + 2 x 0 (37-37); each H = +0.15'],
  ['C[NH3+]', { C: [0.503], N: [-0.853], H: [0, 0, 0, 0.45, 0.45, 0.45] },
    'methylammonium, N 34 (formal +1, fcadj 0): N = 1 - 0.503 - 3 x 0.45 = -0.853; C = +0.503; HN = +0.45; HC = 0'],
  ['CC(=O)[O-]', { C: [-0.106, 0.906], O: [-0.9, -0.9], H: [0, 0, 0] },
    'acetate, O 32 (formal -1/2 each, crd 1, fcadj 0.5), C 41 (fcadj 0, crd 3): O = (1 - 0.5)(-0.5) + 0.5 x 0 - 0.65 = -0.90; '
    + 'C41 = q0 (-0.5/2 x 2 = -0.5) + 0.106 + 2 x 0.65 = +0.906; CH3 = -0.106'],
];

test('MMFF94 partial charges: nine molecules worked out by hand from the charge rule and its parameter rows', () => {
  for (const [smiles, want, why] of HAND) {
    const r = generate({ smiles, seed: 42 });
    const got = byElement(r);
    assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), smiles);
    for (const el of Object.keys(want)) {
      assert.equal(got[el].length, want[el].length, `${smiles}: ${el} count`);
      want[el].forEach((q, k) => close(got[el][k], q, `${smiles} ${el}${k + 1} (${why})`));
    }
    const total = r.charges.reduce((s, q) => s + q, 0), formal = r.model.atoms.reduce((s, a) => s + (a.q || 0), 0);
    close(total, formal, `${smiles}: the charges add up to the formal charge`);
  }
});

test('the charges are the same for MMFF94 and MMFF94s, depend on the bonds and not the coordinates, and are one per atom', () => {
  const r = generate({ smiles: 'CC(=O)O', seed: 42 }), s = generate({ smiles: 'CC(=O)O', seed: 7 });
  assert.equal(r.charges.length, r.model.atoms.length);
  const mol = OCL.Molecule.fromSmiles('CC(=O)O'); mol.addImplicitHydrogens();
  const conf = new OCL.ConformerGenerator(42).getOneConformerAsMolecule(mol);
  assert.deepEqual(chargesOf(conf, 'MMFF94'), chargesOf(conf, 'MMFF94s'));
  assert.deepEqual([...r.charges].sort(), [...s.charges].sort());
});

test('patch OCL-2: OpenChemLib\'s force field has getPartialCharges', () => {
  const mol = OCL.Molecule.fromSmiles('O'); mol.addImplicitHydrogens();
  const conf = new OCL.ConformerGenerator(42).getOneConformerAsMolecule(mol);
  const q = new OCL.ForceFieldMMFF94(conf, 'MMFF94s').getPartialCharges();
  assert.ok(Array.isArray(q) && q.length === 3);
});
