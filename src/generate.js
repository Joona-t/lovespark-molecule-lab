// The 3D structure generator: SMILES or a molfile in, one MMFF94s-minimised conformer out, or a refusal with its reason.
// It runs inside src/generate-worker.js in the page, and under node in tests/generate.test.mjs and tools/check_generator.mjs,
// with the same vendored OpenChemLib build (vendor/openchemlib/openchemlib.js, 9.26.0). The checks it applies (stereo,
// audit) are the pure functions of src/geometry.js.
import * as OCL from '../vendor/openchemlib/openchemlib.js';
import { audit, compareStereo } from './geometry.js';

const { Molecule, ConformerGenerator, ForceFieldMMFF94 } = OCL;
export const OCL_VERSION = OCL.version;

/** The elements the generator takes: PubChem3D's organic set (research/RESEARCH-generator.md), which MMFF94 types. */
export const ELEMENTS = new Set(['H', 'C', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'Br', 'I']);
/** Above this many heavy atoms the generator refuses rather than keep the page waiting (PubChem3D's own limit is 50). */
export const HEAVY_MAX = 100;
export const MAX_ITERS = 4000;                                      // OpenChemLib's default maximum of minimiser iterations
const RETRIES = 3;                                                  // nudged restarts after a failed line search (exactly linear groups)
/**
 * The cross-check between OpenChemLib's two parameter sets: a bond that minimisation moves more than this (angstrom) from
 * the length the conformer generator's own bond table gave it means the force field and the generator disagree about
 * what the bond is, and the structure is refused. Kept as a second guard after the fix of BUG-106 (patch OCL-1 in
 * vendor/openchemlib/PATCHES.md: carbon dioxide's oxygens were typed as carboxylate oxygens, so C=O took 1.405 A).
 * What it still refuses: bonds MMFF94 has no parameter for (CS2's C=S, SO2's S=O, N2, cyanogen's central C-C), whose
 * length MMFF94's empirical rule estimates from the two elements alone, as a single bond (1.798, 1.658, 1.460, 1.551 A;
 * RDKit's implementation of the rule leaves bond order out the same way), and two strained cages whose generated
 * fragment had a bond far from MMFF's (bicyclo[1.1.1]pentane, tetrahedrane). The largest legitimate move seen in the
 * fixed set was methyl azide's N=N, 0.094 A. Bonds to hydrogen are not compared (see bondLengths).
 */
export const BOND_SHIFT = 0.15;
// bonds between two heavy atoms only: the generator places hydrogens at rough lengths (0.92 to 0.95 A for C-H in aspirin
// and testosterone) that minimisation corrects to about 1.09 A, as it should
const bondLengths = mol => Array.from({ length: mol.getAllBonds() }, (_, b) => {
  const i = mol.getBondAtom(0, b), j = mol.getBondAtom(1, b);
  if (mol.getAtomicNo(i) === 1 || mol.getAtomicNo(j) === 1) return 0;
  return Math.hypot(mol.getAtomX(i) - mol.getAtomX(j), mol.getAtomY(i) - mol.getAtomY(j), mol.getAtomZ(i) - mol.getAtomZ(j));
});

/** A refusal: generation stopped, with the reason a person reads. */
export class Refused extends Error { constructor(reason) { super(reason); this.name = 'Refused'; this.reason = reason; } }

let registered = false;
/** OpenChemLib's torsion and force-field tables, registered once: a JSON string or object (resources.json). */
export function register(resources) { if (!registered) { OCL.Resources.register(resources); registered = true; } }
export const isRegistered = () => registered;

/** A small seeded generator of numbers in [0, 1) (mulberry32), so a nudge is the same for the same seed. */
function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * The stereo a molecule specifies: { atoms: { index: 'R' | 'S' | 'cis-1' | 'cis-2' | '?' }, bonds: { 'a-b': 'E' | 'Z' | '?' } }
 * over its heavy atoms. 'R'/'S' are Cahn-Ingold-Prelog labels; 'cis-1'/'cis-2' the parity OpenChemLib gives a
 * pseudo-asymmetric ring centre (cis or trans 1,4-substitution, which has no R/S); '?' a centre or double bond that is a
 * stereo element but whose configuration is not specified.
 */
export function stereoOf(mol) {
  mol.ensureHelperArrays(Molecule.cHelperCIP);
  const atoms = {}, bonds = {};
  for (let i = 0; i < mol.getAtoms(); i++) {
    const parity = mol.getAtomParity(i);
    if (mol.isAtomStereoCenter(i)) {
      const cip = mol.getAtomCIPParity(i);
      atoms[i] = parity === Molecule.cAtomParityUnknown ? '?' : cip === Molecule.cAtomCIPParityRorM ? 'R' : cip === Molecule.cAtomCIPParitySorP ? 'S' : `p${parity}`;
    } else if (mol.isAtomParityPseudo(i) && (parity === Molecule.cAtomParity1 || parity === Molecule.cAtomParity2)) atoms[i] = `cis-${parity}`;
  }
  for (let b = 0; b < mol.getBonds(); b++) {
    const parity = mol.getBondParity(b);
    if (parity === Molecule.cBondParityNone) continue;
    const key = `${mol.getBondAtom(0, b)}-${mol.getBondAtom(1, b)}`, cip = mol.getBondCIPParity(b);
    bonds[key] = parity === Molecule.cBondParityUnknown ? '?' : cip === Molecule.cBondCIPParityEorP ? 'E' : cip === Molecule.cBondCIPParityZorM ? 'Z' : `p${parity}`;
  }
  return { atoms, bonds };
}

