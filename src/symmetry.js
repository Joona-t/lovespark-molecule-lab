// Point-group detection for the structure on screen (0.7.0). Pure functions: no DOM, no OpenChemLib; tested in
// tests/symmetry.test.mjs on idealised and on generated geometries.
//
// The method (written out in docs/POINT-GROUP.md):
//  1. Centre the atoms on their centre of mass.
//  2. A symmetry operation (a rotation Cn, a reflection sigma, an improper rotation Sn, the inversion i) is accepted when
//     it moves every atom to within TOL (0.1 A) of an atom of the same element and isotope, each atom used once. That is
//     the whole definition of "symmetric" here: a structure within 0.1 A of a symmetric one is given that symmetry.
//  3. Candidate axes and planes are generated from the atoms themselves, shell by shell (atoms of one element at one
//     distance from the centre: an operation can only permute atoms within a shell): the principal axes of inertia,
//     the direction of each atom, the midpoint and the normal of each pair of atoms in a shell, the centroid of each
//     triple in a small shell (the C3 axes of an octahedron pass through faces, not atoms), and for planes the
//     perpendicular bisector of each pair and the plane through each found axis and each atom.
//  4. Every candidate is tested; axes and planes found more than once (within 6 degrees) are one element.
//  5. The group is named by the standard decision tree for Schoenflies point groups: linear (C∞v, D∞h); two or more
//     axes of order 3 or more (T, Td, Th, O, Oh, I, Ih); a principal axis Cn with n perpendicular C2 axes (Dn, Dnh, Dnd);
//     a principal axis alone (Cn, Cnh, Cnv, S2n); no axis (Cs, Ci, C1).
// Orders up to 8 are tested; a molecule with a higher proper axis is given the highest order found up to 8, and the
// page says orders above 8 are not looked for.

export const TOL = 0.1;                       // angstrom: how far an operation may move an atom from an atom of its kind
export const MAX_ORDER = 8;                   // the highest Cn tested
const SAME_DIR = Math.cos(6 * Math.PI / 180);  // two axes or plane normals within 6 degrees are one element
const PERP = Math.sin(6 * Math.PI / 180);      // |cos| below this: perpendicular (an axis in a plane, a C2 across the main axis)

/** Standard atomic weights (CIAAW, abridged) for the default centre of mass; the page passes its own element data. */
export const MASS = { H: 1.008, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Br: 79.904, I: 126.9 };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const n = norm(a); return n < 1e-9 ? null : [a[0] / n, a[1] / n, a[2] / n]; };
const mul = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];

/** Rotation by angle t about unit axis u (Rodrigues), as a row-major 3x3. */
export function rotation(u, t) {
  const c = Math.cos(t), s = Math.sin(t), k = 1 - c, [x, y, z] = u;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s,
    y * x * k + z * s, c + y * y * k, y * z * k - x * s,
    z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}
/** Reflection through the plane with unit normal n. */
export function reflection(n) {
  const [x, y, z] = n;
  return [1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * y * x, 1 - 2 * y * y, -2 * y * z, -2 * z * x, -2 * z * y, 1 - 2 * z * z];
}
const compose = (A, B) => {                                         // A after B
  const C = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return C;
};
/** Improper rotation Sn about unit axis u: rotation by 2 pi / n, then reflection through the plane normal to u. */
export const improper = (u, n) => compose(reflection(u), rotation(u, 2 * Math.PI / n));
export const INVERSION = [-1, 0, 0, 0, -1, 0, 0, 0, -1];

/** Eigenvectors of a symmetric 3x3 (row-major) by Jacobi rotations: { values, vectors } (vectors[k] is a unit vector). */
export function eigenSymmetric(A) {
  const a = [[A[0], A[1], A[2]], [A[3], A[4], A[5]], [A[6], A[7], A[8]]];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] * a[p][q];
    if (off < 1e-24) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return { values: [a[0][0], a[1][1], a[2][2]], vectors: [0, 1, 2].map(k => [v[0][k], v[1][k], v[2][k]]) };
}

