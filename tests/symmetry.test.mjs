// 0.7.0 (change-set G): point groups with known answers, on idealised geometries built here by hand and on the shapes the
// generator makes (src/generate.js, the page's own OpenChemLib build), which are not exactly symmetric.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pointGroup, deviation, centred, rotation, TOL } from '../src/symmetry.js';
import { generate, conformers, register } from '../src/generate.js';

register(readFileSync(new URL('../vendor/openchemlib/resources.json', import.meta.url), 'utf8'));
const A = (el, x, y, z) => ({ el, x, y, z });
const deg = d => d * Math.PI / 180;
const T = Math.acos(-1 / 3);                                         // the tetrahedral angle, 109.47 degrees

// ---------------------------------------------------------------- idealised geometries (angstrom), each built from its definition
const water = [A('O', 0, 0, 0), A('H', 0.9572 * Math.sin(deg(52.25)), 0, 0.9572 * Math.cos(deg(52.25))), A('H', -0.9572 * Math.sin(deg(52.25)), 0, 0.9572 * Math.cos(deg(52.25)))];
const pyramid = (c, h, r, angle) => {                               // a central atom with three equal bonds at one angle to each other
  const cosT = Math.cos(deg(angle)), sinPhi2 = (2 / 3) * (1 - cosT), z = r * Math.sqrt(1 - sinPhi2), rho = r * Math.sqrt(sinPhi2);
  return [A(c, 0, 0, 0), ...[0, 120, 240].map(p => A(h, rho * Math.cos(deg(p)), rho * Math.sin(deg(p)), -z))];
};
const ammonia = pyramid('N', 'H', 1.012, 106.7);
const tetra = (c, subs, r = 1.09) => [A(c, 0, 0, 0), ...[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z], i) => {
  const k = (Array.isArray(r) ? r[i] : r) / Math.sqrt(3); return A(subs[i], x * k, y * k, z * k); })];
const methane = tetra('C', ['H', 'H', 'H', 'H']);
const benzene = [...[0, 1, 2, 3, 4, 5].map(k => A('C', 1.397 * Math.cos(deg(60 * k)), 1.397 * Math.sin(deg(60 * k)), 0)),
  ...[0, 1, 2, 3, 4, 5].map(k => A('H', 2.481 * Math.cos(deg(60 * k)), 2.481 * Math.sin(deg(60 * k)), 0))];
// ethane: C-C along z, the hydrogens of one carbon at 0, 120, 240 degrees and of the other at 60, 180, 300 (staggered)
const ethane = (twist) => {
  const out = [A('C', 0, 0, 0.765), A('C', 0, 0, -0.765)], r = 1.094 * Math.sin(deg(180 - 111.2)), dz = 1.094 * Math.cos(deg(180 - 111.2));
  for (const p of [0, 120, 240]) out.push(A('H', r * Math.cos(deg(p)), r * Math.sin(deg(p)), 0.765 + dz));
  for (const p of [0, 120, 240]) out.push(A('H', r * Math.cos(deg(p + twist)), r * Math.sin(deg(p + twist)), -0.765 - dz));
  return out;
};
const co2 = [A('C', 0, 0, 0), A('O', 0, 0, 1.162), A('O', 0, 0, -1.162)];
const hcn = [A('H', 0, 0, -1.064), A('C', 0, 0, 0), A('N', 0, 0, 1.156)];
const sf6 = [A('S', 0, 0, 0), ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => A('F', 1.561 * x, 1.561 * y, 1.561 * z))];
const ch2clf = tetra('C', ['H', 'H', 'Cl', 'F'], [1.09, 1.09, 1.76, 1.35]);
const chfclbr = tetra('C', ['H', 'F', 'Cl', 'Br'], [1.09, 1.35, 1.76, 1.93]);
// allene: C=C=C along z, one CH2 in the xz plane, the other in the yz plane
const allene = [A('C', 0, 0, 0), A('C', 0, 0, 1.308), A('C', 0, 0, -1.308),
  A('H', 0.928, 0, 1.858), A('H', -0.928, 0, 1.858), A('H', 0, 0.928, -1.858), A('H', 0, -0.928, -1.858)];
// butane, anti: the zigzag of carbons in the xy plane, related by inversion through the middle of C2-C3; each CH3 and CH2
// with its hydrogens placed by a rigid tetrahedral frame
function butaneAnti() {
  const c = [[-1.9, -0.45, 0], [-0.75, 0.45, 0], [0.75, -0.45, 0], [1.9, 0.45, 0]];
  const out = c.map(p => A('C', ...p));
  const h = (p, d) => A('H', p[0] + d[0], p[1] + d[1], p[2] + d[2]);
  // CH2 hydrogens above and below the carbon plane, mirrored by the plane; the terminal methyls: one H in the plane, two out of it
  out.push(h(c[1], [0, 0.6, 0.88]), h(c[1], [0, 0.6, -0.88]), h(c[2], [0, -0.6, 0.88]), h(c[2], [0, -0.6, -0.88]));
  out.push(h(c[0], [-0.3, -1.0, 0]), h(c[0], [-0.55, 0.3, 0.88]), h(c[0], [-0.55, 0.3, -0.88]));
  out.push(h(c[3], [0.3, 1.0, 0]), h(c[3], [0.55, -0.3, 0.88]), h(c[3], [0.55, -0.3, -0.88]));
  return out;
}

