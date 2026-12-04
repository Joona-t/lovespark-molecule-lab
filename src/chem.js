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
  for (let i = 4 + na + nb; i < lines.length && !lines[i].startsWith('M  END'); i++) {
    if (!lines[i].startsWith('M  CHG')) continue;
    const t = lines[i].slice(9).trim().split(/\s+/).map(Number);        // atom, charge, atom, charge, ...
    for (let k = 0; k + 1 < t.length; k += 2) if (Number.isInteger(t[k + 1]) && atoms[t[k] - 1]) atoms[t[k] - 1].q = t[k + 1];
  }
  const cid = /> <PUBCHEM_COMPOUND_CID>\r?\n(\d+)/.exec(text);
  const flat = atoms.every(a => a.z === 0);
  return checkModel({ atoms, bonds, cid: cid ? +cid[1] : null, dim: flat && atoms.length > 2 ? 2 : 3 }, known);
}
// a coordinate field: blank or junk is NaN (not 0, which is what +'' would give)
const num = s => (/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(s) ? +s : NaN);

/**
 * A model is drawable only if: at least one atom, every element symbol known, every coordinate finite, every bond
 * between two different atoms that exist, with a whole-number order. Returns the model; throws BadRecord otherwise.
 * Used on what PubChem sends and again on what comes back out of this browser's store.
 */
