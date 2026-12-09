// 0.6.0 (change-set F): structure files in and out (src/formats.js), with known answers: each reader on a real file, each
// refusal with its line number, round trips, the four quantum-chemistry inputs against their manuals' syntax
// (docs/EXPORT-FORMATS.md), charge and multiplicity, the PNG text chunk, and the readers fuzzed (cut short, garbage).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStructure, parseMolfile, parseXYZ, parsePDB, detectFormat, perceiveBonds, FormatError, writeMolfile, writeSDF, writeXYZ, writePDB,
  writeORCA, writeGaussian, writePsi4, writeNWChem, spinState, multAllowed, crc32, pngWithText, pngTexts, EXPORTS, IMPORT_MAX, BOND_FACTOR, symbol } from '../src/formats.js';
import { generate, register } from '../src/generate.js';

const root = new URL('..', import.meta.url);
register(readFileSync(new URL('vendor/openchemlib/resources.json', root), 'utf8'));
const refused = (fn, line, words) => assert.throws(fn, e => e instanceof FormatError && e.line === line && e.message.includes(words), `should be refused at line ${line} with "${words}"`);
const maxDev = (p, q) => Math.max(...p.atoms.map((a, i) => Math.max(Math.abs(a.x - q.atoms[i].x), Math.abs(a.y - q.atoms[i].y), Math.abs(a.z - q.atoms[i].z))));
const sameAtoms = (p, q) => { assert.equal(q.atoms.length, p.atoms.length); p.atoms.forEach((a, i) => { assert.equal(q.atoms[i].el, a.el); assert.equal(q.atoms[i].q || 0, a.q || 0, `charge of atom ${i + 1}`); }); };
const acetate = generate({ smiles: 'CC(=O)[O-]', seed: 42 }).model;
const alanine = generate({ smiles: 'C[C@@H](C(=O)O)N', seed: 42 }).model;

