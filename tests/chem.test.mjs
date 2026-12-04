// npm test   (node --test tests/*.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSDF, hillFormula, formulaText, molarMass, pieces, describe, buildLattice, dist, isotopeOf, ballPoints, gasPoints, rescaleFlat, normalise, parseFormula, hillParts, plainCase, pickCandidates, checkModel, checkCandidates, BadRecord, sup, celsiusText, configParts, FORMULA_LIMITS, joins, JOINS_LIMIT } from '../src/chem.js';

const root = new URL('..', import.meta.url);
const load = f => JSON.parse(readFileSync(new URL(f, root)));
const { elements } = load('data/elements.json');
const library = load('data/library.json');
const { lattices } = load('data/lattices.json');
const by = Object.fromEntries(elements.map(e => [e.symbol, e]));
const KNOWN = new Set(elements.map(e => e.symbol));
const asModel = c => ({ atoms: c.atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: c.bonds.map(([a, b, order]) => ({ a, b, order })) });
const lc = found => found.list.map(({ label, cid }) => ({ label, cid }));   // the name and number of each candidate
const close = (x, y, tol = 1e-6) => assert.ok(Math.abs(x - y) <= tol, `${x} is not within ${tol} of ${y}`);

const WATER = readFileSync(new URL('tools/cache/3d-water.sdf', root), 'utf8');

test('SDF: water parses to 3 atoms, 2 single bonds, CID 962', () => {
  const m = parseSDF(WATER, KNOWN);
  assert.equal(m.atoms.length, 3);
  assert.deepEqual(m.atoms.map(a => a.el), ['O', 'H', 'H']);
  assert.deepEqual(m.bonds, [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }]);
  assert.equal(m.cid, 962);
  assert.equal(m.dim, 3);
  close(dist(m.atoms[0], m.atoms[1]), 0.97, 0.03);               // O-H is about 0.96 A
});

test('SDF: charges are read from M  CHG and a flat record is marked 2D', () => {
  const sdf = ['5360545', '  -OEChem-', '', '  2  0  0     0  0  0  0  0  0999 V2000',
    '    2.0000    0.0000    0.0000 Cl  0  0  0  0  0  0  0  0  0  0  0  0',
    '    4.0000    0.0000    0.0000 Na  0  0  0  0  0  0  0  0  0  0  0  0',
    'M  CHG  2   1  -1   2   1', 'M  END', '> <PUBCHEM_COMPOUND_CID>', '5234', '', '$$$$'].join('\n');
  const m = parseSDF(sdf, KNOWN);
  assert.deepEqual(m.atoms.map(a => a.q), [-1, 1]);
  assert.equal(m.cid, 5234);
  assert.equal(pieces(m), 2);
});

test('SDF: a V3000 file is refused, not misread', () => {
  assert.throws(() => parseSDF('x\ny\n\n  0  0  0     0  0            999 V3000\n', KNOWN), /unsupported/);
});

test('formula: Hill order and molar mass', () => {
  const f = k => hillFormula(asModel(library.compounds[k]).atoms);
  assert.equal(formulaText(f('water')), 'H2O');
  assert.equal(formulaText(f('glucose')), 'C6H12O6');
  assert.equal(formulaText(f('caffeine')), 'C8H10N4O2');
  assert.equal(formulaText(f('sulfuric acid')), 'H2O4S');
  assert.equal(formulaText(f('carbon dioxide')), 'CO2');
  close(molarMass(f('water'), by), 18.015, 0.01);
  close(molarMass(f('glucose'), by), 180.16, 0.02);
  assert.equal(molarMass([{ el: 'Xx', n: 1 }], by), null);
});

test('describe: counts atoms and bond kinds, then what each atom is bonded to (0.3.0, B2)', () => {
  assert.equal(describe(asModel(library.compounds['carbon dioxide']), by),
    '3 atoms: 1 carbon, 2 oxygen. 2 bonds drawn (2 double). Carbon is double-bonded to oxygen 1 and oxygen 2. Oxygen 1 is double-bonded to carbon. Oxygen 2 is double-bonded to carbon.');
  assert.equal(describe(asModel(library.compounds.nitrogen), by),
    '2 atoms: 2 nitrogen. 1 bond drawn (1 triple). Nitrogen 1 is triple-bonded to nitrogen 2. Nitrogen 2 is triple-bonded to nitrogen 1.');
  assert.equal(describe(asModel(library.compounds.water), by), '3 atoms: 2 hydrogen, 1 oxygen. 2 bonds drawn (2 single). Oxygen is bonded to 2 hydrogens.');
});

