// Pure chemistry helpers: no DOM and no three.js, so `node --test` can run them.
// A model is { atoms: [{ el, x, y, z, q? }], bonds: [{ a, b, order }], ... } with coordinates in angstrom.

/** A structure record or stored model that cannot be used: never drawn, never stored. */
export class BadRecord extends Error { constructor(message) { super(message); this.name = 'BadRecord'; } }

/** Own property only: a typed "constructor" or "__proto__" never finds Object.prototype's members. */
export const own = (table, key) => (table != null && Object.hasOwn(table, key) ? table[key] : undefined);

/**
 * Parse the first record of a V2000 SDF / molfile (what PubChem's PUG REST returns). known: Set of element symbols.
 * Throws BadRecord on anything that cannot be drawn as it says (see checkModel).
 */
export function parseSDF(text, known) {
  if (!(known instanceof Set)) throw new TypeError('parseSDF needs the set of known element symbols');
  if (typeof text !== 'string') throw new BadRecord('the structure file is not text');
  const lines = text.split(/\r?\n/);
  const counts = lines[3] || '';
  if (!/V2000/.test(counts)) throw new BadRecord('unsupported structure file (not V2000)');
  const na = parseInt(counts.slice(0, 3), 10), nb = parseInt(counts.slice(3, 6), 10);
  if (!(na >= 1)) throw new BadRecord('the structure file has no atoms');
  if (!(nb >= 0) || 4 + na + nb > lines.length) throw new BadRecord('the structure file is cut short');
  const atoms = [], bonds = [];
  for (let i = 0; i < na; i++) {
    const l = lines[4 + i];
    atoms.push({ el: l.slice(31, 34).trim(), x: num(l.slice(0, 10)), y: num(l.slice(10, 20)), z: num(l.slice(20, 30)), q: 0 });
  }
  for (let i = 0; i < nb; i++) {
    const l = lines[4 + na + i];
    bonds.push({ a: parseInt(l.slice(0, 3), 10) - 1, b: parseInt(l.slice(3, 6), 10) - 1, order: parseInt(l.slice(6, 9), 10) });
  }
  // property lines: M  CHG (charge), M  ISO (mass number of an isotope label), M  RAD (2 = one unpaired electron)
  const FIELD = { 'M  CHG': 'q', 'M  ISO': 'iso', 'M  RAD': 'rad' };
  for (let i = 4 + na + nb; i < lines.length && !lines[i].startsWith('M  END'); i++) {
    const field = FIELD[lines[i].slice(0, 6)];
    if (!field) continue;
    const t = lines[i].slice(9).trim().split(/\s+/).map(Number);        // atom, value, atom, value, ...
    for (let k = 0; k + 1 < t.length; k += 2) if (Number.isInteger(t[k + 1]) && atoms[t[k] - 1]) atoms[t[k] - 1][field] = t[k + 1];
  }
  const cid = /> <PUBCHEM_COMPOUND_CID>\r?\n(\d+)/.exec(text);
  const flat = atoms.every(a => a.z === 0);
  return checkModel({ atoms, bonds, cid: cid ? +cid[1] : null, dim: flat && atoms.length > 2 ? 2 : 3 }, known);
}
// a coordinate field: blank or junk is NaN (not 0, which is what +'' would give)
const num = s => (/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(s) ? +s : NaN);

/**
 * A model is drawable only if: at least one atom, every element symbol known, every coordinate finite, every bond
 * between two different atoms that exist, with a whole-number order, no two atoms bonded twice, and no bonded atoms
 * closer than 0.1 (the same spot). Returns the model; throws BadRecord otherwise.
 * Used on what PubChem sends and again on what comes back out of this browser's store.
 */
