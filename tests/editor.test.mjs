// 0.7.0 (change-set G): the 2D editor's model (src/editor.js) and its conversions to and from SMILES through OpenChemLib
// (src/generate.js: smilesOfDrawing, drawingOfSmiles), the same build the page's worker runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Drawing, implicitH, WEDGE, HASH, PALETTE, ATOMS_MAX } from '../src/editor.js';
import { smilesOfDrawing, drawingOfSmiles, generate, register, Refused } from '../src/generate.js';
import * as OCL from '../vendor/openchemlib/openchemlib.js';

register(readFileSync(new URL('../vendor/openchemlib/resources.json', import.meta.url), 'utf8'));
// two SMILES name the same molecule (stereo included) when OpenChemLib's canonical ID codes agree
const same = (a, b) => OCL.Molecule.fromSmiles(a).getIDCode() === OCL.Molecule.fromSmiles(b).getIDCode();
const smilesOf = d => smilesOfDrawing(d.toMolfile()).smiles;
/** Ethanol drawn atom by atom: C1, C2 grown from it, O3 grown from C2. */
function ethanol() {
  const d = new Drawing();
  const c1 = d.addAtom('C', 0, 0), c2 = d.grow(c1, 'C');
  d.grow(c2, 'O');
  return d;
}

test('adding atoms and bonds: grow places a bonded atom 1 unit away, zigzag, never on another atom', () => {
  const d = ethanol();
  assert.deepEqual(d.atoms.map(a => a.el), ['C', 'C', 'O']);
  assert.deepEqual(d.bonds.map(b => [b.a, b.b, b.order]), [[0, 1, 1], [1, 2, 1]]);
  for (const b of d.bonds) assert.ok(Math.abs(Math.hypot(d.atoms[b.a].x - d.atoms[b.b].x, d.atoms[b.a].y - d.atoms[b.b].y) - 1) < 1e-9);
  const ang = Math.acos(((d.atoms[0].x - d.atoms[1].x) * (d.atoms[2].x - d.atoms[1].x) + (d.atoms[0].y - d.atoms[1].y) * (d.atoms[2].y - d.atoms[1].y)));
  assert.ok(Math.abs(ang * 180 / Math.PI - 120) < 1e-6, 'a chain zigzags at 120 degrees');
  // a fourth and fifth neighbour on C2 land apart from everything
  d.grow(1, 'C'); d.grow(1, 'C');
  for (let i = 0; i < d.atoms.length; i++) for (let j = i + 1; j < d.atoms.length; j++) assert.ok(Math.hypot(d.atoms[i].x - d.atoms[j].x, d.atoms[i].y - d.atoms[j].y) > 0.7, `atoms ${i} and ${j} overlap`);
  assert.equal(d.addBond(0, 1), 0, 'a bond that is there is not added twice');
  assert.throws(() => d.addBond(0, 0), RangeError);
});

test('removing atoms and bonds renumbers what follows; undo and redo walk the history one step at a time', () => {
  const d = ethanol();
  d.deleteAtom(1);
  assert.deepEqual(d.atoms.map(a => a.el), ['C', 'O']);
  assert.equal(d.bonds.length, 0, 'the bonds of a removed atom go with it');
  d.undo();
  assert.deepEqual([d.atoms.length, d.bonds.length], [3, 2]);
  d.deleteBond(1);
  assert.deepEqual(d.bonds.map(b => [b.a, b.b]), [[0, 1]]);
  d.undo(); d.redo();
  assert.equal(d.bonds.length, 1);
  // every step of ethanol undone, one at a time, back to empty; then all redone
  const steps = d.past.length;
  assert.equal(steps, 4, 'add, grow, grow, delete bond: four steps (grow is one step, not two)');
  while (d.undo());
  assert.ok(d.empty);
  while (d.redo());
  assert.deepEqual([d.atoms.length, d.bonds.length], [3, 1]);
  d.undo(); d.addAtom('N', 5, 5);
  assert.equal(d.canRedo, false, 'a new edit after undo drops the redo list');
});

test('bond order cycles single, double, triple; charge; element; a double bond loses its wedge', () => {
  const d = ethanol();
  assert.deepEqual([d.cycleOrder(1), d.cycleOrder(1), d.cycleOrder(1)], [2, 3, 1]);
  d.setCharge(2, -1); d.setElement(0, 'N');
  assert.deepEqual([d.atoms[0].el, d.atoms[2].q], ['N', -1]);
  assert.equal(d.cycleStereo(0, 1), WEDGE);
  assert.deepEqual([d.bonds[0].a, d.bonds[0].b], [1, 0], 'the wedge starts at the atom it was drawn from');
  assert.equal(d.cycleStereo(0), HASH);
  d.cycleOrder(0);
  assert.equal(d.bonds[0].stereo, 0);
  assert.throws(() => d.cycleStereo(0), RangeError);
});

test('implicit hydrogens shown on the drawing: CH3, CH2, OH, NH3+, O-, C=O, and a carbon with five bonds named', () => {
  const d = ethanol();
  assert.deepEqual([0, 1, 2].map(i => d.hydrogens(i)), [3, 2, 1]);
  assert.equal(implicitH('N', 1, 1), 3);
  assert.equal(implicitH('O', 1, -1), 0);
  assert.equal(implicitH('O', 2), 0);
  assert.equal(implicitH('C', 3, 1), 0);
  const p = new Drawing(); const c = p.addAtom('C', 0, 0);
  for (let k = 0; k < 5; k++) p.grow(c, 'C');
  assert.deepEqual(p.overfilled(), [0]);
  assert.match(p.describeAtom(0), /^C1: carbon, bonded to C2 \(single\), C3 \(single\), C4 \(single\), C5 \(single\), C6 \(single\); 0 hydrogens\.$/);
});