export function checkModel(model, known) {
  if (!model || !Array.isArray(model.atoms) || !Array.isArray(model.bonds)) throw new BadRecord('not a structure');
  const n = model.atoms.length;
  if (!n) throw new BadRecord('the structure has no atoms');
  for (const a of model.atoms) {
    if (!a || typeof a.el !== 'string' || !known.has(a.el)) throw new BadRecord(`unknown element ${JSON.stringify(a?.el)}`);
    if (![a.x, a.y, a.z].every(Number.isFinite)) throw new BadRecord(`a ${a.el} atom has no usable position`);
  }
  for (const b of model.bonds) {
    if (!b || !Number.isInteger(b.a) || !Number.isInteger(b.b) || b.a < 0 || b.b < 0 || b.a >= n || b.b >= n || b.a === b.b) throw new BadRecord('a bond joins atoms that are not there');
    if (!Number.isInteger(b.order)) throw new BadRecord('a bond has no order');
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

/** Atom counts in Hill order: carbon, hydrogen, then the rest alphabetically (all alphabetical when there is no carbon). */
export function hillFormula(atoms) {
  const n = Object.create(null);
  for (const a of atoms) n[a.el] = (n[a.el] || 0) + 1;
  const els = Object.keys(n).sort();
  const order = n.C ? ['C', ...(n.H ? ['H'] : []), ...els.filter(e => e !== 'C' && e !== 'H')] : els;
  return order.map(el => ({ el, n: n[el] }));
}
export const formulaText = parts => parts.map(p => p.el + (p.n > 1 ? p.n : '')).join('');

/** Molar mass in g/mol from the element table ({ symbol: { mass } }); null if an element is missing. */
export function molarMass(parts, bySymbol) {
  let m = 0;
  for (const p of parts) { const e = own(bySymbol, p.el); if (!e || e.mass == null) return null; m += e.mass * p.n; }
  return m;
}

/** Number of separate pieces (2 for a drawn Na+ and Cl-, 1 for a molecule). */
export function pieces(model) {
  const parent = model.atoms.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const b of model.bonds) parent[find(b.a)] = find(b.b);
  return new Set(parent.map((_, i) => find(i))).size;
}

/** Plain-language summary, used as the text alternative to the 3D picture. */
export function describe(model, bySymbol) {
  const parts = hillFormula(model.atoms);
  const name = p => `${p.n} ${(own(bySymbol, p.el)?.name || p.el).toLowerCase()}`;
  const total = model.atoms.length;
  const orders = [0, 0, 0, 0];
  for (const b of model.bonds) orders[Math.min(b.order, 3)]++;
  const kinds = [[1, 'single'], [2, 'double'], [3, 'triple']].filter(([o]) => orders[o]).map(([o, w]) => `${orders[o]} ${w}`);
  const bonds = model.bonds.length ? `${model.bonds.length} bond${model.bonds.length === 1 ? '' : 's'} drawn (${kinds.join(', ')})` : 'no bonds drawn';
  return `${total} atom${total === 1 ? '' : 's'}: ${parts.map(name).join(', ')}. ${bonds[0].toUpperCase()}${bonds.slice(1)}.`;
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
 * Build n x n x n cells of a crystal. spec: { type, a, species: [A] or [A, B], cOverA (hcp only) }.
 * Returns a model with lines (the cell outline), nn (nearest-neighbour distance, A) and hetero.
 */
export function buildLattice(spec, n = 1) {
  if (spec.type === 'hcp') return buildHcp(spec, n);
  const def = CUBIC[spec.type];
  if (!def) throw new Error(`unknown lattice type ${spec.type}`);
  const { a } = spec, atoms = [], eps = 1e-9, half = (n * a) / 2;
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
/** Neutrons in an atom of average mass. Real atoms come as isotopes with different counts; this is the nearest whole number. */
export const neutronsAverage = (mass, z) => (mass == null ? null : Math.max(0, Math.round(mass) - z));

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
 * PubChem formula-search rows ({ CID, Title, Charge, IsotopeAtomCount, CovalentUnitCount }) to at most max candidates
 * { label, cid }, in PubChem's order, plus more: true when some were left out by the cap.
 * Left out: records without a whole-number CID, charged, isotope-labelled, nameless, over-long (> 60) and code-named (CID 123, SCHEMBL123) records; a
 * title that repeats an earlier one ("Water, sterile filtered" after "Water"); and mixtures of separate molecules
 * ("Cyclopropane--water (1/1)") whenever at least one record is a single molecule. With no single molecule at all
 * (salts like ClNa, hydrates like CuH10O9S) the multi-unit records are kept. No CovalentUnitCount counts as one unit (BUG-016).
 */
export function pickCandidates(rows, max, known = null) {
  const named = rows.filter(p => { const t = p?.Title || ''; return p && Number.isSafeInteger(p.CID) && p.CID > 0 && typeof t === 'string' && !p.Charge && !p.IsotopeAtomCount && t && t.length <= 60 && !/^(CID \d+|SCHEMBL\d+)$/i.test(t); });
  const units = p => p.CovalentUnitCount ?? 1;
  const pool = named.some(p => units(p) === 1) ? named.filter(p => units(p) === 1) : named;
  const list = [];
  let more = false;
  for (const p of pool) {
    const t = p.Title.toLowerCase();
    if (list.some(c => t === c.label.toLowerCase() || t.startsWith(c.label.toLowerCase() + ','))) continue;
    if (list.length >= max) { more = true; break; }
    list.push({ label: plainCase(p.Title, known), cid: p.CID });
  }
  return { list, more };
}

/** Names a person might type, reduced to one form: lower case, single spaces, no trailing dot. */
export const normalise = s => s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.]+$/, '').trim();

// ---------------------------------------------------------------- compositions
const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
/** Limits on what a typed or linked formula may ask for: past these the page would freeze or draw nonsense. */
export const FORMULA_LIMITS = { chars: 200, depth: 10, atoms: 10000 };

/**
 * Compile a typed composition into atom counts: "C2H6O", "Ca(OH)2", "CuSO4·5H2O", "Fe2(SO4)3", "H₂O".
 * known: Set of valid element symbols. Returns { ok: true, counts: { C: 2, H: 6, O: 1 }, atoms: 9 }
 * or { ok: false, error: 'plain-language reason', at: character position }.
 * Refused before any work: more than 200 characters. Refused while compiling: brackets more than 10 deep, more than 10,000 atoms.
 */
export function parseFormula(text, known) {
  const { chars, depth: maxDepth, atoms: maxAtoms } = FORMULA_LIMITS;
  if (text.trim().length > chars) return { ok: false, error: `That is longer than ${chars} characters, too long for a formula.`, at: chars };
  const src = [...text.trim()].map(ch => (SUBSCRIPTS.includes(ch) ? String(SUBSCRIPTS.indexOf(ch)) : ch)).join('').replace(/\s+/g, '');
  if (!src) return { ok: false, error: 'Nothing typed.', at: 0 };
  let i = 0;
  const fail = (error, at = i) => { throw Object.assign(new Error(error), { at }); };
  const number = () => { const m = /^\d+/.exec(src.slice(i)); if (!m) return null; i += m[0].length; const n = +m[0]; if (n < 1 || n > 9999) fail(`The count ${m[0]} is out of range.`, i - m[0].length); return n; };
  const tooMany = () => fail(`That is more than ${maxAtoms.toLocaleString('en')} atoms, too many to draw.`);
  const add = (into, from, k) => { for (const [el, n] of Object.entries(from)) { into[el] = (into[el] || 0) + n * k; if (into[el] > maxAtoms) tooMany(); } };
  const CLOSE = { '(': ')', '[': ']' };
  function group(until, depth) {                                   // a run of elements and bracketed groups
    const counts = Object.create(null);
    let seen = 0;
    while (i < src.length && src[i] !== until && !'·.*'.includes(src[i])) {
      const ch = src[i];
      if (ch === '(' || ch === '[') {
        if (depth >= maxDepth) fail(`Brackets inside brackets go more than ${maxDepth} deep here.`);
        const open = i++; const inner = group(CLOSE[ch], depth + 1);
        if (src[i] !== CLOSE[ch]) fail(`The bracket opened here is never closed.`, open);
        i++; add(counts, inner, number() ?? 1);
      } else if (/[A-Z]/.test(ch)) {
        const two = src.slice(i, i + 2), sym = /^[A-Z][a-z]$/.test(two) && known.has(two) ? two : ch;
        if (!known.has(sym)) fail(`“${/^[A-Z][a-z]/.test(two) ? two : ch}” is not an element symbol.`);
        i += sym.length; add(counts, { [sym]: 1 }, number() ?? 1);
      } else if (ch === ')' || ch === ']') fail('This closing bracket has no opening bracket.');
      else if (/[a-z]/.test(ch)) fail(`Element symbols start with a capital letter (“${ch}” here).`);
      else if (/\d/.test(ch)) fail('A number has to follow an element or a bracket.');
      else if (ch === '+' || ch === '-') fail('Charges are not supported yet: type the neutral composition.');
      else fail(`“${ch}” does not belong in a formula.`);
      seen++;
    }
    if (!seen) fail(until ? 'These brackets are empty.' : 'An element is missing here.');
    return counts;
  }
  try {
    const total = Object.create(null);
    for (;;) {                                                     // parts joined by a dot: CuSO4·5H2O
      const k = number() ?? 1;
      add(total, group(null, 0), k);
      if (i >= src.length) break;
      if ('·.*'.includes(src[i])) { i++; if (i >= src.length) fail('Something has to follow the dot.'); continue; }
      fail('This closing bracket has no opening bracket.');
    }
    const atoms = Object.values(total).reduce((s, n) => s + n, 0);
    if (atoms > maxAtoms) tooMany();
    return { ok: true, counts: { ...total }, atoms };
  } catch (e) {
    if (e.at == null) throw e;
    return { ok: false, error: e.message, at: e.at };
  }
}

/** Atom counts ({ C: 2, H: 6 }) as Hill-ordered parts [{ el, n }], the order formulas are written and searched in. */
export function hillParts(counts) {
  const els = Object.keys(counts).sort();
  const order = counts.C ? ['C', ...(counts.H ? ['H'] : []), ...els.filter(e => e !== 'C' && e !== 'H')] : els;
  return order.map(el => ({ el, n: counts[el] }));
}

// ---------------------------------------------------------------- text for the facts panel
/** An ion's charge as superscript text: 1 -> "⁺", -2 -> "²⁻", 3 -> "³⁺". */
export const sup = q => (Math.abs(q) > 1 ? ['', '', '²', '³', '⁴'][Math.abs(q)] || Math.abs(q) : '') + (q > 0 ? '⁺' : '⁻');

/** A temperature in kelvin with its Celsius value: 1811 -> "1811 K (1538 °C)"; no value -> "—". */
export const celsiusText = k => (k == null ? '—' : `${k} K (${(k - 273.15).toFixed(0)} °C)`);

/** "[Ar]4s2 3d6" -> [{ text: '[Ar] ' }, { text: '4s', sup: '2' }, { text: ' ' }, { text: '3d', sup: '6' }]: the page writes sup as a superscript. */
export function configParts(config) {
  const out = [];
  for (const part of config.replace(/\]/, '] ').split(/(\d[spdfg]\d+)/)) {
    const m = /^(\d[spdfg])(\d+)$/.exec(part);
    if (m) out.push({ text: m[1], sup: m[2] }); else if (part) out.push({ text: part });
  }
  return out;
}