const BONDED_MIN = 0.1;                                             // closer than this (in A, or flat-drawing units), two bonded atoms are one spot
export function checkModel(model, known) {
  if (!model || !Array.isArray(model.atoms) || !Array.isArray(model.bonds)) throw new BadRecord('not a structure');
  const n = model.atoms.length;
  if (!n) throw new BadRecord('the structure has no atoms');
  for (const a of model.atoms) {
    if (!a || typeof a.el !== 'string' || !known.has(a.el)) throw new BadRecord(`unknown element ${JSON.stringify(a?.el)}`);
    if (![a.x, a.y, a.z].every(Number.isFinite)) throw new BadRecord(`a ${a.el} atom has no usable position`);
    if (a.iso != null && !(Number.isInteger(a.iso) && a.iso >= 1 && a.iso <= 400)) throw new BadRecord(`a ${a.el} atom has an isotope label that is not a mass number`);
  }
  const pairs = new Set();
  for (const b of model.bonds) {
    if (!b || !Number.isInteger(b.a) || !Number.isInteger(b.b) || b.a < 0 || b.b < 0 || b.a >= n || b.b >= n || b.a === b.b) throw new BadRecord('a bond joins atoms that are not there');
    if (!Number.isInteger(b.order)) throw new BadRecord('a bond has no order');
    // the same two atoms bonded twice (a-b and b-a), or two bonded atoms on one spot, would give 0° and NaN° angles (CHEM-4)
    const pair = b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`;
    if (pairs.has(pair)) throw new BadRecord('the same two atoms are bonded twice');
    pairs.add(pair);
    if (dist(model.atoms[b.a], model.atoms[b.b]) < BONDED_MIN) throw new BadRecord('two bonded atoms are in the same place');
  }
  return model;
}

/** A stored formula search ({ list: [{ label, cid }], more }) that is safe to offer; throws BadRecord otherwise. */
export function checkCandidates(found) {
  if (!found || !Array.isArray(found.list) || typeof found.more !== 'boolean') throw new BadRecord('not a list of matches');
  for (const c of found.list) if (!c || typeof c.label !== 'string' || !c.label || !Number.isSafeInteger(c.cid) || c.cid < 1) throw new BadRecord('a match has no name or number');
  return found;
}

/** PubChem's 2D layouts use drawing units, not angstrom: scale so a typical bond is 1.4 A long. */
export function rescaleFlat(model) {
  const d = model.bonds.map(b => dist(model.atoms[b.a], model.atoms[b.b])).sort((p, q) => p - q);
  const k = d.length ? 1.4 / (d[d.length >> 1] || 1) : 1.4;
  for (const a of model.atoms) { a.x *= k; a.y *= k; a.z *= k; }
  return model;
}

export const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);

/**
 * Atom counts in Hill order: carbon, hydrogen, then the rest alphabetically (all alphabetical when there is no carbon).
 * With isotopes: atoms carrying an isotope label (a.iso, from M  ISO) are counted apart, after the unlabelled atoms of
 * the same element: heavy water is [{ el: 'H', n: 2, iso: 2 }, { el: 'O', n: 1 }]. Without, isotopes are ignored: the
 * composition by element, which is what a formula search compares.
 */
export function hillFormula(atoms, isotopes = false) {
  const n = new Map();
  for (const a of atoms) { const k = isotopes && a.iso ? `${a.el}#${a.iso}` : a.el; n.set(k, (n.get(k) || 0) + 1); }
  const els = [...new Set([...n.keys()].map(k => k.split('#')[0]))].sort();
  const order = els.includes('C') ? ['C', ...(els.includes('H') ? ['H'] : []), ...els.filter(e => e !== 'C' && e !== 'H')] : els;
  return order.flatMap(el => [...n.keys()].filter(k => k.split('#')[0] === el).sort((p, q) => (+p.split('#')[1] || 0) - (+q.split('#')[1] || 0))
    .map(k => (k.includes('#') ? { el, n: n.get(k), iso: +k.split('#')[1] } : { el, n: n.get(k) })));
}
export const formulaText = parts => parts.map(p => (p.iso ? `[${p.iso}${p.el}]` : p.el) + (p.n > 1 ? p.n : '')).join('');

/** Molar mass in g/mol from the element table ({ symbol: { mass } }); null if an element is missing. An isotope label counts its mass number. */
export function molarMass(parts, bySymbol) {
  let m = 0;
  for (const p of parts) { const e = own(bySymbol, p.el); if (!e || e.mass == null) return null; m += (p.iso || e.mass) * p.n; }
  return m;
}

/**
 * The molar mass as the page shows it: rounded to the least precise atomic weight used, at most 2 decimals
 * (PbO is 223.2: lead's weight is known to 0.1). Approximate when a weight is a mass number: an element with no standard
 * atomic weight ([98] for technetium) or an isotope label. { value, text: '223.2 g/mol', approx } or null.
 */
export function molarMassText(parts, bySymbol) {
  const value = molarMass(parts, bySymbol);
  if (value == null) return null;
  let digits = 2, approx = false;
  for (const p of parts) {
    const e = own(bySymbol, p.el), d = p.iso ? 0 : e.massDecimals ?? 2;
    if (p.iso || e.massKind === 'mass-number') approx = true;
    digits = Math.min(digits, d);
  }
  const text = `${value.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits })} g/mol`;
  return { value, text: approx ? `about ${text}` : text, approx };
}

/** The separate pieces of a drawing: lists of atom indices (two for a drawn Na+ and Cl-, one for a molecule). */
export function components(model) {
  const parent = model.atoms.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const b of model.bonds) parent[find(b.a)] = find(b.b);
  const groups = new Map();
  model.atoms.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  return [...groups.values()];
}
export const pieces = model => components(model).length;

const TRANSITION = new Set(['Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
  'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn']);
/**
 * What the pieces of a drawing are, for the notes under it:
 *   ions      at least two separate pieces each carry a net charge (a salt: Na+ and Cl-)
 *   formal    a piece with no net charge has atoms with charges (nitrobenzene's N+ and O-, ozone)
 *   neutral   number of pieces with no net charge, when there are several pieces (water of crystallisation, ferrocene)
 *   metalApart a transition metal atom is drawn as a piece of its own with no charge: the record leaves out its bonds
 *   unpaired  atoms marked with one unpaired electron (M  RAD 2)
 */
export function pieceFacts(model) {
  const parts = components(model), net = parts.map(p => p.reduce((s, i) => s + (model.atoms[i].q || 0), 0));
  const charged = net.filter(q => q !== 0).length;
  return {
    pieces: parts.length,
    ions: charged >= 2,
    formal: parts.some((p, k) => net[k] === 0 && p.some(i => model.atoms[i].q)),
    neutral: parts.length > 1 ? net.filter(q => q === 0).length : 0,
    metalApart: parts.length > 1 && parts.some((p, k) => p.length === 1 && net[k] === 0 && TRANSITION.has(model.atoms[p[0]].el)),
    unpaired: model.atoms.filter(a => a.rad === 2).length,
  };
}

/** True when the drawing has a ring whose bonds alternate single and double (benzene as PubChem draws it). */
export function alternatingRing(model) {
  const adj = model.atoms.map(() => []);
  for (const b of model.bonds) if (b.order === 1 || b.order === 2) { adj[b.a].push([b.b, b.order]); adj[b.b].push([b.a, b.order]); }
  // walk paths that alternate 1, 2, 1, 2 ... from each atom; a path back to the start with an even length is such a ring
  const walk = (start, at, last, len, seen) => {
    for (const [next, order] of adj[at]) {
      if (order === last) continue;
      if (next === start && len + 1 >= 4 && (len + 1) % 2 === 0) return true;
      if (seen.has(next) || len >= 8) continue;
      seen.add(next);
      if (walk(start, next, order, len + 1, seen)) return true;
      seen.delete(next);
    }
    return false;
  };
  return model.atoms.some((_, i) => walk(i, i, 0, 0, new Set([i])));
}

/** At most this many atoms other than hydrogen are described one by one in the text alternative; past it, a summary by kinds of bond. */
export const JOINS_LIMIT = 10;
const ORDINAL_WORD = { 1: 'single', 2: 'double', 3: 'triple', 4: 'aromatic' };
const chargeWords = q => (q ? ` (charge ${q > 0 ? 'plus' : 'minus'} ${Math.abs(q)})` : '');

/**
 * How the atoms are joined, atom by atom: [{ who: 'carbon 1', text: 'carbon 1 is bonded to carbon 2 and 3 hydrogens' }].
 * Every atom other than hydrogen gets one line; hydrogens are counted on the atom they hang from. An element with more
 * than one such atom is numbered in the order of the record ("carbon 1", "carbon 2"); a single one is not ("oxygen").
 * A drawing made only of hydrogen (H2) describes its hydrogens. Bond orders other than single are said ("double-bonded to").
 */
