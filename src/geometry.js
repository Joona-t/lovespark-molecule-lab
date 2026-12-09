// The generator's pure checks: the geometry audit, the stereo comparison and the RMSD between two shapes of one molecule.
// No DOM, no OpenChemLib: tests/generate.test.mjs runs them under node, and tools/check_generator.mjs uses them as its gate.
// A model is { atoms: [{ el, x, y, z }], bonds: [{ a, b, order, arom? }] } with coordinates in angstrom (as in chem.js).

/**
 * The audit's thresholds, from Friedrich et al.'s conformer benchmark (research/READING-NOTES-gen-validate.md, item 7):
 * a bond more than 0.2 A from the ideal for its type; an angle more than 12 degrees from its VSEPR angle (16 for O, S and
 * P); an aromatic ring more than 20 degrees out of plane; a clash where two atoms 1-4 or further apart overlap by more
 * than 30% of the sum of their van der Waals radii.
 */
export const AUDIT = { bond: 0.2, angle: 12, angleOSP: 16, ring: 20, clash: 0.30 };

/**
 * Ideal bond lengths are sums of additive covalent radii in angstrom: Pyykko and Atsumi's single- and double-bond radii
 * (Chem. Eur. J. 2009, 15, 186 and 12770) and Pyykko, Riedel and Patzschke's triple-bond radii (Chem. Eur. J. 2005, 11,
 * 3511), as tabulated on Wikipedia's "Covalent radius" page (research/raw/wp-covalent-radius.txt, read 2026-12-09; the
 * papers themselves were not read). An aromatic bond's ideal is the mean of its single and double sums (our choice).
 */
export const COVALENT = {
  H: [0.32, null, null], B: [0.85, 0.78, 0.73], C: [0.75, 0.67, 0.60], N: [0.71, 0.60, 0.54], O: [0.63, 0.57, 0.53],
  F: [0.64, 0.59, 0.53], Si: [1.16, 1.07, 1.02], P: [1.11, 1.02, 0.94], S: [1.03, 0.94, 0.95], Cl: [0.99, 0.95, 0.93],
  Br: [1.14, 1.09, 1.10], I: [1.33, 1.29, 1.25],
};
/**
 * Van der Waals radii in angstrom for the clash test: Bondi (J. Phys. Chem. 1964, 68, 441), read from the Bondi column of
 * Alvarez's Table 1 (Dalton Trans. 2013, 42, 8617; research/sources/alvarez2013.txt). Silicon's 2.10 is Bondi's value as
 * commonly quoted and could not be matched unambiguously in the extracted table [unverified].
 */
export const VDW = { H: 1.20, B: 1.92, C: 1.70, N: 1.55, O: 1.52, F: 1.47, Si: 2.10, P: 1.80, S: 1.80, Cl: 1.75, Br: 1.85, I: 1.98 };

const sub = (p, q) => [p.x - q.x, p.y - q.y, p.z - q.z];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const norm = u => Math.hypot(u[0], u[1], u[2]);
const DEG = 180 / Math.PI;
export const distance = (p, q) => norm(sub(p, q));
export function angleAt(p, o, q) {
  const u = sub(p, o), v = sub(q, o);
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (norm(u) * norm(v))))) * DEG;
}
/** The torsion p-q-r-s in degrees, -180 to 180. */
export function dihedral(p, q, r, s) {
  const b0 = sub(p, q), b1 = sub(r, q), b2 = sub(s, r);
  const n1 = norm(b1), u = b1.map(x => x / n1);
  const v = b0.map((x, i) => x - dot(b0, u) * u[i]), w = b2.map((x, i) => x - dot(b2, u) * u[i]);
  return Math.atan2(dot(cross(u, v), w), dot(v, w)) * DEG;
}

/** Neighbour lists of a model: near[i] = [{ j, order, arom }]. */
export function neighbours(model) {
  const near = model.atoms.map(() => []);
  for (const b of model.bonds) { near[b.a].push({ j: b.b, order: b.order, arom: !!b.arom }); near[b.b].push({ j: b.a, order: b.order, arom: !!b.arom }); }
  return near;
}

