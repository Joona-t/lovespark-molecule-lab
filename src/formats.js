// Structure files in and out (0.6.0). Pure functions (no page, no OpenChemLib, no network), so tests/formats.test.mjs runs
// them under node. Everything is read and written in this browser; nothing is uploaded.
//
// Read:  MOL and SDF, V2000 and V3000 (the first record; the rest counted), XYZ (bonds perceived from covalent radii), PDB
//        (ATOM and HETATM, CONECT; the first model). A file that cannot be read is refused with FormatError, whose message
//        names the line and the reason.
// Write: MOL (V2000, or V3000 past 999 atoms or bonds), SDF, XYZ, PDB, and input files for ORCA, Gaussian, Psi4 and
//        NWChem. Every file carries a provenance comment in the format's own comment syntax. The syntax each writer follows
//        is cited in docs/EXPORT-FORMATS.md.
// A model is { atoms: [{ el, x, y, z, q?, iso?, rad? }], bonds: [{ a, b, order }] }, coordinates in angstrom (as chem.js).
import { checkModel, BadRecord } from './chem.js';
import { COVALENT, distance } from './geometry.js';

export const SYMBOLS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc ' +
  'Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac ' +
  'Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ');
const KNOWN = new Set(SYMBOLS);
export const atomicNumber = el => SYMBOLS.indexOf(el) + 1;
/** The most atoms an imported file may have: the lab's limit on what it draws (chem.js FORMULA_LIMITS.atoms). */
export const IMPORT_MAX = 10000;
/** The largest file read at all (bytes of text): a structure of IMPORT_MAX atoms is far smaller. */
export const FILE_MAX = 20 * 1024 * 1024;
/** XYZ and PDB without CONECT: two atoms are bonded when closer than this times the sum of their single-bond covalent radii. */
export const BOND_FACTOR = 1.2;
export const MOLSTAR = 'https://molstar.org/viewer/';

/** A file that cannot be read: line (1-based, or null when the whole file is at fault) and the reason, said as it is. */
export class FormatError extends Error {
  constructor(line, reason) { super(line ? `Line ${line}: ${reason}` : reason); this.name = 'FormatError'; this.line = line; this.reason = reason; }
}
const tooBig = (n, what) => new FormatError(null, `The file has ${n.toLocaleString('en')} atoms, more than the ${IMPORT_MAX.toLocaleString('en')} the lab draws. ${what === 'pdb' ? 'For proteins and large complexes use Mol*' : 'For something this large use Mol*'} (${MOLSTAR}), which is made for them.`);

/** The number of the last line with anything on it (1-based): where a file that stops too early stops. */
const lastLine = lines => { let i = lines.length; while (i > 1 && !lines[i - 1].trim()) i--; return i; };
// a number field: blank or junk is NaN (never 0, which is what +'' would give)
const num = s => (/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(s) ? +s : NaN);
const int = s => (/^\s*[-+]?\d+\s*$/.test(s) ? parseInt(s, 10) : NaN);
/** An element symbol as written in a file ("CL", "cl", "Cl") in the lab's spelling, or null. */
export function symbol(raw) {
  const t = String(raw).trim();
  if (!/^[A-Za-z]{1,3}$/.test(t)) return null;
  const s = t[0].toUpperCase() + t.slice(1).toLowerCase();
  return KNOWN.has(s) ? s : null;
}
/** checkModel's verdict as a FormatError (it checks positions, bonds to atoms that are there, the same pair twice). */
function checked(model) {
  try { return checkModel(model, KNOWN); } catch (err) { if (err instanceof BadRecord) throw new FormatError(null, `The structure cannot be drawn: ${err.message}.`); throw err; }
}

// ------------------------------------------------------------------ reading

/** Which reader a file needs: from its name's extension, else from its first lines. Returns 'mol', 'xyz' or 'pdb'. */
export function detectFormat(name, text) {
  const ext = (/\.([A-Za-z0-9]+)$/.exec(String(name)) || [])[1]?.toLowerCase();
  if (['mol', 'sdf', 'sd', 'mdl'].includes(ext)) return 'mol';
  if (ext === 'xyz') return 'xyz';
  if (['pdb', 'ent'].includes(ext)) return 'pdb';
  const lines = String(text).split(/\r?\n/, 8);
  if (/V[23]000/.test(lines[3] || '')) return 'mol';
  if (/^\s*\d+\s*$/.test(lines[0] || '')) return 'xyz';
  if (lines.some(l => /^(ATOM  |HETATM|HEADER|COMPND|REMARK|CRYST1)/.test(l))) return 'pdb';
  throw new FormatError(1, 'this is not a MOL, SDF, XYZ or PDB file the lab can read (name the file .mol, .sdf, .xyz or .pdb if it is one).');
}

/**
 * Read a structure file. Returns { model, format, notes: [text], records?, bondsPerceived, title }. notes say what the
 * reader decided (a record kept, a model or alternate location left out, bonds perceived). Throws FormatError.
 */
