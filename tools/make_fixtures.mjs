// Writes tests/fixtures/ (0.6.0): the structure files the unit tests and the layout check open, made by the lab's own
// writers (src/formats.js) from shapes its generator makes, plus two made by hand: a methyl radical (M  RAD) and a
// molfile with a wrong element on line 5. Run from the repo: node tools/make_fixtures.mjs
import fs from 'node:fs';
import * as F from '../src/formats.js';
import { register, generate } from '../src/generate.js';

const root = new URL('..', import.meta.url), d = new URL('tests/fixtures/', root);
register(fs.readFileSync(new URL('vendor/openchemlib/resources.json', root), 'utf8'));
fs.mkdirSync(d, { recursive: true });
const date = new Date(Date.UTC(2026, 11, 9, 12, 0)), comment = 'Test fixture for Molecule Lab 0.6.0, written by its own writers';
const ala = generate({ smiles: 'C[C@@H](C(=O)O)N', seed: 42 }).model, ace = generate({ smiles: 'CC(=O)[O-]', seed: 42 }).model;
const put = (name, text) => fs.writeFileSync(new URL(name, d), text);
put('alanine.sdf', F.writeSDF(ala, { title: 'L-alanine', comment, date }) + F.writeSDF(ace, { title: 'acetate', comment, date }));
put('alanine-v3000.mol', F.writeMolfile(ala, { title: 'L-alanine', comment, date, v3000: true }));
put('acetate.pdb', F.writePDB(ace, { title: 'acetate', comment, version: '0.6.0' }));
put('water.xyz', `3\nwater, ${comment}\nO 0.000000 0.000000 0.117300\nH 0.000000 0.757200 -0.469200\nH 0.000000 -0.757200 -0.469200\n`);
const methyl = { atoms: [{ el: 'C', x: 0, y: 0, z: 0.05, q: 0, rad: 2 }, { el: 'H', x: 1.079, y: 0, z: -0.02 }, { el: 'H', x: -0.5395, y: 0.9344, z: -0.02 }, { el: 'H', x: -0.5395, y: -0.9344, z: -0.02 }],
  bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 3, order: 1 }] };
put('methyl-radical.mol', F.writeMolfile(methyl, { title: 'methyl radical', comment, date }));
const bad = F.writeMolfile(ala, { title: 'broken', comment, date }).split('\n');
bad[4] = bad[4].replace(' C   0', ' Qq  0');                     // line 5, the first atom: not an element
put('bad.mol', bad.join('\n'));