/** Bonds between atoms, counted along the graph, from atom s to every atom (Infinity when not connected). */
function hops(near, s) {
  const d = near.map(() => Infinity); d[s] = 0;
  for (let q = [s], i = 0; i < q.length; i++) for (const { j } of near[q[i]]) if (d[j] === Infinity) { d[j] = d[q[i]] + 1; q.push(j); }
  return d;
}

/**
 * The smallest ring through each ring bond: for every bond, the shortest path between its two atoms without that bond.
 * Returns { rings: [[atom, ...]] (each smallest ring once, in path order), system: ring-system number per atom or -1 }.
 */
export function rings(model) {
  const near = neighbours(model), seen = new Set(), out = [];
  for (const b of model.bonds) {
    const prev = new Map([[b.a, -1]]), q = [b.a];
    for (let i = 0; i < q.length && !prev.has(b.b); i++) {
      for (const { j } of near[q[i]]) {
        if (prev.has(j) || (q[i] === b.a && j === b.b)) continue;
        prev.set(j, q[i]); q.push(j);
      }
    }
    if (!prev.has(b.b)) continue;
    const path = [];
    for (let k = b.b; k !== -1; k = prev.get(k)) path.push(k);
    const key = [...path].sort((x, y) => x - y).join(',');
    if (!seen.has(key)) { seen.add(key); out.push(path); }
  }
  // ring systems: rings that share an atom are one system
  const system = model.atoms.map(() => -1);
  let n = 0;
  const parent = out.map((_, i) => i), find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (out[i].some(a => out[j].includes(a))) parent[find(i)] = find(j);
  const ids = new Map();
  out.forEach((r, i) => { const root = find(i); if (!ids.has(root)) ids.set(root, n++); for (const a of r) system[a] = ids.get(root); });
  return { rings: out, system };
}

/** The ideal bond length for a bond (sum of covalent radii for its order), or null when an element has no radius here. */
export function idealBond(e1, e2, order, arom) {
  const r1 = COVALENT[e1], r2 = COVALENT[e2];
  if (!r1 || !r2) return null;
  const sum = k => (r1[k] != null && r2[k] != null ? r1[k] + r2[k] : null);
  if (arom) { const s = sum(0), d = sum(1); return s != null && d != null ? (s + d) / 2 : s; }
  return sum(Math.min(3, Math.max(1, order)) - 1) ?? sum(0);
}

/**
 * Divalent sulfur and trivalent phosphorus (atoms with lone pairs, below the second row) bond at angles well below the
 * tetrahedral, which VSEPR does not put a number on. NIST CCCBDB's experimental values (retrieved 2026-12-09,
 * research/sources/cccbdb-*.txt): H2S 92.11, PH3 93.3, thiophene's C-S-C 92.2, dimethyl sulfide's C-S-C 98.9 degrees.
 * The audit's ideal there is the middle of that range (our choice, stated in the README).
 */
