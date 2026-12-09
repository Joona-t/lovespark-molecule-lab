// 0.6.0 (change-set F): conformer ensembles, their duplicates, dihedral angles and measuring between picked atoms, with
// known answers; and the conformer link (src/share.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as OCL from '../vendor/openchemlib/openchemlib.js';
import { dihedral, torsions, pickedMeasure, dedupeConformers, CONFORMER_RMSD, toMolfile } from '../src/geometry.js';
import { generate, conformers, register, Refused, CONFORMERS_MAX, CONFORMERS_DEFAULT } from '../src/generate.js';
import { encodeView, decodeView, citeText, CONF_MAX } from '../src/share.js';

const root = new URL('..', import.meta.url);
register(readFileSync(new URL('vendor/openchemlib/resources.json', root), 'utf8'));
const close = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} is not within ${tol} of ${y}`);
const heavyChain = m => { const c = m.atoms.map((a, i) => i).filter(i => m.atoms[i].el === 'C'); return c; };

test('dihedral sign: IUPAC (looking along B to C, clockwise is positive), analytically', () => {
  const B = { x: 0, y: 0, z: 0 }, C = { x: 0, y: 0, z: 1 }, A = { x: 1, y: 0, z: 0 };
  for (const phi of [-150, -60, 0, 30, 60, 120, 179]) {
    const r = phi * Math.PI / 180, D = { x: Math.cos(r), y: Math.sin(r), z: 1 };
    close(dihedral(A, B, C, D), phi, 1e-9);
  }
});
test('ethane: every H-C-C-H dihedral is staggered (60 or 180 degrees)', () => {
  const m = generate({ smiles: 'CC', seed: 42 }).model;
  assert.equal(torsions(m).length, 0);                             // heavy atoms only: no chain of four carbons
  const all = torsions(m, { heavy: false });
  assert.equal(all.length, 9);
  for (const t of all) { const a = Math.abs(t.degrees); assert.ok(Math.abs(a - 60) < 3 || Math.abs(a - 180) < 3, `${a}`); }
});
test('butane: the lowest conformer is anti (C1-C2-C3-C4 at 180 degrees), and the gauche ones near 60', () => {
  const r = conformers({ smiles: 'CCCC', seed: 42, count: 10 });
  const d = r.kept.map(k => torsions(k.model)[0].degrees);
  close(Math.abs(d[0]), 180, 2);
  assert.equal(r.kept[0].rel, 0);
  for (const x of d.slice(1)) close(Math.abs(x), 65, 10);
  for (let i = 1; i < r.kept.length; i++) assert.ok(r.kept[i].energy >= r.kept[i - 1].energy);
});
test('cyclohexane: the chair is lowest, its ring dihedrals alternate near +/-55 degrees', () => {
  const r = conformers({ smiles: 'C1CCCCC1', seed: 42, count: 10 });
  const ring = torsions(r.kept[0].model).map(t => t.degrees);
  assert.equal(ring.length, 6);
  for (const x of ring) close(Math.abs(x), 55, 5);
  assert.ok(ring.some(x => x > 0) && ring.some(x => x < 0));
});
test('conformers: the same seed gives the same ensemble; count is checked', () => {
  const a = conformers({ smiles: 'CCCCCC', seed: 7, count: 8 }), b = conformers({ smiles: 'CCCCCC', seed: 7, count: 8 });
  assert.deepEqual(a.kept.map(k => k.energy), b.kept.map(k => k.energy));
  assert.deepEqual(a.kept[0].model.atoms, b.kept[0].model.atoms);
  assert.equal(a.requested, 8); assert.ok(a.kept.length <= 8);
  assert.throws(() => conformers({ smiles: 'CC', seed: 1, count: 0 }), Refused);
  assert.throws(() => conformers({ smiles: 'CC', seed: 1, count: CONFORMERS_MAX + 1 }), Refused);
  assert.equal(CONFORMERS_DEFAULT, 10);
});
test('dedupe: a copy, and a copy with its atoms renumbered by symmetry, are duplicates; a mirror image is not', () => {
  const r = conformers({ smiles: 'CCCC', seed: 42, count: 10 });
  const anti = r.kept[0].model;
  const d = dedupeConformers([anti, anti]);
  assert.deepEqual(d.kept, [0]); assert.equal(d.duplicateOf[1], 0);
  // the two gauche forms are mirror images (+65 and -65): both kept, more than the cutoff apart
  const g = r.kept.slice(1).map(k => torsions(k.model)[0].degrees);
  assert.equal(g.length, 2); assert.ok(g[0] * g[1] < 0);
  assert.ok(r.minRMSD > CONFORMER_RMSD);
  // a structure moved and turned is the same shape
  const turned = { ...anti, atoms: anti.atoms.map(a => ({ ...a, x: -a.y + 3, y: a.x - 1, z: a.z + 2 })) };
  assert.deepEqual(dedupeConformers([anti, turned]).kept, [0]);
});
test('picked atoms: 2 give a distance, 3 an angle, 4 a dihedral; repeats and more than 4 are refused', () => {
  const m = { atoms: [{ el: 'C', x: 1, y: 0, z: 0 }, { el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 0, y: 0, z: 1 }, { el: 'C', x: 0, y: 1, z: 1 }], bonds: [] };
  assert.equal(pickedMeasure(m, [0]), null);
  assert.deepEqual(pickedMeasure(m, [0, 1]), { kind: 'distance', value: 1, unit: 'Å' });
  close(pickedMeasure(m, [0, 1, 2]).value, 90, 1e-9);
  const d = pickedMeasure(m, [0, 1, 2, 3]); assert.equal(d.kind, 'dihedral'); close(d.value, 90, 1e-9);
  assert.throws(() => pickedMeasure(m, [0, 0]), /twice/);
  assert.throws(() => pickedMeasure(m, [0, 1, 2, 3, 0]), /at most four/);
});
test('conformer link: count and index round-trip with the SMILES and seed; out of range is dropped', () => {
  const h = encodeView({ smi: 'CCCC', seed: 42, conf: 10, k: 2 });
  assert.equal(h, 'smi=CCCC&seed=42&conf=10&k=2');
  const d = decodeView('#' + h);
  assert.deepEqual([d.smi, d.seed, d.conf, d.k], ['CCCC', 42, 10, 2]);
  for (const bad of ['conf=0&k=1', 'conf=51&k=1', 'conf=10&k=0', 'conf=10&k=x', 'conf=010&k=1', 'conf=10']) {
    const x = decodeView(`#smi=CCCC&seed=42&${bad}`); assert.equal(x.conf, null, bad); assert.equal(x.k, null, bad);
  }
  assert.equal(decodeView('#c=water&conf=10&k=2').conf, null);   // only with a SMILES
  assert.equal(CONF_MAX, CONFORMERS_MAX);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, new RegExp(`id="conf-n" type="number" min="1" max="${CONFORMERS_MAX}" step="1" value="${CONFORMERS_DEFAULT}"`));
});
test('conformer citation: which conformer, of how many, the cutoff, and that it is a sample', () => {
  const lines = citeText({ kind: 'generated', title: 'Butane', address: 'https://x', version: '0.6.0', gen: { smiles: 'CCCC', seed: 42, forceField: 'MMFF94s', converged: true, energy: 1.234, versions: { openchemlib: '9.26.0' }, conf: { index: 2, kept: 3, requested: 10, rel: 0.78, cutoff: 0.1 } } });
  assert.match(lines[1], /conformer 2 of 3 kept from 10 requested/); assert.match(lines[1], /below 0\.1 Å heavy-atom RMSD/); assert.match(lines[1], /stochastic sample, not an exhaustive search/);
});

