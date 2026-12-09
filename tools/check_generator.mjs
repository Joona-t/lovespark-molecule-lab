#!/usr/bin/env node
// The generator's gate, under node with the page's own OpenChemLib build (vendor/openchemlib) and src/generate.js.
//
//   node tools/check_generator.mjs              # all three parts; exit 1 on any failure
//   node tools/check_generator.mjs --reference  # only part 1
//   node tools/check_generator.mjs --set        # only parts 2 and 3
//   node tools/check_generator.mjs --lock       # write the outcomes of part 2 into tools/reference/generator-set.json
//                                               # (only after each one has been read and judged by a person or a review)
//
// 1. Against experiment: each molecule of tools/reference/geometry.json (NIST CCCBDB experimental geometries) is generated
//    from its SMILES with seed 42 and laid onto the CCCBDB atoms (the atom mapping with the smallest all-atom RMSD, so
//    equivalent hydrogens may swap). It fails if any CCCBDB bond length is off by more than 0.05 A or any angle by more
//    than 3 degrees (free methods' single-structure means are 0.049-0.060 A and 2.5-2.9 degrees,
//    research/RESEARCH-generator.md section 3). A coordinate to a point on a symmetry axis (CCCBDB's atom 255) is not
//    compared; a dihedral is printed, not compared.
// 2. The fixed set (tools/reference/generator-set.json, 100 SMILES): every entry must come out as locked, either drawn
//    (stereo kept and the geometry audit passed, both inside generate()) with the locked count of stereo elements
//    checked, or refused with a reason that contains the locked words. The pass and refusal counts are locked too.
// 3. Same seed, same coordinates: every drawn entry is generated a second time and must give identical coordinates.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generate, register, Refused } from '../src/generate.js';
import { heavyMappings, kabschRMSD, distance, angleAt, dihedral, COVALENT } from '../src/geometry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ARGS = process.argv.slice(2);
const only = ARGS.find(a => a === '--reference' || a === '--set');
register(readFileSync(ROOT + 'vendor/openchemlib/resources.json', 'utf8'));
export const BOND_TOL = 0.05, ANGLE_TOL = 3, SEED = 42;
export const REFERENCE_SMILES = { water: 'O', ammonia: 'N', methane: 'C', 'carbon dioxide': 'O=C=O', ethanol: 'CCO' };
let failures = 0;
const fail = t => { failures++; console.log(`FAIL ${t}`); };

/** The CCCBDB molecule as a model, bonded where two atoms are within 1.2 x the sum of their single-bond radii. */
function referenceModel(m) {
  const atoms = m.atoms.map(a => ({ el: a.el, x: a.xyz[0], y: a.xyz[1], z: a.xyz[2] })), bonds = [];
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    if (distance(atoms[i], atoms[j]) <= 1.2 * (COVALENT[atoms[i].el][0] + COVALENT[atoms[j].el][0])) bonds.push({ a: i, b: j, order: 1 });
  }
  return { atoms, bonds };
}

if (only !== '--set') {
  const geo = JSON.parse(readFileSync(ROOT + 'tools/reference/geometry.json', 'utf8'));
  console.log(`== 1. against experiment (CCCBDB, ${Object.keys(REFERENCE_SMILES).length} molecules, seed ${SEED}; limits ${BOND_TOL} Å and ${ANGLE_TOL}°)`);
  let worstBond = 0, worstAngle = 0;
  for (const [key, smiles] of Object.entries(REFERENCE_SMILES)) {
    const ref = referenceModel(geo.molecules[key]);
    let got;
    try { got = generate({ smiles, seed: SEED, forceField: 'MMFF94s' }).model; } catch (err) {
      if (!(err instanceof Refused)) throw err;
      // a refusal is not a wrong answer on the page, but the gate asks for the geometry: it is a failure here, with the reason
      fail(`${key} (${smiles}): the generator refuses it, so its geometry cannot be compared with experiment: ${err.reason}`);
      continue;
    }
    const { maps } = heavyMappings(ref, got, 20000, () => true);
    if (!maps.length) { fail(`${key}: the generated ${smiles} has other atoms or bonds than CCCBDB's`); continue; }
    const P = ref.atoms.map(a => [a.x, a.y, a.z]);
    const best = maps.map(map => ({ map, rmsd: kabschRMSD(P, map.map(i => [got.atoms[i].x, got.atoms[i].y, got.atoms[i].z])) })).sort((p, q) => p.rmsd - q.rmsd)[0];
    const at = k => got.atoms[best.map[k - 1]];
    let wb = 0, wa = 0;
    const rows = [];
    for (const c of geo.molecules[key].coordinates) {
      if (c.atoms.includes(255)) { rows.push(`${c.name} ${c.value}: not compared (a point on a symmetry axis)`); continue; }
      const want = +c.value;
      if (c.name[0] === 'r') {
        const v = distance(at(c.atoms[0]), at(c.atoms[1])), d = v - want;
        wb = Math.max(wb, Math.abs(d));
        rows.push(`${c.name} ${want} Å, generated ${v.toFixed(3)} Å, ${d >= 0 ? '+' : ''}${d.toFixed(3)}`);
        if (Math.abs(d) > BOND_TOL) fail(`${key} ${c.name} (${c.comment || 'CCCBDB'}): ${v.toFixed(3)} Å against ${want} Å, off by ${Math.abs(d).toFixed(3)} > ${BOND_TOL}`);
      } else if (c.name[0] === 'a') {
        const v = angleAt(at(c.atoms[0]), at(c.atoms[1]), at(c.atoms[2])), d = v - want;
        wa = Math.max(wa, Math.abs(d));
        rows.push(`${c.name} ${want}°, generated ${v.toFixed(2)}°, ${d >= 0 ? '+' : ''}${d.toFixed(2)}`);
        if (Math.abs(d) > ANGLE_TOL) fail(`${key} ${c.name}: ${v.toFixed(2)}° against ${want}°, off by ${Math.abs(d).toFixed(2)} > ${ANGLE_TOL}`);
      } else if (c.name[0] === 'd') {
        rows.push(`${c.name} ${want}°, generated ${dihedral(...c.atoms.map(at)).toFixed(1)}° (printed, not compared)`);
      }
    }
    if (key === 'ethanol') rows.push(`H-O-C-C torsion: CCCBDB ${dihedral(...[4, 3, 2, 1].map(k => ref.atoms[k - 1])).toFixed(1)}°, generated ${dihedral(...[4, 3, 2, 1].map(at)).toFixed(1)}°`);
    worstBond = Math.max(worstBond, wb); worstAngle = Math.max(worstAngle, wa);
    console.log(`${key} (${smiles}): worst bond ${wb.toFixed(3)} Å, worst angle ${wa.toFixed(2)}°, all-atom RMSD to CCCBDB ${best.rmsd.toFixed(3)} Å`);
    for (const r of rows) console.log(`    ${r}`);
  }
  console.log(`-- worst over all: bond ${worstBond.toFixed(3)} Å, angle ${worstAngle.toFixed(2)}°`);
}