/** The atoms as { kind, p } centred on their centre of mass. massOf(el) -> mass; falls back to MASS, then to 1. */
export function centred(atoms, massOf = el => MASS[el]) {
  let M = 0; const c = [0, 0, 0];
  const w = atoms.map(a => { const m = (a.iso || massOf(a.el) || MASS[a.el] || 1); M += m; c[0] += m * a.x; c[1] += m * a.y; c[2] += m * a.z; return m; });
  for (let k = 0; k < 3; k++) c[k] /= M;
  return { list: atoms.map((a, i) => ({ kind: a.iso ? `${a.el}${a.iso}` : a.el, p: [a.x - c[0], a.y - c[1], a.z - c[2]], m: w[i] })), com: c };
}

/**
 * Match each atom's image under the operation M to the nearest unused atom of its kind: { perm, worst } (perm[i] is the
 * atom atom i goes to, worst the largest distance), or null when some image has no partner within tol.
 */
export function match(list, M, tol = TOL) {
  const used = new Uint8Array(list.length), perm = new Array(list.length);
  let worst = 0;
  for (let i = 0; i < list.length; i++) {
    const q = mul(M, list[i].p);
    let best = -1, bd = tol;
    for (let j = 0; j < list.length; j++) {
      if (used[j] || list[j].kind !== list[i].kind) continue;
      const d = Math.hypot(q[0] - list[j].p[0], q[1] - list[j].p[1], q[2] - list[j].p[2]);
      if (d < bd) { bd = d; best = j; }
    }
    if (best < 0) return null;
    used[best] = 1; perm[i] = best; if (bd > worst) worst = bd;
  }
  return { perm, worst };
}
/** How far the operation M is from mapping the atoms onto themselves (match's worst), or Infinity when it does not. */
export const deviation = (list, M, tol = TOL) => match(list, M, tol)?.worst ?? Infinity;
const holds = (list, M, tol) => deviation(list, M, tol) <= tol;

/** Shells: atoms of one kind at one distance from the centre (within tol), centre atoms left out. Lists of indices. */
function shells(list, tol) {
  const by = new Map();
  list.forEach((a, i) => { const r = norm(a.p); if (r < tol) return; if (!by.has(a.kind)) by.set(a.kind, []); by.get(a.kind).push([r, i]); });
  const out = [];
  for (const arr of by.values()) {
    arr.sort((x, y) => x[0] - y[0]);
    let cur = [arr[0][1]], last = arr[0][0];
    for (let k = 1; k < arr.length; k++) { if (arr[k][0] - last > tol) { out.push(cur); cur = []; } cur.push(arr[k][1]); last = arr[k][0]; }
    out.push(cur);
  }
  return out.sort((a, b) => a.length - b.length);
}

/**
 * Add unit vector u to a list of candidate directions unless one within half a degree (either sign) is there. Candidates
 * are kept apart only this little: a principal axis of a symmetric top points anywhere in its degenerate plane, and at
 * 6 degrees it hid benzene's C2 axes 5 degrees from it (found by the shaken-benzene test).
 */
const CAND_SAME = Math.cos(0.5 * Math.PI / 180);
function addDir(dirs, u) {
  if (!u) return;
  for (const d of dirs) if (Math.abs(dot(d, u)) > CAND_SAME) return;
  dirs.push(u);
}

/**
 * The point group of a structure: atoms [{ el, x, y, z, iso? }] in angstrom. opts: { tol, massOf }.
 * Returns { group, tol, linear, axes: [{ order, dir }], improper: [{ order, dir }], planes: [{ normal, kind }],
 * inversion, main, deviation, text } or { group: null, why } for fewer than two atoms.
 */
