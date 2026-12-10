// The 2D structure editor's model (0.7.0): atoms and bonds in drawing units (a bond is 1 long, y up, as in a molfile),
// with undo and redo, ring templates, implicit hydrogens for display, and a V2000 molfile both ways. No DOM here: the
// page's drawing (src/draw.js) shows it and drives it, and tests/editor.test.mjs tests it under node. SMILES are made and
// read by OpenChemLib in the generator's worker (src/generate.js: smilesOfDrawing, drawingOfSmiles), never here.
// Why our own editor and not OpenChemLib's: docs/EDITOR.md.

/** The element palette, in the order the buttons show it; the letter keys that pick each (l for Cl, b for Br). */
export const PALETTE = ['C', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I', 'H'];
export const ELEMENT_KEYS = { c: 'C', n: 'N', o: 'O', s: 'S', p: 'P', f: 'F', l: 'Cl', b: 'Br', i: 'I', h: 'H' };
export const ELEMENT_NAMES = { C: 'carbon', N: 'nitrogen', O: 'oxygen', S: 'sulfur', P: 'phosphorus', F: 'fluorine', Cl: 'chlorine', Br: 'bromine', I: 'iodine', H: 'hydrogen', B: 'boron', Si: 'silicon' };
/** Bond stereo, as a V2000 molfile writes it (bond block, 4th field): 0 plain, 1 wedge (up), 6 hash (down), seen from the first atom. */
export const WEDGE = 1, HASH = 6;
export const BOND_WORDS = { 1: 'single', 2: 'double', 3: 'triple' };
export const STEREO_WORDS = { 0: '', 1: 'wedge', 6: 'hash' };
export const RINGS = { benzene: { size: 6, aromatic: true, name: 'benzene ring' }, cyclohexane: { size: 6, name: 'cyclohexane ring' }, cyclopentane: { size: 5, name: 'cyclopentane ring' } };
/** The most atoms a drawing may hold: well past what the generator takes (100 heavy atoms), so the generator's limit is the one said. */
export const ATOMS_MAX = 250;

/**
 * The usual valences, lowest first, for the hydrogens shown on an atom: the smallest valence that holds its bonds, minus
 * the bond orders. A charge moves N, P, O and S up one valence per + (and down per -), carbon to 3 either way, boron to 4
 * for -1. This is for showing the drawing (OH, NH2, CH3); OpenChemLib decides what the SMILES is, and refuses a valence
 * it does not accept, with its reason.
 */
const VALENCE = { C: [4], N: [3, 5], O: [2], S: [2, 4, 6], P: [3, 5], F: [1], Cl: [1, 3, 5, 7], Br: [1, 3, 5, 7], I: [1, 3, 5, 7], H: [1], B: [3], Si: [4] };
function valences(el, charge) {
  const list = VALENCE[el];
  if (!list) return null;
  if (el === 'C' && charge) return [3];
  if (el === 'B' && charge === -1) return [4];
  if (['N', 'P', 'O', 'S'].includes(el) && charge) return list.map(v => v + charge).filter(v => v >= 0);
  return list;
}
export function implicitH(el, bondOrders, charge = 0) {
  const list = valences(el, charge);
  if (!list) return 0;
  const need = list.find(v => v >= bondOrders);
  return need == null ? 0 : Math.max(0, need - bondOrders);
}
/** More bonds than the element's largest usual valence (a carbon with five): the page names such atoms. */
export function overfilled(el, bondOrders, charge = 0) {
  const list = valences(el, charge);
  return !!list && bondOrders > Math.max(...list);
}

const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

export class Drawing {
  constructor() { this.atoms = []; this.bonds = []; this.past = []; this.future = []; this.depth = 0; }

  // ------------------------------------------------------------ history
  snapshot() { return JSON.stringify({ atoms: this.atoms, bonds: this.bonds }); }
  restore(s) { const o = JSON.parse(s); this.atoms = o.atoms; this.bonds = o.bonds; }
  /** Run fn as one step of history: undo takes the drawing back to before it. fn returns its result; a throw changes nothing. */
  step(fn) {
    if (this.depth) return fn();                                     // inside another step: part of that one
    const before = this.snapshot();
    let out;
    this.depth = 1;
    try { out = fn(); } catch (err) { this.restore(before); throw err; } finally { this.depth = 0; }
    if (this.snapshot() !== before) { this.past.push(before); if (this.past.length > 200) this.past.shift(); this.future = []; }
    return out;
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo() { if (!this.past.length) return false; this.future.push(this.snapshot()); this.restore(this.past.pop()); return true; }
  redo() { if (!this.future.length) return false; this.past.push(this.snapshot()); this.restore(this.future.pop()); return true; }

  // ------------------------------------------------------------ reading
  get empty() { return this.atoms.length === 0; }
  bondBetween(a, b) { return this.bonds.findIndex(o => (o.a === a && o.b === b) || (o.a === b && o.b === a)); }
  neighbours(i) { return this.bonds.flatMap(o => (o.a === i ? [o.b] : o.b === i ? [o.a] : [])); }
  valenceUsed(i) { return this.bonds.reduce((s, o) => s + (o.a === i || o.b === i ? o.order : 0), 0); }
  hydrogens(i) { const a = this.atoms[i]; return implicitH(a.el, this.valenceUsed(i), a.q); }
  /** The atoms with more bonds than their element takes, by index. */
  overfilled() { return this.atoms.flatMap((a, i) => (overfilled(a.el, this.valenceUsed(i), a.q) ? [i] : [])); }
  /** An atom's name as the page says it: its element and its number in the drawing, C1, O2 (each atom counted, as in Numbers). */
  name(i) { return `${this.atoms[i].el}${i + 1}`; }

  // ------------------------------------------------------------ editing (each is one step of history)
  addAtom(el, x, y) {
    return this.step(() => {
      if (this.atoms.length >= ATOMS_MAX) throw new RangeError(`A drawing holds at most ${ATOMS_MAX} atoms.`);
      this.atoms.push({ el, x, y, q: 0 });
      return this.atoms.length - 1;
    });
  }
  /** A bond from a to b (a new bond of order 1, or the existing one left as it is). Returns its index. */
  addBond(a, b, order = 1) {
    return this.step(() => {
      if (a === b || !this.atoms[a] || !this.atoms[b]) throw new RangeError('A bond joins two different atoms.');
      const k = this.bondBetween(a, b);
      if (k >= 0) return k;
      this.bonds.push({ a, b, order, stereo: 0 });
      return this.bonds.length - 1;
    });
  }
  /** A new atom of element el bonded to atom a, placed where it crowds least (120 degrees from a chain, so chains zigzag). */
  grow(a, el) {
    return this.step(() => {
      const p = this.freeSpot(a);
      const i = this.addAtom(el, p.x, p.y);
      this.addBond(a, i, 1);
      return i;
    });
  }
  /** Where a new neighbour of atom a goes: 1 unit away, in the direction that is farthest from every other atom. */
  freeSpot(a) {
    const A = this.atoms[a], nb = this.neighbours(a).map(j => Math.atan2(this.atoms[j].y - A.y, this.atoms[j].x - A.x));
    const tries = [];
    if (!nb.length) tries.push(Math.PI / 6, -Math.PI / 6, Math.PI / 2, -Math.PI / 2, Math.PI);
    else if (nb.length === 1) tries.push(nb[0] + 2 * Math.PI / 3, nb[0] - 2 * Math.PI / 3, nb[0] + Math.PI);
    else {
      const s = [...nb].sort((p, q) => p - q), gaps = s.map((t, k) => [t, (k + 1 < s.length ? s[k + 1] : s[0] + 2 * Math.PI) - t]).sort((p, q) => q[1] - p[1]);
      for (const [t, g] of gaps) tries.push(t + g / 2);
    }
    for (let k = 0; k < 12; k++) tries.push(k * Math.PI / 6);
    const score = t => { const p = { x: A.x + Math.cos(t), y: A.y + Math.sin(t) }; return Math.min(...this.atoms.map((o, j) => (j === a ? Infinity : near(o, p)))); };
    let best = tries[0], bs = -1;
    for (const t of tries) { const s = score(t); if (s > 0.75) return { x: A.x + Math.cos(t), y: A.y + Math.sin(t) }; if (s > bs) { bs = s; best = t; } }
    return { x: A.x + Math.cos(best), y: A.y + Math.sin(best) };
  }
  setElement(i, el) { return this.step(() => { this.atoms[i].el = el; }); }
  /** Charge from -3 to +3. */
  setCharge(i, q) { return this.step(() => { this.atoms[i].q = Math.max(-3, Math.min(3, q)); }); }
  /** Single, double, triple, single again. A bond that becomes double or triple loses any wedge or hash. */
  cycleOrder(k) { return this.step(() => { const o = this.bonds[k]; o.order = o.order % 3 + 1; if (o.order > 1) o.stereo = 0; return o.order; }); }
  setOrder(k, order) { return this.step(() => { const o = this.bonds[k]; o.order = order; if (order > 1) o.stereo = 0; return order; }); }
  /** Plain, wedge, hash, plain, on a single bond; the narrow end is at the bond's first atom (from). from: the atom the wedge starts at. */
  cycleStereo(k, from) {
    return this.step(() => {
      const o = this.bonds[k];
      if (o.order !== 1) throw new RangeError('Only a single bond can be a wedge or a hash.');
      if (from != null && o.b === from) [o.a, o.b] = [o.b, o.a];     // the narrow end goes to the atom it is drawn from
      o.stereo = o.stereo === 0 ? WEDGE : o.stereo === WEDGE ? HASH : 0;
      return o.stereo;
    });
  }
  deleteBond(k) { return this.step(() => { this.bonds.splice(k, 1); }); }
  /** Remove atom i and its bonds; atoms after it move down one number. */
  deleteAtom(i) {
    return this.step(() => {
      this.atoms.splice(i, 1);
      this.bonds = this.bonds.filter(o => o.a !== i && o.b !== i).map(o => ({ ...o, a: o.a > i ? o.a - 1 : o.a, b: o.b > i ? o.b - 1 : o.b }));
    });
  }
  clear() { return this.step(() => { this.atoms = []; this.bonds = []; }); }
  /**
   * A ring of carbons: benzene (alternating double bonds, as a Kekulé structure; OpenChemLib reads it as aromatic),
   * cyclohexane or cyclopentane. at: an atom to hang the ring on by a new single bond, or null for a ring on its own,
   * to the right of what is drawn. Returns the ring's atom indices.
   */
  insertRing(kind, at = null) {
    const spec = RINGS[kind];
    if (!spec) throw new RangeError(`No ring template ${kind}.`);
    return this.step(() => {
      const n = spec.size, R = 1 / (2 * Math.sin(Math.PI / n));
      let cx, cy, start;
      if (at != null) {
        const p = this.freeSpot(at), A = this.atoms[at], dx = p.x - A.x, dy = p.y - A.y;
        cx = A.x + dx * (1 + R); cy = A.y + dy * (1 + R); start = Math.atan2(-dy, -dx);   // the first ring atom faces the anchor
      } else if (this.atoms.length) {
        cx = Math.max(...this.atoms.map(o => o.x)) + 1.5 + R; cy = this.atoms.reduce((s, o) => s + o.y, 0) / this.atoms.length; start = Math.PI;
      } else { cx = 0; cy = 0; start = Math.PI / 2; }
      const first = this.atoms.length;
      for (let k = 0; k < n; k++) { const t = start + 2 * Math.PI * k / n; this.addAtom('C', cx + R * Math.cos(t), cy + R * Math.sin(t)); }
      for (let k = 0; k < n; k++) this.bonds.push({ a: first + k, b: first + (k + 1) % n, order: spec.aromatic && k % 2 === 0 ? 2 : 1, stereo: 0 });
      if (at != null) this.bonds.push({ a: at, b: first, order: 1, stereo: 0 });
      return Array.from({ length: n }, (_, k) => first + k);
    });
  }

  // ------------------------------------------------------------ words, for the page and a screen reader
  /** "C2: carbon, charge +1, bonded to C1 (single), O3 (double); 2 hydrogens." */
  describeAtom(i) {
    const a = this.atoms[i], h = this.hydrogens(i);
    const nb = this.bonds.filter(o => o.a === i || o.b === i).map(o => `${this.name(o.a === i ? o.b : o.a)} (${BOND_WORDS[o.order]}${o.stereo ? `, ${STEREO_WORDS[o.stereo]}${o.a === i ? ' from here' : ' toward here'}` : ''})`);
    return `${this.name(i)}: ${ELEMENT_NAMES[a.el] || a.el}${a.q ? `, charge ${a.q > 0 ? '+' : '−'}${Math.abs(a.q)}` : ''}${nb.length ? `, bonded to ${nb.join(', ')}` : ', no bonds'}; ${h} hydrogen${h === 1 ? '' : 's'}.`;
  }
  /** "Bond C1–O2: double." */
  describeBond(k) {
    const o = this.bonds[k];
    return `Bond ${this.name(o.a)}–${this.name(o.b)}: ${BOND_WORDS[o.order]}${o.stereo ? `, ${STEREO_WORDS[o.stereo]} from ${this.name(o.a)}` : ''}.`;
  }
  /** The whole drawing in words: every atom and what it is bonded to. */
  describe() {
    if (this.empty) return 'The drawing is empty.';
    return `${this.atoms.length} atom${this.atoms.length === 1 ? '' : 's'} and ${this.bonds.length} bond${this.bonds.length === 1 ? '' : 's'}. ${this.atoms.map((_, i) => this.describeAtom(i)).join(' ')}`;
  }

  // ------------------------------------------------------------ molfile (V2000)
  /**
   * The drawing as a V2000 molfile: 2D coordinates, bond orders, wedges and hashes, charges in "M  CHG" lines. The counts
   * line's chiral flag is 1 when a wedge or hash is drawn, so OpenChemLib reads the drawn configuration as absolute, not
   * racemic (the lesson of BUG-107). Hydrogens are left implicit unless drawn.
   */
  toMolfile(name = 'drawing') {
    const pad = (v, w) => String(v).padStart(w);
    const chiral = this.bonds.some(o => o.stereo) ? 1 : 0;
    const lines = [name.slice(0, 80), '  MolLab    0000000000 2D', '',
      `${pad(this.atoms.length, 3)}${pad(this.bonds.length, 3)}  0  0${pad(chiral, 3)}  0  0  0  0  0999 V2000`];
    for (const a of this.atoms) lines.push(`${a.x.toFixed(4).padStart(10)}${a.y.toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    for (const o of this.bonds) lines.push(`${pad(o.a + 1, 3)}${pad(o.b + 1, 3)}${pad(o.order, 3)}${pad(o.stereo, 3)}  0  0  0`);
    const charged = this.atoms.map((a, i) => [i + 1, a.q]).filter(([, q]) => q);
    for (let k = 0; k < charged.length; k += 8) {
      const part = charged.slice(k, k + 8);
      lines.push(`M  CHG${pad(part.length, 3)}${part.map(([i, q]) => `${pad(i, 4)}${pad(q, 4)}`).join('')}`);
    }
    lines.push('M  END');
    return lines.join('\n') + '\n';
  }
  /**
   * Read a V2000 molfile into this drawing (one step of history). Bond types 1 to 3 are kept; an aromatic bond (4) is
   * read as single, which OpenChemLib's own molfiles do not write. Stereo 1 and 6 are kept, anything else dropped.
   * Throws RangeError with the line when the file is not V2000 or is cut short.
   */
  loadMolfile(text) {
    const L = text.replace(/\r/g, '').split('\n');
    const counts = L[3] || '';
    if (!/V2000/.test(counts)) throw new RangeError('Line 4: only V2000 molfiles are read here.');
    const na = parseInt(counts.slice(0, 3), 10), nb = parseInt(counts.slice(3, 6), 10);
    if (!(na >= 0 && nb >= 0)) throw new RangeError('Line 4: the atom and bond counts are not numbers.');
    if (na > ATOMS_MAX) throw new RangeError(`It has ${na} atoms; a drawing holds at most ${ATOMS_MAX}.`);
    const atoms = [], bonds = [];
    const CHG = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };
    for (let k = 0; k < na; k++) {
      const s = L[4 + k];
      if (s == null || s.length < 34) throw new RangeError(`Line ${5 + k}: ${s ? 'atom ' + (k + 1) + ' is cut short' : `the file ends before atom ${k + 1}`}.`);
      atoms.push({ el: s.slice(31, 34).trim(), x: +s.slice(0, 10) || 0, y: +s.slice(10, 20) || 0, q: CHG[parseInt(s.slice(36, 39), 10)] || 0 });
    }
    for (let k = 0; k < nb; k++) {
      const s = L[4 + na + k];
      if (s == null || s.length < 9) throw new RangeError(`Line ${5 + na + k}: ${s ? 'bond ' + (k + 1) + ' is cut short' : `the file ends before bond ${k + 1}`}.`);
      const a = parseInt(s.slice(0, 3), 10) - 1, b = parseInt(s.slice(3, 6), 10) - 1, t = parseInt(s.slice(6, 9), 10), st = parseInt(s.slice(9, 12), 10) || 0;
      bonds.push({ a, b, order: t >= 1 && t <= 3 ? t : 1, stereo: t === 1 && (st === WEDGE || st === HASH) ? st : 0 });
    }
    const charges = L.slice(4 + na + nb).filter(s => s.startsWith('M  CHG'));
    if (charges.length) for (const a of atoms) a.q = 0;               // M  CHG overrides the atom block's charges
    for (const s of charges) { const n = parseInt(s.slice(6, 9), 10); for (let k = 0; k < n; k++) { const i = parseInt(s.slice(9 + 8 * k, 13 + 8 * k), 10) - 1, q = parseInt(s.slice(13 + 8 * k, 17 + 8 * k), 10); if (atoms[i]) atoms[i].q = q; } }
    // OpenChemLib lays a drawing out with bonds about 1 long; any other scale is brought to 1
    // (a file already at 1, within 5%, is left exactly as written, so the editor's own molfiles read back unchanged)
    const lens = bonds.map(o => Math.hypot(atoms[o.a].x - atoms[o.b].x, atoms[o.a].y - atoms[o.b].y)).filter(d => d > 1e-6).sort((p, q) => p - q);
    const med = lens.length ? lens[lens.length >> 1] : 1, k = Math.abs(med - 1) > 0.05 ? 1 / med : 1;
    for (const a of atoms) { a.x *= k; a.y *= k; }
    return this.step(() => { this.atoms = atoms; this.bonds = bonds; });
  }
}