// ------------------------------------------------------------------ reading
const WATER_V2000 = `water
  test

  3  2  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.1173 O   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000    0.7572   -0.4692 H   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000   -0.7572   -0.4692 H   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0  0  0  0
  1  3  1  0  0  0  0
M  END
`;
test('MOL V2000: atoms, bonds, charges from M  CHG, the first record of an SDF counted', () => {
  const r = parseMolfile(WATER_V2000);
  assert.equal(r.model.atoms.length, 3); assert.deepEqual(r.model.bonds.map(b => [b.a, b.b, b.order]), [[0, 1, 1], [0, 2, 1]]);
  assert.equal(r.model.atoms[1].y, 0.7572);
  const sdf = `${WATER_V2000}$$$$\n${WATER_V2000}$$$$\n${WATER_V2000}$$$$\n`;
  const s = readStructure('three.sdf', sdf);
  assert.equal(s.records, 3); assert.match(s.notes[0], /3 records; the first is shown/);
  const back = parseMolfile(writeMolfile(acetate)).model;
  assert.deepEqual(back.atoms.map(a => a.q), acetate.atoms.map(a => a.q || 0));
});
test('MOL V3000: the same structure as V2000, continuation lines joined', () => {
  const v3 = writeMolfile(alanine, { v3000: true });
  assert.match(v3.split('\n')[3], /V3000/);
  const r = parseMolfile(v3).model;
  sameAtoms(alanine, r); assert.ok(maxDev(alanine, r) <= 5e-5);
  assert.deepEqual(r.bonds, alanine.bonds.map(b => ({ a: b.a, b: b.b, order: b.order })));
  // a line ending in "-" continues on the next
  const split = v3.replace(/M {2}V30 1 C (\S+) (\S+)/, 'M  V30 1 C $1 -\nM  V30 $2');
  assert.notEqual(split, v3);
  assert.ok(maxDev(alanine, parseMolfile(split).model) <= 5e-5);
});
test('XYZ: element and coordinates, bonds perceived from covalent radii and said so', () => {
  const r = parseXYZ(`3\nwater\nO 0 0 0.1173\nH 0 0.7572 -0.4692\nH 0 -0.7572 -0.4692\n`);
  assert.deepEqual(r.model.bonds.map(b => [b.a, b.b, b.order]), [[0, 1, 1], [0, 2, 1]]);   // H-H 1.51 A apart is not bonded
  assert.equal(r.bondsPerceived, true);
  assert.match(r.notes.join(' '), new RegExp(`${BOND_FACTOR} times the sum of their single-bond covalent radii`));
  // the rule at its edge: two carbons 1.79 A apart are bonded, 1.81 A not (1.2 * (0.75 + 0.75) = 1.80 A)
  assert.equal(perceiveBonds([{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.79, y: 0, z: 0 }]).bonds.length, 1);
  assert.equal(perceiveBonds([{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.81, y: 0, z: 0 }]).bonds.length, 0);
  // a trajectory: the first frame
  assert.match(parseXYZ(`1\na\nHe 0 0 0\n1\nb\nHe 1 0 0\n`).notes[0], /first frame/);
});
test('PDB: HETATM and CONECT (a double bond listed twice), elements from columns 77-78, the first model', () => {
  const text = writePDB(acetate, { title: 'acetate' });
  const r = parsePDB(text).model;
  sameAtoms(acetate, r);
  assert.deepEqual(r.bonds.map(b => [b.a, b.b, b.order]), acetate.bonds.map(b => [Math.min(b.a, b.b), Math.max(b.a, b.b), b.order]).sort((p, q) => p[0] - q[0] || p[1] - q[1]));
  const two = `MODEL        1\n${text.split('\n').filter(l => /^HETATM/.test(l)).join('\n')}\nENDMDL\nMODEL        2\n${text.split('\n').filter(l => /^HETATM/.test(l)).join('\n')}\nENDMDL\nEND\n`;
  const t = parsePDB(two);
  assert.equal(t.model.atoms.length, acetate.atoms.length); assert.match(t.notes.join(' '), /more than one model/);
  assert.equal(t.bondsPerceived, true);                            // no CONECT: perceived, and said so
});
test('PDB: a protein past the atom limit is refused with a pointer to Mol*', () => {
  const line = i => `ATOM  ${String(i % 100000).padStart(5)}  CA  ALA A${String(i % 10000).padStart(4)}    ${(i % 50).toFixed(3).padStart(8)}${(i % 37).toFixed(3).padStart(8)}${(i % 23).toFixed(3).padStart(8)}  1.00  0.00           C`;
  const big = Array.from({ length: IMPORT_MAX + 1 }, (_, i) => line(i + 1)).join('\n');
  assert.throws(() => parsePDB(big), e => e instanceof FormatError && /Mol\*/.test(e.message) && /molstar\.org/.test(e.message));
});
test('refusals name the line and the reason', () => {
  refused(() => parseMolfile(WATER_V2000.replace('O   0', 'Xx  0')), 5, 'not an element symbol');
  refused(() => parseMolfile(WATER_V2000.replace('  1  3  1', '  1  9  1')), 9, 'joins atoms 1 and 9');
  refused(() => parseMolfile(WATER_V2000.replace('  1  3  1', '  1  3  8')), 9, 'not query bonds');
  refused(() => parseMolfile(WATER_V2000.split('\n').slice(0, 6).join('\n')), 7, 'ends before atom 3 of 3');
  refused(() => parseMolfile(WATER_V2000.replace('M  END\n', '')), 9, 'no "M  END"');
  refused(() => parseXYZ('three\nwater\n'), 1, 'number of atoms');
  refused(() => parseXYZ('2\nx\nC 0 0 0\nC 1.5 zero 0\n'), 4, 'no usable x, y and z');
  refused(() => parsePDB('HETATM    1  C1  UNL A   1       0.000   0.000   0.000  1.00  0.00           C\nCONECT    1    7\n'), 2, 'not in the file');
  refused(() => detectFormat('notes.txt', 'hello'), 1, 'not a MOL, SDF, XYZ or PDB');
  // a drawing says so in its program line (columns 21-22); a planar molecule in a 3D file is read, and the plane is said
  refused(() => readStructure('flat.mol', WATER_V2000.replace('  test', '  test              2D')), 2, 'flat (2D) drawing');
  const plane = readStructure('plane.mol', WATER_V2000.replace(/ 0\.1173| -0\.4692/g, '  0.0000'));
  assert.equal(plane.model.atoms.length, 3); assert.match(plane.notes.join(' '), /lie in one plane/);
});
test('symbols: any case, only real elements', () => {
  assert.equal(symbol('CL'), 'Cl'); assert.equal(symbol('cl'), 'Cl'); assert.equal(symbol('Q'), null); assert.equal(symbol('C1'), null);
});