test('ring templates: benzene, cyclohexane, cyclopentane, alone or hung on an atom', () => {
  const d = new Drawing();
  d.insertRing('benzene');
  assert.ok(same(smilesOf(d), 'c1ccccc1'));
  d.insertRing('cyclohexane', 0);
  assert.ok(same(smilesOf(d), 'c1ccccc1C1CCCCC1'), smilesOf(d));
  const e = new Drawing(); e.insertRing('cyclopentane');
  assert.ok(same(smilesOf(e), 'C1CCCC1'));
  assert.equal(d.past.length, 2, 'a ring is one step');
});

test('the molfile round trip: the drawing written and read back is the same drawing', () => {
  const d = ethanol(); d.cycleOrder(1); d.setCharge(0, 1); d.cycleStereo(0);
  const back = new Drawing(); back.loadMolfile(d.toMolfile());
  // a molfile holds 4 decimals: each coordinate comes back within 0.00005 of what was drawn
  assert.deepEqual(back.atoms.map(a => [a.el, a.q]), d.atoms.map(a => [a.el, a.q]));
  back.atoms.forEach((a, i) => assert.ok(Math.abs(a.x - d.atoms[i].x) <= 5e-5 && Math.abs(a.y - d.atoms[i].y) <= 5e-5, `atom ${i + 1} moved`));
  assert.deepEqual(back.bonds, d.bonds);
  assert.match(d.toMolfile().split('\n')[3], /^  3  2  0  0  1  0/, 'the chiral flag is 1 with a wedge drawn');
  assert.throws(() => back.loadMolfile('x\n\n\n  1  0  0  0  0  0  0  0  0  0999 V3000\n'), /only V2000/);
  assert.throws(() => back.loadMolfile('x\n\n\n  2  0  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n'), /Line 6: (the file ends before atom 2|atom 2 is cut short)/);
});

test('SMILES both ways: drawn, read by OpenChemLib, laid out again and read again, for eight molecules', () => {
  for (const smi of ['CCO', 'c1ccccc1O', 'CC(=O)[O-]', 'C[NH3+]', 'C1CCCCC1', 'F/C=C/F', 'C[C@H](N)C(=O)O', 'OC(=O)c1ccccc1OC(C)=O']) {
    const d = new Drawing(); d.loadMolfile(drawingOfSmiles(smi).molfile);
    const once = smilesOf(d);
    assert.ok(same(once, smi), `${smi} drawn reads back as ${once}`);
    const again = new Drawing(); again.loadMolfile(drawingOfSmiles(once).molfile);
    assert.equal(smilesOf(again), once, `${smi}: the second round trip is identical`);
  }
});

test('stereo from a drawing: a wedge or hash at alanine\'s centre gives L or D; no wedge leaves it open', () => {
  // N1, C2 (the centre), C3 (methyl), C4 (carboxyl C), O5, O6
  const draw = stereo => {
    const d = new Drawing();
    const n = d.addAtom('N', -0.866, 0.5), c = d.addAtom('C', 0, 0), me = d.addAtom('C', 0, -1), co = d.addAtom('C', 0.866, 0.5);
    d.addBond(n, c); d.addBond(c, me); d.addBond(c, co);
    const o1 = d.addAtom('O', 1.732, 0), o2 = d.addAtom('O', 0.866, 1.5);
    d.addBond(co, o1); const k = d.addBond(co, o2); d.setOrder(k, 2);
    if (stereo) { d.cycleStereo(1, c); if (stereo === 'hash') d.cycleStereo(1, c); }
    return smilesOf(d);
  };
  const up = draw('wedge'), down = draw('hash'), none = draw(null);
  assert.ok(same(up, 'C[C@@H](N)C(=O)O') || same(up, 'C[C@H](N)C(=O)O'));
  assert.ok(!same(up, down), 'wedge and hash give the two enantiomers');
  assert.ok(same(up, 'C[C@H](N)C(=O)O') !== same(down, 'C[C@H](N)C(=O)O'));
  assert.ok(!/@/.test(none), 'without a wedge the centre is left open');
  // and the generator keeps the drawn configuration: L-alanine drawn with the methyl hashed
  const L = [up, down].find(s => same(s, 'C[C@H](N)C(=O)O'));
  const g = generate({ smiles: L, seed: 42 });
  assert.equal(g.stereo.checked, 1);
  assert.equal(g.stereo.undefined.length, 0);
});

test('what OpenChemLib refuses in a drawing, and what the editor refuses', () => {
  const d = new Drawing(); const c = d.addAtom('C', 0, 0);
  for (let k = 0; k < 5; k++) d.grow(c, 'C');
  assert.throws(() => smilesOfDrawing(d.toMolfile()), e => e instanceof Refused && /valence/.test(e.reason));
  assert.deepEqual(smilesOfDrawing(new Drawing().toMolfile()), { smiles: '', heavy: 0, pieces: 0 });
  assert.throws(() => drawingOfSmiles('C1CC'), e => e instanceof Refused && /not a SMILES OpenChemLib can read/.test(e.reason));
  assert.throws(() => drawingOfSmiles('  '), Refused);
  const big = new Drawing(); for (let k = 0; k < ATOMS_MAX; k++) big.addAtom('C', k, 0);
  assert.throws(() => big.addAtom('C', 0, 1), /at most 250/);
  assert.deepEqual(PALETTE, ['C', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I', 'H']);
});