export function readStructure(name, text) {
  if (typeof text !== 'string') throw new FormatError(null, 'The file is not text.');
  if (text.length > FILE_MAX) throw new FormatError(null, `The file is ${(text.length / 1048576).toFixed(0)} MB, more than the ${FILE_MAX / 1048576} MB the lab reads.`);
  if (!text.trim()) throw new FormatError(1, 'the file is empty.');
  const format = detectFormat(name, text);
  const out = format === 'mol' ? parseMolfile(text) : format === 'xyz' ? parseXYZ(text) : parsePDB(text);
  // a molfile says whether it is a drawing: its program line's dimensional code (columns 21-22) is 2D. A planar molecule
  // in a 3D file (benzene in the xy plane) has every z at 0 too, so that alone is not refused; it is said
  const code = format === 'mol' ? (text.split(/\r?\n/, 2)[1] || '').slice(20, 22) : '3D';
  if (code === '2D') throw new FormatError(2, 'the file marks itself as a flat (2D) drawing, not a 3D structure. Type its SMILES to generate a 3D shape.');
  if (out.model.atoms.length > 2 && out.model.atoms.every(a => a.z === 0)) out.notes.push('Every z coordinate is 0: the atoms lie in one plane. If the file is a flat drawing rather than a planar molecule, this is not its 3D shape.');
  return { ...out, format };
}

/** MOL or SDF, V2000 or V3000: the first record. */
export function parseMolfile(text) {
  const lines = text.split(/\r?\n/);
  // an SDF is records ended by $$$$; the first is read, and the others are counted for the note
  const ends = [];
  lines.forEach((l, i) => { if (/^\$\$\$\$\s*$/.test(l)) ends.push(i); });
  const after = ends.length ? lines.slice(ends[ends.length - 1] + 1).join('\n') : '';
  const records = ends.length ? ends.length + (after.trim() ? 1 : 0) : 1;
  const counts = lines[3];
  if (counts == null) throw new FormatError(lines.length + 1, 'the file ends before its counts line (line 4).');
  const notes = [];
  if (records > 1) notes.push(`The file holds ${records} records; the first is shown.`);
  const title = lines[0].trim();
  let model;
  if (/V3000/.test(counts)) model = parseV3000(lines);
  else if (/V2000/.test(counts) || /^\s*\d+\s*\d+/.test(counts)) model = parseV2000(lines);
  else throw new FormatError(4, 'the counts line names neither V2000 nor V3000.');
  return { model: checked(model), notes, records, bondsPerceived: false, title };
}

const CHARGE_CODE = { 0: 0, 1: 3, 2: 2, 3: 1, 4: 0, 5: -1, 6: -2, 7: -3 };
function parseV2000(lines) {
  const c = lines[3], na = int(c.slice(0, 3)), nb = int(c.slice(3, 6));
  if (!(na >= 1)) throw new FormatError(4, `the counts line gives ${Number.isNaN(na) ? 'no number' : na} atoms.`);
  if (!(nb >= 0)) throw new FormatError(4, 'the counts line gives no number of bonds.');
  if (na > IMPORT_MAX) throw tooBig(na, 'mol');
  const atoms = [], bonds = [];
  for (let i = 0; i < na; i++) {
    const n = 5 + i, l = lines[4 + i];
    if (l == null || /^M {2}END/.test(l)) throw new FormatError(n, `the file ends before atom ${i + 1} of ${na}.`);
    const x = num(l.slice(0, 10)), y = num(l.slice(10, 20)), z = num(l.slice(20, 30));
    if (![x, y, z].every(Number.isFinite)) throw new FormatError(n, `atom ${i + 1} has no usable coordinates (columns 1 to 30).`);
    const el = symbol(l.slice(31, 34));
    if (!el) throw new FormatError(n, `atom ${i + 1} has the element "${l.slice(31, 34).trim()}", which is not an element symbol.`);
    const code = int(l.slice(36, 39) || '0');
    const a = { el, x, y, z, q: CHARGE_CODE[code] ?? 0 };
    if (code === 4) a.rad = 2;
    atoms.push(a);
  }
  for (let i = 0; i < nb; i++) {
    const n = 5 + na + i, l = lines[4 + na + i];
    if (l == null || /^M {2}END/.test(l)) throw new FormatError(n, `the file ends before bond ${i + 1} of ${nb}.`);
    const a = int(l.slice(0, 3)), b = int(l.slice(3, 6)), order = int(l.slice(6, 9));
    if (!(a >= 1 && a <= na && b >= 1 && b <= na)) throw new FormatError(n, `bond ${i + 1} joins atoms ${a} and ${b}; the file has atoms 1 to ${na}.`);
    if (a === b) throw new FormatError(n, `bond ${i + 1} joins atom ${a} to itself.`);
    if (!(order >= 1 && order <= 4)) throw new FormatError(n, `bond ${i + 1} has type ${Number.isNaN(order) ? 'blank' : order}; the lab reads single, double, triple and aromatic bonds (1 to 4), not query bonds.`);
    bonds.push({ a: a - 1, b: b - 1, order });
  }
  // properties: M  CHG, M  ISO, M  RAD (each: a count, then atom and value pairs); they replace the atom lines' old charges
  const FIELD = { 'M  CHG': 'q', 'M  ISO': 'iso', 'M  RAD': 'rad' }, seen = new Set();
  let end = -1;
  for (let i = 4 + na + nb; i < lines.length; i++) {
    const l = lines[i];
    if (/^M {2}END/.test(l)) { end = i; break; }
    if (/^\$\$\$\$/.test(l)) break;
    const field = FIELD[l.slice(0, 6)];
    if (!field) continue;
    const t = l.slice(6).trim().split(/\s+/).map(v => int(v));
    const k = t[0];
    if (!(k >= 1 && k <= 8) || t.length < 1 + 2 * k || t.some(Number.isNaN)) throw new FormatError(i + 1, `the ${l.slice(0, 6)} line is malformed (a count from 1 to 8, then that many atom and value pairs).`);
    if (field === 'q' && !seen.has('q')) { for (const a of atoms) a.q = 0; seen.add('q'); }
    for (let p = 0; p < k; p++) {
      const at = t[1 + 2 * p], v = t[2 + 2 * p];
      if (!(at >= 1 && at <= na)) throw new FormatError(i + 1, `${l.slice(0, 6)} names atom ${at}; the file has atoms 1 to ${na}.`);
      if (field === 'iso' && !(v >= 1 && v <= 400)) throw new FormatError(i + 1, `M  ISO gives atom ${at} the mass number ${v}.`);
      atoms[at - 1][field] = v;
    }
  }
  if (end < 0) throw new FormatError(lastLine(lines), 'the record has no "M  END" line: the file is cut short or not a molfile.');
  for (const a of atoms) if (a.rad === 0) delete a.rad;
  return { atoms, bonds };
}