/**
 * The stereo read from a molecule's 3D coordinates alone: the molecule is written as a molfile (coordinates only carry the
 * configuration there) and read back, so OpenChemLib perceives every parity from the coordinates. tests/generate.test.mjs
 * proves it reads the coordinates: the mirror image of a drawing reads as the other enantiomer.
 */
export const stereoFrom3D = mol => stereoOf(Molecule.fromMolfile(mol.toMolfile()));

/** Read the input: { smiles } or { molfile }. Throws Refused with the reason when it cannot be used. */
export function readInput(input) {
  let mol;
  try {
    if (typeof input.smiles === 'string') mol = Molecule.fromSmiles(input.smiles);
    else if (typeof input.molfile === 'string') { mol = Molecule.fromMolfile(input.molfile); mol.removeExplicitHydrogens(); }
    else throw new Refused('Nothing to generate from.');
    // validate() checks valences, then that the charges add up to zero; an ion is a structure too, so only the second is let pass
    try { mol.validate(); } catch (err) { if (!/unbalanced atom charge/.test(String(err?.message || err))) throw err; }
  } catch (err) {
    if (err instanceof Refused) throw err;
    const why = String(err?.message || err).replace(/^[\w$]+:\s*/, '').replace(/^SmilesParser:\s*/, '');
    throw new Refused(`This is not a structure OpenChemLib can read: ${why}.`);
  }
  return mol;
}

/** The checks before any coordinates are made: elements, radicals, pieces, size. Throws Refused. */
export function screen(mol) {
  const heavy = mol.getAtoms();
  if (!heavy) throw new Refused('There are no atoms to place.');
  const outside = new Set();
  for (let i = 0; i < mol.getAllAtoms(); i++) if (!ELEMENTS.has(mol.getAtomLabel(i))) outside.add(mol.getAtomLabel(i));
  if (outside.size) throw new Refused(`${[...outside].join(', ')} ${outside.size === 1 ? 'is' : 'are'} outside what the generator handles: MMFF94 is parameterised for organic molecules (H, C, N, O, F, Si, P, S, Cl, Br, I). Metals and salts are drawn from crystal data or PubChem's records instead; nothing was guessed.`);
  for (let i = 0; i < mol.getAllAtoms(); i++) if (mol.getAtomRadical(i)) throw new Refused(`Atom ${mol.getAtomLabel(i)}${i + 1} carries an unpaired electron (a radical): MMFF94 has no parameters for radicals, so no geometry is drawn.`);
  const pieces = mol.getFragments().length;
  if (pieces > 1) throw new Refused(`This is ${pieces} separate pieces. One generated conformer cannot say where separate pieces sit relative to each other, so it is not drawn; generate each piece on its own.`);
  if (heavy > HEAVY_MAX) throw new Refused(`It has ${heavy} heavy atoms; the generator stops at ${HEAVY_MAX} so the page stays responsive (PubChem's own 3D limit is 50).`);
}

/** The model the page draws: atoms with charges and isotope labels, bonds with order and an aromatic flag. */
export function modelOf(mol) {
  mol.ensureHelperArrays(Molecule.cHelperRings);
  const atoms = [], bonds = [];
  for (let i = 0; i < mol.getAllAtoms(); i++) {
    const a = { el: mol.getAtomLabel(i), x: mol.getAtomX(i), y: mol.getAtomY(i), z: mol.getAtomZ(i), q: mol.getAtomCharge(i) };
    if (mol.getAtomMass(i)) a.iso = mol.getAtomMass(i);
    atoms.push(a);
  }
  for (let b = 0; b < mol.getAllBonds(); b++) {
    const bond = { a: mol.getBondAtom(0, b), b: mol.getBondAtom(1, b), order: mol.getBondOrder(b) };
    if (mol.isAromaticBond(b)) bond.arom = true;
    bonds.push(bond);
  }
  return { atoms, bonds };
}

/** MMFF energy of the molecule's present coordinates, in kcal/mol, from a fresh force field (never a minimiser's cache). */
const energyOf = (mol, table) => new ForceFieldMMFF94(mol, table).getTotalEnergy();

/**
 * Generate one conformer. req: { smiles | molfile, seed, forceField: 'MMFF94s', maxIters }. Returns the result or throws
 * Refused. The result: { model, smiles, seed, forceField, energy, converged, minimised, attempts, iterationsCap, stereo,
 * audit, method, versions, heavy }.
 */