test('describe: isomers read differently, so a screen reader hears which molecule is shown (B2)', () => {
  const ethanol = describe(asModel(library.compounds.ethanol), by);
  const ether = describe(parseSDF(readFileSync(new URL('tools/cache/3d-cid-8254.sdf', root), 'utf8'), KNOWN), by);
  assert.equal(ethanol.split('.').slice(0, 2).join('.'), ether.split('.').slice(0, 2).join('.'));   // the same counts...
  assert.notEqual(ethanol, ether);                                                                  // ...told apart by the bonds
  assert.match(ethanol, /Oxygen is bonded to carbon 1 and 1 hydrogen\./);
  assert.match(ether, /Oxygen is bonded to carbon 1 and carbon 2\./);
});

test('describe: above JOINS_LIMIT heavy atoms, bonds are summed by kind; joins() still lists every atom', () => {
  const caffeine = asModel(library.compounds.caffeine);
  const d = describe(caffeine, by);
  assert.match(d, /Bonds by kind: carbon to carbon: 1 single and 1 double; carbon to hydrogen: 10 single;/);
  assert.doesNotMatch(d, /Carbon 1 is bonded/);
  const all = joins(caffeine, by);
  assert.equal(all.length, 14);                                     // every heavy atom, hydrogens counted on them
  assert.ok(all.every(j => /^[a-z]+( \d+)? is (bonded|double-bonded|triple-bonded|joined)/i.test(j.text)), all.map(j => j.text).join(' | '));
  assert.ok(JOINS_LIMIT >= 9);                                      // ethanol and its isomers stay in the description
});

test('library: every bundled compound has atoms with known elements and valid bonds', () => {
  assert.ok(library.order.length >= 40);
  for (const k of library.order) {
    const c = library.compounds[k];
    assert.ok(c.atoms.length >= 2, k);
    for (const [el] of c.atoms) assert.ok(by[el], `${k}: unknown element ${el}`);
    for (const [a, b, o] of c.bonds) assert.ok(a >= 0 && b < c.atoms.length && a !== b && o >= 1 && o <= 3, `${k}: bad bond`);
    assert.equal(pieces(asModel(c)), 1, `${k} is in more than one piece`);
  }
});

test('elements: 118, shells add up to the atomic number, every cell of the table used once', () => {
  assert.equal(elements.length, 118);
  const seen = new Set();
  for (const e of elements) {
    assert.equal(e.shells.reduce((s, n) => s + n, 0), e.z, e.symbol);
    assert.ok(e.row >= 1 && e.row <= 10 && e.row !== 8 && e.col >= 1 && e.col <= 18, e.symbol);
    seen.add(`${e.row},${e.col}`);
    if (e.form.kind === 'molecule') assert.ok(library.compounds[e.form.key], `${e.symbol} points at a missing compound`);
  }
  assert.equal(seen.size, 118);
  assert.deepEqual(by.Fe.shells, [2, 8, 14, 2]);
  assert.deepEqual(by.Cu.shells, [2, 8, 18, 1]);
  assert.deepEqual([by.H.col, by.He.col, by.B.col, by.La.row, by.Lu.col, by.Hf.col, by.Og.col], [1, 18, 13, 9, 17, 4, 18]);
  assert.equal(isotopeOf(by.H).neutrons, 0);
  assert.equal(isotopeOf(by.C).neutrons, 6);
  assert.equal(isotopeOf(by.Fe).neutrons, 30);
});

test('lattices: atom counts in one cell', () => {
  const count = (type, species = ['X']) => buildLattice({ type, a: 4, species }, 1).atoms.length;
  assert.equal(count('sc'), 8);
  assert.equal(count('bcc'), 9);
  assert.equal(count('fcc'), 14);
  assert.equal(count('diamond'), 18);
  assert.equal(count('rocksalt', ['Na', 'Cl']), 27);
  assert.equal(count('cscl', ['Cs', 'Cl']), 9);
  assert.equal(count('zincblende', ['Zn', 'S']), 18);
  assert.equal(buildLattice({ type: 'hcp', a: 3.21, cOverA: 1.624, species: ['Mg'] }, 1).atoms.length, 17);
  assert.equal(buildLattice({ type: 'fcc', a: 4, species: ['X'] }, 2).atoms.length, 63);
});