function parseV3000(lines) {
  // V3000 lines start "M  V30 "; a line ending in "-" continues on the next (CTfile formats, V3000 "Continuation")
  const body = [];
  let begun = false, end = -1;
  for (let i = 4; i < lines.length; i++) {
    const l = lines[i];
    if (/^M {2}END/.test(l)) { end = i; break; }
    if (/^\$\$\$\$/.test(l)) break;
    if (!l.startsWith('M  V30 ')) { if (!l.trim()) continue; if (/^M {2}/.test(l)) continue; throw new FormatError(i + 1, 'a V3000 molfile line must start with "M  V30".'); }
    let t = l.slice(7), at = i;
    while (t.endsWith('-') && i + 1 < lines.length && lines[i + 1].startsWith('M  V30 ')) { i++; t = t.slice(0, -1) + lines[i].slice(7); }
    body.push({ t: t.trim(), line: at + 1 });
    begun = true;
  }
  if (!begun) throw new FormatError(5, 'the V3000 record has no "M  V30" lines.');
  if (end < 0) throw new FormatError(lastLine(lines), 'the record has no "M  END" line: the file is cut short or not a molfile.');
  const countsAt = body.find(b => /^COUNTS\b/.test(b.t));
  if (!countsAt) throw new FormatError(body[0].line, 'the V3000 record has no COUNTS line.');
  const ct = countsAt.t.split(/\s+/), na = int(ct[1]), nb = int(ct[2]);
  if (!(na >= 1)) throw new FormatError(countsAt.line, `COUNTS gives ${Number.isNaN(na) ? 'no number' : na} atoms.`);
  if (!(nb >= 0)) throw new FormatError(countsAt.line, 'COUNTS gives no number of bonds.');
  if (na > IMPORT_MAX) throw tooBig(na, 'mol');
  const block = name => {
    const s = body.findIndex(b => b.t === `BEGIN ${name}`);
    if (s < 0) return null;
    const e = body.findIndex((b, k) => k > s && b.t === `END ${name}`);
    if (e < 0) throw new FormatError(body[s].line, `BEGIN ${name} has no END ${name}.`);
    return body.slice(s + 1, e);
  };
  const atomLines = block('ATOM') || [], bondLines = block('BOND') || [];
  if (atomLines.length !== na) throw new FormatError(countsAt.line, `COUNTS gives ${na} atoms and the ATOM block has ${atomLines.length}.`);
  if (bondLines.length !== nb) throw new FormatError(countsAt.line, `COUNTS gives ${nb} bonds and the BOND block has ${bondLines.length}.`);
  const index = new Map(), atoms = [], bonds = [];
  for (const { t, line } of atomLines) {
    const f = t.match(/"[^"]*"|\([^)]*\)|\S+/g) || [];
    const id = int(f[0]), el = symbol(f[1] || ''), x = num(f[2] ?? ''), y = num(f[3] ?? ''), z = num(f[4] ?? '');
    if (!(id >= 1)) throw new FormatError(line, 'an atom has no index.');
    if (index.has(id)) throw new FormatError(line, `atom index ${id} is used twice.`);
    if (!el) throw new FormatError(line, `atom ${id} has the element "${f[1] ?? ''}", which is not an element symbol.`);
    if (![x, y, z].every(Number.isFinite)) throw new FormatError(line, `atom ${id} has no usable coordinates.`);
    const a = { el, x, y, z, q: 0 };
    for (const kv of f.slice(6)) {
      const m = /^(CHG|MASS|RAD)=(-?\d+)$/.exec(kv);
      if (!m) continue;
      if (m[1] === 'CHG') a.q = +m[2];
      else if (m[1] === 'MASS') { if (!(+m[2] >= 1 && +m[2] <= 400)) throw new FormatError(line, `atom ${id} has the mass number ${m[2]}.`); a.iso = +m[2]; }
      else if (+m[2]) a.rad = +m[2];
    }
    index.set(id, atoms.length); atoms.push(a);
  }
  for (const { t, line } of bondLines) {
    const f = t.split(/\s+/), id = int(f[0]), order = int(f[1] ?? ''), a = index.get(int(f[2] ?? '')), b = index.get(int(f[3] ?? ''));
    if (!(id >= 1)) throw new FormatError(line, 'a bond has no index.');
    if (a == null || b == null) throw new FormatError(line, `bond ${id} joins atoms ${f[2]} and ${f[3]}, which are not both in the ATOM block.`);
    if (a === b) throw new FormatError(line, `bond ${id} joins an atom to itself.`);
    if (!(order >= 1 && order <= 4)) throw new FormatError(line, `bond ${id} has type ${f[1] ?? 'blank'}; the lab reads single, double, triple and aromatic bonds (1 to 4), not query bonds.`);
    bonds.push({ a, b, order });
  }
  return { atoms, bonds };
}