export function joins(model, bySymbol) {
  const atoms = model.atoms, word = a => (own(bySymbol, a.el)?.name || a.el).toLowerCase() + (a.iso ? `-${a.iso}` : '');
  const heavy = atoms.some(a => a.el !== 'H') ? i => atoms[i].el !== 'H' : () => true;
  const near = atoms.map(() => []);
  for (const b of model.bonds) { near[b.a].push([b.b, b.order]); near[b.b].push([b.a, b.order]); }
  const label = atomLabels(model, bySymbol).long;
  const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const out = [];
  atoms.forEach((a, i) => {
    if (!heavy(i)) return;
    const byOrder = new Map();
    for (const [j, order] of near[i]) {
      const o = ORDINAL_WORD[order] || 'single';
      if (!byOrder.has(o)) byOrder.set(o, { named: [], hydrogens: new Map() });
      const g = byOrder.get(o);
      if (heavy(j)) g.named.push(label[j]); else { const h = word(atoms[j]); g.hydrogens.set(h, (g.hydrogens.get(h) || 0) + 1); }
    }
    const said = ['single', 'double', 'triple', 'aromatic'].filter(o => byOrder.has(o)).map(o => {
      const g = byOrder.get(o), hs = [...g.hydrogens].map(([h, n]) => `${n} ${h}${n === 1 ? '' : 's'}`);
      const what = list([...g.named, ...hs]);
      return o === 'single' ? `bonded to ${what}` : o === 'aromatic' ? `joined by aromatic bonds to ${what}` : `${o}-bonded to ${what}`;
    });
    out.push({ el: a.el, who: label[i], text: `${label[i]}${chargeWords(a.q)} is ${said.length ? said.join(', and ') : 'not bonded to anything'}` });
  });
  return out.sort((p, q) => hillRank(p.el) - hillRank(q.el) || (p.el < q.el ? -1 : p.el > q.el ? 1 : 0));   // stable: record order within an element
}
/**
 * One name for every atom, the same names the text description uses: long ("carbon 1", "oxygen") and short ("C1", "O")
 * for the numbers drawn on the picture. Atoms other than hydrogen are numbered per element in the order of the record,
 * and only when there is more than one of that element (as in joins()). Hydrogens, which the description counts but does
 * not name, are numbered the same way among themselves ("hydrogen 1", "H1"), so every row of the bond table can be found.
 */
export function atomLabels(model, bySymbol) {
  const atoms = model.atoms, word = a => (own(bySymbol, a.el)?.name || a.el).toLowerCase() + (a.iso ? `-${a.iso}` : '');
  const sym = a => (a.iso ? `${a.iso}${a.el}` : a.el);
  const kinds = new Map(), seen = new Map(), long = [], short = [];
  for (const a of atoms) kinds.set(word(a), (kinds.get(word(a)) || 0) + 1);
  atoms.forEach((a, i) => {
    const k = word(a), n = (seen.get(k) || 0) + 1; seen.set(k, n);
    const many = kinds.get(k) > 1;
    long[i] = many ? `${k} ${n}` : k;
    short[i] = many ? `${sym(a)}${n}` : sym(a);
  });
  return { long, short };
}

/**
 * The example in "Bonds and angles" of how atoms are named, from the molecule shown: its first atom other than hydrogen
 * (its first atom when all are hydrogen), as "F1 is fluorine 1" or "O is the only oxygen, so it has no number". It said
 * "C1 is carbon 1" on every molecule, H2, F2 and water included (BUG-100).
 */
export function nameExample(model, bySymbol) {
  if (!model.atoms.length) return '';
  const { long, short } = atomLabels(model, bySymbol), heavy = model.atoms.findIndex(a => a.el !== 'H'), i = heavy < 0 ? 0 : heavy;
  return /\d$/.test(long[i]) ? `${short[i]} is ${long[i]}` : `${short[i]} is the only ${long[i]}, so it has no number`;
}

/**
 * Bond lengths and angles measured on a drawing, in the record's order: every bond (the distance between its two atoms,
 * in the drawing's units: angstroms for a 3D record), and at every atom with two or more neighbours the angle between
 * each pair of its bonds. who: the atoms' names as the description writes them ("carbon 1"); tag: the short names on the
 * picture and in the tables ("C1"). tools/geometry_check.py measures the same way to compare the shapes with experiment.
 */