export function generate(req) {
  if (!registered) throw new Error('OpenChemLib resources are not registered');
  const seed = Number.isInteger(req.seed) && req.seed >= 0 ? req.seed : 42;
  const table = req.forceField || 'MMFF94s', maxIters = Math.min(Math.max(1, req.maxIters || MAX_ITERS), 20000);
  if (!['MMFF94', 'MMFF94s'].includes(table)) throw new Refused(`Unknown force field ${table}.`);
  const mol = readInput(req);
  screen(mol);
  const smiles = mol.toIsomericSmiles();
  const wanted = stereoOf(mol);
  const heavy = mol.getAtoms();
  const conf = new ConformerGenerator(seed).getOneConformerAsMolecule(mol);
  if (!conf) throw new Refused('OpenChemLib found no collision-free arrangement of this structure (it tries 400 sets of torsion angles). Nothing is drawn.');
  // MMFF94 atom typing: an atom it cannot type is refused, never drawn with the generator's unminimised guess
  let ff;
  try { ff = new ForceFieldMMFF94(conf, table); } catch (err) {
    throw new Refused(`MMFF94 cannot type every atom here (${String(err?.message || err).replace(/^[\w$]+:\s*/, '')}), so the geometry cannot be minimised and is not drawn.`);
  }
  // the minimiser writes coordinates back only when it converges (return code 0). A failed line search (2) happens when
  // a group starts exactly linear; the start is then nudged by up to 0.02 A per axis, from the seed, and tried again
  const before = bondLengths(conf);
  const nudge = random(seed ^ 0x5eed);
  let rc = ff.minimise({ maxIts: maxIters }), attempts = 1;
  while (rc === 2 && attempts <= RETRIES) {
    for (let i = 0; i < conf.getAllAtoms(); i++) {
      conf.setAtomX(i, conf.getAtomX(i) + (nudge() - 0.5) * 0.04); conf.setAtomY(i, conf.getAtomY(i) + (nudge() - 0.5) * 0.04); conf.setAtomZ(i, conf.getAtomZ(i) + (nudge() - 0.5) * 0.04);
    }
    ff = new ForceFieldMMFF94(conf, table);
    rc = ff.minimise({ maxIts: maxIters });
    attempts++;
  }
  const converged = rc === 0;
  const moved = bondLengths(conf).map((d, b) => ({ b, d, shift: Math.abs(d - before[b]) })).sort((p, q) => q.shift - p.shift)[0];
  if (moved && moved.shift > BOND_SHIFT) {
    const i = conf.getBondAtom(0, moved.b), j = conf.getBondAtom(1, moved.b);
    throw new Refused(`MMFF94s and OpenChemLib's own bond table disagree about the bond ${conf.getAtomLabel(i)}${i + 1}–${conf.getAtomLabel(j)}${j + 1}: minimisation moved it from ${before[moved.b].toFixed(3)} Å to ${moved.d.toFixed(3)} Å. MMFF94 most likely has no parameter for this bond (it then estimates one from the two elements alone, as a single bond) or has typed an atom wrongly, so the shape is not drawn.`);
  }
  const energy = energyOf(conf, table);
  const drawn = stereoFrom3D(conf);
  const stereo = compareStereo(wanted, drawn);
  if (!stereo.ok) {
    const m = stereo.mismatches[0];
    throw new Refused(`The 3D shape does not keep the input's stereochemistry: ${m.kind === 'atom' ? `atom ${mol.getAtomLabel(+m.where)}${+m.where + 1}` : `double bond ${m.where.split('-').map(i => `${mol.getAtomLabel(+i)}${+i + 1}`).join('=')}`} should be ${m.want} and came out ${m.got ?? 'without a configuration'}. Nothing is drawn.`);
  }
  const model = modelOf(conf);
  const report = audit(model);
  if (!report.ok) throw new Refused(`The geometry audit failed, so the shape is not drawn: ${report.problems.slice(0, 3).join('; ')}${report.problems.length > 3 ? `; and ${report.problems.length - 3} more` : ''}.`);
  return {
    model, smiles, seed, forceField: table, energy, converged, minimised: converged, attempts, iterationsCap: maxIters,
    stereo: { checked: stereo.checked, undefined: stereo.undefined.map(u => ({ ...u, label: u.kind === 'atom' ? `${mol.getAtomLabel(+u.where)}${+u.where + 1}` : u.where.split('-').map(i => `${mol.getAtomLabel(+i)}${+i + 1}`).join('=') })) },
    audit: { bonds: report.bonds, angles: report.angles, rings: report.rings, worst: report.worst },
    method: 'OpenChemLib conformer generator (rigid fragments joined at rotatable bonds, torsions from Crystallography Open Database statistics), then MMFF94s minimisation',
    versions: { openchemlib: OCL_VERSION }, heavy,
  };
}

/** The isomeric SMILES of a molfile's structure (stereo read from its coordinates), for "Generate here". Throws Refused. */
export function smilesOfMolfile(molfile) {
  const mol = readInput({ molfile });
  screen(mol);
  return mol.toIsomericSmiles();
}