// ------------------------------------------------------------------ round trips
test('round trips: MOL, SDF and XYZ give the same atoms and coordinates within 1e-4 A; PDB within its 3 decimals', () => {
  for (const m of [acetate, alanine]) {
    for (const [name, text, tol] of [['x.mol', writeMolfile(m, { comment: 'c' }), 1e-4], ['x.sdf', writeSDF(m, { comment: 'c' }), 1e-4], ['x.xyz', writeXYZ(m, { comment: 'c' }), 1e-4]]) {
      const r = readStructure(name, text).model;
      assert.equal(r.atoms.length, m.atoms.length); r.atoms.forEach((a, i) => assert.equal(a.el, m.atoms[i].el));
      assert.ok(maxDev(m, r) <= tol, `${name}: ${maxDev(m, r)} > ${tol}`);
    }
    // PDB columns hold 3 decimals (8.3): the round trip gives exactly the coordinates rounded to 3 decimals
    const p = readStructure('x.pdb', writePDB(m, { comment: 'c' })).model;
    sameAtoms(m, p);
    p.atoms.forEach((a, i) => { for (const k of 'xyz') assert.equal(a[k], +m.atoms[i][k].toFixed(3)); });
    assert.ok(maxDev(m, p) <= 5e-4);
  }
});

// ------------------------------------------------------------------ provenance and the quantum-chemistry inputs
const PROV = 'Molecule Lab 0.6.0, 2026-12-09. Source: test. Method: test. Energy: none.';
test('every export carries the provenance in its own comment syntax', () => {
  assert.equal(writeMolfile(acetate, { comment: PROV }).split('\n')[2], PROV);                    // molfile header line 3
  assert.match(writeSDF(acetate, { comment: PROV }), /> <MOLECULE_LAB_PROVENANCE>\nMolecule Lab 0\.6\.0/);
  assert.equal(writeXYZ(acetate, { comment: PROV }).split('\n')[1], PROV);                         // XYZ comment line
  assert.ok(writePDB(acetate, { comment: PROV }).split('\n').filter(l => l.startsWith('REMARK 999 ')).map(l => l.slice(11)).join('').startsWith('Molecule Lab 0.6.0'));
  const opts = { title: 'acetate', comment: PROV, charge: -1, mult: 1 };
  assert.equal(writeORCA(acetate, opts).split('\n')[0], `# ${PROV}`);
  assert.equal(writeGaussian(acetate, opts).split('\n')[0], `! ${PROV}`);
  assert.equal(writePsi4(acetate, opts).split('\n')[0], `# ${PROV}`);
  assert.equal(writeNWChem(acetate, opts).split('\n')[0], `# ${PROV}`);
  for (const w of [writeORCA, writeGaussian, writePsi4, writeNWChem]) assert.match(w(acetate, opts), /EDIT THE METHOD: B3LYP\/def2-SVP, geometry optimisation, is a common default, not chosen for your problem/);
});
test('ORCA: "!" keyword line, "* xyz charge multiplicity" ... "*" (ORCA 6.0 manual)', () => {
  const t = writeORCA(acetate, { title: 'a', comment: 'c', charge: -1, mult: 1 }).split('\n');
  assert.equal(t.find(l => l.startsWith('!')), '! B3LYP def2-SVP Opt');
  const s = t.indexOf('* xyz -1 1'), e = t.lastIndexOf('*');
  assert.ok(s > 0 && e - s - 1 === acetate.atoms.length);
});
test('Gaussian: route, blank, title, blank, "charge multiplicity", atoms, blank line at the end (Gaussian 16 input)', () => {
  const text = writeGaussian(acetate, { title: 'acetate #1!', comment: 'c', charge: -1, mult: 1 }), t = text.split('\n');
  const r = t.findIndex(l => l.startsWith('# '));
  assert.equal(t[r], '# B3LYP/Def2SVP Opt'); assert.equal(t[r + 1], ''); assert.equal(t[r + 2], 'acetate 1'); assert.equal(t[r + 3], '');
  assert.equal(t[r + 4], '-1 1'); assert.equal(t[r + 5 + acetate.atoms.length], '');
  assert.ok(text.endsWith('\n\n'));
  assert.ok(t.slice(0, r).every(l => l.startsWith('!')));         // comments before the route only
});
test('Psi4 and NWChem: their blocks, angstrom units, the basis set', () => {
  const p = writePsi4(acetate, { title: 'a', comment: 'c', charge: -1, mult: 1 });
  assert.match(p, /molecule \{\n-1 1\n[\s\S]*\nunits angstrom\n\}\n/); assert.match(p, /set basis def2-svp\noptimize\('b3lyp'\)/);
  assert.doesNotMatch(p, /set reference/);
  const n = writeNWChem(acetate, { title: 'a', comment: 'c', charge: -1, mult: 1 });
  assert.match(n, /charge -1\ngeometry units angstroms\n/); assert.match(n, /basis spherical\n {2}\* library def2-svp\nend/); assert.match(n, /dft\n {2}xc b3lyp\n {2}mult 1\nend\ntask dft optimize/);
  const methyl = { atoms: [{ el: 'C', x: 0, y: 0, z: 0, rad: 2 }, { el: 'H', x: 1.08, y: 0, z: 0 }, { el: 'H', x: -0.54, y: 0.94, z: 0 }, { el: 'H', x: -0.54, y: -0.94, z: 0 }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 3, order: 1 }] };
  assert.match(writePsi4(methyl, { charge: 0, mult: 2 }), /set reference uhf/);   // an open shell is unrestricted
});
test('a multiplicity the electrons do not allow is refused, never written', () => {
  assert.throws(() => writeORCA(acetate, { charge: -1, mult: 2 }), /Multiplicity 2 is not possible with 32 electrons/);
  assert.throws(() => writeGaussian(acetate, { charge: -0.5, mult: 1 }), /whole number/);
});