test('lattices: every drawn bond is the nearest-neighbour distance, and neighbour counts are right', () => {
  const degree = m => { const d = m.atoms.map(() => 0); for (const b of m.bonds) { d[b.a]++; d[b.b]++; } return d; };
  const centre = m => m.atoms.findIndex(a => Math.hypot(a.x, a.y, a.z) < 1e-6);
  const a = 4;
  const cases = [['sc', a, null], ['bcc', (a * Math.sqrt(3)) / 2, 8], ['fcc', a / Math.SQRT2, null], ['diamond', (a * Math.sqrt(3)) / 4, null],
    ['rocksalt', a / 2, 6], ['cscl', (a * Math.sqrt(3)) / 2, 8], ['zincblende', (a * Math.sqrt(3)) / 4, null]];
  for (const [type, nn, centreDegree] of cases) {
    const m = buildLattice({ type, a, species: ['A', 'B'] }, 1);
    assert.ok(m.bonds.length > 0, type);
    for (const b of m.bonds) close(dist(m.atoms[b.a], m.atoms[b.b]), nn, 1e-6);
    close(m.nn, nn);
    if (m.hetero) for (const b of m.bonds) assert.notEqual(m.atoms[b.a].el, m.atoms[b.b].el, `${type}: like ions bonded`);
    if (centreDegree) assert.equal(degree(m)[centre(m)], centreDegree, `${type}: neighbours of the centre atom`);
  }
  // an atom deep inside a block has the full count: 12 in fcc, 4 in diamond
  const fcc = buildLattice({ type: 'fcc', a, species: ['X'] }, 2);
  assert.equal(degree(fcc)[centre(fcc)], 12);
  const dia = buildLattice({ type: 'diamond', a, species: ['C'] }, 2);
  assert.equal(Math.max(...degree(dia)), 4);
  // ideal hcp: the middle atom of the bottom face touches 6 in its layer and 3 above
  const hcp = buildLattice({ type: 'hcp', a: 3, species: ['X'] }, 1);
  const d = degree(hcp), mid = hcp.atoms.findIndex(p => Math.hypot(p.x, p.z) < 1e-6 && p.y < 0);
  assert.equal(d[mid], 9);
  for (const b of hcp.bonds) close(dist(hcp.atoms[b.a], hcp.atoms[b.b]), 3, 1e-6);
});

test('lattices: the bundled salts build, and table salt has 13 of one ion and 14 of the other', () => {
  for (const l of lattices) {
    const m = buildLattice({ ...l, species: l.ions }, 1);
    assert.ok(m.atoms.length >= 9 && m.bonds.length > 0, l.key);
    for (const el of l.ions) assert.ok(by[el], `${l.key}: ${el}`);
  }
  const salt = lattices.find(l => l.key === 'sodium chloride');
  const m = buildLattice({ type: salt.type, a: salt.a, species: salt.ions }, 1);
  const n = el => m.atoms.filter(p => p.el === el).length;
  assert.deepEqual([n('Na'), n('Cl')], [14, 13]);
  close(m.nn, 2.82, 0.001);                                        // Na-Cl distance, half the cell edge
});

test('ballPoints and gasPoints: right counts, inside their volume, gas atoms apart', () => {
  const b = ballPoints(56);
  assert.equal(b.length, 56);
  for (const p of b) assert.ok(Math.hypot(...p) <= 1 + 1e-9);
  const g = gasPoints(12, 16, 5);
  assert.equal(g.length, 12);
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) assert.ok(Math.hypot(g[i][0] - g[j][0], g[i][1] - g[j][1], g[i][2] - g[j][2]) >= 5);
});

test('rescaleFlat and normalise', () => {
  const m = rescaleFlat({ atoms: [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 0.5, y: 0, z: 0 }], bonds: [{ a: 0, b: 1, order: 1 }] });
  close(dist(m.atoms[0], m.atoms[1]), 1.4);
  assert.equal(normalise('  Table   Salt. '), 'table salt');
});