export function pointGroup(atoms, opts = {}) {
  const tol = opts.tol ?? TOL;
  if (!atoms || atoms.length < 2) return { group: null, tol, why: 'a single atom has the symmetry of a sphere, not a molecular point group' };
  const { list } = centred(atoms, opts.massOf);
  // inertia tensor, for the principal axes and the linear test
  const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const a of list) {
    const [x, y, z] = a.p, m = a.m;
    I[0] += m * (y * y + z * z); I[4] += m * (x * x + z * z); I[8] += m * (x * x + y * y);
    I[1] -= m * x * y; I[2] -= m * x * z; I[5] -= m * y * z;
  }
  I[3] = I[1]; I[6] = I[2]; I[7] = I[5];
  const eig = eigenSymmetric(I);
  // linear: every atom within tol of the line along the axis of least inertia
  const lineAxis = eig.vectors[eig.values.indexOf(Math.min(...eig.values))];
  const linear = list.every(a => norm(sub(a.p, lineAxis.map(x => x * dot(a.p, lineAxis)))) < tol);
  if (linear) {
    const inv = holds(list, INVERSION, tol);
    const group = inv ? 'D∞h' : 'C∞v';
    const res = { group, tol, linear: true, axes: [{ order: Infinity, dir: lineAxis }], improper: [], planes: [], inversion: inv, main: lineAxis };
    res.deviation = inv ? deviation(list, INVERSION, tol) : 0;
    res.text = inv ? 'a C∞ axis along the molecule, infinitely many mirror planes containing it, a mirror plane across it, infinitely many C2 axes across it, and a centre of inversion'
      : 'a C∞ axis along the molecule and infinitely many mirror planes containing it';
    return res;
  }
  // candidate axes
  const sh = shells(list, tol), cand = [];
  for (const v of eig.vectors) addDir(cand, unit(v));
  for (const s of sh) {
    const P = s.map(i => list[i].p);
    for (const p of P) addDir(cand, unit(p));
    if (P.length <= 64) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { addDir(cand, unit(add(P[i], P[j]))); addDir(cand, unit(cross(P[i], P[j]))); }
    if (P.length >= 3 && P.length <= 12) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) addDir(cand, unit(add(add(P[i], P[j]), P[k])));
  }
  let worst = 0;
  const keep = (M) => { const d = deviation(list, M, tol); if (d <= tol) { worst = Math.max(worst, d); return true; } return false; };
  // A candidate made from one or two atoms carries their error: 0.03 A of noise on an atom 1.4 A out tilts the axis by
  // about 1 degree, which moves an atom 2.5 A out by 0.1 A under a C2. So each candidate is first matched loosely (3 tol),
  // then re-estimated from every matched pair (refine), and only the re-estimated element is tested at tol.
  const refineAxis = (u, n) => {
    const m = match(list, rotation(u, 2 * Math.PI / n), 3 * tol);
    if (!m) return null;
    const v = [0, 0, 0];
    list.forEach((a, i) => {
      const b = list[m.perm[i]].p;
      const w = n === 2 ? add(a.p, b) : cross(a.p, b);               // along the axis: a C2 pair's sum; a Cn pair's cross product
      const s = Math.sign(dot(w, u)) || 1;
      v[0] += s * w[0]; v[1] += s * w[1]; v[2] += s * w[2];
    });
    return unit(v) || u;
  };
  const axes = [];
  for (const u0 of cand) {
    let order = 0, dir = u0;
    for (let n = MAX_ORDER; n >= 2; n--) {
      const u = refineAxis(u0, n);
      if (u && keep(rotation(u, 2 * Math.PI / n))) { order = n; dir = u; break; }
    }
    if (order && !axes.some(a => Math.abs(dot(a.dir, dir)) > SAME_DIR)) axes.push({ order, dir });
    else if (order) { const a = axes.find(x => Math.abs(dot(x.dir, dir)) > SAME_DIR); if (order > a.order) Object.assign(a, { order, dir }); }
  }
  const improperAxes = [];
  for (const a of axes) {
    let order = 0;
    for (let n = 2 * a.order; n >= 4; n -= 2) if (n % 2 === 0 && a.order % (n / 2) === 0 && keep(improper(a.dir, n))) { order = n; break; }
    if (order) improperAxes.push({ order, dir: a.dir });
  }
  // candidate planes
  const normals = [];
  for (const v of eig.vectors) addDir(normals, unit(v));
  for (const a of axes) addDir(normals, a.dir);
  for (const s of sh) {
    const P = s.map(i => list[i].p);
    if (P.length <= 64) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) addDir(normals, unit(sub(P[i], P[j])));
    for (const a of axes) for (const p of P) addDir(normals, unit(cross(a.dir, p)));
  }
  const refineNormal = n => {
    const m = match(list, reflection(n), 3 * tol);
    if (!m) return null;
    const v = [0, 0, 0];
    list.forEach((a, i) => { const w = sub(a.p, list[m.perm[i]].p), s = Math.sign(dot(w, n)) || 1; v[0] += s * w[0]; v[1] += s * w[1]; v[2] += s * w[2]; });
    return norm(v) > 1e-6 ? unit(v) : n;                             // every atom in the plane (a flat molecule's own plane): keep n
  };
  const planes = [];
  for (const n0 of normals) {
    const n = refineNormal(n0);
    if (n && !planes.some(p => Math.abs(dot(p.normal, n)) > SAME_DIR) && keep(reflection(n))) planes.push({ normal: n, kind: '' });
  }
  const inversion = keep(INVERSION);
  const res = classify(axes, improperAxes, planes, inversion);
  return { ...res, tol, linear: false, axes, improper: improperAxes, planes, inversion, deviation: worst, text: elementsText(axes, improperAxes, planes, inversion, res.main) };
}