/**
 * Bonds from distances, for files that carry none: two atoms are bonded when closer than BOND_FACTOR times the sum of
 * their single-bond covalent radii (Pyykko's, geometry.js COVALENT), every bond single. An element without a radius in
 * that table gets no bonds. only: the atoms to perceive (others are left alone). Returns { bonds, unknown: [element] }.
 */
export function perceiveBonds(atoms, only = null) {
  const bonds = [], unknown = new Set(), take = only ? [...only] : atoms.map((_, i) => i);
  // a grid of 3 A cells, so a large file is not compared atom with every atom
  const cell = 3, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (const i of take) {
    const a = atoms[i];
    if (!COVALENT[a.el]) { unknown.add(a.el); continue; }
    const k = key(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  for (const i of take) {
    const a = atoms[i];
    if (!COVALENT[a.el]) continue;
    const cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell), cz = Math.floor(a.z / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of grid.get(key(cx + dx, cy + dy, cz + dz)) || []) {
        if (j <= i) continue;
        const d = distance(a, atoms[j]);
        if (d >= 0.1 && d <= BOND_FACTOR * (COVALENT[a.el][0] + COVALENT[atoms[j].el][0])) bonds.push({ a: i, b: j, order: 1 });
      }
    }
  }
  bonds.sort((p, q) => p.a - q.a || p.b - q.b);
  return { bonds, unknown: [...unknown] };
}
const perceivedNote = unknown => `Bonds perceived from distances: two atoms closer than ${BOND_FACTOR} times the sum of their single-bond covalent radii (Pyykkö) are bonded, every bond single. The file gives no bond orders.${unknown.length ? ` No covalent radius for ${unknown.join(', ')} in this lab, so ${unknown.length === 1 ? 'its' : 'their'} bonds are not perceived.` : ''}`;

/** XYZ: a count line, a comment line, then one atom per line (element, x, y, z; extra columns are left out). */
export function parseXYZ(text) {
  const lines = text.split(/\r?\n/);
  const n = int(lines[0]);
  if (!(n >= 1)) throw new FormatError(1, 'the first line of an XYZ file is the number of atoms.');
  if (n > IMPORT_MAX) throw tooBig(n, 'xyz');
  const atoms = [], notes = [];
  for (let i = 0; i < n; i++) {
    const at = 3 + i, l = lines[2 + i];
    if (l == null || !l.trim()) throw new FormatError(at, `the file ends before atom ${i + 1} of ${n}.`);
    const f = l.trim().split(/\s+/);
    const el = symbol(f[0]);
    if (!el) throw new FormatError(at, `"${f[0].slice(0, 12)}" is not an element symbol.`);
    const x = num(f[1] ?? ''), y = num(f[2] ?? ''), z = num(f[3] ?? '');
    if (![x, y, z].every(Number.isFinite)) throw new FormatError(at, `atom ${i + 1} (${el}) has no usable x, y and z.`);
    atoms.push({ el, x, y, z, q: 0 });
  }
  const rest = lines.slice(2 + n).filter(l => l.trim()).length;
  if (rest) notes.push('The file goes on past its first frame; the first frame is shown.');
  const { bonds, unknown } = perceiveBonds(atoms);
  notes.push(perceivedNote(unknown));
  return { model: checked({ atoms, bonds }), notes, records: 1, bondsPerceived: true, title: (lines[1] || '').trim() };
}

/**
 * PDB: ATOM and HETATM records of the first model (wwPDB format 3.3 columns), the first alternate location of each atom,
 * CONECT records for bonds (a partner listed twice or three times from one atom is a double or triple bond, as Open
 * Babel and this lab write them). Atoms in no CONECT record get bonds perceived from distances (perceiveBonds).
 */