test('parseFormula: compiles compositions into atom counts', () => {
  const known = new Set(elements.map(e => e.symbol));
  const f = t => { const r = parseFormula(t, known); assert.ok(r.ok, `${t}: ${r.error}`); return formulaText(hillParts(r.counts)); };
  assert.equal(f('H2O'), 'H2O');
  assert.equal(f('C2H6O'), 'C2H6O');
  assert.equal(f('CH3CH2OH'), 'C2H6O');
  assert.equal(f('C6H12O6'), 'C6H12O6');
  assert.equal(f('Ca(OH)2'), 'CaH2O2');
  assert.equal(f('Fe2(SO4)3'), 'Fe2O12S3');
  assert.equal(f('CuSO4·5H2O'), 'CuH10O9S');
  assert.equal(f('CuSO4.5H2O'), 'CuH10O9S');
  assert.equal(f('K4[Fe(CN)6]'), 'C6FeK4N6');
  assert.equal(f(' h'.toUpperCase() + '₂O'), 'H2O');
  assert.equal(f('CO'), 'CO');                                    // carbon monoxide, two elements
  assert.equal(f('Co'), 'Co');                                    // cobalt, one element
  assert.equal(f('NaCl'), 'ClNa');
  assert.equal(parseFormula('C8H10N4O2', known).atoms, 24);
});

test('parseFormula: names and mistakes are refused with a reason and a position', () => {
  const known = new Set(elements.map(e => e.symbol));
  const bad = (t, re, at) => { const r = parseFormula(t, known); assert.equal(r.ok, false, t); assert.match(r.error, re, t); if (at != null) assert.equal(r.at, at, t); };
  bad('water', /capital letter/, 0);
  bad('Caffeine', /capital letter|not an element/);
  bad('Iron', /capital letter/, 2);                             // Ir is iridium, so the stray letter is the o
  bad('C2H6Qx', /“Qx” is not an element/, 4);
  bad('H2O)', /closing bracket/, 3);
  bad('Ca(OH2', /never closed/, 2);
  bad('2', /element is missing/);
  bad('H2O·', /follow the dot/);
  bad('()', /empty/);
  bad('NH4+', /Charges/, 3);
  bad('H0', /out of range/, 1);
  bad('', /Nothing typed/);
});

test('plainCase: PubChem titles in the plain lower case of the built-in names', () => {
  const known = new Set(elements.map(e => e.symbol));
  const cases = [['Dimethyl Ether', 'dimethyl ether'], ['D-Glucose', 'D-glucose'], ['Beta-D-Fructopyranose', 'beta-D-fructopyranose'],
    ['An inositol', 'an inositol'], ['Iron(III) Oxide', 'iron(III) oxide'], ['TNT', 'TNT'], ['Copper sulfate pentahydrate', 'copper sulfate pentahydrate'],
    ['(2R,3S,4R,5R)-2,3,4,5,6-pentahydroxyhexanal', '(2R,3S,4R,5R)-2,3,4,5,6-pentahydroxyhexanal'], ['McLafferty Salt', 'McLafferty salt'],
    ['Co Complex', 'Co complex'], ['Sodium Chloride', 'sodium chloride'], ['', '']];
  for (const [from, to] of cases) assert.equal(plainCase(from, known), to, from);
  assert.equal(plainCase('An inositol'), 'An inositol');            // two-letter words are kept when no element symbols are given
  assert.equal(plainCase('Dimethyl Ether'), 'dimethyl ether');
});

test('pickCandidates: the real C3H8O search keeps the three isomers and the one single species, not the mixtures (BUG-016)', () => {
  const known = new Set(elements.map(e => e.symbol));
  const rows = JSON.parse(readFileSync(new URL('../tools/cache/formula-C3H8O.json', import.meta.url))).PropertyTable.Properties;   // PubChem, 2026-12-04
  assert.equal(rows.length, 60);
  const { list, more } = pickCandidates(rows, 8, known);
  assert.deepEqual(list.map(c => c.label), ['isopropanol', '1-propanol', 'methoxyethane', 'methanidyl(dimethyl)oxidanium']);
  assert.deepEqual(list.map(c => c.cid), [3776, 1031, 10903, 101774109]);
  assert.equal(more, false);
  // without the unit rule the three mixtures were offered too: they are in the response, with 2 units each
  for (const t of ['Cyclopropane--water (1/1)', 'Water propylene', 'Hydrogen acetone']) assert.equal(rows.find(r => r.Title === t).CovalentUnitCount, 2, t);
});

