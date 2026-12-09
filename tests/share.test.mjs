// 0.4.0 (change-set D): what a shared link carries, the citation and caption, and the bonds-and-angles measurement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeView, decodeView, citeText, addressBreaks, captionLines, pubchemRecordURL, citeAddress, withChoice, pictureName, PUBCHEM_PAPER, PUBCHEM3D_PAPER, COD_PAPER, REPO, CELLS_MAX, NAME_MAX } from '../src/share.js';
import { parseSDF, atomLabels, measure, nameExample, crystalNeighbours, joins, moleculeFormula, parseFormula, hillParts, formulaText, checkModel, BadRecord, shellsOf } from '../src/chem.js';

const root = new URL('..', import.meta.url);
const load = f => JSON.parse(readFileSync(new URL(f, root)));
const { elements } = load('data/elements.json');
const library = load('data/library.json');
const by = Object.fromEntries(elements.map(e => [e.symbol, e]));
const KNOWN = new Set(elements.map(e => e.symbol));
const asModel = c => ({ atoms: c.atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: c.bonds.map(([a, b, order]) => ({ a, b, order })) });
const close = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} is not within ${tol} of ${y}`);
const WATER = parseSDF(readFileSync(new URL('tools/cache/3d-water.sdf', root), 'utf8'), KNOWN);

test('address: every field round-trips, defaults are left out', () => {
  const views = [
    { e: 'Fe', v: 'form', cells: 3 },
    { e: 'O', v: 'atom' },
    { f: 'C2H6O', n: '2', cid: 8254, style: 'fill', labels: 'numbers' },
    { c: 'water', labels: 'names' },
    { c: 'sodium chloride', cells: 2, style: 'fill' },
    { c: 'gammaium', cid: 2519 },
  ];
  for (const v of views) {
    const d = decodeView('#' + encodeView(v));
    assert.equal(d.place, true);
    for (const k of ['e', 'f', 'n', 'c']) assert.equal(d[k], v[k] ?? null, `${k} of ${JSON.stringify(v)}`);
    if (v.e) assert.equal(d.v, v.v);
    assert.equal(d.cid, v.e ? null : v.cid ?? null);
    assert.equal(d.style, v.style || 'ball');
    assert.equal(d.labels, v.labels || null);
    assert.equal(d.cells, v.cells || 1);
  }
  assert.equal(encodeView({ c: 'water', style: 'ball', cells: 1 }), 'c=water');   // a plain link stays short
  assert.equal(encodeView({ e: 'Fe', v: 'atom', cid: 23925 }), 'e=Fe&v=atom');      // an element has no record number
});

test('address: anything malformed is dropped, never trusted', () => {
  const d = decodeView('#c=water&cid=0&b=9&s=wire&l=everything');
  assert.deepEqual([d.cid, d.cells, d.style, d.labels], [null, 1, 'ball', null]);
  for (const cid of ['-1', '1e3', '12a', '0012', '1234567890123']) assert.equal(decodeView(`#c=x&cid=${cid}`).cid, null, cid);
  assert.equal(decodeView(`#c=x&b=${CELLS_MAX + 1}`).cells, 1);
  assert.equal(encodeView({ c: 'x', cells: CELLS_MAX + 1 }), 'c=x');
  assert.equal(decodeView('#').place, false);
  assert.equal(decodeView('#c=a%26b%3Dc').c, 'a&b=c');                             // a name with & and = survives
});