export function parsePDB(text) {
  const lines = text.split(/\r?\n/), atoms = [], serials = new Map(), notes = [];
  const all = new Set(lines.filter(x => /^(ATOM {2}|HETATM)/.test(x)).map(x => int(x.slice(6, 11))));
  let altSkipped = 0, done = false, records = 0, more = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], rec = l.slice(0, 6);
    if (rec === 'ENDMDL') { done = true; continue; }
    if (done) { if (rec === 'ATOM  ' || rec === 'HETATM') more = true; continue; }
    if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
    records++;
    if (records > IMPORT_MAX) throw tooBig(all.size, 'pdb');
    const alt = l[16] || ' ';
    if (alt !== ' ' && alt !== 'A') { altSkipped++; continue; }
    const serial = int(l.slice(6, 11)), x = num(l.slice(30, 38)), y = num(l.slice(38, 46)), z = num(l.slice(46, 54));
    if (Number.isNaN(serial)) throw new FormatError(i + 1, 'the atom serial number (columns 7 to 11) is not a number.');
    if (serials.has(serial)) throw new FormatError(i + 1, `atom serial number ${serial} is used twice.`);
    if (![x, y, z].every(Number.isFinite)) throw new FormatError(i + 1, `atom ${serial} has no usable coordinates (columns 31 to 54).`);
    // the element (columns 77-78); when blank, from the atom name (columns 13-14, letters only)
    let raw = l.slice(76, 78).trim(), fromName = false;
    if (!raw) { raw = l.slice(12, 14).replace(/[^A-Za-z]/g, ''); fromName = true; }
    let el = symbol(raw), iso;
    if (!el && fromName && raw.length === 2) el = symbol(raw[0]);
    if (raw.toUpperCase() === 'D') { el = 'H'; iso = 2; }
    if (!el) throw new FormatError(i + 1, `atom ${serial} has the element "${raw}", which is not an element symbol.`);
    const chg = /^(\d)([+-])$/.exec(l.slice(78, 80).trim());
    const a = { el, x, y, z, q: chg ? (chg[2] === '-' ? -1 : 1) * +chg[1] : 0 };
    if (iso) a.iso = iso;
    serials.set(serial, atoms.length); atoms.push(a);
  }
  if (!atoms.length) throw new FormatError(null, 'The file has no ATOM or HETATM records.');
  if (more) notes.push('The file holds more than one model; the first is shown.');
  if (altSkipped) notes.push(`${altSkipped} alternate location${altSkipped === 1 ? '' : 's'} left out; the first location of each atom is shown.`);
  // CONECT: atom, then up to four partners (columns 7-11, 12-16, 17-21, 22-26, 27-31)
  const count = new Map(), inConect = new Set();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.slice(0, 6) !== 'CONECT') continue;
    const from = int(l.slice(6, 11));
    if (Number.isNaN(from)) throw new FormatError(i + 1, 'CONECT has no atom serial number in columns 7 to 11.');
    if (!serials.has(from)) continue;                      // an atom of a later model or a left-out location
    for (let c = 11; c < 31; c += 5) {
      const f = l.slice(c, c + 5);
      if (!f.trim()) continue;
      const to = int(f);
      if (Number.isNaN(to)) throw new FormatError(i + 1, `CONECT has "${f.trim()}" where an atom serial number belongs (columns ${c + 1} to ${c + 5}).`);
      if (!serials.has(to)) { if (!all.has(to)) throw new FormatError(i + 1, `CONECT names atom ${to}, which is not in the file.`); continue; }
      const a = serials.get(from), b = serials.get(to);
      if (a === b) throw new FormatError(i + 1, `CONECT bonds atom ${from} to itself.`);
      const k = `${a}>${b}`;
      count.set(k, (count.get(k) || 0) + 1);
      inConect.add(a); inConect.add(b);
    }
  }
  const order = new Map();
  for (const [k, n] of count) {
    const [a, b] = k.split('>').map(Number), pair = a < b ? `${a}-${b}` : `${b}-${a}`;
    order.set(pair, Math.min(3, Math.max(order.get(pair) || 0, n)));
  }
  const bonds = [...order].map(([pair, o]) => { const [a, b] = pair.split('-').map(Number); return { a, b, order: o }; });
  let perceived = false;
  const rest = atoms.map((_, i) => i).filter(i => !inConect.has(i));
  if (rest.length) {
    const p = perceiveBonds(atoms, rest);
    bonds.push(...p.bonds);
    perceived = true;
    notes.push(inConect.size ? `${rest.length} atom${rest.length === 1 ? ' is' : 's are'} in no CONECT record: ${perceivedNote(p.unknown).replace('Bonds perceived', 'their bonds are perceived')}` : perceivedNote(p.unknown).replace('The file gives no bond orders.', 'The file has no CONECT records.'));
  }
  bonds.sort((p, q) => p.a - q.a || p.b - q.b);
  const title = (lines.find(l => /^(COMPND|HEADER|TITLE)/.test(l)) || '').slice(10).trim();
  return { model: checked({ atoms, bonds }), notes, records: 1, bondsPerceived: perceived, title };
}

// ------------------------------------------------------------------ charge and spin