const KNOWN = [
  ['water', water, 'C2v'], ['ammonia', ammonia, 'C3v'], ['methane', methane, 'Td'], ['benzene', benzene, 'D6h'],
  ['ethane, staggered', ethane(60), 'D3d'], ['ethane, eclipsed', ethane(0), 'D3h'], ['carbon dioxide', co2, 'D∞h'], ['hydrogen cyanide', hcn, 'C∞v'],
  ['sulfur hexafluoride', sf6, 'Oh'], ['CH2ClF', ch2clf, 'Cs'], ['CHFClBr', chfclbr, 'C1'], ['allene', allene, 'D2d'], ['butane, anti', butaneAnti(), 'C2h'],
];

test('point groups of idealised geometries: the twelve known answers (and eclipsed ethane)', () => {
  for (const [name, atoms, want] of KNOWN) assert.equal(pointGroup(atoms).group, want, name);
});

test('the symmetry elements are counted: water, ammonia, benzene, methane, sulfur hexafluoride', () => {
  const w = pointGroup(water);
  assert.deepEqual([w.axes.length, w.axes[0].order, w.planes.length, w.inversion], [1, 2, 2, false]);
  assert.equal(w.text, "1 C2 axis; 2 mirror planes containing the main axis (σv)");
  const nh3 = pointGroup(ammonia);
  assert.deepEqual([nh3.axes.length, nh3.planes.length], [1, 3]);
  const b = pointGroup(benzene);
  assert.equal(b.axes.filter(a => a.order === 6).length, 1);
  assert.equal(b.axes.filter(a => a.order === 2).length, 6);           // 6 C2 across the C6 (the C2 along the C6 is the C6 itself)
  assert.equal(b.planes.length, 7);                                     // σh and 6 vertical
  assert.ok(b.inversion);
  const m = pointGroup(methane);
  assert.deepEqual([m.axes.filter(a => a.order === 3).length, m.axes.filter(a => a.order === 2).length, m.improper.filter(s => s.order === 4).length, m.planes.length, m.inversion], [4, 3, 3, 6, false]);
  const o = pointGroup(sf6);
  assert.deepEqual([o.axes.filter(a => a.order === 4).length, o.axes.filter(a => a.order === 3).length, o.axes.filter(a => a.order === 2).length, o.planes.length, o.inversion], [3, 4, 6, 9, true]);
});

test('the tolerance: 0.03 A of noise keeps the group; one O-H of water 0.05 A long keeps C2v, 0.15 A long gives Cs; an isotope is never a partner', () => {
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const shake = (atoms, k) => atoms.map(a => ({ ...a, x: a.x + k * rnd(), y: a.y + k * rnd(), z: a.z + k * rnd() }));
  for (const [name, atoms, want] of KNOWN) if (!/∞/.test(want)) assert.equal(pointGroup(shake(atoms, 0.03 / Math.sqrt(3))).group, want, `${name}, shaken by 0.03 A`);
  const stretch = d => water.map((a, i) => (i === 1 ? { ...a, x: a.x * (0.9572 + d) / 0.9572, z: a.z * (0.9572 + d) / 0.9572 } : a));
  assert.equal(pointGroup(stretch(0.05)).group, 'C2v');
  assert.equal(pointGroup(stretch(0.15)).group, 'Cs');
  assert.equal(pointGroup([A('O', 0, 0, 0), A('H', 0.76, 0, 0.59), A('D', -0.76, 0, 0.59)].map(a => (a.el === 'D' ? { ...a, el: 'H', iso: 2 } : a))).group, 'Cs');
  // two different elements at mirror-image places, with equal weights so the centre lies between them: only the plane
  // of the three atoms is a symmetry (Cs); swapping H and F would make it C2v
  assert.equal(pointGroup([A('O', 0, 0, 0), A('H', 0.76, 0, 0.59), A('F', -0.76, 0, 0.59)], { massOf: () => 1 }).group, 'Cs');
  assert.equal(TOL, 0.1);
});

test('deviation: the identity moves nothing; a C2 of water is exact, a C3 of water is no symmetry', () => {
  const { list } = centred(water);
  assert.equal(deviation(list, [1, 0, 0, 0, 1, 0, 0, 0, 1]), 0);
  const axis = [0, 0, 1];
  assert.ok(deviation(list, rotation(axis, Math.PI)) < 1e-9);
  assert.equal(deviation(list, rotation(axis, 2 * Math.PI / 3)), Infinity);
});

// ---------------------------------------------------------------- generated shapes (MMFF94s minima from the page's generator)
const GENERATED = [['O', 'C2v'], ['N', 'C3v'], ['C', 'Td'], ['c1ccccc1', 'D6h'], ['CC', 'D3d'], ['O=C=O', 'D∞h'], ['C#N', 'C∞v'], ['FC(F)(F)(F)', 'Td'],
  ['ClCF', 'Cs'], ['FC(Cl)Br', 'C1'], ['C=C=C', 'D2d'], ['C=O', 'C2v'], ['C1CCCCC1', 'D3d'], ['C12C3C4C1C5C2C3C45', 'Oh']];
test('point groups of generated shapes (seed 42): the same answers within 0.1 A, and how far from exact they are', () => {
  let worst = 0;
  for (const [smiles, want] of GENERATED) {
    const g = pointGroup(generate({ smiles, seed: 42 }).model.atoms);
    assert.equal(g.group, want, smiles);
    worst = Math.max(worst, g.deviation);
  }
  assert.ok(worst < 0.02, `the generated shapes should be within 0.02 A of symmetric (the largest was ${worst.toFixed(4)} A)`);
});

test('butane\'s lowest conformer (anti) is C2h; its gauche conformer is C2', () => {
  const r = conformers({ smiles: 'CCCC', seed: 42, count: 10 });
  assert.equal(pointGroup(r.kept[0].model.atoms).group, 'C2h');
  assert.ok(r.kept.slice(1).some(k => pointGroup(k.model.atoms).group === 'C2'), 'a gauche conformer should be C2');
});