test('pickCandidates: multi-unit records are kept when nothing is a single molecule; the other filters and the cap', () => {
  const row = (CID, Title, more = {}) => ({ CID, Title, Charge: 0, IsotopeAtomCount: 0, CovalentUnitCount: 1, ...more });
  // salts and hydrates are several units by nature (PubChem 2026-12-04: CID 5234 has 2 units, CID 24463 has 7)
  assert.deepEqual(lc(pickCandidates([row(5234, 'Sodium Chloride', { CovalentUnitCount: 2 })], 8)), [{ label: 'sodium chloride', cid: 5234 }]);
  assert.deepEqual(lc(pickCandidates([row(24463, 'Copper sulfate pentahydrate', { CovalentUnitCount: 7 }), row(2, 'Copper(1+);sulfate;pentahydrate', { Charge: -1, CovalentUnitCount: 7 })], 8)),
    [{ label: 'copper sulfate pentahydrate', cid: 24463 }]);
  // no CovalentUnitCount counts as one unit, so a mixture next to it is dropped
  assert.deepEqual(pickCandidates([{ CID: 1, Title: 'Ethanol' }, row(2, 'Ethene--water (1/1)', { CovalentUnitCount: 2 })], 8).list.map(c => c.label), ['ethanol']);
  const junk = [row(1, 'Water'), row(2, 'Water, sterile filtered'), row(3, 'Heavy water', { IsotopeAtomCount: 2 }), row(4, 'Hydroxide', { Charge: -1 }),
    row(5, 'CID 5'), row(6, 'SCHEMBL6'), row(7, ''), row(8, 'x'.repeat(61))];
  assert.deepEqual(pickCandidates(junk, 8).list.map(c => c.cid), [1]);
  const many = Array.from({ length: 10 }, (_, i) => row(i + 1, `Isomer${'abcdefghij'[i]}`));
  const capped = pickCandidates([row(99, 'Mix', { CovalentUnitCount: 2 }), ...many], 8);
  assert.equal(capped.list.length, 8); assert.equal(capped.more, true); assert.equal(capped.list[0].cid, 1);   // the mixture never takes a place
});

// ---------------------------------------------------------------- 0.1.2: never trust a network answer, limits, page text
const sdfOf = (atomLines, bondLines = [], counts = null) => ['1', '  -OEChem-', '',
  counts ?? `${String(atomLines.length).padStart(3)}${String(bondLines.length).padStart(3)}  0     0  0  0  0  0  0999 V2000`,
  ...atomLines, ...bondLines, 'M  END', '$$$$'].join('\n');
const atomLine = (x, el) => `${x.padStart(10)}    0.0000    0.0000 ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`;

test('SDF: records that cannot be drawn as they say are refused with BadRecord', () => {
  const ok = sdfOf([atomLine('0.0000', 'O'), atomLine('0.9600', 'H')], ['  1  2  1  0  0  0  0']);
  assert.equal(parseSDF(ok, KNOWN).atoms.length, 2);
  const refused = [
    ['no atoms', sdfOf([])],
    ['a coordinate that is not a number', sdfOf([atomLine('0.0000', 'O'), atomLine('NaN', 'H')], ['  1  2  1  0  0  0  0'])],
    ['a blank coordinate', sdfOf([atomLine('0.0000', 'O'), atomLine('', 'H')], ['  1  2  1  0  0  0  0'])],
    ['a bond to atom 3 of 2', sdfOf([atomLine('0.0000', 'O'), atomLine('0.9600', 'H')], ['  1  3  1  0  0  0  0'])],
    ['a bond from an atom to itself', sdfOf([atomLine('0.0000', 'O'), atomLine('0.9600', 'H')], ['  2  2  1  0  0  0  0'])],
    ['an element not in the table', sdfOf([atomLine('0.0000', 'Xx'), atomLine('0.9600', 'H')], ['  1  2  1  0  0  0  0'])],
    ['a record cut short', sdfOf([atomLine('0.0000', 'O')], [], '  5  0  0     0  0  0  0  0  0999 V2000')],
  ];
  for (const [why, text] of refused) assert.throws(() => parseSDF(text, KNOWN), BadRecord, why);
  assert.throws(() => parseSDF(ok), TypeError, 'the known symbols are required');
});

