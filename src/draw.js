// The 2D structure editor on the page (0.7.0): an SVG drawing of src/editor.js's model, driven by pointer and fully by
// keyboard, with its selection said in words. Its SMILES comes from OpenChemLib in a worker of its own (the generator's
// script, src/generate-worker.js: 'draw-smiles' and 'draw-load'), so editing never waits on, or cancels, a 3D generation.
// "Make 3D" hands the SMILES to the page's generator (app.js generateFrom), so the drawn molecule goes through the same
// checks, stereo comparison, audit and refusals as a typed SMILES. Why this editor and not OpenChemLib's: docs/EDITOR.md.
import { Drawing, PALETTE, ELEMENT_KEYS, ELEMENT_NAMES, RINGS, BOND_WORDS, STEREO_WORDS } from './editor.js';

const NS = 'http://www.w3.org/2000/svg';
const UNIT = 40;                                                    // px per bond length in the SVG's own units
const LABEL_R = 0.28;                                               // bond ends stop this far (in bond lengths) from a written label
const svg = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };

/**
 * Wire the editor. deps: { $, announce(text), make(smiles) }. Returns the editor's test handle (for the layout check):
 * { drawing, state(), settle() }.
 */
export function wireDraw({ $, announce, make }) {
  const d = new Drawing();
  const st = { sel: null, from: null, element: 'C', smiles: '', why: '', pending: false, asked: 0, answered: 0, log: [] };
  const area = $('draw-area'), pic = $('draw-svg');

  // ------------------------------------------------------------ OpenChemLib, in a worker of the editor's own
  // every question carries an id and the worker sends it back with the answer, so each answer goes to its own question
  // whatever order answers arrive in (BUG-133: one waiting slot gave a second question the first one's answer, and the
  // drawing's SMILES box showed the drawing before). The callers number their questions too (st.asked) and drop an
  // answer when a newer question was asked after it.
  let worker = null, nextId = 0;
  const pending = new Map();                                        // id -> { resolve, reject }
  const deliver = data => {
    const k = data.id;
    const w = pending.get(k);
    if (!w) return;
    pending.delete(k);
    if (data.ok) w.resolve(data.result); else w.reject(Object.assign(new Error(data.reason), { refused: !!data.refused }));
  };
  const ask = req => {
    if (!worker) {
      worker = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        // for the layout check only (navigator.webdriver): window.molLabDrawReorder = {} holds the next answer back and
        // delivers it after the one that follows, so two answers arrive out of order without any timed wait
        const h = navigator.webdriver ? window.molLabDrawReorder : null;
        if (h && !h.held) { h.held = data; return; }
        deliver(data);
        if (h) { window.molLabDrawReorder = null; deliver(h.held); }
      };
      worker.onerror = ev => { ev.preventDefault?.(); worker.terminate(); worker = null; const all = [...pending.values()]; pending.clear(); for (const w of all) w.reject(new Error(ev.message || 'OpenChemLib could not start')); };
    }
    const id = ++nextId;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); worker.postMessage({ ...req, id }); });
  };
  /** The SMILES of the drawing as it is now; a later change wins over an earlier answer. */
  async function convert() {
    const n = ++st.asked;
    st.pending = true; syncMake();
    if (d.empty) { st.smiles = ''; st.why = ''; st.pending = false; st.answered = n; showStatus(); return; }
    let r, why = '';
    const atoms = d.atoms.length;
    try { r = await ask({ kind: 'draw-smiles', molfile: d.toMolfile() }); } catch (err) { why = err.message; }
    if (navigator.webdriver) st.log.push({ question: n, atoms, smiles: r ? r.smiles : null });   // for the layout check: what each question got
    if (n !== st.asked) return;                                     // the drawing changed while OpenChemLib was reading it
    st.pending = false; st.answered = n;
    st.smiles = r ? r.smiles : ''; st.why = why;
    showStatus();
  }
  function showStatus() {
    const box = $('draw-smiles');
    if (document.activeElement !== box || !st.why) box.value = st.smiles;
    box.removeAttribute('aria-invalid');
    const over = d.overfilled();
    const said = st.why ? `${st.why}${over.length ? ` Too many bonds on ${over.map(i => d.name(i)).join(', ')}.` : ''}` : '';
    const s = $('draw-status');
    s.textContent = said || (d.empty ? 'Nothing drawn yet.' : `SMILES from the drawing: ${st.smiles}`);
    s.dataset.tone = said ? 'bad' : '';
    syncMake();
    paint();
  }
  function syncMake() {
    const off = d.empty || !!st.why || st.pending || !st.smiles;
    $('draw-make').setAttribute('aria-disabled', off);
  }

  // ------------------------------------------------------------ painting
  function paint() {
    const over = new Set(d.overfilled());
    pic.replaceChildren();
    if (d.empty) {
      pic.setAttribute('viewBox', '0 0 320 160');
      const t = svg('text', { x: 160, y: 84, class: 'draw-empty', 'text-anchor': 'middle' });
      t.textContent = 'Empty';                                     // the how-to is in #draw-said and #draw-keys, which wrap; SVG text does not
      pic.append(t);
      return;
    }
    const xs = d.atoms.map(a => a.x), ys = d.atoms.map(a => a.y);
    const minX = Math.min(...xs) - 1, maxX = Math.max(...xs) + 1, minY = Math.min(...ys) - 1, maxY = Math.max(...ys) + 1;
    pic.setAttribute('viewBox', `${minX * UNIT} ${-maxY * UNIT} ${Math.max(4, maxX - minX) * UNIT} ${Math.max(3, maxY - minY) * UNIT}`);
    const P = i => [d.atoms[i].x * UNIT, -d.atoms[i].y * UNIT];       // y up in the model, down in SVG
    const labelled = i => labelOf(i) !== '';
    const bonds = svg('g', { class: 'draw-bonds' }), atoms = svg('g', { class: 'draw-atoms' });
    d.bonds.forEach((o, k) => {
      let [x1, y1] = P(o.a), [x2, y2] = P(o.b);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      if (labelled(o.a)) { x1 += ux * LABEL_R * UNIT; y1 += uy * LABEL_R * UNIT; }
      if (labelled(o.b)) { x2 -= ux * LABEL_R * UNIT; y2 -= uy * LABEL_R * UNIT; }
      const g = svg('g', { class: `draw-bond${st.sel?.type === 'bond' && st.sel.i === k ? ' is-sel' : ''}`, 'data-bond': k });
      if (st.sel?.type === 'bond' && st.sel.i === k) g.append(svg('line', { x1, y1, x2, y2, class: 'draw-halo' }));
      const nx = -uy * 5, ny = ux * 5;
      if (o.stereo === 1) g.append(svg('polygon', { points: `${x1},${y1} ${x2 + nx},${y2 + ny} ${x2 - nx},${y2 - ny}`, class: 'draw-wedge' }));
      else if (o.stereo === 6) for (let t = 0.1; t <= 1.001; t += 0.15) { const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; g.append(svg('line', { x1: x + nx * t, y1: y + ny * t, x2: x - nx * t, y2: y - ny * t, class: 'draw-line' })); }
      else if (o.order === 1) g.append(svg('line', { x1, y1, x2, y2, class: 'draw-line' }));
      else for (const s of o.order === 2 ? [-0.5, 0.5] : [-1, 0, 1]) g.append(svg('line', { x1: x1 + nx * s * 0.8, y1: y1 + ny * s * 0.8, x2: x2 + nx * s * 0.8, y2: y2 + ny * s * 0.8, class: 'draw-line' }));
      bonds.append(g);
    });
    d.atoms.forEach((a, i) => {
      const [x, y] = P(i), on = st.sel?.type === 'atom' && st.sel.i === i;
      const g = svg('g', { class: `draw-atom${on ? ' is-sel' : ''}${over.has(i) ? ' is-over' : ''}`, 'data-atom': i });
      if (on) g.append(svg('circle', { cx: x, cy: y, r: 15, class: 'draw-halo' }));
      if (over.has(i)) g.append(svg('circle', { cx: x, cy: y, r: 12, class: 'draw-over' }));
      const label = labelOf(i);
      if (label) {
        const t = svg('text', { x, y, class: 'draw-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
        t.textContent = label;
        g.append(t);
      } else g.append(svg('circle', { cx: x, cy: y, r: 2.5, class: 'draw-dot' }));
      atoms.append(g);
    });
    pic.append(bonds, atoms);
  }
  /** What is written at an atom: carbon with bonds and no charge is a corner (no label); others show their hydrogens and charge. */
  function labelOf(i) {
    const a = d.atoms[i], h = d.hydrogens(i), bonded = d.neighbours(i).length > 0;
    if (a.el === 'C' && bonded && !a.q) return '';
    const q = a.q ? `${Math.abs(a.q) > 1 ? Math.abs(a.q) : ''}${a.q > 0 ? '+' : '−'}` : '';
    const hs = h ? `H${h > 1 ? String(h).replace(/\d/g, c => '₀₁₂₃₄₅₆₇₈₉'[c]) : ''}` : '';
    return `${a.el}${hs}${q}`;
  }

  // ------------------------------------------------------------ selection, said in words
  function selectionText() {
    if (!st.sel) return d.empty ? 'The drawing is empty. Press Enter to add a carbon atom.' : `Nothing selected. ${d.atoms.length} atoms, ${d.bonds.length} bonds; arrow keys select an atom.`;
    return st.sel.type === 'atom' ? `Selected ${d.describeAtom(st.sel.i)}` : `Selected ${d.describeBond(st.sel.i)}`;
  }
  /** After every change: repaint, say what is selected (in the visible line, and once to a screen reader), re-read the SMILES. */
  function changed(say, reconvert = true) {
    if (st.sel && ((st.sel.type === 'atom' && !d.atoms[st.sel.i]) || (st.sel.type === 'bond' && !d.bonds[st.sel.i]))) st.sel = null;
    paint();
    const text = selectionText();
    $('draw-said').textContent = text;
    if (say !== false) announce(say ? `${say} ${text}` : text);
    syncButtons();
    if (reconvert) convert();
  }
  function syncButtons() {
    const atom = st.sel?.type === 'atom', bond = st.sel?.type === 'bond';
    const single = bond && d.bonds[st.sel.i].order === 1;
    const dis = (id, off) => $(id).setAttribute('aria-disabled', !!off);
    dis('draw-order', !bond); dis('draw-stereo', !single); dis('draw-plus', !atom); dis('draw-minus', !atom); dis('draw-delete', !st.sel);
    dis('draw-undo', !d.canUndo); dis('draw-redo', !d.canRedo); dis('draw-clear', d.empty);
    for (const b of document.querySelectorAll('#draw-palette [data-el]')) b.setAttribute('aria-pressed', b.dataset.el === st.element);
  }
  const selectAtom = i => { st.from = st.sel?.type === 'atom' ? st.sel.i : st.from; st.sel = { type: 'atom', i }; };
  const selectBond = (k, from = null) => { st.from = from; st.sel = { type: 'bond', i: k }; };

  // ------------------------------------------------------------ the actions (each a button and a key)
  const ACT = {
    add() {
      if (st.sel?.type === 'atom') { const i = d.grow(st.sel.i, st.element); selectAtom(i); return `Added ${d.name(i)}, ${ELEMENT_NAMES[st.element]}, bonded to ${d.name(d.neighbours(i)[0])}.`; }
      const spot = d.empty ? { x: 0, y: 0 } : { x: Math.max(...d.atoms.map(a => a.x)) + 1.5, y: 0 };
      const i = d.addAtom(st.element, spot.x, spot.y); selectAtom(i);
      return `Added ${d.name(i)}, ${ELEMENT_NAMES[st.element]}.`;
    },
    order(n) {
      if (st.sel?.type !== 'bond') return null;
      const o = n ? d.setOrder(st.sel.i, n) : d.cycleOrder(st.sel.i);
      return `Bond now ${BOND_WORDS[o]}.`;
    },
    stereo() {
      if (st.sel?.type !== 'bond' || d.bonds[st.sel.i].order !== 1) return null;
      const from = st.from != null && [d.bonds[st.sel.i].a, d.bonds[st.sel.i].b].includes(st.from) ? st.from : null;
      const s = d.cycleStereo(st.sel.i, from);
      return s ? `Bond now a ${STEREO_WORDS[s]} from ${d.name(d.bonds[st.sel.i].a)}.` : 'Bond now plain.';
    },
    charge(dq) {
      if (st.sel?.type !== 'atom') return null;
      d.setCharge(st.sel.i, d.atoms[st.sel.i].q + dq);
      return 'Charge changed.';
    },
    del() {
      if (!st.sel) return null;
      if (st.sel.type === 'bond') { const o = d.bonds[st.sel.i]; d.deleteBond(st.sel.i); st.sel = { type: 'atom', i: o.a }; return 'Bond deleted.'; }
      const i = st.sel.i, nb = d.neighbours(i), name = d.name(i);
      d.deleteAtom(i);
      st.sel = nb.length ? { type: 'atom', i: nb[0] > i ? nb[0] - 1 : nb[0] } : d.empty ? null : { type: 'atom', i: Math.min(i, d.atoms.length - 1) };
      return `${name} deleted; atoms after it are numbered one lower.`;
    },
    undo() { if (!d.undo()) return null; st.sel = null; return 'Undone.'; },
    redo() { if (!d.redo()) return null; st.sel = null; return 'Redone.'; },
    clear() { if (d.empty) return null; d.clear(); st.sel = null; return 'Drawing cleared; Undo brings it back.'; },
    ring(kind) {
      const at = st.sel?.type === 'atom' ? st.sel.i : null;
      const ring = d.insertRing(kind, at);
      selectAtom(ring[0]);
      return `Added a ${RINGS[kind].name}${at != null ? ` on ${d.name(at)}` : ''}, atoms ${d.name(ring[0])} to ${d.name(ring[ring.length - 1])}.`;
    },
    element(el) {
      st.element = el;
      if (st.sel?.type === 'atom') { d.setElement(st.sel.i, el); return `${d.name(st.sel.i)} is now ${ELEMENT_NAMES[el]}.`; }
      return `New atoms will be ${ELEMENT_NAMES[el]}.`;
    },
  };
  /** Run an action; an action that does not apply says why and changes nothing (its button keeps focus, aria-disabled). */
  function act(name, ...args) {
    let said;
    try { said = ACT[name](...args); } catch (err) { announce(err.message); return; }
    if (said == null) { announce(WHY[name] || 'Nothing to do.'); return; }
    changed(said);
  }
  const WHY = { order: 'Select a bond first: Shift with an arrow key, or click a bond.', stereo: 'Select a single bond first; a wedge or hash is drawn from the atom selected before it.',
    charge: 'Select an atom first.', del: 'Nothing is selected.', undo: 'Nothing to undo.', redo: 'Nothing to redo.', clear: 'The drawing is already empty.' };

  // ------------------------------------------------------------ keyboard
  const DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  /** The atom (or, with bonds, the bond) from the selected atom in direction v: within 70 degrees of it, nearest first. */
  function toward(v, bondsOnly) {
    const from = st.sel?.type === 'atom' ? st.sel.i : st.sel?.type === 'bond' ? d.bonds[st.sel.i].a : null;
    if (from == null) return null;
    const A = d.atoms[from], cands = (bondsOnly ? d.neighbours(from) : d.atoms.map((_, j) => j).filter(j => j !== from)).map(j => {
      const dx = d.atoms[j].x - A.x, dy = d.atoms[j].y - A.y, r = Math.hypot(dx, dy) || 1e-9, cos = (dx * v[0] + dy * v[1]) / r;
      return { j, r, cos, nb: d.bondBetween(from, j) >= 0 };
    }).filter(c => c.cos > Math.cos(70 * Math.PI / 180));
    cands.sort((p, q) => (q.nb - p.nb) || (p.r / (p.cos + 0.2) - q.r / (q.cos + 0.2)));
    return cands.length ? { from, to: cands[0].j } : null;
  }
  area.addEventListener('keydown', e => {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); return; }
    if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); act('redo'); return; }
    if (mod || e.altKey) return;
    if (DIRS[k]) {
      e.preventDefault();
      if (d.empty) { announce('The drawing is empty. Press Enter to add a carbon atom.'); return; }
      if (!st.sel) { selectAtom(0); changed('', false); return; }
      const t = toward(DIRS[k], e.shiftKey);
      if (!t) { announce(e.shiftKey ? 'No bond that way.' : 'No atom that way.'); return; }
      if (e.shiftKey) selectBond(d.bondBetween(t.from, t.to), t.from); else selectAtom(t.to);
      changed('', false);
      return;
    }
    if (k === 'Enter' || k === ' ') { e.preventDefault(); if (st.sel?.type === 'bond') act('order'); else act('add'); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); act('del'); return; }
    if (k === 'Escape') { if (st.sel) { e.preventDefault(); st.sel = null; changed('Selection cleared.', false); } return; }
    if (k === '+' || k === '=') { e.preventDefault(); act('charge', 1); return; }
    if (k === '-' || k === '−') { e.preventDefault(); act('charge', -1); return; }
    if (k === '1' || k === '2' || k === '3') { e.preventDefault(); act('order', +k); return; }
    if (k === 'w' || k === 'W') { e.preventDefault(); act('stereo'); return; }
    const el = ELEMENT_KEYS[k.toLowerCase()];
    if (el && k.length === 1) { e.preventDefault(); act('element', el); }
  });
  area.addEventListener('focus', () => { $('draw-said').textContent = selectionText(); });

  // ------------------------------------------------------------ pointer: click to select or add; no dragging
  pic.addEventListener('click', e => {
    const pt = pic.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const ctm = pic.getScreenCTM();
    if (!ctm) return;
    const p = pt.matrixTransform(ctm.inverse()), x = p.x / UNIT, y = -p.y / UNIT;
    area.focus({ preventScroll: true });
    let best = -1, bd = 0.4;
    d.atoms.forEach((a, i) => { const r = Math.hypot(a.x - x, a.y - y); if (r < bd) { bd = r; best = i; } });
    if (best >= 0) {
      if (e.shiftKey && st.sel?.type === 'atom' && st.sel.i !== best) { const from = st.sel.i, k = d.addBond(from, best); selectBond(k, from); changed(`Bonded ${d.name(from)} to ${d.name(best)}.`); return; }
      if (st.sel?.type === 'atom' && st.sel.i === best) { act('add'); return; }
      selectAtom(best); changed('', false); return;
    }
    let bk = -1, bb = 0.25;
    d.bonds.forEach((o, k) => {
      const A = d.atoms[o.a], B = d.atoms[o.b], dx = B.x - A.x, dy = B.y - A.y, L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L)), r = Math.hypot(A.x + t * dx - x, A.y + t * dy - y);
      if (r < bb) { bb = r; bk = k; }
    });
    if (bk >= 0) { if (st.sel?.type === 'bond' && st.sel.i === bk) act('order'); else { selectBond(bk, st.sel?.type === 'atom' ? st.sel.i : null); changed('', false); } return; }
    let said;
    try {
      const i = d.addAtom(st.element, x, y);
      if (st.sel?.type === 'atom') d.addBond(st.sel.i, i);
      said = `Added ${d.name(i)}, ${ELEMENT_NAMES[st.element]}${st.sel?.type === 'atom' ? `, bonded to ${d.name(st.sel.i)}` : ''}.`;
      selectAtom(i);
    } catch (err) { announce(err.message); return; }
    changed(said);
  });

  // ------------------------------------------------------------ buttons
  $('draw-palette').replaceChildren(...PALETTE.map(el => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tog draw-el'; b.dataset.el = el; b.textContent = el;
    b.setAttribute('aria-label', `${ELEMENT_NAMES[el]} (${el})`);
    b.addEventListener('click', () => act('element', el));
    return b;
  }));
  const on = (id, fn) => $(id).addEventListener('click', fn);
  on('draw-add', () => act('add')); on('draw-order', () => act('order')); on('draw-stereo', () => act('stereo'));
  on('draw-plus', () => act('charge', 1)); on('draw-minus', () => act('charge', -1)); on('draw-delete', () => act('del'));
  on('draw-undo', () => act('undo')); on('draw-redo', () => act('redo')); on('draw-clear', () => act('clear'));
  for (const b of document.querySelectorAll('#draw-rings [data-ring]')) b.addEventListener('click', () => act('ring', b.dataset.ring));
  // a typed SMILES, laid out by OpenChemLib, replaces the drawing (one step: Undo brings the old one back)
  $('draw-load').addEventListener('click', async () => {
    const box = $('draw-smiles'), smi = box.value.trim(), s = $('draw-status');
    if (!smi) { box.setAttribute('aria-invalid', 'true'); s.textContent = 'Type a SMILES to draw, such as CCO.'; s.dataset.tone = 'bad'; announce(s.textContent); return; }
    const n = ++st.asked; st.pending = true; syncMake();
    let r;
    try { r = await ask({ kind: 'draw-load', smiles: smi }); } catch (err) {
      if (n !== st.asked) return;
      st.pending = false; syncMake();
      box.setAttribute('aria-invalid', 'true'); s.textContent = `Not drawn. ${err.message}`; s.dataset.tone = 'bad'; announce(s.textContent);
      return;
    }
    if (n !== st.asked) return;
    try { d.loadMolfile(r.molfile); } catch (err) { st.pending = false; s.textContent = `Not drawn. ${err.message}`; s.dataset.tone = 'bad'; announce(s.textContent); return; }
    st.sel = null;
    changed(`Drew ${smi}: ${d.atoms.length} atoms, ${d.bonds.length} bonds.`);
  });
  $('draw-make').addEventListener('click', () => {
    if ($('draw-make').getAttribute('aria-disabled') === 'true') {
      announce(d.empty ? 'Draw a molecule first.' : st.pending ? 'Still reading the drawing; try again in a moment.' : `The drawing is not a structure the generator can take. ${st.why}`);
      return;
    }
    make(st.smiles);
  });
  changed(false, false);
  showStatus();
  return {
    drawing: d,
    state: () => ({ sel: st.sel, element: st.element, smiles: st.smiles, why: st.why, pending: st.pending, atoms: d.atoms.length, bonds: d.bonds.length, log: st.log,
      labels: [...pic.querySelectorAll('.draw-label')].map(t => t.textContent) }),
  };
}