export const LONE_PAIR_SP = 95.5;
/** A regular polygon's interior angle: a planar ring of n atoms. */
const interior = n => ((n - 2) * 180) / n;
/** The smallest ring (of at most max atoms) in which both bonds i-p and i-q lie, or 0. */
function sharedRing(ringList, i, p, q, max) {
  const fits = ringList.filter(r => r.length <= max && adjacentInRing(r, i, p) && adjacentInRing(r, i, q));
  return fits.length ? Math.min(...fits.map(r => r.length)) : 0;
}
/** The shape VSEPR gives atom i from its neighbours and bonds: 'linear', 'planar', 'tetrahedral' or 'lone-pair-SP'. */
export function shapeOf(model, near, i) {
  const ns = near[i], el = model.atoms[i].el, doubles = ns.filter(x => x.order === 2 && !x.arom).length;
  if (ns.length >= 4) return 'tetrahedral';                      // includes P=O and S(=O)2: four groups around the atom
  if ((el === 'S' && ns.length === 2 && !doubles && !ns.some(x => x.order === 3)) || (el === 'P' && ns.length === 3 && !doubles && !ns.some(x => x.arom))) return 'lone-pair-SP';
  if ((el === 'S' || el === 'P') && ns.length === 3) return 'tetrahedral';   // a sulfoxide: three groups and a lone pair
  if (ns.length === 2 && (ns.some(x => x.order === 3) || doubles >= 2)) return 'linear';
  if (doubles || ns.some(x => x.arom)) return 'planar';
  // a nitrogen with three neighbours next to a double or aromatic bond (amide, aniline) is planar
  if (el === 'N' && ns.length === 3 && ns.some(x => near[x.j].some(y => y.j !== i && (y.order >= 2 || y.arom)))) return 'planar';
  return 'tetrahedral';
}
/**
 * The ideal angle at atom i between its neighbours p and q, or null when the audit gives none.
 * - S and P with lone pairs: LONE_PAIR_SP.
 * - Linear: 180. Tetrahedral: 109.47, except at an atom of a ring of 3, 4 or 5 atoms: there the ring's own interior angle
 *   (60, 90, 108) is the ideal for the angle inside the ring, and the other angles at that atom have none (they are
 *   pushed open by the ring: cubane's H-C-C is 125 degrees, cholesterol's C13-C17-C20 near 120, by geometry alone).
 * - An atom shared by two or more rings of up to 5 atoms (bridged and fused small rings): only 3- and 4-ring interior angles.
 * - Planar (three neighbours, sp2): the angles inside rings of up to 6 atoms take the ring's interior angle, and the
 *   others share what is left of 360 degrees (furan's exocyclic H-C-C: (360 - 108) / 2 = 126; indole's fusion atom: 132).
 * The ring rules are our extension of VSEPR, which does not describe rings (stated in the README).
 */
export function idealAngle(model, near, ringList, i, p, q) {
  const shape = shapeOf(model, near, i);
  if (shape === 'lone-pair-SP') return LONE_PAIR_SP;
  if (shape === 'linear') return 180;
  // an atom shared by two or more rings of up to 5 atoms (norbornane's bridge, 93.5 degrees in experiment and here; the
  // nitrogen where penicillin's two rings meet): only a 3- or 4-membered ring's interior angle has an ideal there
  if (ringList.filter(r => r.length <= 5 && r.includes(i)).length >= 2) {
    const n = sharedRing(ringList, i, p, q, 4);
    return n ? interior(n) : null;
  }
  if (shape === 'tetrahedral') {
    const n = sharedRing(ringList, i, p, q, 5);
    if (n) return interior(n);
    return ringList.some(r => r.length <= 5 && r.includes(i)) ? null : 109.47;
  }
  const ns = near[i].map(x => x.j);
  if (ns.length !== 3) { const n = sharedRing(ringList, i, p, q, 6); return n ? interior(n) : 120; }
  const pairs = [[ns[0], ns[1]], [ns[0], ns[2]], [ns[1], ns[2]]].map(([a, b]) => ({ a, b, n: sharedRing(ringList, i, a, b, 6) }));
  const fixed = pairs.filter(x => x.n), free = pairs.length - fixed.length;
  const own = pairs.find(x => (x.a === p && x.b === q) || (x.a === q && x.b === p));
  if (own.n) return interior(own.n);
  return (360 - fixed.reduce((t, x) => t + interior(x.n), 0)) / free;
}
const adjacentInRing = (r, a, b) => { const k = r.indexOf(a), m = r.indexOf(b); return k >= 0 && m >= 0 && (Math.abs(k - m) === 1 || Math.abs(k - m) === r.length - 1); };

/**
 * The geometry audit of one 3D model. Returns { ok, bonds, angles, rings, clashes, problems: [text], worst: {...} }.
 * Atoms are named as in the problems' text by element and 1-based index ("C3").
 */