test('checkModel and checkCandidates: what comes back out of the store is checked again', () => {
  const water = { atoms: [{ el: 'O', x: 0, y: 0, z: 0 }, { el: 'H', x: 1, y: 0, z: 0 }], bonds: [{ a: 0, b: 1, order: 1 }] };
  assert.equal(checkModel(water, KNOWN), water);
  for (const bad of [null, {}, { atoms: [], bonds: [] }, { atoms: [{ el: 'constructor', x: 0, y: 0, z: 0 }], bonds: [] },
    { atoms: [{ el: 'O', x: 0, y: Infinity, z: 0 }], bonds: [] }, { ...water, bonds: [{ a: 0, b: 1, order: 1.5 }] }, { ...water, bonds: [{ a: 0, b: 2, order: 1 }] }])
    assert.throws(() => checkModel(bad, KNOWN), BadRecord, JSON.stringify(bad));
  assert.deepEqual(checkCandidates({ list: [{ label: 'ethanol', cid: 702 }], more: false }).list.length, 1);
  for (const bad of [null, { list: [] }, { list: [{ label: '', cid: 1 }], more: false }, { list: [{ label: 'x', cid: '../702' }], more: false }])
    assert.throws(() => checkCandidates(bad), BadRecord, JSON.stringify(bad));
});

test('pickCandidates: a record without a whole-number CID never reaches a PubChem address', () => {
  const rows = [{ CID: '1/../2', Title: 'Odd' }, { CID: 2.5, Title: 'Half' }, null, { CID: 3, Title: 'Fine' }];
  assert.deepEqual(lc(pickCandidates(rows, 8)), [{ label: 'fine', cid: 3 }]);
});

test('lookups by typed text find only real entries, never Object members', () => {
  for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf']) {
    assert.equal(molarMass([{ el: k, n: 1 }], by), null, k);
    assert.equal(parseFormula(k, KNOWN).ok, false, k);
  }
  assert.match(describe({ atoms: [{ el: 'constructor' }], bonds: [] }, by), /1 constructor/);
});

test('parseFormula: limits on length, bracket depth and atom count, each with a plain reason', () => {
  const r = t => parseFormula(t, KNOWN);
  assert.equal(FORMULA_LIMITS.chars, 200);
  assert.equal(r('H'.repeat(200)).ok, true);
  assert.match(r('H'.repeat(201)).error, /longer than 200 characters/);
  assert.match(r('('.repeat(20000)).error, /longer than 200/);
  assert.equal(r('((((((((((H))))))))))').ok, true);                 // 10 deep
  assert.match(r('(((((((((((H)))))))))))').error, /more than 10 deep/);   // 11 deep
  assert.match(r('((((C9999)9999)9999)9999)9999').error, /more than 10,000 atoms/);
  assert.match(r('C9999H9999').error, /more than 10,000 atoms/);       // the total, not one element
  assert.equal(r('C5000H5000').atoms, 10000);
  assert.match(r('C10000').error, /out of range/);
});

test('page text: ion charges, Celsius and electron configurations', () => {
  assert.equal(sup(1), '⁺'); assert.equal(sup(-1), '⁻'); assert.equal(sup(-2), '²⁻'); assert.equal(sup(3), '³⁺');
  assert.equal(celsiusText(1811), '1811 K (1538 °C)');               // iron melts at 1811 K
  assert.equal(celsiusText(273.15), '273.15 K (0 °C)');
  assert.equal(celsiusText(null), '—');
  assert.deepEqual(configParts('[Ar]4s2 3d6'), [{ text: '[Ar] ' }, { text: '4s', sup: '2' }, { text: ' ' }, { text: '3d', sup: '6' }]);
  assert.deepEqual(configParts('1s1'), [{ text: '1s', sup: '1' }]);
  assert.deepEqual(configParts('[Rn]5f14 6d10 7s2 7p6 (predicted)').filter(p => p.sup).map(p => p.text + p.sup), ['5f14', '6d10', '7s2', '7p6']);
});