const TRANSITION = z => (z >= 21 && z <= 30) || (z >= 39 && z <= 48) || (z >= 57 && z <= 80) || (z >= 89 && z <= 112);
/**
 * Charge and spin multiplicity from the structure: charge is the sum of the atoms' formal charges; electrons the sum of
 * atomic numbers minus the charge. Without a radical marked, an even count is a closed-shell singlet (1). Ambiguous, so the
 * page asks: a radical marked in the file (its unpaired electrons may pair or not), an odd count of electrons (a doublet is
 * likeliest, a quartet possible), or a transition metal (its spin state is not known from the drawing). suggested is then
 * the lowest multiplicity the electrons allow. allowed: the multiplicities with the right parity, up to 7.
 */
export function spinState(model) {
  const charge = model.atoms.reduce((s, a) => s + (a.q || 0), 0);
  const electrons = model.atoms.reduce((s, a) => s + atomicNumber(a.el), 0) - charge;
  const unpaired = model.atoms.reduce((s, a) => s + (a.rad === 2 ? 1 : a.rad === 3 ? 2 : 0), 0);
  const odd = electrons % 2 === 1, metal = model.atoms.some(a => TRANSITION(atomicNumber(a.el)));
  const marked = model.atoms.some(a => a.rad);
  const allowed = [1, 2, 3, 4, 5, 6, 7].filter(m => (m % 2 === 0) === odd && m - 1 <= electrons);
  const why = marked ? `the structure marks ${unpaired || 'a'} radical electron${unpaired === 1 ? '' : 's'}, which may pair or not`
    : odd ? `it has an odd number of electrons (${electrons})` : metal ? 'it has a transition metal, whose spin state the structure does not give' : null;
  const suggested = marked && unpaired ? unpaired + 1 : odd ? 2 : 1;
  return { charge, electrons, mult: why ? null : 1, suggested: allowed.includes(suggested) ? suggested : allowed[0], ambiguous: !!why, why, allowed };
}
/** Is mult a multiplicity this structure's electrons allow? */
export const multAllowed = (model, mult) => spinState(model).allowed.includes(mult);

// ------------------------------------------------------------------ writing

const f4 = v => v.toFixed(4), f6 = v => v.toFixed(6);
const pad = (s, n) => String(s).padStart(n);
const oneLine = t => String(t).replace(/[\r\n]+/g, ' ').trim();
/** MMDDYYHHmm for the molfile's program line, from a Date (UTC). */
const stamp = d => [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCFullYear() % 100, d.getUTCHours(), d.getUTCMinutes()].map(n => String(n).padStart(2, '0')).join('');

/**
 * A molfile (CTfile V2000, or V3000 when there are more than 999 atoms or bonds, or when v3000 is asked). Line 1 the
 * title, line 2 the program line, line 3 the comment (the provenance, cut at 80 characters). The chiral flag is 1: the
 * coordinates give the absolute configuration.
 */