test('citation: a PubChem record names its CID, its record address, the retrieval date and both papers', () => {
  const base = { title: 'Water', version: '0.4.0', address: 'https://example.org/#c=water', kind: 'pubchem', cid: 962, dim: 3, iupac: 'oxidane', inchikey: 'XLYOFNOQVPJJNP-UHFFFAOYSA-N' };
  const lines = citeText({ ...base, retrieved: '2026-11-07', retrievedExact: true });
  assert.equal(lines[0], `Water. Molecule Lab 0.4.0. https://example.org/#c=water. Source code: ${REPO}.`);
  assert.equal(lines[1], '3D shape: PubChem Identifier: CID 962. URL: https://pubchem.ncbi.nlm.nih.gov/compound/962#section=3D-Conformer. Retrieved 2026-11-07.');
  assert.ok(lines.includes('IUPAC name (as computed by PubChem): oxidane.'));
  assert.ok(lines.includes('InChIKey: XLYOFNOQVPJJNP-UHFFFAOYSA-N.'));
  assert.ok(lines.includes(PUBCHEM_PAPER) && lines.includes(PUBCHEM3D_PAPER));
  assert.match(citeText({ ...base, retrieved: '2026-11-07', retrievedExact: false })[1], /Retrieved on or before 2026-11-07\.$/);
  assert.match(citeText({ ...base, retrieved: null })[1], /Retrieval date not recorded\.$/);
  const flat = citeText({ ...base, dim: 2, iupac: null, inchikey: null, retrieved: '2026-12-04', retrievedExact: true });
  assert.match(flat[1], /^Flat drawing: .*#section=2D-Structure\./);
  assert.ok(!flat.includes(PUBCHEM3D_PAPER), 'a flat drawing is not a PubChem3D shape');
  assert.ok(!flat.some(l => l.startsWith('IUPAC') || l.startsWith('InChIKey')));
  assert.equal(pubchemRecordURL(5, 2), 'https://pubchem.ncbi.nlm.nih.gov/compound/5#section=2D-Structure');
});

test('citation: a crystal cites its paper and its COD record, from the record itself', () => {
  const { lattices } = load('data/lattices.json');
  const salt = lattices.find(l => l.key === 'sodium chloride');
  const lines = citeText({ title: 'Sodium chloride', version: '0.4.0', address: 'a', kind: 'cod', source: salt.source });
  assert.equal(lines[1], `Crystal structure: ${salt.source.authors} (2000). Inorganic Chemistry 39, 665-670. doi:10.1021/ic991044f`);
  assert.equal(lines[2], 'Via the Crystallography Open Database, record 4300180: https://www.crystallography.net/cod/4300180.html.');
  assert.equal(lines[3], COD_PAPER);
  const kcl = citeText({ title: 'K', version: '0.4.0', address: 'a', kind: 'cod', source: lattices.find(l => l.key === 'potassium chloride').source });
  assert.doesNotMatch(kcl[1], /doi/);                                              // no doi in the record: none is made up
});

test('caption: name and formula, source, version', () => {
  assert.deepEqual(captionLines({ title: 'Water', formula: 'H2O', source: 'PubChem CID 962', version: '0.4.0' }), ['Water · H2O', 'PubChem CID 962', 'Molecule Lab 0.4.0']);
  assert.equal(captionLines({ title: 'Iron', formula: '', source: 's', version: '0.4.0' })[0], 'Iron');
});

test('atom names: the same as the description, numbered per element only when repeated', () => {
  const ethanol = asModel(library.compounds.ethanol);
  const { long, short } = atomLabels(ethanol, by);
  assert.deepEqual(long.filter(n => !n.startsWith('hydrogen')), ['oxygen', 'carbon 1', 'carbon 2']);   // the record's order (PubChem lists O first)
  assert.deepEqual(short.filter(n => !n.startsWith('H')), ['O', 'C1', 'C2']);
  assert.equal(short.filter(n => n.startsWith('H')).length, 6);
  assert.deepEqual(short.filter(n => n.startsWith('H')), ['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
  for (const line of joins(ethanol, by)) for (const n of line.text.match(/carbon \d|oxygen/g) || []) assert.ok(long.includes(n), n);
  const heavy = atomLabels({ atoms: [{ el: 'H', iso: 2 }, { el: 'H', iso: 2 }, { el: 'O' }], bonds: [] }, by);
  assert.deepEqual(heavy.short, ['2H1', '2H2', 'O']);
});

test('measure: water from PubChem, O-H 0.97 Å and H-O-H 104 degrees, named as in the description', () => {
  const m = measure(WATER, by);
  assert.equal(m.bonds.length, 2);
  for (const b of m.bonds) { close(b.length, 0.969, 0.002); assert.deepEqual(b.who, ['oxygen', `hydrogen ${b.b}`]); }
  assert.equal(m.angles.length, 1);
  close(m.angles[0].degrees, 104.0, 0.1);
  assert.deepEqual(m.angles[0].who, ['hydrogen 1', 'oxygen', 'hydrogen 2']);
});

test('measure: angles at every atom with two or more bonds; a straight line is 180 degrees', () => {
  const co2 = { atoms: [{ el: 'O', x: -1.16, y: 0, z: 0 }, { el: 'C', x: 0, y: 0, z: 0 }, { el: 'O', x: 1.16, y: 0, z: 0 }], bonds: [{ a: 0, b: 1, order: 2 }, { a: 1, b: 2, order: 2 }] };
  const m = measure(co2, by);
  assert.deepEqual(m.bonds.map(b => [b.length, b.order]), [[1.16, 2], [1.16, 2]]);
  assert.equal(m.angles.length, 1);
  close(m.angles[0].degrees, 180, 1e-9);
  const methane = asModel(library.compounds.methane);
  const a = measure(methane, by).angles;
  assert.equal(a.length, 6);                                                       // 4 bonds at carbon: 4 choose 2
  for (const x of a) close(x.degrees, 109.47, 0.5);
});

test('crystal: nearest-neighbour distance and coordination number, as the picture is built', () => {
  const { lattices } = load('data/lattices.json');
  const spec = key => {
    const l = lattices.find(x => x.key === key);
    return l.type === 'cell' ? { type: 'cell', cell: l.cell, sites: l.sites, pairs: l.pairs, complete: l.complete, species: l.ions } : { type: l.type, a: +l.a, species: l.ions };
  };
  const cn = key => Object.fromEntries(crystalNeighbours(spec(key)).map(r => [r.el, r.cn]));
  assert.deepEqual(cn('sodium chloride'), { Na: 6, Cl: 6 });
  assert.deepEqual(cn('caesium chloride'), { Cs: 8, Cl: 8 });
  assert.deepEqual(cn('zinc sulfide'), { Zn: 4, S: 4 });
  assert.deepEqual(cn('diamond'), { C: 4 });
  const nacl = crystalNeighbours(spec('sodium chloride'));
  for (const r of nacl) close(r.nearest, 5.6393 / 2, 1e-6);                         // half the cell edge
  close(crystalNeighbours(spec('diamond'))[0].nearest, 3.566986 * Math.sqrt(3) / 4, 1e-6);
  assert.deepEqual(Object.fromEntries(crystalNeighbours({ type: 'bcc', a: 2.87, species: ['Fe'] }).map(r => [r.el, r.cn])), { Fe: 8 });
  assert.deepEqual(Object.fromEntries(crystalNeighbours({ type: 'fcc', a: 3.61, species: ['Cu'] }).map(r => [r.el, r.cn])), { Cu: 12 });
});

test('the page code uses no regex lookbehind (Safari before 16.4 cannot parse it, and then nothing runs)', () => {
  for (const f of ['app.js', 'chem.js', 'share.js', 'viewer.js', 'store.js', 'boot.js', 'page.js', 'floor.js']) {
    const src = readFileSync(new URL(`src/${f}`, root), 'utf8');
    assert.doesNotMatch(src, /\(\?<[=!]/, `${f} has a lookbehind`);
  }
});

test('version: data/version.json, package.json and the service worker agree', () => {
  const pkg = load('package.json'), ver = load('data/version.json');
  assert.equal(ver.version, pkg.version);
  assert.match(ver.data, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(readFileSync(new URL('sw.js', root), 'utf8'), new RegExp(`VERSION = '${pkg.version.replace(/\./g, '\\.')}'`));
});

// ---- fix round for change-set D (review findings RT-1..RT-10, CHEM-3, CHEM-4, decisions 1-14)

test('decision 3: a typed composition never stands as a molecule\'s formula (CH3OCH3 -> ethanol and dimethyl ether are both C2H6O)', () => {
  const typed = 'CH3OCH3', parsed = parseFormula(typed, KNOWN);
  assert.ok(parsed.ok);
  assert.equal(formulaText(hillParts(parsed.counts)), 'C2H6O');
  const ethanol = { ...asModel(library.compounds.ethanol), formula: library.compounds.ethanol.formula };   // a built-in: carries its own
  const ether = parseSDF(readFileSync(new URL('tools/cache/3d-cid-8254.sdf', root), 'utf8'), KNOWN);    // from PubChem: Hill order, labelled
  // BUG-104: the two isomers' formulas are the same C2H6O in the same order, so they carry the same label
  for (const [m, label] of [[ethanol, 'Formula (Hill order)'], [ether, 'Formula (Hill order)']]) {
    const f = moleculeFormula(m, by);
    assert.equal(formulaText(f.parts), 'C2H6O');
    assert.notEqual(formulaText(f.parts), typed);
    assert.equal(f.label, label);
  }
  // the header and Facts are drawn from the molecule's formula only: no path in the page puts the typed text there
  const app = readFileSync(new URL('src/app.js', root), 'utf8');
  assert.match(app, /const own = moleculeFormula\(m, S\.by\)/);
  assert.doesNotMatch(app, /\$\('formula'\)[^\n]*typed/);
  assert.doesNotMatch(app, /formula = 'typed'/);
});

test('CHEM-3: zinc and cadmium have 6 neighbours at the nearest distance and 6 a little further; magnesium 12 (2% shells)', () => {
  const { elements: els } = load('data/elements.json');
  const spec = sym => { const f = els.find(e => e.symbol === sym).form; return { ...f, cOverA: f.c_over_a, species: [sym] }; };
  const zn = crystalNeighbours(spec('Zn'))[0];
  assert.deepEqual(zn.shells.map(x => x.n), [6, 6]);
  close(zn.shells[0].d, 2.66, 0.01);
  close(zn.shells[1].d, 2.907, 0.01);
  assert.deepEqual(crystalNeighbours(spec('Cd'))[0].shells.map(x => x.n), [6, 6]);
  assert.deepEqual(crystalNeighbours(spec('Mg'))[0].shells.map(x => x.n), [12]);         // 3.198 and 3.210: 0.4% apart, one shell
  assert.deepEqual(crystalNeighbours({ type: 'bcc', a: 2.87, species: ['Fe'] })[0].shells.map(x => x.n), [8]);
  assert.deepEqual(shellsOf([1, 1.019, 1.021, 2]), [{ n: 2, d: 1 }, { n: 1, d: 1.021 }, { n: 1, d: 2 }]);
});

test('CHEM-4: a bond listed twice, or two bonded atoms on one spot, is a bad record (no 0° or NaN° angles)', () => {
  const at = (el, x, y) => ({ el, x, y, z: 0 });
  const twice = { atoms: [at('O', 0, 0), at('H', 1, 0), at('H', 0, 1)], bonds: [{ a: 0, b: 1, order: 1 }, { a: 1, b: 0, order: 1 }, { a: 0, b: 2, order: 1 }] };
  assert.throws(() => checkModel(twice, KNOWN), BadRecord);
  const same = { atoms: [at('O', 0, 0), at('H', 0, 0)], bonds: [{ a: 0, b: 1, order: 1 }] };
  assert.throws(() => checkModel(same, KNOWN), BadRecord);
  const fine = { atoms: [at('O', 0, 0), at('H', 0.96, 0), at('H', -0.24, 0.93)], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] };
  assert.equal(checkModel(fine, KNOWN), fine);
  for (const a of measure(fine, by).angles) assert.ok(Number.isFinite(a.degrees) && a.degrees > 1);
});

test('decision 4: the tables name atoms by their short names (C1, H2), as the picture does', () => {
  const m = measure(WATER, by);
  for (const b of m.bonds) assert.deepEqual(b.tag, ['O', `H${b.b}`]);
  assert.deepEqual(m.angles[0].tag, ['H1', 'O', 'H2']);
});

test('RT-8: a name, formula or pick longer than the search box allows is dropped from a link, never looked up', () => {
  const ok = 'a'.repeat(NAME_MAX), long = 'a'.repeat(NAME_MAX + 1);
  assert.equal(decodeView('#c=' + ok).c, ok);
  assert.equal(decodeView('#c=' + ok).tooLong, false);
  for (const k of ['c', 'f', 'n', 'e']) {
    const d = decodeView(`#${k}=${long}`);
    assert.equal(d[k], null, k);
    assert.equal(d.tooLong, true, k);
  }
  assert.equal(decodeView('#c=' + long).place, false);
  assert.equal(NAME_MAX, 400);
  assert.match(readFileSync(new URL('index.html', root), 'utf8'), new RegExp(`maxlength="${NAME_MAX}"`));
});

test('RT-10: a saved picture keeps the letters of its name in any script', () => {
  assert.equal(pictureName('α-pinene'), 'α-pinene-molecule-lab.png');
  assert.equal(pictureName('水'), '水-molecule-lab.png');
  assert.equal(pictureName('2,4-D'), '24-d-molecule-lab.png');
  assert.equal(pictureName('Carbon dioxide'), 'carbon-dioxide-molecule-lab.png');
  assert.equal(pictureName('-(+)-'), 'molecule-molecule-lab.png');
  assert.equal(pictureName('***'), 'molecule-molecule-lab.png');
});

test('decision 13: a copy run on this computer is cited by the repository, not its local address', () => {
  for (const href of ['http://localhost:8000/index.html#c=water', 'http://127.0.0.1:49721/#c=sodium+chloride', 'http://[::1]:5000/', 'file:///x/index.html', 'http://lab.localhost/']) {
    assert.deepEqual(citeAddress(href, REPO), { address: REPO, local: true }, href);
  }
  const pub = 'https://joona-t.github.io/lovespark-molecule-lab/#c=water';
  assert.deepEqual(citeAddress(pub, REPO), { address: pub, local: false });
  const head = citeText({ title: 'Water', version: '0.4.0', ...citeAddress('http://127.0.0.1:1/#c=water', REPO), kind: 'element' })[0];
  assert.equal(head, `Water. Molecule Lab 0.4.0, run locally from its source code: ${REPO}.`);
  assert.doesNotMatch(head, /127\.0\.0\.1/);
});

test('decision 1: Built-in only rides on every in-site address as ?pubchem=off, and leaves it when switched back on', () => {
  assert.equal(withChoice('privacy.html', true), 'privacy.html?pubchem=off');
  assert.equal(withChoice('index.html#c=water', true), 'index.html?pubchem=off#c=water');
  assert.equal(withChoice('index.html?pubchem=off#c=water', true), 'index.html?pubchem=off#c=water');
  assert.equal(withChoice('index.html?pubchem=off#c=a?b', false), 'index.html#c=a?b');
  assert.equal(withChoice('x.html?a=1&pubchem=off', false), 'x.html?a=1');
  // the statement pages carry it too (src/page.js), and only the switch turns lookups back on
  const page = readFileSync(new URL('src/page.js', root), 'utf8'), app = readFileSync(new URL('src/app.js', root), 'utf8');
  assert.match(page, /pubchem=off/);
  assert.match(app, /if \(S\.builtinOnly\) throw new SwitchedOff\(\);\s+\/\/ checked before every attempt/);
  assert.match(app, /if \(S\.builtinOnly\) stopRequests\(\);/);
});

test('RT-9: the test-only globals exist and are honoured only in a browser driven by automation', () => {
  const field = readFileSync(new URL('src/glyph-field.js', root), 'utf8'), app = readFileSync(new URL('src/app.js', root), 'utf8');
  assert.doesNotMatch(field, /window\.molLabField = \{/);
  assert.match(field, /if \(navigator\.webdriver\) window\.molLabField = stats;/);
  assert.match(app, /const tune = \(\) => \(navigator\.webdriver \? \{ \.\.\.NET, \.\.\.\(window\.molLabTune \|\| \{\}\) \} : NET\);/);
});

test('decision 14: every handler in the page that awaits goes through byHand (the page says it is busy until it is done)', () => {
  const app = readFileSync(new URL('src/app.js', root), 'utf8');
  const handlers = [...app.matchAll(/addEventListener\('[a-z]+', (async )?\(?[a-z]*\)? =>/g)];
  assert.ok(handlers.length > 20);
  // an async handler itself must mark the page busy before its first await: only the search does (work(1), then byHand)
  const bare = handlers.filter(h => h[1] && !/^[^]*?\{\s*e\.preventDefault\(\);\s*work\(1\);/.test(app.slice(h.index, h.index + 200)));
  assert.deepEqual(bare.map(h => app.slice(h.index, h.index + 80)), [], 'an async handler outside byHand');
  assert.match(app, /\$\('forget'\)\.addEventListener\('click', \(\) => byHand\(async/);
});

test('CHEM-1: hydrogen and fluorine are drawn at their measured bond lengths, cited to NIST CCCBDB and Huber and Herzberg', () => {
  for (const [key, want] of [['hydrogen', 0.741], ['fluorine', 1.412]]) {
    const c = library.compounds[key], b = c.bondLength;
    assert.equal(c.origin, 'bond-length');
    assert.equal(b.digits, 3);
    assert.equal(b.value, want.toFixed(3));
    const r = measure(asModel(c), by);
    assert.equal(r.bonds.length, 1);
    assert.equal(r.bonds[0].length.toFixed(b.digits), b.value, `${key}: the drawn bond is the source's value`);
    const cite = citeText({ title: key, address: 'https://example.org/', local: false, version: '0.4.0', kind: 'bond', bond: b }).join('\n');
    for (const t of ['CCCBDB', 'Huber', b.url, `Bond length ${b.value} Å`]) assert.ok(cite.includes(t), `${key}: the citation names ${t}`);
    assert.ok(!cite.includes('Ashcroft'), `${key}: no Ashcroft and Mermin for a molecule's bond length`);
  }
});

// ---- the screenshot readers' second pass (BUG-098..104)

test('BUG-104: a built-in formula is labelled by its order, not its source; one written another way is just "Formula"', () => {
  const built = k => ({ ...asModel(library.compounds[k]), formula: library.compounds[k].formula });
  assert.equal(moleculeFormula(built('ethanol'), by).label, 'Formula (Hill order)');
  assert.equal(moleculeFormula(built('caffeine'), by).label, 'Formula (Hill order)');
  assert.equal(moleculeFormula(built('water'), by).label, 'Formula');                          // H2O: Red Book order
  const acid = moleculeFormula(built('sulfuric acid'), by);
  assert.equal(formulaText(acid.parts), 'H2SO4');
  assert.equal(acid.label, 'Formula');                                                         // H2SO4 is not Hill order (H2O4S)
});

test('BUG-100: the naming example in Bonds and angles is the shown molecule\'s own first atom, never carbon on H2, F2 or water', () => {
  const built = k => asModel(library.compounds[k]);
  assert.equal(nameExample(built('fluorine'), by), 'F1 is fluorine 1');
  assert.equal(nameExample(built('hydrogen'), by), 'H1 is hydrogen 1');
  assert.equal(nameExample(built('water'), by), 'O is the only oxygen, so it has no number');
  assert.equal(nameExample(built('caffeine'), by), 'O1 is oxygen 1');
  for (const k of ['fluorine', 'hydrogen', 'water', 'chlorine', 'ozone', 'ammonia']) assert.doesNotMatch(nameExample(built(k), by), /carbon/);
});

test('BUG-102: a citation address may break only after / # = ? & . -, and the copied text has no inserted character', () => {
  const caffeine = { title: 'Caffeine', version: '0.4.0', address: 'https://example.org/#c=caffeine', kind: 'pubchem', cid: 2519, dim: 3, iupac: '1,3,7-trimethylpurine-2,6-dione', inchikey: 'RYYVLZVUVIJVGH-UHFFFAOYSA-N', retrieved: '2026-12-04', retrievedExact: false };
  const salt = load('data/lattices.json').lattices.find(l => l.key === 'sodium chloride');
  for (const lines of [citeText(caffeine), citeText({ title: 'Sodium chloride', version: '0.4.0', address: 'a', kind: 'cod', source: salt.source })]) {
    const copied = lines.join('\n');
    assert.doesNotMatch(copied, /[­​-‍⁠﻿]/, 'no soft hyphen, zero-width space or joiner in the copied citation');
    for (const line of lines) {
      const pieces = addressBreaks(line);
      assert.equal(pieces.join(''), line);                                                    // the pieces are the line, exactly
      for (const p of pieces.slice(0, -1)) assert.match(p, /[/#=?&.-]$/, `a break after ${JSON.stringify(p.slice(-12))}`);
    }
  }
  assert.deepEqual(addressBreaks('URL: https://pubchem.ncbi.nlm.nih.gov/compound/2519#section=3D-Conformer. Retrieved'),
    ['URL: https://', 'pubchem.', 'ncbi.', 'nlm.', 'nih.', 'gov/', 'compound/', '2519#', 'section=', '3D-', 'Conformer. Retrieved']);
  assert.deepEqual(addressBreaks('no address, no breaks - here.'), ['no address, no breaks - here.']);
});