/** Name the group from its elements (the standard decision tree). Returns { group, main } and marks each plane's kind. */
function classify(axes, improperAxes, planes, inversion) {
  const high = axes.filter(a => a.order >= 3);
  if (high.length >= 2) {
    const has = n => axes.some(a => a.order === n);
    for (const p of planes) p.kind = 'σ';
    if (has(5)) return { group: inversion ? 'Ih' : 'I', main: null };
    if (has(4)) return { group: inversion ? 'Oh' : 'O', main: null };
    return { group: inversion ? 'Th' : planes.length ? 'Td' : 'T', main: null };
  }
  if (!axes.length) {
    if (planes.length) { planes[0].kind = 'σ'; return { group: 'Cs', main: null }; }
    return { group: inversion ? 'Ci' : 'C1', main: null };
  }
  const n = Math.max(...axes.map(a => a.order));
  const perpTo = u => axes.filter(a => a.order === 2 && Math.abs(dot(a.dir, u)) < PERP).length;
  // the principal axis: the highest order; among equals (three C2), the one along an S4 if any (D2d), then the one with most C2 across it
  const tops = axes.filter(a => a.order === n);
  const s2n = a => improperAxes.some(s => s.order === 2 * n && Math.abs(dot(s.dir, a.dir)) > SAME_DIR);
  tops.sort((a, b) => (s2n(b) - s2n(a)) || (perpTo(b.dir) - perpTo(a.dir)));
  const main = tops[0].dir;
  const h = planes.find(p => Math.abs(dot(p.normal, main)) > SAME_DIR);
  const vertical = planes.filter(p => Math.abs(dot(p.normal, main)) < PERP);
  for (const p of planes) p.kind = p === h ? 'σh' : vertical.includes(p) ? 'σv' : 'σ';
  if (perpTo(main) >= n) {
    if (h) return { group: `D${n}h`, main };
    if (vertical.length >= n) { for (const p of vertical) p.kind = 'σd'; return { group: `D${n}d`, main }; }
    return { group: `D${n}`, main };
  }
  if (h) return { group: `C${n}h`, main };
  if (vertical.length >= n) return { group: `C${n}v`, main };
  if (s2n(tops[0])) return { group: `S${2 * n}`, main };
  return { group: `C${n}`, main };
}

const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
/** The symmetry elements in words, for the page: "1 C2 axis; 2 mirror planes containing the main axis (σv)". */
export function elementsText(axes, improperAxes, planes, inversion, main) {
  const parts = [];
  const orders = [...new Set(axes.map(a => a.order))].sort((a, b) => b - a);
  for (const n of orders) parts.push(plural(axes.filter(a => a.order === n).length, `C${n} axis`, `C${n} axes`));
  const sOrders = [...new Set(improperAxes.map(a => a.order))].sort((a, b) => b - a);
  for (const n of sOrders) parts.push(plural(improperAxes.filter(a => a.order === n).length, `S${n} axis`, `S${n} axes`));
  if (planes.length) {
    const k = { σh: 0, σv: 0, σd: 0, σ: 0 };
    for (const p of planes) k[p.kind || 'σ']++;
    if (k.σh) parts.push(`1 mirror plane across the main axis (σh)`);
    if (k.σv) parts.push(plural(k.σv, 'mirror plane containing the main axis (σv)', 'mirror planes containing the main axis (σv)'));
    if (k.σd) parts.push(plural(k.σd, 'mirror plane containing the main axis between the C2 axes (σd)', 'mirror planes containing the main axis between the C2 axes (σd)'));
    if (k.σ) parts.push(plural(k.σ, 'mirror plane', 'mirror planes'));
  }
  if (inversion) parts.push('a centre of inversion');
  return parts.length ? parts.join('; ') : 'no symmetry element but the identity';
}