export function audit(model) {
  const atoms = model.atoms, near = neighbours(model), { rings: ringList, system } = rings(model), problems = [];
  const tag = i => `${atoms[i].el}${i + 1}`;
  const worst = { bond: 0, angle: 0, ring: 0, clash: 0 };
  let nb = 0, na = 0, nr = 0;
  for (const b of model.bonds) {
    const ideal = idealBond(atoms[b.a].el, atoms[b.b].el, b.order, b.arom);
    if (ideal == null) continue;
    nb++;
    const dev = Math.abs(distance(atoms[b.a], atoms[b.b]) - ideal);
    worst.bond = Math.max(worst.bond, dev);
    if (dev > AUDIT.bond) problems.push(`bond ${tag(b.a)}–${tag(b.b)} is ${distance(atoms[b.a], atoms[b.b]).toFixed(3)} Å, ${dev.toFixed(3)} Å from the ideal ${ideal.toFixed(2)} Å`);
  }
  near.forEach((ns, i) => {
    const tol = ['O', 'S', 'P'].includes(atoms[i].el) ? AUDIT.angleOSP : AUDIT.angle;
    for (let x = 0; x < ns.length; x++) for (let y = x + 1; y < ns.length; y++) {
      const p = ns[x].j, q = ns[y].j, ideal = idealAngle(model, near, ringList, i, p, q), got = angleAt(atoms[p], atoms[i], atoms[q]);
      if (ideal == null) continue;
      na++;
      const dev = Math.abs(got - ideal);
      worst.angle = Math.max(worst.angle, dev);
      if (dev > tol) problems.push(`angle ${tag(p)}–${tag(i)}–${tag(q)} is ${got.toFixed(1)}°, ${dev.toFixed(1)}° from ${ideal.toFixed(1)}°`);
    }
  });
  const aromatic = ringList.filter(r => r.every((a, k) => near[a].some(x => x.j === r[(k + 1) % r.length] && x.arom)));
  for (const r of aromatic) {
    nr++;
    let most = 0;
    for (let k = 0; k < r.length; k++) most = Math.max(most, Math.abs(dihedral(...[0, 1, 2, 3].map(s => atoms[r[(k + s) % r.length]]))));
    worst.ring = Math.max(worst.ring, most);
    if (most > AUDIT.ring) problems.push(`aromatic ring ${r.map(tag).join('-')} is ${most.toFixed(1)}° out of plane`);
  }
  // clashes: atoms 3 or more bonds apart and not in one ring system; a hydrogen on N or O against an N, O or F is a
  // hydrogen bond, shorter than van der Waals contact by nature, and is not counted (our exception, stated in the README)
  const donorH = i => atoms[i].el === 'H' && near[i].some(x => ['N', 'O'].includes(atoms[x.j].el));
  const acceptor = i => ['N', 'O', 'F'].includes(atoms[i].el);
  let clashes = 0;
  for (let i = 0; i < atoms.length; i++) {
    const d = hops(near, i);
    for (let j = i + 1; j < atoms.length; j++) {
      if (d[j] < 3 || (system[i] >= 0 && system[i] === system[j])) continue;
      if ((donorH(i) && acceptor(j)) || (donorH(j) && acceptor(i))) continue;
      const ri = VDW[atoms[i].el], rj = VDW[atoms[j].el];
      if (!ri || !rj) continue;
      const overlap = 1 - distance(atoms[i], atoms[j]) / (ri + rj);
      worst.clash = Math.max(worst.clash, overlap);
      if (overlap > AUDIT.clash) { clashes++; problems.push(`atoms ${tag(i)} and ${tag(j)} are ${distance(atoms[i], atoms[j]).toFixed(2)} Å apart, ${Math.round(overlap * 100)}% inside their van der Waals contact`); }
    }
  }
  return { ok: !problems.length, bonds: nb, angles: na, rings: nr, clashes, problems, worst };
}