// ------------------------------------------------------------------ charge and multiplicity
test('charge and multiplicity from the structure; ambiguous ones are asked for', () => {
  const water = parseMolfile(WATER_V2000).model;
  assert.deepEqual([spinState(water).charge, spinState(water).electrons, spinState(water).mult, spinState(water).ambiguous], [0, 10, 1, false]);
  assert.deepEqual([spinState(acetate).charge, spinState(acetate).electrons, spinState(acetate).mult], [-1, 32, 1]);
  const methyl = { atoms: [{ el: 'C', rad: 2 }, { el: 'H' }, { el: 'H' }, { el: 'H' }], bonds: [] };
  const m = spinState(methyl);
  assert.equal(m.ambiguous, true); assert.equal(m.mult, null); assert.equal(m.suggested, 2); assert.deepEqual(m.allowed, [2, 4, 6]); assert.match(m.why, /1 radical electron/);
  const no = spinState({ atoms: [{ el: 'N' }, { el: 'O' }], bonds: [] });
  assert.equal(no.electrons, 15); assert.equal(no.ambiguous, true); assert.equal(no.suggested, 2); assert.match(no.why, /odd number of electrons \(15\)/);
  const fe = spinState({ atoms: [{ el: 'Fe' }, { el: 'Cl', q: -1 }, { el: 'Cl', q: -1 }], bonds: [] });
  assert.equal(fe.ambiguous, true); assert.match(fe.why, /transition metal/);
  assert.equal(multAllowed(water, 3), true); assert.equal(multAllowed(water, 2), false);
});