export function writeMolfile(model, { title = '', comment = '', date = new Date(), v3000 = false } = {}) {
  const v3 = v3000 || model.atoms.length > 999 || model.bonds.length > 999;
  const head = [oneLine(title).slice(0, 80), `  MolLab  ${stamp(date)}3D`, oneLine(comment).slice(0, 80)];
  if (!v3) {
    const lines = [...head, `${pad(model.atoms.length, 3)}${pad(model.bonds.length, 3)}  0  0  1  0  0  0  0  0999 V2000`];
    for (const a of model.atoms) lines.push(`${pad(f4(a.x), 10)}${pad(f4(a.y), 10)}${pad(f4(a.z), 10)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    for (const b of model.bonds) lines.push(`${pad(b.a + 1, 3)}${pad(b.b + 1, 3)}${pad(b.order, 3)}  0  0  0  0`);
    const prop = (tag, get) => { const xs = model.atoms.map((a, i) => [i + 1, get(a)]).filter(([, v]) => v); for (let k = 0; k < xs.length; k += 8) { const part = xs.slice(k, k + 8); lines.push(`M  ${tag}${pad(part.length, 3)}${part.map(([i, v]) => `${pad(i, 4)}${pad(v, 4)}`).join('')}`); } };
    prop('CHG', a => a.q); prop('ISO', a => a.iso); prop('RAD', a => a.rad);
    lines.push('M  END');
    return lines.join('\n') + '\n';
  }
  const lines = [...head, '  0  0  0     0  0            999 V3000', 'M  V30 BEGIN CTAB', `M  V30 COUNTS ${model.atoms.length} ${model.bonds.length} 0 0 1`, 'M  V30 BEGIN ATOM'];
  model.atoms.forEach((a, i) => lines.push(`M  V30 ${i + 1} ${a.el} ${f4(a.x)} ${f4(a.y)} ${f4(a.z)} 0${a.q ? ` CHG=${a.q}` : ''}${a.iso ? ` MASS=${a.iso}` : ''}${a.rad ? ` RAD=${a.rad}` : ''}`));
  lines.push('M  V30 END ATOM', 'M  V30 BEGIN BOND');
  model.bonds.forEach((b, i) => lines.push(`M  V30 ${i + 1} ${b.order} ${b.a + 1} ${b.b + 1}`));
  lines.push('M  V30 END BOND', 'M  V30 END CTAB', 'M  END');
  return lines.join('\n') + '\n';
}
/** SDF: the molfile, the whole provenance as a data item, and the record's end. */
export function writeSDF(model, opts = {}) {
  return `${writeMolfile(model, opts)}> <MOLECULE_LAB_PROVENANCE>\n${oneLine(opts.comment || '')}\n\n$$$$\n`;
}
/** XYZ: the atom count, the provenance as the comment line, then element and x y z in angstrom (6 decimals). */
export function writeXYZ(model, { comment = '' } = {}) {
  return [String(model.atoms.length), oneLine(comment), ...model.atoms.map(a => `${a.el.padEnd(2)} ${pad(f6(a.x), 12)} ${pad(f6(a.y), 12)} ${pad(f6(a.z), 12)}`)].join('\n') + '\n';
}
/** Atom names for PDB and the quantum inputs: element and its count ("C1", "H12"), as the page's own names. */
const pdbNames = model => { const n = new Map(); return model.atoms.map(a => { const k = (n.get(a.el) || 0) + 1; n.set(a.el, k); return `${a.el.toUpperCase()}${k}`; }); };
/**
 * PDB (wwPDB format 3.3 columns): COMPND with the title, the provenance in REMARK 999 lines (free text; 999 is not a
 * remark number wwPDB assigns), AUTHOR, one HETATM per atom in residue UNL 1 of chain A, CONECT for every bond (a double
 * bond lists its partner twice, a triple three times: Open Babel's convention, read back by parsePDB), END. Coordinates
 * have 3 decimals, as the format's columns allow. Refused past 99,999 atoms (the serial number's 5 columns).
 */
export function writePDB(model, { title = '', comment = '', version = '' } = {}) {
  if (model.atoms.length > 99999) throw new FormatError(null, 'PDB numbers atoms in 5 columns, so it cannot hold more than 99,999 atoms.');
  const names = pdbNames(model), lines = [`COMPND    ${oneLine(title).slice(0, 70)}`];
  const text = oneLine(comment);
  for (let k = 0; k < text.length; k += 69) lines.push(`REMARK 999 ${text.slice(k, k + 69)}`);
  lines.push(`AUTHOR    GENERATED BY MOLECULE LAB ${version}`.trimEnd());
  model.atoms.forEach((a, i) => {
    const nm = names[i], name = nm.length < 4 && a.el.length === 1 ? ` ${nm.padEnd(3)}` : nm.slice(0, 4).padEnd(4);
    const q = a.q ? `${Math.abs(a.q)}${a.q > 0 ? '+' : '-'}` : '  ';
    lines.push(`HETATM${pad(i + 1, 5)} ${name} UNL A${pad(1, 4)}    ${pad(a.x.toFixed(3), 8)}${pad(a.y.toFixed(3), 8)}${pad(a.z.toFixed(3), 8)}${pad('1.00', 6)}${pad('0.00', 6)}          ${pad(a.el.toUpperCase(), 2)}${q}`);
  });
  const partners = model.atoms.map(() => []);
  for (const b of model.bonds) for (let k = 0; k < Math.min(3, Math.max(1, b.order === 4 ? 1 : b.order)); k++) { partners[b.a].push(b.b + 1); partners[b.b].push(b.a + 1); }
  partners.forEach((ps, i) => { for (let k = 0; k < ps.length; k += 4) lines.push(`CONECT${pad(i + 1, 5)}${ps.slice(k, k + 4).map(p => pad(p, 5)).join('')}`); });
  lines.push('END');
  return lines.join('\n') + '\n';
}

/**
 * The method line of every quantum-chemistry input: B3LYP with the def2-SVP basis set, a geometry optimisation. A common
 * starting point, written so it is plainly marked to be edited; it was not chosen for any particular problem.
 */
export const QM_DEFAULT = { functional: 'B3LYP', basis: 'def2-SVP', task: 'geometry optimisation' };
const QM_WARNING = `EDIT THE METHOD: ${QM_DEFAULT.functional}/${QM_DEFAULT.basis}, ${QM_DEFAULT.task}, is a common default, not chosen for your problem.`;
const xyzBlock = (model, indent = '') => model.atoms.map(a => `${indent}${a.el.padEnd(2)} ${pad(f6(a.x), 12)} ${pad(f6(a.y), 12)} ${pad(f6(a.z), 12)}`).join('\n');
const qmCheck = (model, charge, mult) => {
  if (!Number.isInteger(charge)) throw new FormatError(null, 'The charge must be a whole number.');
  if (!multAllowed(model, mult)) throw new FormatError(null, `Multiplicity ${mult} is not possible with ${spinState(model).electrons} electrons; choose one of ${spinState(model).allowed.join(', ')}.`);
};
/** A name safe for a title line: letters, digits, spaces and - , . ( ) only (Gaussian's title avoids @ # ! and control characters). */
const safeTitle = t => oneLine(t).replace(/[^\p{L}\p{N} ,.()\-+]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'molecule';

/** ORCA: "#" comment lines, the "!" keyword line, and a "* xyz charge multiplicity" block in angstrom (ORCA's default). */
export function writeORCA(model, { title = '', comment = '', charge, mult }) {
  qmCheck(model, charge, mult);
  return [`# ${oneLine(comment)}`, `# ${safeTitle(title)}`, `# ${QM_WARNING}`, `! ${QM_DEFAULT.functional} ${QM_DEFAULT.basis} Opt`, '', `* xyz ${charge} ${mult}`, xyzBlock(model), '*', ''].join('\n');
}
/** Gaussian: "!" comment lines, the route line, a blank line, the title, a blank line, "charge multiplicity", the atoms, and the closing blank line. */
export function writeGaussian(model, { title = '', comment = '', charge, mult }) {
  qmCheck(model, charge, mult);
  return [`! ${oneLine(comment)}`, `! ${QM_WARNING}`, `# ${QM_DEFAULT.functional}/Def2SVP Opt`, '', safeTitle(title), '', `${charge} ${mult}`, xyzBlock(model), '', ''].join('\n');
}
/** Psi4: "#" comment lines, a molecule block with "charge multiplicity" and "units angstrom", the basis and optimize(); an open shell
 * is unrestricted ("set reference uhf", the manual's own open-shell example). */
export function writePsi4(model, { title = '', comment = '', charge, mult }) {
  qmCheck(model, charge, mult);
  return [`# ${oneLine(comment)}`, `# ${safeTitle(title)}`, `# ${QM_WARNING}`, 'molecule {', `${charge} ${mult}`, xyzBlock(model), 'units angstrom', '}', '',
    ...(mult > 1 ? ['set reference uhf'] : []), `set basis ${QM_DEFAULT.basis.toLowerCase()}`, `optimize('${QM_DEFAULT.functional.toLowerCase()}')`, ''].join('\n');
}
/** NWChem: "#" comment lines, title, charge, a geometry block in angstroms, a spherical def2-svp basis, dft with xc and mult, task. */
export function writeNWChem(model, { title = '', comment = '', charge, mult }) {
  qmCheck(model, charge, mult);
  return [`# ${oneLine(comment)}`, `# ${QM_WARNING}`, `title "${safeTitle(title)}"`, `charge ${charge}`, 'geometry units angstroms', xyzBlock(model, '  '), 'end',
    'basis spherical', `  * library ${QM_DEFAULT.basis.toLowerCase()}`, 'end', 'dft', `  xc ${QM_DEFAULT.functional.toLowerCase()}`, `  mult ${mult}`, 'end', 'task dft optimize', ''].join('\n');
}

/** The export formats the page offers: id -> { label, ext, qm, write }. */
export const EXPORTS = {
  sdf: { label: 'SDF', ext: 'sdf', write: writeSDF },
  mol: { label: 'MOL file', ext: 'mol', write: writeMolfile },
  xyz: { label: 'XYZ', ext: 'xyz', write: writeXYZ },
  pdb: { label: 'PDB', ext: 'pdb', write: writePDB },
  orca: { label: 'ORCA input', ext: 'inp', qm: true, write: writeORCA },
  gaussian: { label: 'Gaussian input', ext: 'gjf', qm: true, write: writeGaussian },
  psi4: { label: 'Psi4 input', ext: 'dat', qm: true, write: writePsi4 },
  nwchem: { label: 'NWChem input', ext: 'nw', qm: true, write: writeNWChem },
};

// ------------------------------------------------------------------ PNG text chunk

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/**
 * A PNG with a tEXt chunk (keyword, Latin-1 text) put right after its IHDR chunk (PNG specification, 11.3.4.3: tEXt may
 * come anywhere between IHDR and IEND). Characters outside Latin-1 are written as "?". Returns new bytes.
 */
export function pngWithText(png, keyword, text) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((b, i) => png[i] !== b)) throw new Error('not a PNG');
  const latin = s => Uint8Array.from(String(s), ch => (ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 63));
  const data = new Uint8Array([...latin(keyword.slice(0, 79)), 0, ...latin(text)]);
  const type = latin('tEXt'), body = new Uint8Array(4 + data.length); body.set(type); body.set(data, 4);
  const chunk = new Uint8Array(12 + data.length), dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length); chunk.set(body, 4); dv.setUint32(8 + data.length, crc32(body));
  const ihdrEnd = 8 + 12 + new DataView(png.buffer, png.byteOffset).getUint32(8);
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, ihdrEnd)); out.set(chunk, ihdrEnd); out.set(png.subarray(ihdrEnd), ihdrEnd + chunk.length);
  return out;
}
/** The tEXt chunks of a PNG as { keyword: text } (for the tests and the layout check). */
export function pngTexts(png) {
  const out = {}, dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let at = 8; at + 12 <= png.length;) {
    const n = dv.getUint32(at), type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === 'tEXt') { const d = png.subarray(at + 8, at + 8 + n), z = d.indexOf(0); out[String.fromCharCode(...d.subarray(0, z))] = String.fromCharCode(...d.subarray(z + 1)); }
    if (type === 'IEND') break;
    at += 12 + n;
  }
  return out;
}