export function measure(model, bySymbol) {
  const { long, short } = atomLabels(model, bySymbol), atoms = model.atoms, near = atoms.map(() => []);
  for (const b of model.bonds) { near[b.a].push(b.b); near[b.b].push(b.a); }
  const bonds = model.bonds.map(b => ({ a: b.a, b: b.b, order: b.order, who: [long[b.a], long[b.b]], tag: [short[b.a], short[b.b]], length: dist(atoms[b.a], atoms[b.b]) }));
  const angles = [];
  near.forEach((ns, i) => {
    for (let x = 0; x < ns.length; x++) for (let y = x + 1; y < ns.length; y++) {
      const p = atoms[ns[x]], q = atoms[ns[y]], o = atoms[i];
      const u = [p.x - o.x, p.y - o.y, p.z - o.z], v = [q.x - o.x, q.y - o.y, q.z - o.z];
      const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
      angles.push({ at: i, p: ns[x], q: ns[y], who: [long[ns[x]], long[i], long[ns[y]]], tag: [short[ns[x]], short[i], short[ns[y]]], degrees: (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI });
    }
  });
  return { bonds, angles };
}

/**
 * For a crystal: each kind of atom's neighbours, read from a 3 x 3 x 3 block built exactly as the picture is. For the
 * atom of that kind with the most bonds (one deep inside the block): cn, how many bonds it has; nearest, the shortest;
 * shells, its bonds grouped by length, [{ n, d }] nearest first. Lengths within SHELL_TOL (2%) of a shell's shortest
 * are one shell. Zinc and cadmium (hcp, stretched along c) give two shells, 6 at a and 6 a little further; a cubic
 * metal or a salt gives one (CHEM-3).
 */
export const SHELL_TOL = 0.02;
export function crystalNeighbours(spec) {
  const m = buildLattice(spec, 3), lengths = m.atoms.map(() => []);
  for (const b of m.bonds) {
    const d = dist(m.atoms[b.a], m.atoms[b.b]);
    lengths[b.a].push(d); lengths[b.b].push(d);
  }
  const out = new Map();
  m.atoms.forEach((a, i) => {
    const r = out.get(a.el);
    if (!r || lengths[i].length > r.cn) out.set(a.el, { el: a.el, cn: lengths[i].length, nearest: Math.min(...lengths[i]), shells: shellsOf(lengths[i]) });
  });
  return [...out.values()];
}
/** Bond lengths grouped into shells: [{ n, d }], d the shell's shortest length, nearest shell first. */
export function shellsOf(lengths) {
  const shells = [];
  for (const d of [...lengths].sort((p, q) => p - q)) {
    const last = shells[shells.length - 1];
    if (last && d <= last.d * (1 + SHELL_TOL)) last.n++; else shells.push({ n: 1, d });
  }
  return shells;
}

/** Carbon first, hydrogen last, the rest in between (Hill's order, as the formula is written). */
const hillRank = el => (el === 'C' ? 0 : el === 'H' ? 2 : 1);

/** The kinds of bond, counted: "carbon to hydrogen: 9 single; carbon to carbon: 4 single and 2 double". */
export function bondKinds(model, bySymbol) {
  const name = el => (own(bySymbol, el)?.name || el).toLowerCase(), counts = new Map();
  for (const b of model.bonds) {
    const [p, q] = [model.atoms[b.a].el, model.atoms[b.b].el].sort((x, y) => (x === 'C' ? -1 : y === 'C' ? 1 : x === 'H' ? 1 : y === 'H' ? -1 : x < y ? -1 : 1));
    const k = `${name(p)} to ${name(q)}`, o = ORDINAL_WORD[b.order] || 'single';
    if (!counts.has(k)) counts.set(k, new Map());
    counts.get(k).set(o, (counts.get(k).get(o) || 0) + 1);
  }
  const rank = ['single', 'double', 'triple', 'aromatic'];
  return [...counts].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, os]) => `${k}: ${[...os].sort(([a], [b]) => rank.indexOf(a) - rank.indexOf(b)).map(([o, n]) => `${n} ${o}`).join(' and ')}`).join('; ');
}

/**
 * Plain-language summary, used as the text alternative to the 3D picture: the atoms counted, the bonds counted, and how
 * the atoms are joined. Up to JOINS_LIMIT atoms other than hydrogen, every one is said with its neighbours, so ethanol
 * and dimethyl ether read differently; past it, the bonds by kind (the full list is joins(), shown in a disclosure).
 */
export function describe(model, bySymbol) {
  const parts = hillFormula(model.atoms, true);
  const name = p => `${p.n} ${p.iso ? `${(own(bySymbol, p.el)?.name || p.el).toLowerCase()}-${p.iso}` : (own(bySymbol, p.el)?.name || p.el).toLowerCase()}`;
  const total = model.atoms.length;
  const orders = { 1: 0, 2: 0, 3: 0, 4: 0, other: 0 };
  for (const b of model.bonds) orders[[1, 2, 3, 4].includes(b.order) ? b.order : 'other']++;   // SDF bond type 4 is aromatic
  const kinds = [[1, 'single'], [2, 'double'], [3, 'triple'], [4, 'aromatic'], ['other', 'of another kind']].filter(([o]) => orders[o]).map(([o, w]) => `${orders[o]} ${w}`);
  const bonds = model.bonds.length ? `${model.bonds.length} bond${model.bonds.length === 1 ? '' : 's'} drawn (${kinds.join(', ')})` : 'no bonds drawn';
  const head = `${total} atom${total === 1 ? '' : 's'}: ${parts.map(name).join(', ')}. ${bonds[0].toUpperCase()}${bonds.slice(1)}.`;
  if (!model.bonds.length && total === 1) return head;
  const each = joins(model, bySymbol);
  if (each.length <= JOINS_LIMIT) return `${head} ${each.map(j => j.text[0].toUpperCase() + j.text.slice(1)).join('. ')}.`;
  return `${head} Bonds by kind: ${bondKinds(model, bySymbol)}.`;
}

// ---------------------------------------------------------------- crystals
const FCC = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
const shift = (pts, d) => pts.map(p => p.map((v, i) => (v + d[i]) % 1));
/** basis[s] = fractional positions of species s in the cubic cell; nn = nearest-neighbour distance in units of a. */
export const CUBIC = {
  sc:         { basis: [[[0, 0, 0]]], nn: 1, label: 'simple cubic' },
  bcc:        { basis: [[[0, 0, 0], [0.5, 0.5, 0.5]]], nn: Math.sqrt(3) / 2, label: 'body-centred cubic' },
  fcc:        { basis: [FCC], nn: Math.SQRT1_2, label: 'face-centred cubic' },
  diamond:    { basis: [FCC.concat(shift(FCC, [0.25, 0.25, 0.25]))], nn: Math.sqrt(3) / 4, label: 'diamond cubic' },
  rocksalt:   { basis: [FCC, shift(FCC, [0.5, 0, 0])], nn: 0.5, hetero: true, label: 'rock salt' },
  cscl:       { basis: [[[0, 0, 0]], [[0.5, 0.5, 0.5]]], nn: Math.sqrt(3) / 2, hetero: true, label: 'caesium chloride' },
  zincblende: { basis: [FCC, shift(FCC, [0.25, 0.25, 0.25])], nn: Math.sqrt(3) / 4, hetero: true, label: 'zinc blende' },
};
export const latticeLabel = type => (type === 'hcp' ? 'hexagonal close-packed' : CUBIC[type]?.label || type);

/**
 * Build n x n x n cells of a crystal. spec: { type, a, species: [A] or [A, B], cOverA (hcp only) }, or for a crystal drawn
 * from its published cell { type: 'cell', cell, sites, pairs, complete, nn } (see buildCell). a may be the text the
 * source writes ('6.6000'). Returns a model with lines (the cell outline), nn (nearest-neighbour distance, A) and hetero.
 */