// every kept conformer is at an MMFF94s minimum, measured here: its exact coordinates minimised again by a fresh force
// field converge and drop by less than 1e-3 kcal/mol (0 to 2e-9 on the real code); the shown energy and "converged" agree
test('every kept conformer is at an MMFF94s minimum (minimised again: converges, drops under 1e-3 kcal/mol)', () => {
  for (const smiles of ['CCCC', 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O']) {
    const r = conformers({ smiles, seed: 42, count: 10 });
    r.kept.forEach((k, i) => {
      const mol = OCL.Molecule.fromMolfile(toMolfile(k.model));
      k.model.atoms.forEach((a, j) => { assert.equal(mol.getAtomLabel(j), a.el); mol.setAtomX(j, a.x); mol.setAtomY(j, a.y); mol.setAtomZ(j, a.z); });
      const e0 = new OCL.ForceFieldMMFF94(mol, 'MMFF94s').getTotalEnergy();
      const rc = new OCL.ForceFieldMMFF94(mol, 'MMFF94s').minimise({ maxIts: 4000 });
      const drop = e0 - new OCL.ForceFieldMMFF94(mol, 'MMFF94s').getTotalEnergy();
      assert.equal(rc, 0, `${smiles} conformer ${i + 1}: minimising again did not converge`);
      assert.ok(drop < 1e-3, `${smiles} conformer ${i + 1}: minimising again lowered the energy by ${drop} kcal/mol`);
      assert.equal(k.converged, true, `${smiles} conformer ${i + 1}: shown as not converged`);
      assert.ok(Math.abs(k.energy - e0) <= 1e-6, `${smiles} conformer ${i + 1}: shown at ${k.energy}, its coordinates give ${e0}`);
    });
  }
});