/**
 * Stereo kept or not: input and drawn are { atoms: { index: 'R' | 'S' | '?' }, bonds: { 'a-b': 'E' | 'Z' | '?' } },
 * '?' meaning a stereocentre or stereo double bond whose configuration is not specified. Returns { ok, mismatches,
 * undefined: [{ kind, where, drawn }], checked }: every specified one must be drawn as specified; every unspecified one
 * is listed with the form that was drawn. A specified centre the drawing has no configuration for is a mismatch too.
 */
export function compareStereo(input, drawn) {
  const mismatches = [], undef = [];
  let checked = 0;
  for (const [kind, key] of [['atom', 'atoms'], ['bond', 'bonds']]) {
    for (const [where, want] of Object.entries(input[key] || {})) {
      const got = (drawn[key] || {})[where] ?? null;
      if (want === '?') { undef.push({ kind, where, drawn: got && got !== '?' ? got : null }); continue; }
      checked++;
      if (got !== want) mismatches.push({ kind, where, want, got });
    }
  }
  return { ok: !mismatches.length, mismatches, undefined: undef, checked };
}

/**
 * Optimal superposition (Kabsch): the RMSD of point sets P and Q ([[x, y, z]], same order and length) after the best
 * rotation and translation. The rotation comes from Horn's quaternion method (the largest eigenvector of the 4 x 4
 * key matrix, found by Jacobi rotations), which gives the same minimum as Kabsch's SVD and never returns a reflection.
 */
export function kabschRMSD(P, Q) {
  const n = P.length;
  if (n !== Q.length || !n) throw new Error('kabschRMSD needs two equal, non-empty point sets');
  const mean = S => [0, 1, 2].map(k => S.reduce((t, p) => t + p[k], 0) / n);
  const cp = mean(P), cq = mean(Q);
  const A = P.map(p => p.map((v, k) => v - cp[k])), B = Q.map(q => q.map((v, k) => v - cq[k]));
  let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0, G = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = A[i], [bx, by, bz] = B[i];
    Sxx += ax * bx; Sxy += ax * by; Sxz += ax * bz; Syx += ay * bx; Syy += ay * by; Syz += ay * bz; Szx += az * bx; Szy += az * by; Szz += az * bz;
    G += ax * ax + ay * ay + az * az + bx * bx + by * by + bz * bz;
  }
  const K = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
  const lmax = Math.max(...jacobiEigenvalues(K));
  return Math.sqrt(Math.max(0, (G - 2 * lmax) / n));
}
/** Eigenvalues of a small symmetric matrix by cyclic Jacobi rotations. */
function jacobiEigenvalues(M) {
  const a = M.map(r => [...r]), n = a.length;
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
    }
  }
  return a.map((r, i) => r[i]);
}

/**
 * Every way of laying the heavy atoms of model B onto those of model A that keeps elements and bonds (graph
 * isomorphisms; bond orders are not compared, so a Kekule drawing matches either way round). Stops after cap mappings.
 * keep: which atoms take part (heavy atoms by default; the reference gate passes every atom).
 * Returns { maps: [[indexInB for each heavy atom of A]], heavyA, capped } ; maps is empty when the graphs differ.
 */