export function buildLattice(spec, n = 1) {
  if (spec.type === 'cell') return buildCell(spec, n);
  if (spec.type === 'hcp') return buildHcp({ ...spec, a: +spec.a }, n);
  const def = CUBIC[spec.type];
  if (!def) throw new Error(`unknown lattice type ${spec.type}`);
  const a = +spec.a, atoms = [], eps = 1e-9, half = (n * a) / 2;
  def.basis.forEach((pts, s) => {
    const el = spec.species[Math.min(s, spec.species.length - 1)];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) for (const f of pts) {
      const p = [i + f[0], j + f[1], k + f[2]];
      if (p.some(v => v > n + eps)) continue;
      atoms.push({ el, s, x: p[0] * a - half, y: p[1] * a - half, z: p[2] * a - half });
    }
  });
  const lines = [];
  for (let u = 0; u <= n; u++) for (let v = 0; v <= n; v++) {
    const p = u * a - half, q = v * a - half;
    lines.push([[-half, p, q], [half, p, q]], [[p, -half, q], [p, half, q]], [[p, q, -half], [p, q, half]]);
  }
  const nn = def.nn * a;
  return { atoms, bonds: neighbours(atoms, nn, !!def.hetero), lines, nn, hetero: !!def.hetero, type: spec.type, cells: n };
}

function buildHcp(spec, n) {
  const { a } = spec, c = a * (spec.cOverA || Math.sqrt(8 / 3)), el = spec.species[0];
  const atoms = [], apothem = (n * a * Math.sqrt(3)) / 2, eps = 1e-6, zc = (n * c) / 2;
  const inside = (x, y) => [30, 90, 150].every(d => Math.abs(x * Math.cos((d * Math.PI) / 180) + y * Math.sin((d * Math.PI) / 180)) <= apothem + eps);
  for (let m = 0; m <= 2 * n; m++) {
    const off = m % 2 ? 1 / 3 : 0;                                   // B layers sit over the hollows of the A layers
    for (let u = -2 * n - 1; u <= 2 * n + 1; u++) for (let v = -2 * n - 1; v <= 2 * n + 1; v++) {
      const x = (u + off) * a + ((v + off) * a) / 2, y = ((v + off) * a * Math.sqrt(3)) / 2;
      if (inside(x, y)) atoms.push({ el, s: 0, x, y: (m * c) / 2 - zc, z: y });   // the stacking axis is drawn upright (y)
    }
  }
  const R = n * a, lines = [];
  const corner = (i, y) => [R * Math.cos((i * Math.PI) / 3), y, R * Math.sin((i * Math.PI) / 3)];
  for (let i = 0; i < 6; i++) {
    lines.push([corner(i, -zc), corner(i + 1, -zc)], [corner(i, zc), corner(i + 1, zc)], [corner(i, -zc), corner(i, zc)]);
  }
  const between = Math.hypot(a / Math.sqrt(3), c / 2);              // neighbour in the next layer
  const nn = Math.min(a, between);
  return { atoms, bonds: neighbours(atoms, Math.max(a, between), false, nn * 0.9), lines, nn, hetero: false, type: 'hcp', cells: n };
}

/** Cell edges as Cartesian vectors (rows): a along x, b in the xy plane (the same as tools/crystal.py). */
export function cellMatrix({ a, b, c, alpha, beta, gamma }) {
  const r = Math.PI / 180, cx = c * Math.cos(beta * r), cy = (c * (Math.cos(alpha * r) - Math.cos(beta * r) * Math.cos(gamma * r))) / Math.sin(gamma * r);
  return [[a, 0, 0], [b * Math.cos(gamma * r), b * Math.sin(gamma * r), 0], [cx, cy, Math.sqrt(Math.max(0, c * c - cx * cx - cy * cy))]];
}

/**
 * A crystal from its published cell: spec.cell (lengths in A, angles in degrees), spec.sites ([el, x, y, z], every atom
 * of one cell in fractions of the edges), spec.pairs ([elA, elB, longest bond in A]: the only atoms joined), and
 * spec.complete (elements whose every bonded neighbour is drawn, even past the block's edge, so a silicon in quartz
 * always shows its 4 oxygens). n x n x n cells are tiled, atoms on the far faces included; the c edge is drawn upright.
 */
function buildCell(spec, n) {
  const M = cellMatrix(spec.cell), eps = 1e-6;
  const cart = f => [0, 1, 2].map(i => f[0] * M[0][i] + f[1] * M[1][i] + f[2] * M[2][i]);
  const mid = cart([n / 2, n / 2, n / 2]);
  const view = f => { const p = cart(f); return { x: p[0] - mid[0], y: p[2] - mid[2], z: -(p[1] - mid[1]) }; };   // c up: (x, y, z) -> (x, z, -y)
  const species = [...new Set(spec.sites.map(s => s[0]))];
  const limit = (p, q) => spec.pairs.find(([u, v]) => (u === p && v === q) || (u === q && v === p))?.[2];
  const all = [];
  for (let i = -1; i <= n; i++) for (let j = -1; j <= n; j++) for (let k = -1; k <= n; k++) for (const [el, x, y, z] of spec.sites) {
    const f = [x + i, y + j, z + k];
    all.push({ el, s: species.indexOf(el), f, inside: f.every(v => v >= -eps && v <= n + eps), ...view(f) });
  }
  const atoms = all.filter(p => p.inside);
  const complete = new Set(spec.complete || []);
  for (const p of atoms.filter(q => complete.has(q.el))) {
    for (const q of all) {
      const lim = limit(p.el, q.el);
      if (!q.inside && !atoms.includes(q) && lim && dist(p, q) <= lim) atoms.push(q);
    }
  }
  const bonds = [];
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    const lim = limit(atoms[i].el, atoms[j].el), d = lim && dist(atoms[i], atoms[j]);
    if (lim && d > 0.1 && d <= lim) bonds.push({ a: i, b: j, order: 1 });
  }
  const lines = [], L = (p, q) => { const u = view(p), v = view(q); lines.push([[u.x, u.y, u.z], [v.x, v.y, v.z]]); };
  for (let u = 0; u <= n; u++) for (let v = 0; v <= n; v++) { L([0, u, v], [n, u, v]); L([u, 0, v], [u, n, v]); L([u, v, 0], [u, v, n]); }
  return { atoms: atoms.map(({ el, s, x, y, z }) => ({ el, s, x, y, z })), bonds, lines, nn: spec.nn, hetero: species.length > 1, type: 'cell', cells: n };
}

