// 0.5.0 (change-set E): the generator's pure checks (src/geometry.js, src/smiles.js) with known answers, and the
// generator itself (src/generate.js) on the page's own OpenChemLib build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smilesTokens, smilesReading, validSeed } from '../src/smiles.js';
import { audit, compareStereo, kabschRMSD, heavyRMSD, heavyMappings, idealBond, toMolfile, dihedral, AUDIT, LONE_PAIR_SP } from '../src/geometry.js';
import { generate, register, Refused, stereoOf, stereoFrom3D, smilesOfMolfile, HEAVY_MAX, BOND_SHIFT, OCL_VERSION } from '../src/generate.js';
import * as OCL from '../vendor/openchemlib/openchemlib.js';

const root = new URL('..', import.meta.url);
register(readFileSync(new URL('vendor/openchemlib/resources.json', root), 'utf8'));
const close = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} is not within ${tol} of ${y}`);
const refusal = (smiles, words) => assert.throws(() => generate({ smiles, seed: 42 }), e => e instanceof Refused && e.reason.includes(words), `${smiles} should be refused with "${words}"`);

// ------------------------------------------------------------------ reading the search box
test('SMILES or formula: the rule in src/smiles.js, case by case', () => {
  const cases = {
    smiles: ['CCO', 'c1ccccc1', 'C[C@H](N)C(=O)O', 'C1CC1', 'O=C=O', 'F/C=C/F', '[Na+].[Cl-]', 'C(C)C', 'CC#N', 'ClCCCl'],
    either: ['CO', 'NO', 'CN', 'OCO', 'C', 'ClCCl'],
    not: ['C2H6O', 'HCl', 'NaCl', 'CH3OCH3', 'water', 'bob', 'noon', 'CuSO4.5H2O', 'Ca(OH)2', '2H2O', 'CCl4', 'table salt', '', 'C1CC', 'C(C', 'C=', 'CC)'],
  };
  for (const [want, list] of Object.entries(cases)) for (const t of list) assert.equal(smilesReading(t), want, `${JSON.stringify(t)} should read as ${want}`);
});

test('SMILES tokens: ring numbers pair, brackets balance, bonds sit between atoms', () => {
  assert.equal(smilesTokens('C1CC1').filter(t => t.kind === 'ring').length, 2);
  assert.equal(smilesTokens('C%10CC%10').filter(t => t.kind === 'ring').length, 2);
  for (const bad of ['C1CC', '=C', 'C(', ')C', 'C..C', '[Xx', 'C C']) assert.equal(smilesTokens(bad), null, bad);
  assert.equal(smilesTokens('[NH4+]')[0].bracket, true);
});

test('a link\'s seed: whole numbers from 0 to 2^31 - 1, anything else dropped', () => {
  assert.equal(validSeed('42'), 42);
  assert.equal(validSeed('0'), 0);
  assert.equal(validSeed('2147483647'), 2147483647);
  for (const bad of ['-1', '2147483648', '1.5', 'x', '']) assert.equal(validSeed(bad), null, bad);
});

// ------------------------------------------------------------------ Kabsch RMSD with known answers
const rotate = (P, ax, ay, az) => P.map(([x, y, z]) => {
  let [a, b, c] = [x, y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
  [a, c] = [a * Math.cos(ay) + c * Math.sin(ay), -a * Math.sin(ay) + c * Math.cos(ay)];
  [a, b] = [a * Math.cos(az) - b * Math.sin(az), a * Math.sin(az) + b * Math.cos(az)];
  return [a, b, c];
});
const TETRA = [[0, 0, 0], [1.09, 0, 0], [-0.36, 1.03, 0], [-0.36, -0.51, 0.89], [-0.36, -0.51, -0.89]];

test('Kabsch: a rotated and moved copy is 0 apart; known answers', () => {
  const moved = rotate(TETRA, 0.7, -1.3, 2.1).map(([x, y, z]) => [x + 5, y - 3, z + 0.5]);
  close(kabschRMSD(TETRA, moved), 0, 1e-6);
  // two points 1 apart against two points 2 apart: centred at +-0.5 and +-1, so the RMSD is 0.5
  close(kabschRMSD([[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [0, 2, 0]]), 0.5, 1e-9);
  // one point moved by d out of n: RMSD = d * sqrt((n - 1) / n) / sqrt(n) after the centroid shift... checked against
  // the closed form for a square with one corner lifted by h along z: the best fit leaves sqrt(3) h / 4 per point
  const sq = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], h = 0.4;
  const lifted = sq.map((p, i) => (i === 0 ? [0, 0, h] : p));
  assert.ok(kabschRMSD(sq, lifted) > 0 && kabschRMSD(sq, lifted) < h / 2);
});

test('Kabsch: a mirror image is not a rotation (no reflection is ever used)', () => {
  const mirror = TETRA.map(([x, y, z]) => [x, y, -z]);
  // a chiral set: make the four substituents different lengths
  const chiral = TETRA.map((p, i) => p.map(v => v * (1 + i * 0.1)));
  const chiralMirror = chiral.map(([x, y, z]) => [x, y, -z]);
  // methane-like: the mirror image is the same shape once the two mirrored hydrogens trade places
  close(kabschRMSD(TETRA, [mirror[0], mirror[1], mirror[2], mirror[4], mirror[3]]), 0, 1e-6);
  assert.ok(kabschRMSD(chiral, chiralMirror) > 0.05, 'an enantiomer must not superpose onto its mirror image');
});

test('heavy-atom RMSD is symmetry-aware: equivalent atoms may swap', () => {
  const A = { atoms: [{ el: 'O', x: -1.16, y: 0, z: 0 }, { el: 'C', x: 0, y: 0, z: 0 }, { el: 'O', x: 1.16, y: 0, z: 0 }], bonds: [{ a: 0, b: 1, order: 2 }, { a: 1, b: 2, order: 2 }] };
  // the same molecule with its atoms listed in another order and the two oxygens swapped and bent a little
  const B = { atoms: [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'O', x: 1.16, y: 0.05, z: 0 }, { el: 'O', x: -1.16, y: 0.05, z: 0 }], bonds: [{ a: 0, b: 1, order: 2 }, { a: 0, b: 2, order: 2 }] };
  const r = heavyRMSD(A, B);
  assert.equal(r.mappings, 2);
  close(r.rmsd, kabschRMSD([[-1.16, 0, 0], [0, 0, 0], [1.16, 0, 0]], [[-1.16, 0.05, 0], [0, 0, 0], [1.16, 0.05, 0]]), 1e-9);
  assert.equal(heavyRMSD(A, { atoms: [...B.atoms.slice(0, 2), { el: 'N', x: 0, y: 0, z: 1 }], bonds: B.bonds }), null, 'other atoms: not the same molecule');
  assert.equal(heavyMappings(A, B, 1).capped, true);
});

// ------------------------------------------------------------------ the audit's thresholds
const WATER = (r = 0.958, a = 104.5) => ({ atoms: [{ el: 'O', x: 0, y: 0, z: 0 }, { el: 'H', x: r, y: 0, z: 0 }, { el: 'H', x: r * Math.cos(a * Math.PI / 180), y: r * Math.sin(a * Math.PI / 180), z: 0 }],
  bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] });

test('audit: a bond more than 0.2 A from its ideal fails, within it passes', () => {
  const ideal = idealBond('O', 'H', 1, false);
  close(ideal, 0.95, 1e-9);                                 // Pyykko's single-bond radii: O 0.63 + H 0.32
  assert.equal(AUDIT.bond, 0.2);
  assert.ok(audit(WATER(ideal + 0.19)).ok);
  const bad = audit(WATER(ideal + 0.21));
  assert.ok(!bad.ok && /bond O1–H2/.test(bad.problems.join()));
  close(idealBond('C', 'C', 2, true), (0.75 + 0.75 + 0.67 + 0.67) / 2, 1e-9);   // aromatic: mean of single and double
  close(idealBond('C', 'C', 3, false), 1.2, 1e-9);
});

test('audit: an angle more than 12 degrees from VSEPR fails (16 at O, S and P)', () => {
  assert.equal(AUDIT.angle, 12); assert.equal(AUDIT.angleOSP, 16);
  assert.ok(audit(WATER(0.958, 109.47 - 15.9)).ok, 'O: 16 degrees allowed');
  assert.ok(!audit(WATER(0.958, 109.47 - 16.1)).ok);
  // ammonia-like nitrogen: 12 degrees
  const nh3 = a => { const r = 1.01, c = Math.cos(a * Math.PI / 180), z = Math.sqrt(Math.max(0, 1 - (2 * (1 - c)) / 3)) * r;
    const R = Math.sqrt(r * r - z * z); const pts = [0, 1, 2].map(k => ({ el: 'H', x: R * Math.cos(k * 2 * Math.PI / 3), y: R * Math.sin(k * 2 * Math.PI / 3), z: -z }));
    return { atoms: [{ el: 'N', x: 0, y: 0, z: 0 }, ...pts], bonds: [1, 2, 3].map(b => ({ a: 0, b, order: 1 })) }; };
  assert.ok(audit(nh3(109.47 - 11.9)).ok);
  assert.ok(!audit(nh3(109.47 - 12.1)).ok);
  // divalent sulfur: the measured 92-99 degree range, not 109.5
  const h2s = a => ({ ...WATER(1.336, a), atoms: WATER(1.336, a).atoms.map((x, i) => (i ? x : { ...x, el: 'S' })) });
  assert.equal(LONE_PAIR_SP, 95.5);
  assert.ok(audit(h2s(92.11)).ok, 'H2S at its experimental 92.11 degrees passes');
  assert.ok(!audit(h2s(LONE_PAIR_SP + 16.1)).ok);
});

const ring = (n, pucker) => {
  const atoms = [], bonds = [];
  for (let k = 0; k < n; k++) atoms.push({ el: 'C', x: 1.39 * Math.cos(2 * Math.PI * k / n), y: 1.39 * Math.sin(2 * Math.PI * k / n), z: (k % 2 ? 1 : -1) * pucker });
  for (let k = 0; k < n; k++) bonds.push({ a: k, b: (k + 1) % n, order: k % 2 ? 1 : 2, arom: true });
  return { atoms, bonds };
};
test('audit: an aromatic ring more than 20 degrees out of plane fails', () => {
  assert.equal(AUDIT.ring, 20);
  const torsion = m => Math.max(...[0, 1, 2, 3, 4, 5].map(k => Math.abs(dihedral(...[0, 1, 2, 3].map(s => m.atoms[(k + s) % 6])))));
  let lo = 0, hi = 0.5;                                     // find puckers just under and just over 20 degrees
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (torsion(ring(6, mid)) < 20) lo = mid; else hi = mid; }
  const under = ring(6, lo * 0.98), over = ring(6, hi * 1.02);
  assert.ok(torsion(under) < 20 && torsion(over) > 20);
  assert.ok(!audit(under).problems.some(p => /out of plane/.test(p)));
  assert.ok(audit(over).problems.some(p => /out of plane/.test(p)));
});

test('audit: a clash is atoms 1-4 or further apart overlapping by more than 30% of their van der Waals radii', () => {
  assert.equal(AUDIT.clash, 0.30);
  // butane-like chain C1-C2-C3-C4; C1 and C4 are 1-4. Bondi C 1.70: contact 3.40, 30% inside is 2.38 A
  const chain = d14 => ({ atoms: [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.53, y: 0, z: 0 }, { el: 'C', x: 2.04, y: 1.44, z: 0 }, { el: 'C', x: d14, y: 1.44, z: 0.0 }],
    bonds: [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 1 }, { a: 2, b: 3, order: 1 }] });
  const at = d => Math.hypot(d, 1.44);                      // distance C1..C4 for C4 at x = d
  const xFor = dist => Math.sqrt(dist * dist - 1.44 * 1.44);
  close(at(xFor(2.38)), 2.38, 1e-9);
  assert.ok(audit(chain(xFor(3.4 * 0.69))).problems.some(p => /C1 and C4/.test(p)), '31% overlap is a clash');
  assert.ok(!audit(chain(xFor(3.4 * 0.71))).problems.some(p => /C1 and C4/.test(p)), '29% overlap is not');
});

// ------------------------------------------------------------------ stereo comparison
test('stereo comparison: a specified centre must be drawn as specified; an unspecified one is listed', () => {
  assert.deepEqual(compareStereo({ atoms: { 1: 'S' }, bonds: { '1-2': 'E' } }, { atoms: { 1: 'S' }, bonds: { '1-2': 'E' } }), { ok: true, mismatches: [], undefined: [], checked: 2 });
  const flipped = compareStereo({ atoms: { 1: 'S' }, bonds: {} }, { atoms: { 1: 'R' }, bonds: {} });
  assert.equal(flipped.ok, false);
  assert.deepEqual(flipped.mismatches, [{ kind: 'atom', where: '1', want: 'S', got: 'R' }]);
  assert.equal(compareStereo({ atoms: {}, bonds: { '1-2': 'Z' } }, { atoms: {}, bonds: {} }).ok, false, 'a double bond drawn without a configuration is a mismatch');
  const open = compareStereo({ atoms: { 3: '?' }, bonds: {} }, { atoms: { 3: 'R' }, bonds: {} });
  assert.equal(open.ok, true);
  assert.deepEqual(open.undefined, [{ kind: 'atom', where: '3', drawn: 'R' }]);
});

// ------------------------------------------------------------------ the generator on OpenChemLib
test('generator: OpenChemLib 9.26.0, the vendored build', () => assert.equal(OCL_VERSION, '9.26.0'));

test('generator: stereo is read from the coordinates (the mirror image reads as the other enantiomer)', () => {
  const mol = OCL.Molecule.fromSmiles('C[C@H](N)C(=O)O');
  new OCL.ConformerGenerator(3).getOneConformerAsMolecule(mol);
  const text = mol.toMolfile(), lines = text.split('\n'), n = parseInt(lines[3].slice(0, 3), 10);
  for (let i = 4; i < 4 + n; i++) lines[i] = lines[i].slice(0, 20) + (-parseFloat(lines[i].slice(20, 30))).toFixed(4).padStart(10) + lines[i].slice(30);
  const as = stereoOf(OCL.Molecule.fromMolfile(text)), mirrored = stereoOf(OCL.Molecule.fromMolfile(lines.join('\n')));
  assert.equal(as.atoms[1], 'S');
  assert.equal(mirrored.atoms[1], 'R');
  assert.equal(stereoFrom3D(mol).atoms[1], 'S');
});

test('generator: L-alanine keeps S, (E)- and (Z)-but-2-ene keep E and Z; unspecified ones are reported', () => {
  const ala = generate({ smiles: 'C[C@@H](C(=O)O)N', seed: 42 });
  assert.equal(ala.stereo.checked, 1);
  assert.equal(stereoFrom3DOf(ala).atoms[1], 'S');
  for (const [smiles, want] of [['C/C=C/C', 'E'], ['C/C=C\\C', 'Z']]) assert.equal(Object.values(stereoFrom3DOf(generate({ smiles, seed: 42 })).bonds)[0], want);
  const open = generate({ smiles: 'CCC(C)O', seed: 42 });
  assert.equal(open.stereo.checked, 0);
  assert.equal(open.stereo.undefined.length, 1);
  assert.match(open.stereo.undefined[0].drawn, /^[RS]$/);
});
const stereoFrom3DOf = r => stereoOf(OCL.Molecule.fromMolfile(toMolfile(r.model)));

test('generator: the same seed gives the same coordinates; the result says how it was made', () => {
  const a = generate({ smiles: 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O', seed: 7 }), b = generate({ smiles: 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O', seed: 7 });
  assert.deepEqual(a.model.atoms, b.model.atoms);
  assert.equal(a.forceField, 'MMFF94s');
  assert.equal(a.converged, true);
  assert.equal(a.seed, 7);
  assert.ok(Number.isFinite(a.energy));
  assert.equal(a.versions.openchemlib, '9.26.0');
});

test('generator: refusals carry their reasons', () => {
  refusal('[Na+].[Cl-]', 'Na is outside what the generator handles');
  refusal('[Fe]', 'Fe is outside');
  refusal('C[CH2]', 'unpaired electron');
  refusal('CCO.O', '2 separate pieces');
  refusal('C(C)(C)(C)(C)C', 'atom valence exceeded');
  refusal('C1CC', 'not a structure OpenChemLib can read');
  refusal('C'.repeat(HEAVY_MAX + 1), `${HEAVY_MAX + 1} heavy atoms`);
  refusal('O=O', 'MMFF94 cannot type');
  // BUG-106: the cross-check refuses bonds MMFF94 has no parameter for (its empirical rule makes them single bonds).
  // Until patch OCL-1 it also refused CO2; that case moved to the patch's own test below, and CS2 took its place here.
  assert.equal(BOND_SHIFT, 0.15);
  refusal('S=C=S', 'disagree about the bond C2–S3');
  refusal('N#N', 'disagree about the bond');
});

// patch OCL-1 (vendor/openchemlib/PATCHES.md): fails on the unpatched openchemlib.js, where CO2's oxygens are typed as
// carboxylate oxygens (MMFF 32), the bond falls to the empirical rule (r0 1.405 A) and the start energy is 70 kcal/mol
test('patch OCL-1: carbon dioxide is typed O=C (MMFF 7) and drawn at its measured length; carboxylates are unchanged', () => {
  const startEnergy = smiles => {
    const c = new OCL.ConformerGenerator(42).getOneConformerAsMolecule(OCL.Molecule.fromSmiles(smiles));
    return new OCL.ForceFieldMMFF94(c, 'MMFF94s').getTotalEnergy();
  };
  close(startEnergy('O=C=O'), 0.3666, 1e-3);        // row 4-7: r0 1.176 A, kb 14.916, at the generator's 1.163 A
  close(startEnergy('CC(=O)[O-]'), 26.1132, 1e-3);  // acetate's oxygens stay O2CM (32): the same as unpatched
  close(startEnergy('[O-]C=O'), 18.2126, 1e-3);     // formate, a carboxylate carbon with an implicit hydrogen
  const co2 = generate({ smiles: 'O=C=O', seed: 42 });
  const [o1, c, o2] = co2.model.atoms;
  for (const o of [o1, o2]) close(Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z), 1.162, 0.05);   // CCCBDB: 1.162 A
});

test('generator: ions are structures too (a net charge is not refused)', () => {
  const r = generate({ smiles: 'CC(=O)[O-]', seed: 42 });
  assert.equal(r.model.atoms.reduce((t, a) => t + a.q, 0), -1);
});

test('Generate here: a molfile is read with its stereo from the coordinates and turned into SMILES', () => {
  const ala = generate({ smiles: 'C[C@@H](C(=O)O)N', seed: 1 });
  const smiles = smilesOfMolfile(toMolfile(ala.model, 'L-alanine'));
  const again = generate({ smiles, seed: 1 });
  assert.equal(again.stereo.checked, 1);
  assert.equal(stereoFrom3DOf(again).atoms[Object.keys(stereoFrom3DOf(again).atoms)[0]], 'S');
  const r = heavyRMSD(ala.model, again.model);
  assert.ok(r && r.atoms === 6 && r.rmsd < 1.5, JSON.stringify(r));
});