// ------------------------------------------------------------------ the PNG text chunk
test('PNG: CRC-32 known answer; the tEXt chunk goes after IHDR and reads back', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);  // the CRC-32 check value (PNG spec, annex D)
  // a 1x1 PNG: signature, IHDR, IDAT, IEND
  const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const out = pngWithText(png, 'Comment', 'Molecule Lab 0.6.0 · test');
  assert.equal(pngTexts(out).Comment, 'Molecule Lab 0.6.0 · test');
  assert.equal(String.fromCharCode(...out.slice(37, 41)), 'tEXt');
  assert.equal(out.length, png.length + 12 + 'Comment'.length + 1 + 'Molecule Lab 0.6.0 · test'.length);
});
test('the export menu offers every writer', () => {
  assert.deepEqual(Object.keys(EXPORTS), ['sdf', 'mol', 'xyz', 'pdb', 'orca', 'gaussian', 'psi4', 'nwchem']);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  for (const k of Object.keys(EXPORTS)) assert.match(html, new RegExp(`<option value="${k}">`));
});

// ------------------------------------------------------------------ fuzzing: cut short and garbage never crash or hang
test('fuzz: every reader, on every truncation and on random garbage, returns a model or a FormatError, quickly', () => {
  const files = [['a.mol', writeMolfile(alanine)], ['a.sdf', writeSDF(alanine, { comment: 'c' })], ['v3.mol', writeMolfile(alanine, { v3000: true })], ['a.xyz', writeXYZ(alanine)], ['a.pdb', writePDB(alanine)]];
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const tryRead = (name, text) => {
    const t0 = performance.now();
    try { readStructure(name, text); } catch (err) { assert.ok(err instanceof FormatError, `${name}: ${err?.name}: ${err?.message}`); }
    assert.ok(performance.now() - t0 < 500, `${name} took ${performance.now() - t0} ms`);
  };
  let runs = 0;
  for (const [name, text] of files) {
    for (let cut = 0; cut <= text.length; cut += 7) { tryRead(name, text.slice(0, cut)); runs++; }
    for (let k = 0; k < 300; k++) {
      const chars = [...text];
      for (let j = 0; j < 1 + Math.floor(rand() * 12); j++) chars[Math.floor(rand() * chars.length)] = String.fromCharCode(32 + Math.floor(rand() * 95));
      tryRead(name, chars.join('')); runs++;
    }
    for (let k = 0; k < 50; k++) { tryRead(name, Array.from({ length: Math.floor(rand() * 400) }, () => String.fromCharCode(Math.floor(rand() * 128))).join('')); runs++; }
  }
  assert.ok(runs > 2000);
});
test('the fixtures the layout check opens read as it expects (tools/make_fixtures.mjs)', () => {
  const read = n => readStructure(n, readFileSync(new URL(`tests/fixtures/${n}`, root), 'utf8'));
  const sdf = read('alanine.sdf'); assert.equal(sdf.model.atoms.length, 13); assert.equal(sdf.records, 2);
  assert.equal(read('alanine-v3000.mol').model.atoms.length, 13);
  assert.equal(read('acetate.pdb').model.bonds.find(b => b.order === 2) != null, true);
  assert.equal(read('water.xyz').bondsPerceived, true);
  const methyl = read('methyl-radical.mol').model; assert.equal(spinState(methyl).ambiguous, true); assert.equal(spinState(methyl).suggested, 2);
  refused(() => read('bad.mol'), 5, '"Qq", which is not an element symbol');
});