/** Bonds between atoms whose distance is the nearest-neighbour distance (within 3%), or between lo and hi when lo is given. */
function neighbours(atoms, nn, hetero, lo) {
  const out = [], min = lo ?? nn * 0.97, max = nn * 1.03;
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    if (hetero && atoms[i].s === atoms[j].s) continue;
    const d = dist(atoms[i], atoms[j]);
    if (d >= min && d <= max) out.push({ a: i, b: j, order: 1 });
  }
  return out;
}

// ---------------------------------------------------------------- atoms
/**
 * The nucleus drawn for an element: its most common natural isotope, or for an element with no stable isotope the
 * longest-lived one (e.isotope from CIAAW, see tools/build_data.py). { A, neutrons, kind, label: 'nickel-58' }.
 */
export const isotopeOf = e => ({ A: e.isotope.A, neutrons: e.isotope.A - e.z, kind: e.isotope.kind, label: `${e.name.toLowerCase()}-${e.isotope.A}` });

/**
 * Points filling a ball evenly, with no visible pattern: the R3 low-discrepancy sequence (Roberts, 2018) over a cube,
 * keeping the points that fall inside the ball. Returns [[x, y, z]] in units of the ball radius; the same every time.
 */
export function ballPoints(count) {
  const g = 1.2207440846057596, a = [1 / g, 1 / g ** 2, 1 / g ** 3], pts = [];
  for (let n = 1; pts.length < count; n++) {
    const p = a.map(k => 2 * ((0.5 + k * n) % 1) - 1);
    if (Math.hypot(...p) <= 1) pts.push(p);
  }
  return pts;
}

/** Deterministic scatter of single atoms in a box (a noble gas): [[x, y, z]] in angstrom, no two closer than `gap`. */
export function gasPoints(count, box = 16, gap = 5) {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * box;
  const pts = [];
  for (let tries = 0; pts.length < count && tries < 4000; tries++) {
    const p = [rnd(), rnd(), rnd()];
    if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) >= gap)) pts.push(p);
  }
  return pts;
}

/**
 * A PubChem title in the plain lower case the built-in names use: "Dimethyl Ether" -> "dimethyl ether",
 * "Beta-D-Fructopyranose" -> "beta-D-fructopyranose", "Iron(III) Oxide" -> "iron(III) oxide".
 * A word (a run of ASCII letters) is lowered only when it is one capital and then lower case: three letters or more,
 * or two letters that are not an element symbol in known ("An" -> "an", "Co" kept). Single letters (the D in D-glucose),
 * all-capital tokens (TNT, III) and inner capitals stay as they are. Without known, two-letter words are kept.
 */
export const plainCase = (title, known = null) =>
  title.replace(/[A-Za-z]+/g, w => (/^[A-Z][a-z]{2,}$/.test(w) || (known && /^[A-Z][a-z]$/.test(w) && !known.has(w)) ? w.toLowerCase() : w));

/**
 * PubChem formula-search rows ({ CID, Title, Charge, IsotopeAtomCount, CovalentUnitCount, ConnectivitySMILES }) to at
 * most max candidates { label, cid, conn, units, formal }, in PubChem's order, plus more: true when some were left out by the cap.
 * Left out: records without a whole-number CID, charged, isotope-labelled, nameless, over-long (> 60) and code-named (CID 123, SCHEMBL123) records; a
 * title that repeats an earlier one ("Water, sterile filtered" after "Water"); a record with the same connectivity as an
 * earlier one (D-glucose and D-galactose differ only in 3D arrangement, which ConnectivitySMILES leaves out: the first is kept);
 * and mixtures of separate molecules ("Cyclopropane--water (1/1)") whenever at least one record is a single molecule.
 * With no single molecule at all (salts like ClNa, hydrates like CuH10O9S) the multi-unit records are kept.
 * No CovalentUnitCount counts as one unit (BUG-016). formal: the connectivity has charged atoms in it ([O-][O+]=O).
 */
export function pickCandidates(rows, max, known = null) {
  const named = rows.filter(p => { const t = p?.Title || ''; return p && Number.isSafeInteger(p.CID) && p.CID > 0 && typeof t === 'string' && !p.Charge && !p.IsotopeAtomCount && t && t.length <= 60 && !/^(CID \d+|SCHEMBL\d+)$/i.test(t); });
  const units = p => p.CovalentUnitCount ?? 1;
  const pool = named.some(p => units(p) === 1) ? named.filter(p => units(p) === 1) : named;
  const list = [];
  let more = false;
  for (const p of pool) {
    const t = p.Title.toLowerCase(), conn = typeof p.ConnectivitySMILES === 'string' && p.ConnectivitySMILES ? p.ConnectivitySMILES : null;
    if (list.some(c => t === c.label.toLowerCase() || t.startsWith(c.label.toLowerCase() + ','))) continue;
    if (conn && list.some(c => c.conn === conn)) continue;
    if (list.length >= max) { more = true; break; }
    list.push({ label: plainCase(p.Title, known), cid: p.CID, conn, units: units(p), formal: !!conn && /\[[^\]]*[+-]/.test(conn) });
  }
  return { list, more };
}

/**
 * Whether the word "isomers" is true of a list of candidates: at least two of them are single, uncharged molecules
 * with different known connectivity. Salts, mixtures, zwitterion drawings and records whose connectivity is unknown do not count.
 */
export function areIsomers(cands) {
  const conns = new Set(cands.filter(c => c.units === 1 && !c.formal && c.conn).map(c => c.conn));
  return conns.size >= 2;
}

/** Names a person might type, reduced to one form: lower case, single spaces, no trailing dot. */
export const normalise = s => s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.]+$/, '').trim();

// ---------------------------------------------------------------- compositions
const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
/** Limits on what a typed or linked formula may ask for: past these the page would freeze or draw nonsense. */
export const FORMULA_LIMITS = { chars: 200, depth: 10, atoms: 10000 };