export function heavyMappings(A, B, cap = 20000, keep = a => a.el !== 'H') {
  const heavy = m => m.atoms.map((a, i) => i).filter(i => keep(m.atoms[i]));
  const hA = heavy(A), hB = heavy(B);
  const out = { maps: [], heavyA: hA, capped: false };
  if (hA.length !== hB.length) return out;
  const adj = (m, hs) => { const pos = new Map(hs.map((x, k) => [x, k])), l = hs.map(() => new Set()); for (const b of m.bonds) if (pos.has(b.a) && pos.has(b.b)) { l[pos.get(b.a)].add(pos.get(b.b)); l[pos.get(b.b)].add(pos.get(b.a)); } return l; };
  const gA = adj(A, hA), gB = adj(B, hB), n = hA.length;
  const label = (m, hs, g) => hs.map((x, k) => `${m.atoms[x].el}${g[k].size}`);
  const lA = label(A, hA, gA), lB = label(B, hB, gB);
  // visit A's atoms in breadth-first order, so each new atom has a placed neighbour to constrain it
  const order = [], seen = new Array(n).fill(false);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = true; order.push(s);
    for (let i = order.length - 1; i < order.length; i++) for (const j of gA[order[i]]) if (!seen[j]) { seen[j] = true; order.push(j); }
  }
  const map = new Array(n).fill(-1), used = new Array(n).fill(false);
  const step = k => {
    if (out.maps.length >= cap) { out.capped = true; return; }
    if (k === n) { out.maps.push(map.map(x => hB[x])); return; }
    const a = order[k];
    for (let b = 0; b < n; b++) {
      if (used[b] || lA[a] !== lB[b]) continue;
      let fits = true;
      for (const j of gA[a]) if (map[j] >= 0 && !gB[b].has(map[j])) { fits = false; break; }
      if (fits) for (const j of gB[b]) { const back = map.indexOf(j); if (back >= 0 && !gA[a].has(back)) { fits = false; break; } }
      if (!fits) continue;
      map[a] = b; used[b] = true;
      step(k + 1);
      map[a] = -1; used[b] = false;
      if (out.capped) return;
    }
  };
  step(0);
  return out;
}

/**
 * The heavy-atom RMSD between two shapes of one molecule, symmetry-aware: the smallest Kabsch RMSD over every mapping
 * heavyMappings finds (so two equivalent oxygens can swap). Returns { rmsd, atoms, mappings, capped } or null when the
 * two are not the same molecule.
 */
export function heavyRMSD(A, B, cap = 20000) {
  const { maps, heavyA, capped } = heavyMappings(A, B, cap);
  if (!maps.length) return null;
  const P = heavyA.map(i => [A.atoms[i].x, A.atoms[i].y, A.atoms[i].z]);
  let best = Infinity;
  for (const m of maps) best = Math.min(best, kabschRMSD(P, m.map(i => [B.atoms[i].x, B.atoms[i].y, B.atoms[i].z])));
  return { rmsd: best, atoms: heavyA.length, mappings: maps.length, capped };
}

