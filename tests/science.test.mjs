// Change-set B (0.2.0): one or more assertions per finding of the 2026-12-04 science audit (docs/AUDIT-2026-12-04.md).
// The functions are read through a namespace import, so a test of a function that does not exist yet fails on its own
// instead of stopping the whole file: run against 0.1.2, every test here fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as chem from '../src/chem.js';

const root = new URL('..', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const load = f => JSON.parse(read(f));
const { elements } = load('data/elements.json');
const library = load('data/library.json');
const { lattices } = load('data/lattices.json');
const by = Object.fromEntries(elements.map(e => [e.symbol, e]));
const lat = Object.fromEntries(lattices.map(l => [l.key, l]));
const KNOWN = new Set(elements.map(e => e.symbol));
const ref = name => load(`tools/reference/${name}.json`);
const sdf = f => chem.parseSDF(read(`tools/cache/${f}`), KNOWN);
const formulaRows = f => load(`tools/cache/formula3-${f}.json`).PropertyTable.Properties;
const degree = m => { const d = m.atoms.map(() => 0); for (const b of m.bonds) { d[b.a]++; d[b.b]++; } return d; };
const cellOf = (spec, species) => ({ ...spec, species });
// atoms deep enough inside an n-cell block of a published cell to have all their bonded neighbours drawn:
// closer to the centre than the block's inscribed radius less the longest bond
const inner = (spec, m, n) => {
  const [a, b, c] = chem.cellMatrix(spec.cell).map(v => v.map(x => x * n));
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const vol = Math.abs(cross(a, b).reduce((s, x, i) => s + x * c[i], 0)), len = v => Math.hypot(...v);
  const r = Math.min(vol / len(cross(b, c)), vol / len(cross(c, a)), vol / len(cross(a, b))) / 2 - Math.max(...spec.pairs.map(p => p[2]));
  return m.atoms.map((p, i) => [p, i]).filter(([p]) => Math.hypot(p.x, p.y, p.z) < r).map(([, i]) => i);
};

test('A1 isotopes: heavy water (CID 24602) keeps its labels, shows as ²H₂O and its molar mass is approximate', () => {
  const m = sdf('3d-cid-24602.sdf');
  assert.deepEqual(m.atoms.map(a => [a.el, a.iso ?? null]), [['O', null], ['H', 2], ['H', 2]]);
  assert.deepEqual(chem.hillFormula(m.atoms, true), [{ el: 'H', n: 2, iso: 2 }, { el: 'O', n: 1 }]);
  assert.equal(chem.formulaText(chem.hillFormula(m.atoms)), 'H2O');            // the search key stays the composition
  const mass = chem.molarMassText(chem.hillFormula(m.atoms, true), by);
  assert.equal(mass.approx, true);
  assert.equal(mass.text, 'about 20 g/mol');                                    // 2 x 2 + 15.999, to the nearest whole number
  assert.match(chem.describe(m, by), /2 hydrogen-2, 1 oxygen/);
  assert.throws(() => chem.checkModel({ atoms: [{ el: 'H', x: 0, y: 0, z: 0, iso: 0.5 }], bonds: [] }, KNOWN), chem.BadRecord);
});

test('A2 ions: the note needs two charged pieces; formal charges and neutral pieces are told apart', () => {
  const nitro = chem.pieceFacts(sdf('3d-cid-7416.sdf'));                       // nitrobenzene: N+ and O- in one neutral molecule
  assert.equal(nitro.ions, false); assert.equal(nitro.formal, true); assert.equal(nitro.pieces, 1);
  const ferro = chem.pieceFacts(sdf('2d-cid-10219726.sdf'));                   // ferrocene as PubChem draws it: 3 neutral pieces
  assert.equal(ferro.ions, false); assert.equal(ferro.pieces, 3); assert.equal(ferro.neutral, 3); assert.equal(ferro.metalApart, true);
  const salt = { atoms: [{ el: 'Na', x: 0, y: 0, z: 0, q: 1 }, { el: 'Cl', x: 3, y: 0, z: 0, q: -1 }], bonds: [] };
  assert.equal(chem.pieceFacts(salt).ions, true);
  const ozone = chem.pieceFacts(sdf('3d-ozone.sdf'));
  assert.equal(ozone.ions, false); assert.equal(ozone.formal, true);
});

test('A3 selenium and tellurium are chains: every inner atom has 2 bonded neighbours, and the cell density matches', () => {
  for (const s of ['Se', 'Te']) {
    const f = by[s].form;
    assert.equal(f.type, 'cell', s);
    const m = chem.buildLattice(cellOf(f, [s]), 4), d = degree(m), deep = inner(f, m, 4);
    assert.ok(deep.length > 0, s);
    for (const i of deep) assert.equal(d[i], 2, `${s} atom ${i}`);
    assert.ok(Math.abs(f.density / by[s].density - 1) <= 0.03, `${s}: ${f.density} against ${by[s].density}`);
  }
});

test('A4 quartz is a network: "SiO2", quartz and silica open it; every silicon has 4 oxygens', () => {
  const q = lat.quartz;
  for (const n of ['quartz', 'silica', 'silicon dioxide']) assert.ok(q.names.includes(n), n);
  assert.equal(q.formula, 'SiO2');
  const m = chem.buildLattice(cellOf(q, q.ions), 1), d = degree(m);
  const si = m.atoms.map((a, i) => [a, i]).filter(([a]) => a.el === 'Si');
  assert.ok(si.length > 0);
  for (const [, i] of si) assert.equal(d[i], 4, `silicon ${i}`);
  for (const b of m.bonds) assert.notEqual(m.atoms[b.a].el, m.atoms[b.b].el);
});

test('A5 isomers: the word is used only for two or more single, uncharged molecules with different connectivity', () => {
  const pick = f => chem.pickCandidates(formulaRows(f), 8, KNOWN);
  const glucose = pick('C6H12O6');
  assert.equal(chem.areIsomers(glucose.list), true);
  assert.equal(new Set(glucose.list.map(c => c.conn)).size, glucose.list.length);   // D-galactose merged into D-glucose
  assert.ok(!glucose.list.some(c => c.label === 'D-galactose'));
  for (const f of ['CCaO3', 'H2O4S', 'O3']) assert.equal(chem.areIsomers(pick(f).list), false, f);
  assert.equal(pick('H2O4S').list.find(c => c.cid === 5152822)?.formal, true);  // the zwitterion drawing of sulfuric acid
});

test('A6 ion sizes: from Shannon at the structure’s coordination number; chloride drawn larger than sodium', () => {
  const r = lat['sodium chloride'].radii;
  assert.equal(r.Na.r, 1.02); assert.equal(r.Na.cn, 'VI');
  assert.equal(r.Cl.r, 1.81); assert.equal(r.Cl.cn, 'VI');
  assert.equal(lat['caesium chloride'].radii.Cs.cn, 'VIII');
  assert.equal(lat['zinc sulfide'].radii.Zn.cn, 'IV');
  for (const l of lattices.filter(x => x.radii)) assert.ok(l.radii[l.ions[1]].r > l.radii[l.ions[0]].r, l.key);
});

test('A7 neutrons: the most common natural isotope, or the longest-lived one, never an average', () => {
  assert.deepEqual(chem.isotopeOf(by.Ni), { A: 58, neutrons: 30, kind: 'most-common', label: 'nickel-58' });
  const iso = ref('isotopes').elements;
  for (const [s, A] of [['Ni', 58], ['Cu', 63], ['Zn', 64], ['Ga', 69], ['Se', 80], ['Br', 79], ['Ag', 107], ['Sb', 121], ['Eu', 153], ['Re', 187], ['Ir', 193], ['Tl', 205]]) {
    assert.equal(by[s].isotope.A, A, s); assert.ok(iso[s].natural.includes(A), s);
  }
  assert.equal(by.Tc.isotope.kind, 'longest-lived');
  for (const e of elements) assert.ok(e.isotope.A >= e.z && e.isotope.A <= 3 * e.z, e.symbol);
});

test('A8 lawrencium follows NIST; 109 to 118 are marked calculated or predicted', () => {
  assert.equal(by.Lr.config, '[Rn] 7s2 5f14 7p1');
  assert.deepEqual(by.Lr.shells, [2, 8, 18, 32, 32, 8, 3]);
  assert.equal(by.Mt.configNote, 'calculated');
  for (const e of elements.filter(x => x.z >= 110)) assert.equal(e.configNote, 'predicted', e.symbol);
});

test('A9 atomic weights are CIAAW 2024 abridged values', () => {
  const aw = ref('atomic_weights').elements;
  for (const e of elements) assert.equal(e.massText, aw[e.symbol].value ?? `[${e.isotope.A}]`, e.symbol);
  assert.equal(by.Zr.massText, '91.222'); assert.equal(by.H.massText, '1.0080');
  assert.deepEqual(by.H.massInterval, ['1.00784', '1.00811']);
  assert.equal(elements.filter(e => e.massKind === 'interval').length, 14);
  assert.equal(elements.filter(e => e.massKind === 'mass-number').length, 34);
});

test('A10 a number in front of a formula counts molecules and never multiplies', () => {
  const two = chem.parseFormula('2H2O', KNOWN);
  assert.deepEqual([two.counts, two.count, two.atoms], [{ H: 2, O: 1 }, 2, 3]);
  assert.deepEqual(chem.parseFormula('13CH4', KNOWN).counts, { C: 1, H: 4 });
  assert.deepEqual(chem.parseFormula('CuSO4·5H2O', KNOWN).counts, { Cu: 1, S: 1, O: 9, H: 10 });   // after a dot it still multiplies
  assert.equal(chem.withoutCount('2H2O'), 'H2O');
});

test('A11 formula order: Red Book order for carbon-free binaries, the built-in’s own formula, Hill labelled otherwise', () => {
  const show = f => { const d = chem.displayParts(chem.parseFormula(f, KNOWN).counts, by); return [chem.formulaText(d.parts), d.hill]; };
  assert.deepEqual(show('ClNa'), ['NaCl', false]);
  assert.deepEqual(show('OH2'), ['H2O', false]);
  assert.deepEqual(show('H3N'), ['NH3', false]);
  assert.deepEqual(show('F2O'), ['OF2', false]);
  assert.deepEqual(show('OPb'), ['PbO', false]);
  assert.deepEqual(show('H2O4S'), ['H2O4S', true]);
  assert.equal(library.compounds['sulfuric acid'].formula, 'H2SO4');
  assert.equal(library.compounds['hydrogen chloride'].formula, 'HCl');
  assert.deepEqual(chem.typedParts('NaCl'), [{ text: 'NaCl' }]);
});

test('A12 carbon’s pure-element view is graphite, whose drawn cell matches carbon’s listed density', () => {
  assert.deepEqual(by.C.form, { kind: 'lattice', crystal: 'graphite' });
  assert.ok(lat.graphite.names.includes('graphite'));
  assert.ok(Math.abs(lat.graphite.density / by.C.density - 1) <= 0.03);
  const m = chem.buildLattice(cellOf(lat.graphite, ['C']), 4), d = degree(m), deep = inner(lat.graphite, m, 4);
  assert.ok(deep.length > 0);
  for (const i of deep) assert.equal(d[i], 3);
});

test('A13 lanthanum, praseodymium, neodymium: the double hexagonal cell (4 atoms), 12 neighbours', () => {
  for (const s of ['La', 'Pr', 'Nd']) {
    const f = by[s].form;
    assert.equal(f.type, 'cell'); assert.equal(f.label, 'double hexagonal close-packed'); assert.equal(f.sites.length, 4);
    const m = chem.buildLattice(cellOf(f, [s]), 4), d = degree(m), deep = inner(f, m, 4);
    assert.ok(deep.length > 0, s);
    for (const i of deep) assert.equal(d[i], 12, s);
  }
});

test('A14 the view is called “The pure element”, at room temperature and normal pressure', () => {
  const html = read('index.html');
  assert.match(html, />The pure element</); assert.match(html, /at room temperature and normal pressure/);
  for (const f of ['index.html', 'src/app.js', 'README.md']) assert.ok(!/as found in nature/i.test(read(f)), `${f} still says “as found in nature”`);
});

test('A15 discovery: the eight wrong years are corrected, and “ancient” only where it is true', () => {
  const want = { F: '1771', Al: '1746', Si: '1739', Ca: '1739', Ru: '1844', No: '1965', Rf: '1969', Bh: '1981' };
  for (const [s, y] of Object.entries(want)) assert.equal(by[s].discovered.text, y, s);
  assert.equal(by.F.discovered.isolated, 1886);
  const ancient = ref('discovery').ancient;
  for (const e of elements) if (e.discovered.text === 'Known since ancient times') assert.ok(ancient[e.symbol], e.symbol);
});

test('A16 arsenic and carbon sublime, helium is solid only under pressure; no melting point above a boiling point unexplained', () => {
  assert.equal(by.As.melt, null); assert.equal(by.As.phaseNote.kind, 'sublimes');
  assert.equal(by.C.melt, null); assert.equal(by.C.phaseNote.kind, 'sublimes');
  assert.equal(by.He.melt, null); assert.equal(by.He.phaseNote.kind, 'pressure');
  for (const e of elements) if (e.melt != null && e.boil != null) assert.ok(e.melt <= e.boil || e.phaseNote, e.symbol);
});

test('A17 the built-in ozone and a fetched one carry the same charges', () => {
  const built = library.compounds.ozone;
  assert.deepEqual(built.charges, [[0, 1], [1, -1]]);
  const fetched = sdf('3d-ozone.sdf');
  assert.deepEqual(fetched.atoms.map(a => a.q), [1, -1, 0]);
});

test('A18 elements with no standard atomic weight show [A]; a molar mass using one is approximate', () => {
  assert.equal(by.Tc.massText, '[97]'); assert.equal(by.Tc.massKind, 'mass-number');
  const m = chem.molarMassText([{ el: 'Tc', n: 1 }, { el: 'O', n: 2 }], by);
  assert.equal(m.approx, true); assert.match(m.text, /^about 129 g\/mol$/);
  assert.equal(chem.molarMassText([{ el: 'Pb', n: 1 }, { el: 'O', n: 1 }], by).text, '223.2 g/mol');
});

test('A19 every drawn element crystal is within 3% of the listed density; the alkali cells are room-temperature COD cells', () => {
  for (const e of elements) if (e.form.kind === 'lattice' && e.form.density) assert.ok(Math.abs(e.form.density / e.density - 1) <= 0.03, e.symbol);
  assert.equal(by.Na.form.source.cod, 9008545); assert.equal(by.Na.form.source.temperature, '293');
  assert.equal(by.Rb.form.source.cod, 9012876);
  assert.equal(by.Cs.form.kind, 'none'); assert.equal(by.Cs.form.why, 'no-cell');
  assert.equal(by.Fe.form.source, 'ase');
});

test('A20 the salts and diamond take their cell edge from a COD record, trailing zeros kept', () => {
  for (const k of ['sodium chloride', 'potassium chloride', 'lithium fluoride', 'sodium fluoride', 'potassium bromide', 'magnesium oxide', 'caesium chloride', 'zinc sulfide', 'diamond'])
    assert.ok(Number.isInteger(lat[k].source.cod), k);
  assert.equal(lat['potassium bromide'].a, '6.6000');
  assert.equal(lat['sodium chloride'].a, '5.6393'); assert.equal(lat['sodium chloride'].source.temperature, '295(2)');
});

test('A21 colours: six hex digits; palladium padded, erbium from Jmol', () => {
  for (const e of elements) assert.ok(e.color === null || /^#[0-9A-F]{6}$/.test(e.color), `${e.symbol}: ${e.color}`);
  assert.equal(by.Pd.color, '#006985'); assert.equal(by.Er.color, '#00E675');
});

test('A22 aluminium melts at 933.473 K (ITS-90 fixed point)', () => assert.equal(by.Al.melt, 933.473));

test('A23 gas densities in g/L at stated conditions; Rf to Mt expected to be solid', () => {
  for (const e of elements.filter(x => x.state === 'Gas')) { assert.equal(e.densityUnit, 'g/L', e.symbol); assert.equal(e.densityNote, 'stp', e.symbol); }
  assert.equal(by.O.density, 1.429);
  for (const s of ['Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt']) assert.equal(by[s].state, 'Expected to be solid', s);
});

test('A24 the nucleus is “tens of thousands of times smaller”', () => {
  const app = read('src/app.js');
  assert.match(app, /tens of thousands of times smaller/); assert.doesNotMatch(app, /100,000 times smaller/);
});

test('A25 Category, Group and Period are separate facts', () => {
  assert.deepEqual([by.Fe.group, by.Fe.period, by.Fe.category], [8, 4, 'Transition metal']);
  assert.deepEqual([by.H.group, by.Og.group, by.La.group, by.U.group], [1, 18, null, null]);
  assert.deepEqual([by.La.period, by.U.period], [6, 7]);
  assert.match(read('src/app.js'), /\['Category', e\.category\]/);
});

test('A26 formula notation: other hydrate dots, fractions, D and T, hyphens and ^ each get a true answer', () => {
  for (const dot of ['•', '⋅', '∙']) assert.deepEqual(chem.parseFormula(`CuSO4${dot}5H2O`, KNOWN).counts, { Cu: 1, S: 1, O: 9, H: 10 }, dot);
  assert.match(chem.parseFormula('CaSO4·0.5H2O', KNOWN).error, /fraction/);
  const d = chem.parseFormula('D2O', KNOWN);
  assert.match(d.error, /deuterium/); assert.equal(d.hint, 'heavy water');
  assert.match(chem.parseFormula('T2O', KNOWN).error, /tritium/);
  assert.match(chem.parseFormula('C6H5-CH3', KNOWN).error, /hyphens/);
  assert.match(chem.parseFormula('CuSO4-5H2O', KNOWN).error, /hyphens/);
  assert.match(chem.parseFormula('SO4^2-', KNOWN).error, /\^ is how a charge/);
  assert.match(chem.parseFormula('NH4+', KNOWN).error, /Charges are not supported/);
  assert.equal(chem.capitalReading('h2o', KNOWN), 'H2O');
  assert.equal(chem.capitalReading('nacl', KNOWN), 'NaCl');
  assert.equal(chem.capitalReading('H2O', KNOWN), null);
});

test('A27 an aromatic bond is aromatic, never triple; an alternating ring is found', () => {
  const benzeneAromatic = { atoms: Array.from({ length: 6 }, (_, i) => ({ el: 'C', x: Math.cos(i), y: Math.sin(i), z: 0 })), bonds: Array.from({ length: 6 }, (_, i) => ({ a: i, b: (i + 1) % 6, order: 4 })) };
  // 0.3.0: the counts, then each atom's neighbours (B2)
  assert.ok(chem.describe(benzeneAromatic, by).startsWith('6 atoms: 6 carbon. 6 bonds drawn (6 aromatic). Carbon 1 is joined by aromatic bonds to carbon 2 and carbon 6.'));
  assert.doesNotMatch(chem.describe(benzeneAromatic, by), /triple/);
  const c = library.compounds.benzene, m = { atoms: c.atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: c.bonds.map(([a, b, order]) => ({ a, b, order })) };
  assert.equal(chem.alternatingRing(m), true);
  const w = library.compounds.water;
  assert.equal(chem.alternatingRing({ atoms: w.atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: w.bonds.map(([a, b, order]) => ({ a, b, order })) }), false);
});

test('A28 crystal names: boron rhombohedral, bct spelled out, the metal note keyed on category', () => {
  assert.deepEqual(by.B.form.structure, { class: 'rhombohedral', type: 'β-B' });
  assert.equal(by.In.form.structure.class, 'body-centred tetragonal');
  assert.match(read('src/app.js'), /const METALS = new Set/);
});

test('A29 hexagonal crystals carry both cell edges', () => {
  for (const e of elements) if (e.form.type === 'hcp') assert.ok(e.form.c, e.symbol);
  assert.deepEqual([lat.graphite.a, lat.graphite.c], ['2.456', '6.696']);
});

test('A30 smaller items: one written form for configurations, radicals, charge and Celsius text', () => {
  for (const e of elements) assert.match(e.config, /^(\[[A-Z][a-z]?\] )?\d[spdf]\d+( \d[spdf]\d+)*$/, e.symbol);
  const no = sdf('2d-cid-145068.sdf');                                           // nitric oxide
  assert.equal(chem.pieceFacts(no).unpaired, 1);
  assert.equal(chem.sup(5), '⁵⁺'); assert.equal(chem.sup(-12), '¹²⁻');
  assert.equal(chem.celsiusText(273.0), '273 K (0 °C)');
  assert.equal(chem.celsiusText(20.28), '20.28 K (−253 °C)');
});