const DOTS = '·.*•⋅∙';                                               // the hydrate dot as people type it
/**
 * Compile a typed composition into atom counts: "C2H6O", "Ca(OH)2", "CuSO4·5H2O", "Fe2(SO4)3", "H₂O".
 * known: Set of valid element symbols. Returns { ok: true, counts: { C: 2, H: 6, O: 1 }, atoms: 9, count: 1 }
 * or { ok: false, error: 'plain-language reason', at: character position, hint?: 'heavy water' }.
 * A number in front of the whole formula is a count of molecules, as in a balanced equation: "2H2O" is
 * { counts: { H: 2, O: 1 }, count: 2 }, never H4O2. A number after a hydrate dot multiplies the part after it.
 * Refused before any work: more than 200 characters. Refused while compiling: brackets more than 10 deep, more than 10,000 atoms.
 */
export function parseFormula(text, known) {
  const { chars, depth: maxDepth, atoms: maxAtoms } = FORMULA_LIMITS;
  if (text.trim().length > chars) return { ok: false, error: `That is longer than ${chars} characters, too long for a formula.`, at: chars };
  const src = [...text.trim()].map(ch => (SUBSCRIPTS.includes(ch) ? String(SUBSCRIPTS.indexOf(ch)) : ch)).join('').replace(/\s+/g, '');
  if (!src) return { ok: false, error: 'Nothing typed.', at: 0 };
  let i = 0;
  const fail = (error, at = i, hint) => { throw Object.assign(new Error(error), { at, hint }); };
  const number = () => { const m = /^\d+/.exec(src.slice(i)); if (!m) return null; i += m[0].length; const n = +m[0]; if (n < 1 || n > 9999) fail(`The count ${m[0]} is out of range.`, i - m[0].length); return n; };
  const tooMany = () => fail(`That is more than ${maxAtoms.toLocaleString('en')} atoms, too many to draw.`);
  const add = (into, from, k) => { for (const [el, n] of Object.entries(from)) { into[el] = (into[el] || 0) + n * k; if (into[el] > maxAtoms) tooMany(); } };
  const CLOSE = { '(': ')', '[': ']' };
  // a charge is written at the end: SO4-, NH4+, SO4 2-; anything after a + or - other than more of the charge is a hyphen
  const isCharge = at => /^\d*[+-]+\d*$/.test(src.slice(at));
  function group(until, depth) {                                   // a run of elements and bracketed groups
    const counts = Object.create(null);
    let seen = 0;
    while (i < src.length && src[i] !== until && !DOTS.includes(src[i])) {
      const ch = src[i];
      if (ch === '(' || ch === '[') {
        if (depth >= maxDepth) fail(`Brackets inside brackets go more than ${maxDepth} deep here.`);
        const open = i++; const inner = group(CLOSE[ch], depth + 1);
        if (src[i] !== CLOSE[ch]) fail(`The bracket opened here is never closed.`, open);
        i++; add(counts, inner, number() ?? 1);
      } else if (/[A-Z]/.test(ch)) {
        const two = src.slice(i, i + 2), sym = /^[A-Z][a-z]$/.test(two) && known.has(two) ? two : ch;
        if ((sym === 'D' || sym === 'T') && !known.has(sym))
          fail(`${sym} is a way of writing ${sym === 'D' ? 'deuterium (hydrogen-2)' : 'tritium (hydrogen-3)'}, an isotope of hydrogen. Formulas here use element symbols only, so type a name instead${sym === 'D' ? ', such as heavy water' : ''}.`, i, sym === 'D' ? 'heavy water' : undefined);
        if (!known.has(sym)) fail(`“${/^[A-Z][a-z]/.test(two) ? two : ch}” is not an element symbol.`);
        i += sym.length; add(counts, { [sym]: 1 }, number() ?? 1);
      } else if (ch === ')' || ch === ']') fail('This closing bracket has no opening bracket.');
      else if (/[a-z]/.test(ch)) fail(`Element symbols start with a capital letter (“${ch}” here).`);
      else if (/\d/.test(ch)) fail('A number has to follow an element or a bracket.');
      else if ((ch === '+' || ch === '-') && isCharge(i)) fail('Charges are not supported yet: type the neutral composition.');
      else if (ch === '-') fail('Formulas here have no hyphens. For a bond drawn as a line, write the atoms together (C6H5CH3 for C6H5-CH3); for a hydrate, use a dot (CuSO4·5H2O).');
      else if (ch === '^') fail('^ is how a charge is sometimes typed (SO4^2-). Charges are not supported yet: type the neutral composition, such as H2SO4.');
      else fail(`“${ch}” does not belong in a formula.`);
      seen++;
    }
    if (!seen) fail(until ? 'These brackets are empty.' : 'An element is missing here.');
    return counts;
  }
  try {
    const total = Object.create(null);
    let count = 1;
    for (let part = 0; ; part++) {                                 // parts joined by a dot: CuSO4·5H2O
      if (/^\d*\.\d/.test(src.slice(i)) && (part > 0 || /^\d+\.\d+[A-Z(]/.test(src.slice(i))))
        fail('A fraction of a molecule per unit (as in CaSO4·0.5H2O) cannot be drawn as whole atoms. Double the unit instead, with brackets: (CaSO4)2·H2O.');
      const k = number();
      if (part === 0 && k != null) count = k;                     // a count of molecules, not a multiplier
      add(total, group(null, 0), part === 0 ? 1 : k ?? 1);
      if (i >= src.length) break;
      if (DOTS.includes(src[i])) { i++; if (i >= src.length) fail('Something has to follow the dot.'); continue; }
      fail('This closing bracket has no opening bracket.');
    }
    const atoms = Object.values(total).reduce((s, n) => s + n, 0);
    if (atoms > maxAtoms) tooMany();
    return { ok: true, counts: { ...total }, atoms, count };
  } catch (e) {
    if (e.at == null) throw e;
    return { ok: false, error: e.message, at: e.at, ...(e.hint ? { hint: e.hint } : {}) };
  }
}

/** The formula with a leading count of molecules taken off: "2H2O" -> "H2O" (what is drawn). */
export const withoutCount = text => text.trim().replace(/^\d+(?=[A-Z(\[])/, '');

/**
 * A formula typed all in lower case ("h2o", "nacl"), read with capitals: the reading that compiles with the most
 * element symbols, or null. "h2o" -> "H2O", "nacl" -> "NaCl", "co" -> "CO" (two symbols beat cobalt's one).
 */
export function capitalReading(text, known) {
  const t = text.trim();
  if (!t || /[A-Z]/.test(t) || !/^[a-z0-9()[\]·.*•⋅∙]+$/.test(t)) return null;
  const memo = new Map();
  const best = i => {                                               // best reading of t from position i: [symbols, text] or null
    if (i === t.length) return [0, ''];
    if (memo.has(i)) return memo.get(i);
    let out = null;
    if (!/[a-z]/.test(t[i])) { const r = best(i + 1); out = r && [r[0], t[i] + r[1]]; }
    else for (const len of [1, 2]) {
      const sym = t[i].toUpperCase() + t.slice(i + 1, i + len);
      if (sym.length !== len || !known.has(sym)) continue;
      const r = best(i + len);
      if (r && (!out || r[0] + 1 > out[0])) out = [r[0] + 1, sym + r[1]];
    }
    memo.set(i, out);
    return out;
  };
  const r = best(0);
  return r && parseFormula(r[1], known).ok ? r[1] : null;
}

/** Atom counts ({ C: 2, H: 6 }) as Hill-ordered parts [{ el, n }], the order formulas are searched in. */
export function hillParts(counts) {
  const els = Object.keys(counts).sort();
  const order = counts.C ? ['C', ...(counts.H ? ['H'] : []), ...els.filter(e => e !== 'C' && e !== 'H')] : els;
  return order.map(el => ({ el, n: counts[el] }));
}

/**
 * The order to show a formula in when nobody wrote it: a compound of two elements without carbon follows the IUPAC
 * Red Book (2005) rule IR-2.15.3.1, the element met later in Table VI written first (e.seq is its place in that
 * table): NaCl, H2O, NH3, OF2. Anything else is Hill order, and says so. -> { parts, hill: true | false }.
 */
export function displayParts(counts, bySymbol) {
  const els = Object.keys(counts);
  if (els.length === 2 && !counts.C && els.every(el => own(bySymbol, el)?.seq != null)) {
    const order = els.sort((p, q) => own(bySymbol, q).seq - own(bySymbol, p).seq);
    return { parts: order.map(el => ({ el, n: counts[el] })), hill: false };
  }
  return { parts: hillParts(counts), hill: els.length > 1 };
}

/**
 * The formula shown for a molecule, beside its title and in Facts: always the molecule's own, never what was typed (a
 * typed CH3OCH3 is a composition that ethanol and dimethyl ether share). An isotope-labelled record: its atoms with
 * their mass numbers; a built-in: the formula it carries; any other: the Red Book order for a binary compound, else
 * Hill order (C, H, then the rest alphabetically). A formula in Hill order is labelled so, whichever its source. { parts, label }.
 */
export function moleculeFormula(model, bySymbol) {
  const parts = hillFormula(model.atoms, true);
  if (parts.some(p => p.iso)) return { parts, label: 'Formula' };
  const d = displayParts(Object.fromEntries(hillFormula(model.atoms).map(p => [p.el, p.n])), bySymbol);
  const label = d.hill ? 'Formula (Hill order)' : 'Formula';
  if (!model.formula) return { parts: d.parts, label };
  // a built-in's own formula is labelled by its order, not by where it came from: ethanol's C2H6O and dimethyl ether's
  // C2H6O from PubChem are both Hill order, and one said "Formula", the other "Formula (Hill order)" (BUG-104); a formula
  // written another way (H2SO4, H2CO3) is just "Formula"
  const written = [...model.formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(x => ({ el: x[1], n: +(x[2] || 1) }));
  return { parts: written, label: formulaText(written) === formulaText(d.parts) ? label : 'Formula' };
}

/**
 * A typed formula as pieces of text with subscripts, the way it was typed: "CuSO4·5H2O" ->
 * [CuSO, sub 4, ·5H, sub 2, O]. A count in front of the formula is dropped (it is said in words), and a count after a dot stays full size.
 */
export function typedParts(text) {
  const t = withoutCount(text).replace(/\s+/g, '').replace(/[₀-₉]/g, ch => String(SUBSCRIPTS.indexOf(ch)));
  const out = [];
  for (const m of t.matchAll(/\d+|\D+/g)) out.push(/^\d+$/.test(m[0]) && m.index > 0 && /[A-Za-z)\]]/.test(t[m.index - 1]) ? { sub: m[0] } : { text: m[0] });
  return out;
}

// ---------------------------------------------------------------- text for the facts panel
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Digits as superscript text: 12 -> "¹²" (mass numbers, charges). */
export const supDigits = v => String(v).replace(/\d/g, d => SUPERSCRIPTS[d]);
/** An ion's charge as superscript text: 1 -> "⁺", -2 -> "²⁻", 3 -> "³⁺", 5 -> "⁵⁺". */
export const sup = q => (Math.abs(q) > 1 ? supDigits(Math.abs(q)) : '') + (q > 0 ? '⁺' : '⁻');

/** A temperature in kelvin with its Celsius value: 1811 -> "1811 K (1538 °C)", 20.28 -> "20.28 K (−253 °C)"; no value -> "—".
 * The minus is U+2212, and a value that rounds to zero is "0 °C", never "-0 °C". */
export const celsiusText = k => {
  if (k == null) return '—';
  const x = k - 273.15, c = Math.sign(x) * Math.round(Math.abs(x));   // half away from zero, as toFixed does
  return `${k} K (${c < 0 ? '−' + -c : c === 0 ? 0 : c} °C)`;
};

/** "[Ar]4s2 3d6" -> [{ text: '[Ar] ' }, { text: '4s', sup: '2' }, { text: ' ' }, { text: '3d', sup: '6' }]: the page writes sup as a superscript. */
export function configParts(config) {
  const out = [];
  for (const part of config.replace(/\]/, '] ').split(/(\d[spdfg]\d+)/)) {
    const m = /^(\d[spdfg])(\d+)$/.exec(part);
    if (m) out.push({ text: m[1], sup: m[2] }); else if (part) out.push({ text: part });
  }
  return out;
}