/** A V2000 molfile of a model (atoms, bonds, charges, isotope labels), for the generator to read a PubChem record. */
export function toMolfile(model, title = '') {
  const pad = (s, n) => String(s).padStart(n), f = v => v.toFixed(4).padStart(10);
  const lines = [String(title).slice(0, 80), '  Molecule Lab', '', `${pad(model.atoms.length, 3)}${pad(model.bonds.length, 3)}  0  0  1  0  0  0  0  0999 V2000`];
  // the counts line's fifth field is the chiral flag: 1, because 3D coordinates give the absolute configuration (with 0,
  // OpenChemLib reads every stereocentre as racemic and writes SMILES without them)
  for (const a of model.atoms) lines.push(`${f(a.x)}${f(a.y)}${f(a.z)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
  for (const b of model.bonds) lines.push(`${pad(b.a + 1, 3)}${pad(b.b + 1, 3)}${pad(b.order, 3)}  0  0  0  0`);
  const prop = (tag, key) => { const xs = model.atoms.map((a, i) => [i + 1, a[key]]).filter(([, v]) => v); for (let k = 0; k < xs.length; k += 8) { const part = xs.slice(k, k + 8); lines.push(`M  ${tag}${pad(part.length, 3)}${part.map(([i, v]) => `${pad(i, 4)}${pad(v, 4)}`).join('')}`); } };
  prop('CHG', 'q'); prop('ISO', 'iso');
  lines.push('M  END');
  return lines.join('\n') + '\n';
}

// ------------------------------------------------------------------ 0.6.0: torsions, picked measurements, conformer duplicates

/**
 * Every proper torsion a-b-c-d of a model: b-c is a bond, a is bonded to b and d to c (a, d not the bond's own atoms, and
 * a != d, so a three-membered ring's a-b-c-a is left out). Each torsion once, read along the bond b-c in the order the
 * bond is stored. heavy: only torsions whose four atoms are all heavy (not hydrogen), the default of the page's table.
 * The value is dihedral(): IUPAC's sign convention (IUPAC Gold Book, "torsion angle"; Klyne and Prelog 1960): looking
 * along b to c, positive when the near bond a-b must turn clockwise, by less than 180 degrees, to eclipse the far bond
 * c-d. Range -180 to 180.
 */
export function torsions(model, { heavy = true } = {}) {
  const near = neighbours(model), out = [], keep = i => !heavy || model.atoms[i].el !== 'H';
  for (const bond of model.bonds) {
    const b = bond.a, c = bond.b;
    if (!keep(b) || !keep(c)) continue;
    for (const { j: a } of near[b]) {
      if (a === c || !keep(a)) continue;
      for (const { j: d } of near[c]) {
        if (d === b || d === a || !keep(d)) continue;
        out.push({ atoms: [a, b, c, d], degrees: dihedral(model.atoms[a], model.atoms[b], model.atoms[c], model.atoms[d]) });
      }
    }
  }
  return out;
}

/**
 * The measurement picked atoms give, in the order picked: 2 atoms a distance (angstrom), 3 an angle at the middle one,
 * 4 a dihedral (IUPAC sign, as torsions()). The atoms need not be bonded. Returns { kind, value, unit } or null for
 * fewer than 2 atoms; throws when an atom is picked twice or more than 4 are given.
 */
export function pickedMeasure(model, picked) {
  if (picked.length > 4) throw new Error('at most four atoms are measured at once');
  if (new Set(picked).size !== picked.length) throw new Error('an atom is picked twice');
  const p = picked.map(i => model.atoms[i]);
  if (p.some(a => !a)) throw new Error('an atom that is not there');
  if (p.length === 2) return { kind: 'distance', value: distance(p[0], p[1]), unit: 'Å' };
  if (p.length === 3) return { kind: 'angle', value: angleAt(p[0], p[1], p[2]), unit: '°' };
  if (p.length === 4) return { kind: 'dihedral', value: dihedral(p[0], p[1], p[2], p[3]), unit: '°' };
  return null;
}

/**
 * Conformers that are the same shape: the symmetry-aware heavy-atom RMSD (heavyRMSD's measure, the best rotation and the
 * graph's own symmetries, so two methyls or a ring flip map onto each other) to every conformer kept before it. list
 * must be sorted, lowest energy first: a conformer within cutoff (angstrom) of one already kept is a duplicate of that
 * one. Mirror images are not the same shape (a rotation never reflects): butane's two gauche forms are both kept.
 * Returns { kept: [index], duplicateOf: { index: keptIndex }, minRMSD: smallest RMSD between two kept, maps, capped }.
 */
export const CONFORMER_RMSD = 0.1;
export const SYMMETRY_CAP = 1000;
export function dedupeConformers(models, cutoff = CONFORMER_RMSD) {
  if (!models.length) return { kept: [], duplicateOf: {}, minRMSD: null, maps: 0, capped: false };
  const auto = heavyMappings(models[0], models[0], SYMMETRY_CAP), heavyIdx = auto.heavyA;
  const pts = m => heavyIdx.map(i => [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z]);
  const P = models.map(pts);
  const rmsd = (i, j) => {
    let best = Infinity;
    for (const map of auto.maps) best = Math.min(best, kabschRMSD(P[i], map.map(k => [models[j].atoms[k].x, models[j].atoms[k].y, models[j].atoms[k].z])));
    return best;
  };
  const kept = [], duplicateOf = {};
  let minRMSD = null;
  for (let i = 0; i < models.length; i++) {
    let dup = -1;
    const rs = [];
    for (const k of kept) {
      const r = heavyIdx.length ? rmsd(k, i) : 0;
      if (r <= cutoff) { dup = k; break; }
      rs.push(r);
    }
    if (dup >= 0) { duplicateOf[i] = dup; continue; }
    kept.push(i);
    for (const r of rs) minRMSD = minRMSD == null ? r : Math.min(minRMSD, r);
  }
  return { kept, duplicateOf, minRMSD, maps: auto.maps.length, capped: auto.capped };
}