if (only !== '--reference') {
  const path = ROOT + 'tools/reference/generator-set.json';
  const set = JSON.parse(readFileSync(path, 'utf8'));
  console.log(`== 2. the fixed set (${set.entries.length} SMILES, seed ${set.seed}) and 3. same seed, same coordinates`);
  const got = { pass: 0, refused: 0 }, reasons = {};
  const t0 = Date.now();
  for (const e of set.entries) {
    let out;
    const t = Date.now();
    try {
      const r = generate({ smiles: e.smiles, seed: set.seed, forceField: 'MMFF94s' });
      out = { outcome: 'pass', stereo: r.stereo.checked, undef: r.stereo.undefined.length, converged: r.converged, worst: r.audit.worst, model: r.model };
    } catch (err) {
      if (!(err instanceof Refused)) { fail(`${e.name} (${e.smiles}): crashed: ${err.stack}`); continue; }
      out = { outcome: 'refused', reason: err.reason };
    }
    const ms = Date.now() - t;
    got[out.outcome]++;
    if (out.outcome === 'refused') { const k = e.reasonKey || out.reason.slice(0, 40); reasons[k] = (reasons[k] || 0) + 1; }
    const line = out.outcome === 'pass'
      ? `pass  ${e.name}: stereo ${out.stereo} kept${out.undef ? `, ${out.undef} unspecified` : ''}, ${out.converged ? 'converged' : 'NOT converged'}, worst bond ${out.worst.bond.toFixed(3)} Å angle ${out.worst.angle.toFixed(1)}° ring ${out.worst.ring.toFixed(1)}° overlap ${(out.worst.clash * 100).toFixed(0)}% (${ms} ms)`
      : `refused  ${e.name}: ${out.reason} (${ms} ms)`;
    console.log(line);
    if (ARGS.includes('--lock')) { e.expect = out.outcome; if (out.outcome === 'pass') { e.stereo = out.stereo; delete e.reason; } else { e.reason = e.reason && out.reason.includes(e.reason) ? e.reason : out.reason.split(':')[0]; delete e.stereo; } continue; }
    if (out.outcome !== e.expect) fail(`${e.name} (${e.smiles}): ${out.outcome}, locked as ${e.expect}${out.reason ? `: ${out.reason}` : ''}`);
    else if (out.outcome === 'pass' && out.stereo !== e.stereo) fail(`${e.name}: ${out.stereo} stereo elements checked, locked as ${e.stereo}`);
    else if (out.outcome === 'refused' && !out.reason.includes(e.reason)) fail(`${e.name}: refused for "${out.reason}", locked reason "${e.reason}"`);
    if (out.outcome === 'pass') {
      const again = generate({ smiles: e.smiles, seed: set.seed, forceField: 'MMFF94s' }).model;
      const same = again.atoms.length === out.model.atoms.length && again.atoms.every((a, i) => a.x === out.model.atoms[i].x && a.y === out.model.atoms[i].y && a.z === out.model.atoms[i].z);
      if (!same) fail(`${e.name}: the same seed gave different coordinates`);
    }
  }
  if (ARGS.includes('--lock')) {
    set.counts = { pass: got.pass, refused: got.refused };
    writeFileSync(path, JSON.stringify(set, null, 1) + '\n');
    console.log(`locked: ${got.pass} drawn, ${got.refused} refused`);
  } else {
    if (got.pass !== set.counts.pass || got.refused !== set.counts.refused) fail(`counts: ${got.pass} drawn and ${got.refused} refused; locked ${set.counts.pass} and ${set.counts.refused}`);
    console.log(`-- ${got.pass} drawn (stereo kept, audit passed, same coordinates twice), ${got.refused} refused with their reasons, in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}

if (failures) { console.log(`GENERATOR FAIL: ${failures} failure${failures === 1 ? '' : 's'}`); process.exit(1); }
console.log('GENERATOR OK');
