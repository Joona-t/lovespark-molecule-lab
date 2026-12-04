// Molecule Lab: wires the periodic table, the search box and the 3D stage together.
// Data flow: data/*.json (built by tools/build_data.py) -> lookup(what was typed) -> a selection -> the viewer and the facts panel.
// A typed composition (C2H6O) is compiled to atom counts first, then every molecule with those counts is offered.
import { Viewer, PARTICLE } from './viewer.js';
import { parseSDF, rescaleFlat, hillFormula, formulaText, molarMassText, pieceFacts, alternatingRing, describe, buildLattice, latticeLabel, isotopeOf, normalise, parseFormula, hillParts, displayParts, typedParts, withoutCount, capitalReading, pickCandidates, areIsomers, checkModel, checkCandidates, sup, supDigits, celsiusText, configParts } from './chem.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.filter(k => k != null));
  return n;
};
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/';
const MAX_SAME = 8;                                                 // molecules offered for one composition
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// by, byName and compounds have no prototype: a typed "constructor" or "__proto__" finds nothing, not Object's members
const S = { elements: [], by: Object.create(null), byName: Object.create(null), compounds: Object.create(null), known: new Set(), library: null, lattices: [], sel: null, comp: null, turn: 0, style: 'ball', labels: false, motion: !reduced, cells: 1, mine: [], kept: 0 };
let viewer = null;

// ------------------------------------------------------------------ start
const ready = (async function start() {
  try {
    const [e, lib, lat] = await Promise.all(['data/elements.json', 'data/library.json', 'data/lattices.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })));
    S.elements = e.elements; S.library = lib; S.lattices = lat.lattices;
    for (const x of S.elements) { S.by[x.symbol] = x; S.byName[x.name.toLowerCase()] = x; S.known.add(x.symbol); }
    for (const [k, c] of Object.entries(lib.compounds)) S.compounds[k] = c;
    // every built-in gets its composition in Hill order, so a typed formula can find it without the network
    for (const c of Object.values(S.compounds)) c.hill = formulaText(hillFormula(c.atoms.map(a => ({ el: a[0] }))));
    for (const l of S.lattices) l.hill = formulaText(hillParts(parseFormula(l.formula, S.known).counts));
    S.cellOf = Object.fromEntries(S.lattices.map(l => [l.key, l]));
  } catch (err) {
    console.warn('Molecule Lab could not load its data:', err);
    $('title').textContent = 'Molecule Lab could not start';
    say('The lab’s data could not be loaded, so nothing can be shown. Check the connection and reload the page.', 'bad');
    return;
  }
  try {
    viewer = new Viewer($('stage'), { colorOf: s => S.by[s]?.color || '#b0a0b8', radiusOf: s => S.by[s]?.radius ?? null },
      { motion: S.motion, onMotion: on => { S.motion = on; syncTools(); } });
  } catch (err) { $('nogl').hidden = false; $('view').hidden = true; console.warn('3D unavailable:', err); }
  buildTable(); buildPicks(); wire();
  await refreshMine();
  window.addEventListener('hashchange', () => route());           // before the first route: a link that fails can still be followed by a good one
  await route();
})();
window.molLab = { ready, state: S, stats: () => viewer?.stats(), get viewer() { return viewer; }, net: { calls: 0 } };

// ------------------------------------------------------------------ routing (the address bar remembers what is shown)
/**
 * Show what the address asks for: #e= an element, #f= a composition, #c= a compound or crystal by name.
 * An address with none of these (the skip link's #view) leaves the page as it is. Whenever a route ends with nothing
 * on screen (the first visit, or a link that failed), water is shown and the message about the failure stays.
 */
async function route() {
  try {
    const h = new URLSearchParams(location.hash.slice(1)), e = h.get('e'), f = h.get('f'), c = h.get('c');
    if (e != null) {
      const x = S.by[e];
      if (x) selectElement(x, h.get('v') === 'form' ? 'form' : 'atom', false);
      else say(`“${e}” is not an element symbol, so the link could not be opened.`, 'bad');
    } else if (f != null) {
      const parsed = parseFormula(f, S.known);
      if (parsed.ok) await compose(f, parsed, false, h.get('n'));
      else say(`“${f}” does not compile as a formula: ${parsed.error}`, 'bad');
    } else if (c != null) await lookup(c, false, false);
  } catch (err) {
    console.warn(err);
    say('Something went wrong while opening this link.', 'bad');
  }
  if (!S.sel) {
    const m = $('msg'), text = m.textContent, tone = m.dataset.tone;
    await lookup('water', false, false);
    if (text) say(text, tone);
  }
}
function remember(params) {
  const h = '#' + new URLSearchParams(params).toString();
  if (location.hash !== h) history.replaceState(null, '', h);
}

// ------------------------------------------------------------------ talking to PubChem
// Two kinds of failure, told apart in every message: PubChem could not be reached (no network, a timeout, an error
// status), or it answered with something that cannot be used (not JSON, a structure file that fails checkModel).
class Unreachable extends Error { constructor(m) { super(m); this.name = 'Unreachable'; } }
class Unreadable extends Error { constructor(m) { super(m); this.name = 'Unreadable'; } }
const unreachable = err => err instanceof Unreachable;
// Every request gives up after 15 s and is tried up to twice more, after a jittered wait, on a timeout or a 503 (busy).
// The checks shorten these through window.molLabTune; nothing else sets it.
const NET = { timeoutMs: 15000, retries: 2, retryMs: 800 };
const tune = () => ({ ...NET, ...(window.molLabTune || {}) });
const pause = ms => new Promise(r => setTimeout(r, ms));
const inflight = new Map();                                       // url -> promise of { ok, status, text }: one request for identical asks

/** GET url from PubChem: { ok, status, text }. Throws Unreachable. An identical request already on its way is shared. */
function pug(url) {
  window.molLab.net.calls++;
  if (!inflight.has(url)) inflight.set(url, request(url).finally(() => inflight.delete(url)));
  return inflight.get(url);
}
async function request(url) {
  const { timeoutMs, retries, retryMs } = tune();
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      res = { ok: r.ok, status: r.status, text: await r.text() };
    } catch (err) {
      if (err?.name === 'TimeoutError' && attempt < retries) { await pause(retryMs * 2 ** attempt * (0.5 + Math.random())); continue; }
      throw new Unreachable(err?.name === 'TimeoutError' ? 'timed out' : 'no connection');
    }
    if (res.status === 503 && attempt < retries) { await pause(retryMs * 2 ** attempt * (0.5 + Math.random())); continue; }
    return res;
  }
}
const readSDF = text => { try { return parseSDF(text, S.known); } catch (err) { throw new Unreadable(err.message); } };
const readJSON = text => { try { return JSON.parse(text); } catch (err) { throw new Unreadable('not JSON'); } };
const checkStored = model => checkModel(model, S.known);

// ------------------------------------------------------------------ finding things
/** offer: { label, run } adds one button after the message ("Did you mean H2O?"). */
function say(text, tone = '', offer = null) {
  const m = $('msg'); m.textContent = text; m.dataset.tone = tone;
  if (offer) { const b = el('button', { type: 'button', class: 'chip', text: offer.label }); b.addEventListener('click', offer.run); m.append(' ', b); }
}
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = n => NUMBER_WORDS[n] || n.toLocaleString('en');
const CANT_REACH = 'Could not reach PubChem. Built-in compounds and your earlier lookups still work offline.';

/** Turn whatever was typed into something to show. Order: element, a composition, crystal, built-in compound, earlier lookup, a PubChem name. */
async function lookup(raw, focus = true, elements = true) {
  const typed = raw.trim(), key = normalise(typed);
  let turn = ++S.turn;
  if (!key) { say('Type a composition such as C2H6O, or the name of an element or compound.', 'bad'); return; }
  // a typed "oxygen" opens the element (its atom, and O2 one tap away); a chip or a saved link asks for the compound itself
  const element = elements && (S.by[typed] || S.byName[key]);      // "Co" is cobalt; "CO" compiles to carbon monoxide
  if (element) return selectElement(element, 'atom', focus);
  if (elements && /^\d+$/.test(typed)) {                             // a bare atomic number: 26 is iron
    const z = +typed, e = S.elements[z - 1];
    if (e && e.z === z) return selectElement(e, 'atom', focus);
    say(`There is no element ${typed}: atomic numbers go from 1 to ${S.elements.length}.`, 'bad'); return;
  }
  const formula = parseFormula(typed, S.known);                     // names are lower case or fail to compile, so formulas go first
  const reading = formula.ok ? null : capitalReading(typed, S.known);
  const offerReading = () => say(`“${typed}” is not a formula as typed: element symbols start with a capital letter. Did you mean ${reading}?`, 'bad',
    { label: `Show ${reading}`, run: () => { $('q').value = reading; lookup(reading, true); } });
  if (reading && /\d/.test(typed)) { offerReading(); return; }     // "h2o": a formula in lower case, not a name
  if (formula.ok) {
    if (await compose(typed, formula, focus)) return;
    if (!/^[A-Za-z]+$/.test(typed)) return;                         // a real formula with no match: compose() has said so
    turn = S.turn;                                                  // letters only ("BaCoN"): it may still be a name
  }
  const lattice = S.lattices.find(l => l.names.includes(key));
  if (lattice) return selectLattice(lattice, focus);
  const built = S.compounds[key] || Object.values(S.compounds).find(c => normalise(c.asked) === key);
  if (built) return selectCompound(built.name, fromArrays(built), focus);
  const saved = await store.get(key, checkStored);
  if (!saved && S.mine.some(n => normalise(n) === key)) await refreshMine();   // a stored row that failed its check was removed
  if (turn !== S.turn) return;
  if (saved) return selectCompound(saved.name, saved.model, focus);
  say(`Asking PubChem for “${typed}”…`);
  try {
    const model = await sdf('name/' + encodeURIComponent(typed));
    if (turn !== S.turn) return;
    if (!model) {
      // looks like a formula attempt (digits or brackets, no word in it): explain what would not compile
      if (reading) { offerReading(); return; }                      // "nacl" is no name PubChem knows, but NaCl compiles
      if (formula.hint) { say(`“${typed}” does not compile as a formula: ${formula.error}`, 'bad', { label: `Show ${formula.hint}`, run: () => { $('q').value = formula.hint; lookup(formula.hint, true); } }); return; }
      const attempt = !formula.ok && /[\d()[\]·•⋅∙^-]/.test(typed) && !/[a-z]{2}|[\s,]/.test(typed);
      say(attempt ? `“${typed}” does not compile as a formula: ${formula.error} Example: C2H6O.`
        : formula.ok ? `Nothing found for “${typed}”, as a composition or as a name.`
        : `PubChem has no compound called “${typed}”. Check the spelling, or type its formula with capital letters, like C2H6O.`, 'bad');
      return;
    }
    await store.put(key, typed, model);
    await refreshMine();
    if (turn !== S.turn) return;
    return selectCompound(typed, model, focus);
  } catch (err) {
    console.warn(err);
    if (turn === S.turn) say(unreachable(err) ? CANT_REACH : `PubChem’s answer for “${typed}” could not be read, so nothing new is shown.`, 'bad');
  }
}

/**
 * A compiled composition: gather every molecule with exactly these atoms (built-ins first, then PubChem), show the first
 * one that can be drawn, and list them all in the "same composition" strip. Returns false when nothing has this composition.
 */
async function compose(typed, parsed, focus, want) {
  const turn = ++S.turn, parts = hillParts(parsed.counts), hill = formulaText(parts), mass = molarMassText(parts, S.by);
  // the formula as typed (a count in front is said in words, never multiplied in); Hill order only as the search key, labelled
  const shown = withoutCount(typed).replace(/\s+/g, '');
  const count = parsed.count > 1 ? `${parsed.count} ${shown} means ${inWords(parsed.count)} molecules of ${shown}; showing one. (A number in front is a count of molecules here, never an isotope's mass number.) ` : '';
  const head = `${count}${shown}: ${parsed.atoms} atom${parsed.atoms === 1 ? '' : 's'}${mass == null ? '' : `, ${mass.text}`}${shown === hill ? '' : ` (${hill} in Hill order)`}.`;
  const local = [...S.lattices.filter(l => l.hill === hill).map(l => ({ label: l.key, lattice: l, units: 0 })),
    ...Object.values(S.compounds).filter(c => c.hill === hill).map(c => ({ label: c.name, cid: c.cid, built: c, units: 1 }))];
  say(`${head} Looking for molecules with this composition…`);
  let found = { list: [], more: false }, offline = null;
  try { found = await sameFormula(hill); } catch (err) { console.warn(err); offline = unreachable(err) ? 'unreachable' : 'unreadable'; }
  if (turn !== S.turn) return true;
  for (const c of local) { const r = found.list.find(x => x.cid === c.cid); if (r) Object.assign(c, { conn: r.conn, formal: r.formal }); }
  // a PubChem record with the same connectivity as a built-in is the same compound: the built-in stands for it
  const fresh = found.list.filter(r => !local.some(c => c.cid === r.cid || normalise(c.label) === normalise(r.label) || c.lattice?.names.includes(normalise(r.label)) || (r.conn && c.conn === r.conn)));
  const cands = [...local, ...fresh].slice(0, MAX_SAME);
  if (!cands.length) {
    say(offline === 'unreachable' ? `${head} Could not reach PubChem to look for molecules with this composition.`
      : offline ? `${head} PubChem’s answer could not be read, so no molecules with this composition can be listed.`
      : `${head} PubChem lists no named, neutral compound with exactly this composition.`, 'bad');
    return false;
  }
  const comp = { typed, shown, hill, parts, head, cands, i: 0, more: found.more || local.length + fresh.length > cands.length, offline };
  await pick(Math.max(0, cands.findIndex(c => want != null && normalise(c.label) === normalise(want))), focus, comp, true);
  return true;
}

/** One request to PubChem's formula search; isotope-labelled, charged and nameless records are left out. Kept for offline use. */
async function sameFormula(hill) {
  const key = 'f3:' + hill;                                          // f3: lists carry each record's connectivity (0.2.0)
  const saved = await store.get(key, checkCandidates);
  if (saved) return saved.model;
  const r = await pug(`${PUG}fastformula/${encodeURIComponent(hill)}/property/Title,Charge,IsotopeAtomCount,CovalentUnitCount,ConnectivitySMILES/JSON?MaxRecords=60`);
  if (r.status === 404) return { list: [], more: false };
  if (!r.ok) throw new Unreachable(`status ${r.status}`);
  const rows = readJSON(r.text)?.PropertyTable?.Properties;
  if (!Array.isArray(rows)) throw new Unreadable('no property table');
  const found = pickCandidates(rows, MAX_SAME, S.known);
  if (found.list.length) { await store.put(key, hill, found); await refreshMine(); }
  return found;
}

/**
 * Show candidate i of a compiled composition (C: the one on screen, or a new one from compose()).
 * C becomes the shown composition only once a molecule is ready, so a failure leaves the screen as it was.
 * onward: when candidate i cannot be drawn (no drawing, or a drawing of other atoms), try the ones after it, then the
 * ones before; the message says what was passed over. A click on one chip (onward false) tries only that one.
 */
async function pick(i, focus, C = S.comp, onward = false) {
  const turn = ++S.turn, order = onward ? [...C.cands.keys()].slice(i).concat([...C.cands.keys()].slice(0, i)) : [i], passed = [];
  for (const j of order) {
    const c = C.cands[j], got = await drawingOf(c, C);
    if (turn !== S.turn) return;
    if (got.why) {
      passed.push(got.why);
      if (got.stop) break;                                          // PubChem cannot be reached: the next would fail the same way
      continue;
    }
    S.comp = C; C.i = j;
    if (c.lattice) selectLattice(c.lattice, focus, true);
    else selectCompound(c.label, got.model, focus, true);
    const count = C.cands.length === 1 ? 'One match' : `${C.more ? 'First ' : ''}${C.cands.length} matches`;
    const off = C.offline === 'unreachable' ? ' (built-in only: PubChem could not be reached)' : C.offline ? ' (built-in only: PubChem’s answer could not be read)' : '';
    say(`${C.head} ${count}${off}.${passed.length ? ' ' + passed.join(' ') : ''}`);
    return;
  }
  say(`${onward ? C.head + ' ' : ''}${passed.join(' ')}`, 'bad');   // nothing could be shown: the screen stays as it was
}

/** The model for one candidate: { model }, or { why } when it cannot be shown (stop: PubChem could not be reached). */
async function drawingOf(c, C) {
  if (c.lattice) return { model: null };
  if (c.built) return { model: fromArrays(c.built) };
  const key = normalise(c.label);
  let model = (await store.get(key, checkStored))?.model, fetched = false;
  if (!model) {
    say(`${C.head} Fetching the shape of ${c.label}…`);
    try { model = await sdf('cid/' + c.cid); } catch (err) {
      console.warn(err);
      return unreachable(err) ? { why: `Could not reach PubChem for ${c.label}.`, stop: true } : { why: `PubChem’s answer for ${c.label} could not be read.` };
    }
    if (!model) return { why: `PubChem has no drawing for ${c.label}.` };
    fetched = true;
  }
  // never show a drawing under a composition it does not have (BUG-013)
  const drawn = formulaText(hillFormula(model.atoms));
  if (drawn !== C.hill) return { why: `PubChem's drawing of ${c.label} has the atoms ${drawn}, not ${C.hill}, so it is not shown.` };
  if (fetched) { await store.put(key, c.label, model); await refreshMine(); }
  return { model };
}

/** One request for the 3D shape; if PubChem has none (salts, metals, very floppy molecules) a second for its flat drawing. */
async function sdf(path) {
  const base = PUG + path + '/SDF?record_type=';
  let r = await pug(base + '3d');
  if (r.ok) return { ...readSDF(r.text), dim: 3, origin: 'pubchem-3d' };
  if (r.status !== 404) throw new Unreachable(`status ${r.status}`);
  r = await pug(base + '2d');
  if (r.ok) return { ...rescaleFlat(readSDF(r.text)), dim: 2, origin: 'pubchem-2d' };
  if (r.status !== 404) throw new Unreachable(`status ${r.status}`);
  return null;
}
/** A built-in compound as a model; its charges, isotope labels and unpaired electrons are read in the build exactly as parseSDF reads them. */
const fromArrays = c => {
  const atoms = c.atoms.map(([s, x, y, z]) => ({ el: s, x, y, z, q: 0 }));
  for (const [i, q] of c.charges || []) atoms[i].q = q;
  for (const [i, A] of c.isotopes || []) atoms[i].iso = A;
  for (const [i, r] of c.radicals || []) atoms[i].rad = r;
  return { atoms, bonds: c.bonds.map(([a, b, order]) => ({ a, b, order })), cid: c.cid, dim: c.dim, origin: c.origin, formula: c.formula };
};

// ------------------------------------------------------------------ selections
function selectElement(e, view, focus) {
  const drawable = e.form.kind !== 'none';
  S.turn++; S.comp = null;
  S.sel = { type: 'element', e, view: view === 'form' && drawable ? 'form' : 'atom' };
  S.cells = 1;
  remember({ e: e.symbol, v: S.sel.view });
  say('');
  draw(focus);
}
/** keep: the selection is one of the compiled composition's molecules, so the strip stays. */
function selectCompound(name, model, focus, keep = false) {
  if (!keep) { S.turn++; S.comp = null; say(''); }
  S.sel = { type: 'compound', name, model };
  remember(S.comp ? { f: S.comp.typed, n: name } : { c: name });
  draw(focus);
}
function selectLattice(l, focus, keep = false) {
  if (!keep) { S.turn++; S.comp = null; say(''); }
  S.sel = { type: 'lattice', l };
  S.cells = 1;
  remember(S.comp ? { f: S.comp.typed, n: l.key } : { c: l.key });
  draw(focus);
}

/** The crystal on screen, if any: { spec, title } for buildLattice. */
function crystalOf(sel) {
  if (sel.type === 'lattice') return { ...sel.l, species: sel.l.ions };
  if (sel.type === 'element' && sel.view === 'form' && sel.e.form.kind === 'lattice') {
    const f = sel.e.form;
    if (f.crystal) return { ...S.cellOf[f.crystal], species: [sel.e.symbol] };   // carbon: the graphite entry
    return { ...f, cOverA: f.c_over_a, species: [sel.e.symbol] };
  }
  return null;
}

// ------------------------------------------------------------------ drawing the selection
const METALS = new Set(['Alkali metal', 'Alkaline earth metal', 'Transition metal', 'Post-transition metal', 'Lanthanide', 'Actinide']);
const COD_PAGE = id => `https://www.crystallography.net/cod/${id}.html`;
/** The source line of a crystal: the COD record and the paper it names, or the ASE table. */
function crystalSource(src, what) {
  if (src === 'ase' || !src) return [document.createTextNode(`${what}: Ashcroft and Mermin, via ASE; the source does not state the temperature. Element data: PubChem, with corrections listed in the credits.`)];
  const who = src.authors.split(';')[0].split(',')[0].trim() + (src.authors.includes(';') ? ' and others' : '');
  const temp = src.temperature ? `measured at ${src.temperature} K` : 'temperature not stated';
  return [document.createTextNode(`${what}: Crystallography Open Database, record ${src.cod} (${who}, ${src.journal}, ${src.year}; ${temp}). `),
    el('a', { href: COD_PAGE(src.cod), target: '_blank', rel: 'noopener noreferrer', text: 'Open the record' })];
}
const cap = t => t[0].toUpperCase() + t.slice(1);

function draw(focus = false) {
  const sel = S.sel, spec = crystalOf(sel);
  let model, title, kind, formula = [], formulaLabel = null, facts = [], notes = [], legend = [], source = [], desc = '';
  const fmt = (v, unit, digits) => (v == null ? '—' : `${digits != null ? v.toFixed(digits) : v} ${unit}`.trim());

  if (sel.type === 'element') {
    const e = sel.e, iso = isotopeOf(e), n = iso.neutrons, name = e.name.toLowerCase();
    title = e.name; kind = `Element ${e.z} · ${e.category}`;
    formula = [{ el: e.symbol, n: 1 }];
    const weight = e.massKind === 'mass-number' ? ['Mass number of the longest-lived isotope', e.massText] : ['Atomic weight', e.massText];
    const melt = e.phaseNote?.kind === 'sublimes' ? 'None at normal pressure: it sublimes' : e.phaseNote?.kind === 'pressure' ? 'None at normal pressure' : celsiusText(e.melt);
    const boil = e.phaseNote?.kind === 'sublimes' ? ['Turns to gas at', e.boil == null ? '—' : celsiusText(e.boil)] : ['Boiling point', celsiusText(e.boil)];
    const density = e.density == null ? '—' : e.densityUnit === 'g/L' ? `${e.density} g/L${e.densityNote === 'stp' ? ' at 0 °C and normal pressure' : ''}` : `${e.density} g/cm³`;
    const found = e.discovered.text;
    facts = [['Symbol', e.symbol], ['Atomic number', String(e.z)], weight, ['Category', e.category],
      ['Group', e.group == null ? 'None (f-block)' : String(e.group)], ['Period', String(e.period)], ['At room temperature', e.state],
      ['Protons', String(e.z)], ['Electrons', String(e.z)], ['Neutrons', `${n} (${iso.kind === 'most-common' ? 'most common isotope' : 'longest-lived isotope'}, ${iso.label})`], ['Electron shells', e.shells.join(', ')],
      ['Configuration', [...configNodes(e.config), ...(e.configNote ? [document.createTextNode(` (${e.configNote})`)] : [])]],
      ['Melting point', melt], boil, ['Density', density],
      ['First identified', /^\d/.test(found) && e.discovered.isolated && e.discovered.isolated !== +found ? `${found} (first isolated ${e.discovered.isolated})` : found || '—']];
    if (e.massKind === 'interval') notes.push(['note', 'About the atomic weight', `The atomic weight of ${name} varies a little between natural samples, from ${e.massInterval[0]} to ${e.massInterval[1]}. ${e.massText} is the value for everyday use (CIAAW).`]);
    if (e.massKind === 'mass-number') notes.push(['note', 'No standard atomic weight', `${e.name} has no stable isotope, so it has no standard atomic weight. [${iso.A}] is the mass number of its longest-lived isotope${e.massNumbers.length > 1 ? `; CIAAW lists ${e.massNumbers.join(', ')} because their half-lives agree within their uncertainties` : ''}.`]);
    if (e.configNote) notes.push(['caveat', `A ${e.configNote} configuration`, `Too few atoms of ${name} have ever been made to measure how its electrons are arranged. This configuration is ${e.configNote === 'calculated' ? 'calculated' : 'predicted'} from theory.`]);
    if (/^Expected/.test(e.state)) notes.push(['caveat', 'Never seen in bulk', `Only a few atoms of ${name} have ever been made at a time, too few to see as a solid, liquid or gas. “${e.state}” is what theory expects.`]);
    if (e.phaseNote?.kind === 'sublimes') notes.push(['note', 'It does not melt at normal pressure', e.symbol === 'C' ? `At normal pressure carbon has no melting point: it turns straight from solid to gas (it sublimes). It melts only under pressure, at about ${e.phaseNote.triplePointK} K and ${e.phaseNote.triplePointMPa} MPa, about 100 times normal pressure.` : `At normal pressure ${name} does not melt when heated: it turns straight from solid to gas (it sublimes).`]);
    if (e.phaseNote?.kind === 'pressure') notes.push(['note', 'Solid only under pressure', `Helium is the only element that stays liquid down to the coldest temperatures at normal pressure. It becomes solid only when squeezed, above about ${e.phaseNote.pressureAtm} times normal pressure.`]);
    if (e.densityUnit === 'g/L' && e.densityNote !== 'stp') notes.push(['note', 'About the density', 'The source gives no temperature or pressure for this gas density.']);
    if (sel.view === 'atom') {
      model = { kind: 'atom', z: e.z, neutrons: n, shells: e.shells };
      legend = [[PARTICLE.proton, `${e.z} proton${e.z === 1 ? '' : 's'}`], [PARTICLE.neutron, `${n} neutron${n === 1 ? '' : 's'}`], [PARTICLE.electron, `${e.z} electron${e.z === 1 ? '' : 's'}`]];
      desc = `One ${name} atom (${iso.label}): a nucleus of ${e.z} proton${e.z === 1 ? '' : 's'} and ${n} neutron${n === 1 ? '' : 's'}, with ${e.z} electron${e.z === 1 ? '' : 's'} in ${e.shells.length} shell${e.shells.length === 1 ? '' : 's'} (${e.shells.join(', ')}, counted from the inside).`;
      notes.push(['note', 'This is a model', 'The Bohr picture puts electrons on rings so you can count them shell by shell. Real electrons form clouds around the nucleus, and the nucleus is drawn far too big: to scale it would be tens of thousands of times smaller than the atom.']);
      notes.push(['note', 'About the neutrons', iso.kind === 'most-common'
        ? `Atoms of ${name} come in versions called isotopes, with different numbers of neutrons. This is ${iso.label}, the most common one in nature, with ${n} neutron${n === 1 ? '' : 's'}.`
        : `${e.name} has no stable isotope. This is ${iso.label}, the longest-lived one known, with ${n} neutrons.`]);
    } else if (e.form.kind === 'molecule') {
      const c = S.compounds[e.form.key];
      model = { kind: 'structure', ...fromArrays(c) };
      const count = c.atoms.length;
      desc = count === 2 ? `Pure ${name} at room temperature is made of molecules: pairs of ${name} atoms joined by a bond. ${describe(model, S.by)}`
        : `${cap(c.name)}: ${count} ${name} atoms joined into one molecule. ${describe(model, S.by)}`;
      if (count > 2) notes.push(['note', 'One of several forms', `${e.name} has more than one solid form. This is the molecule its common form is built from.`]);
      source = sourceOf(c);
    } else if (e.form.kind === 'atoms') {
      model = { kind: 'gas', el: e.symbol, count: 12 };
      desc = `${e.name} is a noble gas: single atoms that do not bond to each other. 12 are drawn, standing still; in the real gas they are always moving.`;
      notes.push(['note', 'Not to scale', 'The atoms are drawn much closer together than in the real gas, where each atom has hundreds of times its own volume of empty space around it.']);
    }
    if (e.form.kind === 'none') {
      const st = e.form.structure;
      const named = st && (st.type === 'α-La' ? 'double hexagonal close-packed' : st.class);
      const why = e.form.why === 'liquid' ? `${e.name} is a liquid at room temperature: its atoms slide past each other with no fixed pattern, so there is no single structure to draw.`
        : e.form.why === 'complex' ? `Solid ${name} has a ${named} crystal, which this lab does not draw yet.`
        : e.form.why === 'no-cell' ? `This lab has no measured room-temperature cell for ${name}, so it does not draw it rather than draw a cold one.`
        : `This lab's data has no crystal structure for ${name}.`;
      notes.push(['caveat', 'No “pure element” view', why]);
    }
    if (!source.length) source = [document.createTextNode('Element data: PubChem periodic table, with atomic weights and isotopes from CIAAW and the corrections listed in the credits.')];
  }

  if (spec) {
    const m = buildLattice(spec, S.cells), cell = spec.type === 'cell', label = spec.label || (cell ? null : latticeLabel(spec.type));
    const salt = !!spec.radii;
    model = { kind: 'structure', ...m, radii: salt ? Object.fromEntries(Object.entries(spec.radii).map(([k, v]) => [k, v.r])) : undefined };
    const drawn = [...new Set(spec.species)].map(s => ({ el: s, n: m.atoms.filter(a => a.el === s).length }));   // in formula order: Na before Cl
    const block = `${S.cells}×${S.cells}×${S.cells} cell${S.cells > 1 ? 's' : ''}`;
    const edges = spec.c && spec.c !== spec.a ? ['Cell edges', `a = ${spec.a} Å, c = ${spec.c} Å`] : ['Cell edge', `${spec.a} Å`];
    if (sel.type === 'lattice') {
      const l = sel.l;
      title = l.key; kind = `Crystal · ${l.key === 'graphite' ? 'sheets of hexagons' : l.key === 'quartz' ? 'a network solid' : label}`;
      formula = [...l.formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(x => ({ el: x[1], n: +(x[2] || 1) }));
      facts = [['Formula', l.formula], ['Structure', l.key === 'graphite' ? 'graphite (hexagonal)' : l.key === 'quartz' ? 'alpha quartz (trigonal)' : label], edges,
        ['Nearest neighbours', `${m.nn.toFixed(2)} Å apart`], ['Drawn', `${m.atoms.length} ${salt ? 'ions' : 'atoms'}, ${block}`]];
      if (salt) {
        const [cat, an] = l.ions, word = i => `${l.ionNames[i]} ion${drawn[i].n === 1 ? '' : 's'}`;
        const around = { rocksalt: 6, cscl: 8, zincblende: 4 }[l.type];
        desc = `A block of ${l.key} crystal: ${drawn[0].n} ${word(0)} and ${drawn[1].n} ${word(1)}, in a ${label} pattern. Inside the crystal every ion has ${around} nearest neighbours of the other kind.`;
        facts.splice(1, 0, ['Ions', `${cat}${sup(l.charges[0])} and ${an}${sup(l.charges[1])}`]);
        facts.push(['Ion sizes', `${cat}${sup(l.charges[0])} ${spec.radii[cat].r} Å, ${an}${sup(l.charges[1])} ${spec.radii[an].r} Å`]);
        notes.push(['note', 'No molecules here', `${l.formula} is a ratio, not a molecule: the crystal is one repeating pattern of ions. The sticks join nearest neighbours; they are not shared-electron bonds.`]);
        const other = l.ions.map((x, i) => [x, l.charges[i], spec.radii[x]]).filter(([, , r]) => r.cn !== r.asked);
        const bigger = spec.radii[an].r > spec.radii[cat].r ? ` ${cap(l.ionNames[1])} ions are bigger than ${l.ionNames[0]} ions: an atom that gains electrons swells, one that loses them shrinks.` : '';
        notes.push(['note', 'About the ion sizes', `Each ball is drawn to its ion's radius (Shannon 1976), at half size in ball and stick so the sticks show; “Space filling” shows them full size.${bigger}${other.map(([x, q, r]) => ` Shannon lists ${x}${sup(q)} with ${ROMAN_WORDS[r.cn]} neighbours, not ${ROMAN_WORDS[r.asked]}, so that radius is used here.`).join('')}`]);
      } else if (l.key === 'diamond') {
        desc = `A block of diamond: ${drawn[0].n} carbon atoms, each bonded to 4 neighbours at the corners of a tetrahedron (atoms on the faces of the block show fewer).`;
        notes.push(['note', 'One giant molecule', 'In diamond every stick is a real carbon to carbon bond, and the pattern repeats through the whole crystal. Graphite is carbon arranged another way, and is the form of carbon at room temperature and normal pressure.']);
      } else if (l.key === 'graphite') {
        desc = `A block of graphite: ${drawn[0].n} carbon atoms in flat sheets of hexagons, each atom bonded to 3 neighbours in its sheet. No bonds are drawn between the sheets.`;
        notes.push(['note', 'Sheets', 'Each stick is a real bond. The sheets are held to each other much more weakly, which is why graphite flakes and marks paper.']);
      } else if (l.key === 'quartz') {
        desc = `A block of alpha quartz: ${drawn[0].n} silicon and ${drawn[1].n} oxygen atoms. Each silicon is bonded to 4 oxygens and each oxygen to 2 silicons, in one network through the whole crystal.`;
        notes.push(['note', 'No molecules here', 'SiO2 is a ratio, not a molecule: quartz and silica are one network of silicon and oxygen atoms. Atoms just outside the block are drawn where a silicon needs them, so every silicon shows its 4 oxygens.']);
      }
      source = crystalSource(l.source, salt ? 'Cell edge' : 'Cell');
      if (salt) source.push(document.createTextNode(' Ion sizes: Shannon, Acta Crystallographica A 32 (1976).'));
    } else {
      const e = sel.e, metal = METALS.has(e.category);
      const what = spec.key === 'graphite' ? 'graphite' : label;
      facts.push(['Crystal', what], edges, ['Nearest neighbours', `${m.nn.toFixed(2)} Å apart`]);
      desc = `Solid ${e.name.toLowerCase()}: ${m.atoms.length} atoms of a ${what} crystal, ${block}. The pattern repeats in every direction.`;
      notes.push(['note', 'About the sticks', metal ? 'The sticks join nearest neighbours. In a metal the outer electrons are shared by the whole crystal, not one bond per stick. Try “Space filling” to see how the atoms touch.'
        : spec.key === 'graphite' ? 'Each stick is a real bond. Carbon at room temperature and normal pressure is graphite: flat sheets of hexagons, held to each other only weakly. Diamond is another form.'
        : spec.type === 'cell' ? `Each stick is a real bond. The atoms form long spiral chains, and the chains lie side by side, held only weakly.`
        : 'Each stick is a real bond between two atoms.']);
      source = crystalSource(spec.source, 'Cell');
    }
    legend = drawn.map(p => [S.by[p.el]?.color, `${S.by[p.el]?.name || p.el}${salt ? ` ions` : ''} (${p.n} drawn)`]);
  }

  if (sel.type === 'compound') {
    const m = sel.model, parts = hillFormula(m.atoms, true), byEl = hillFormula(m.atoms), mass = molarMassText(parts, S.by), flat = m.dim === 2, pf = pieceFacts(m);
    const labelled = parts.some(p => p.iso);
    model = { kind: 'structure', atoms: m.atoms, bonds: m.bonds };
    title = sel.name; kind = flat ? 'Compound · flat drawing' : 'Compound';
    // the formula as a chemist writes it: as typed, the built-in's own, the Red Book order for a binary compound, else Hill order, labelled
    const counts = Object.fromEntries(byEl.map(p => [p.el, p.n]));
    const C0 = S.comp;
    if (labelled) formula = parts;
    else if (C0) formula = null;
    else if (m.formula) formula = [...m.formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(x => ({ el: x[1], n: +(x[2] || 1) }));
    else { const d = displayParts(counts, S.by); formula = d.parts; if (d.hill) formulaLabel = 'Formula (Hill order)'; }
    facts = [[formulaLabel || 'Formula', formula ? formulaNodes(formula) : typedNodes(C0.typed)], ['Molar mass', mass == null ? '—' : mass.text], ['Atoms', String(m.atoms.length)], ['Bonds drawn', String(m.bonds.length)]];
    const charged = m.atoms.filter(a => a.q);
    if (charged.length) facts.push(['Charges', charged.map(a => `${a.el}${sup(a.q)}`).join(', ')]);
    if (pf.unpaired) facts.push(['Unpaired electrons', String(pf.unpaired)]);
    desc = describe(model, S.by);
    legend = byEl.map(p => [S.by[p.el]?.color, `${S.by[p.el]?.name || p.el} (${p.n})`]);
    if (flat) notes.push(['caveat', 'Flat, not 3D', 'PubChem has no 3D shape for this compound, so this is its flat drawing laid in space. That is usual for salts, metal compounds and very large or floppy molecules.']);
    if (labelled) notes.push(['note', 'An isotope label', `The small number before a symbol is a mass number: ${parts.filter(p => p.iso).map(p => `${supDigits(p.iso)}${p.el} is ${S.by[p.el].name.toLowerCase()}-${p.iso}, with ${p.iso - S.by[p.el].z} neutron${p.iso - S.by[p.el].z === 1 ? '' : 's'}`).join('; ')}. The molar mass uses the mass number, so it is approximate.`]);
    if (pf.ions) notes.push(['note', 'Made of ions', 'The separate pieces carry opposite charges: they are ions. In the real solid they pack into a crystal with no single molecule.']);
    else if (pf.pieces > 1) notes.push(['note', 'Separate units', `This record is ${pf.pieces} separate units with no bonds drawn between them${pf.metalApart ? '. PubChem’s record leaves out the bonds to the metal atom, so it is drawn apart from the groups around it; in the real compound they are bonded' : ', such as water molecules held in a crystal'}.`]);
    if (pf.formal) notes.push(['note', 'Formal charges', 'The + and − on some atoms are formal charges: bookkeeping for one way of drawing the bonds. The molecule as a whole is neutral, and the real molecule shares its electrons more evenly than the drawing shows.']);
    if (pf.unpaired) notes.push(['note', 'An unpaired electron', `This ${pf.unpaired > 1 ? 'record marks atoms that each have' : 'molecule has'} an unpaired electron, which makes ${pf.unpaired > 1 ? 'them' : 'it'} very reactive.`]);
    if (alternatingRing(m) || m.bonds.some(b => b.order === 4)) notes.push(['note', 'One drawing of a ring', 'The ring is drawn with single and double bonds taking turns, but in the real molecule its electrons are shared evenly: every bond in the ring is the same length.']);
    if (!flat) notes.push(['note', 'A computed shape', 'This shape was calculated by a computer model, not measured. It is one snapshot: real molecules bend, twist and vibrate all the time.']);
    source = sourceOf(m);
  }

  const C = S.comp;
  if (C) {
    if (C.shown !== C.hill) facts.push(['Formula (Hill order)', formulaNodes(C.parts)]);
    if (C.cands.length > 1) notes.unshift(areIsomers(C.cands) && !C.cands.some(c => c.lattice)
      ? ['note', 'Same atoms, different molecules', 'Some of the molecules here are made of exactly the same atoms, joined differently. Chemists call them isomers. Pick each one above the viewer to compare.']
      : ['note', 'Records with this composition', 'PubChem has more than one record made of exactly these atoms. Pick each one above the viewer to compare.']);
    if (sel.type === 'compound' && formula === null) formula = 'typed';
  }

  // header
  $('title').replaceChildren(...breakable(title)); $('kind').textContent = kind;
  const head = formula === 'typed' ? typedNodes(C.typed) : formulaNodes(formula);
  $('formula').replaceChildren(...head);
  $('formula').setAttribute('aria-label', `${formulaLabel || 'Formula'} ${head.map(n => n.textContent).join('')}`);
  document.title = `${title[0].toUpperCase() + title.slice(1)} · Molecule Lab`;
  // panels
  $('legend').replaceChildren(...legend.map(([c, t]) => { const d = el('span', { class: 'dot' }); d.style.setProperty('--c', c || '#b0a0b8'); return el('li', {}, d, el('span', { text: t })); }));
  $('desc').textContent = desc;
  $('facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { text: k }), typeof v === 'string' ? el('dd', { text: v }) : el('dd', {}, ...v)]));
  $('notes').replaceChildren(...notes.map(([tone, head, body]) => el('div', { class: tone === 'caveat' ? 'note note--caveat' : 'note' }, el('p', { class: 'note-h', text: head }), el('p', { text: body }))));
  // the molecules that share the compiled composition
  $('same').hidden = !C;
  if (C) {
    $('same-h').replaceChildren(document.createTextNode(C.cands.length === 1 ? 'One match for ' : `${C.more ? 'First ' : ''}${C.cands.length} matches for `), el('span', { class: 'same-f' }, ...typedNodes(C.typed)));
    $('same-list').replaceChildren(...C.cands.map((c, i) => {
      const b = el('button', { type: 'button', class: 'chip', text: c.label });
      b.setAttribute('aria-pressed', i === C.i);
      b.addEventListener('click', () => pick(i, false));
      return el('li', {}, b);
    }));
  }
  $('source').replaceChildren(...source);
  // controls that depend on what is shown
  const isEl = sel.type === 'element';
  $('views').hidden = !isEl;
  if (isEl) { $('view-atom').setAttribute('aria-pressed', sel.view === 'atom'); $('view-form').setAttribute('aria-pressed', sel.view === 'form'); $('view-form').disabled = sel.e.form.kind === 'none'; }
  $('cells').hidden = !spec;
  $('cells-n').textContent = `${S.cells} cell${S.cells > 1 ? 's' : ''} wide`;
  $('cells-less').disabled = S.cells <= 1; $('cells-more').disabled = S.cells >= 3;
  const styled = model.kind === 'structure' && (!model.hetero || !!model.radii);   // molecules, one-element crystals and salts drawn to their ion sizes
  $('styles').hidden = !styled;
  $('labels').hidden = model.kind === 'atom';
  syncTools();
  // table and chips
  for (const b of document.querySelectorAll('.el')) { const on = isEl && b.dataset.symbol === sel.e.symbol; b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; }
  if (!isEl && !document.querySelector('.el[tabindex="0"]')) document.querySelector('.el').tabIndex = 0;
  const shown = sel.type === 'compound' ? normalise(sel.name) : sel.type === 'lattice' ? sel.l.key : sel.type === 'element' && sel.view === 'form' && sel.e.form.kind === 'molecule' ? sel.e.form.key : null;
  for (const c of document.querySelectorAll('.chip[data-key]')) c.setAttribute('aria-pressed', c.dataset.key === shown);
  // stage
  if (viewer) { viewer.style = styled ? S.style : 'ball'; viewer.labels = S.labels && model.kind !== 'atom'; viewer.motion = S.motion; viewer.show(model); }
  if (focus) { $('title').focus({ preventScroll: true }); if (matchMedia('(max-width: 1179px)').matches) $('title').scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); }
}

/** A chemical name with a line-break chance after each ) ] and comma, so "(4-hydroxyphenyl)propanoic" wraps at the bracket, not mid-word. */
const breakable = name => name.split(/(?<=[)\],])/).flatMap((part, i) => (i ? [el('wbr'), document.createTextNode(part)] : [document.createTextNode(part)]));
const formulaNodes = parts => parts.flatMap(p => [p.iso ? el('sup', { text: String(p.iso) }) : null, document.createTextNode(p.el), p.n > 1 ? el('sub', { text: String(p.n) }) : null]).filter(Boolean);
/** A typed formula as typed, with real subscripts: "CuSO4·5H2O" (the parsing is typedParts in chem.js). */
const typedNodes = text => typedParts(text).map(p => (p.sub ? el('sub', { text: p.sub }) : document.createTextNode(p.text)));
const ROMAN_WORDS = { II: '2', III: '3', IV: '4', VI: '6', VIII: '8' };
/** "[Ar]4s2 3d6" -> [Ar] 4s² 3d⁶ with real superscripts (the parsing is configParts in chem.js). */
const configNodes = config => configParts(config).flatMap(p => [document.createTextNode(p.text), p.sup ? el('sup', { text: p.sup }) : null]).filter(Boolean);

function sourceOf(m) {
  if (m.origin === 'bond-length') return [document.createTextNode('Bond length: Ashcroft and Mermin, via ASE (PubChem keeps no 3D record for this molecule).')];
  const what = m.origin === 'pubchem-2d' ? 'Flat drawing' : '3D shape';
  if (!m.cid) return [document.createTextNode(`${what}: PubChem.`)];
  return [document.createTextNode(`${what}: PubChem, compound ${m.cid}. `), el('a', { href: `https://pubchem.ncbi.nlm.nih.gov/compound/${m.cid}`, target: '_blank', rel: 'noopener noreferrer', text: 'Open its PubChem page' })];
}

function syncTools() {
  $('style-ball').setAttribute('aria-pressed', S.style === 'ball');
  $('style-fill').setAttribute('aria-pressed', S.style === 'fill');
  $('labels').setAttribute('aria-pressed', S.labels);
  $('motion').setAttribute('aria-pressed', S.motion);
}

// ------------------------------------------------------------------ building the page
const CATEGORIES = ['Alkali metal', 'Alkaline earth metal', 'Transition metal', 'Post-transition metal', 'Metalloid', 'Nonmetal', 'Halogen', 'Noble gas', 'Lanthanide', 'Actinide'];

function buildTable() {
  const grid = $('ptable'), cells = [];
  for (const e of S.elements) {
    const b = el('button', { type: 'button', class: 'el', tabIndex: -1 }, el('span', { class: 'z', text: String(e.z) }), el('span', { class: 'sym', text: e.symbol }));
    b.dataset.symbol = e.symbol; b.dataset.cat = e.category; b.title = e.name;
    b.setAttribute('aria-label', `${e.name}, ${e.symbol}, atomic number ${e.z}, ${e.category.toLowerCase()}`);
    b.setAttribute('aria-pressed', 'false');
    b.style.gridRow = e.row; b.style.gridColumn = e.col;
    b.addEventListener('click', () => selectElement(e, 'atom', true));
    cells.push(b);
  }
  const gap = (row, text, label) => { const s = el('span', { class: 'fgap', text, title: label }); s.setAttribute('aria-label', label); s.style.gridRow = row; s.style.gridColumn = 3; return s; };
  grid.replaceChildren(...cells, gap(6, '57–71', 'Elements 57 to 71, the lanthanides, are in the row below the table'), gap(7, '89–103', 'Elements 89 to 103, the actinides, are in the last row'));
  grid.addEventListener('keydown', e => {
    const cur = S.by[document.activeElement?.dataset?.symbol];
    const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!cur || !move) return;
    e.preventDefault();
    // nearest element in that direction (the table has holes, and the f block sits two rows down)
    const next = S.elements.filter(x => move[0] ? Math.sign(x.row - cur.row) === move[0] && x.col === cur.col : x.row === cur.row && Math.sign(x.col - cur.col) === move[1])
      .sort((p, q) => Math.abs(p.row - cur.row) + Math.abs(p.col - cur.col) - (Math.abs(q.row - cur.row) + Math.abs(q.col - cur.col)))[0];
    if (!next) return;
    for (const b of cells) b.tabIndex = -1;
    const target = cells[next.z - 1]; target.tabIndex = 0; target.focus();
  });
  $('cats').replaceChildren(...CATEGORIES.map(c => { const li = el('li', {}, el('span', { class: 'sw' }), el('span', { text: c })); li.dataset.cat = c; return li; }));
}

function chip(label, key) {
  const b = el('button', { type: 'button', class: 'chip', text: label });
  b.dataset.key = key; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => lookup(key, true, false));
  return el('li', {}, b);
}
function buildPicks() {
  const salts = S.lattices.map(l => l.key);
  const first = ['water', 'carbon dioxide', 'oxygen', 'sodium chloride', 'diamond', 'methane', 'glucose', 'caffeine'];
  const rest = [...S.library.order, ...salts].filter(k => !first.includes(k));
  const label = k => (k === 'sodium chloride' ? 'table salt' : k);
  const all = [...first, ...rest];
  $('picks').replaceChildren(...all.map(k => chip(label(k), k)));
  const more = $('more');
  more.textContent = `Show all ${all.length}`;
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', open); $('picks').classList.toggle('short', !open);
    more.textContent = open ? 'Show fewer' : `Show all ${all.length}`;
  });
  $('known').replaceChildren(...[...S.elements.map(e => e.name), ...S.library.order, ...salts, 'table salt'].map(v => el('option', { value: v })));
}
/** "Your lookups": the names looked up, newest first. The shelf (and "forget all") shows whenever anything is kept, formula searches included. */
async function refreshMine() {
  [S.mine, S.kept] = await Promise.all([store.names(), store.count()]);
  drawMine();
}
function drawMine() {
  $('mine-shelf').hidden = !S.kept && !S.mine.length;
  $('mine').hidden = !S.mine.length;
  $('mine').replaceChildren(...S.mine.map(n => chip(n, normalise(n))));
  $('mine-only-searches').hidden = !!S.mine.length;
}

function wire() {
  // aria-busy while a typed search runs: screen readers and the layout check both wait for the answer, not a guess at it
  let searching = 0;
  $('search').addEventListener('submit', async e => {
    e.preventDefault();
    if (!searching++) $('search').setAttribute('aria-busy', 'true');
    try { await lookup($('q').value, true); }
    catch (err) { console.warn(err); say('Something went wrong with that search. Try again, or reload the page.', 'bad'); }
    finally { if (!--searching) $('search').removeAttribute('aria-busy'); }
  });
  $('forget').addEventListener('click', async () => { await store.clear(); await refreshMine(); say('Your lookups were removed from this browser.'); });
  $('view-atom').addEventListener('click', () => selectElement(S.sel.e, 'atom', false));
  $('view-form').addEventListener('click', () => selectElement(S.sel.e, 'form', false));
  $('style-ball').addEventListener('click', () => { S.style = 'ball'; syncTools(); viewer?.setStyle('ball'); });
  $('style-fill').addEventListener('click', () => { S.style = 'fill'; syncTools(); viewer?.setStyle('fill'); });
  $('labels').addEventListener('click', () => { S.labels = !S.labels; syncTools(); viewer?.setLabels(S.labels); });
  $('motion').addEventListener('click', () => { S.motion = !S.motion; syncTools(); viewer?.setMotion(S.motion); });
  $('reset').addEventListener('click', () => viewer?.reset());
  $('cells-less').addEventListener('click', () => { S.cells = Math.max(1, S.cells - 1); draw(); });
  $('cells-more').addEventListener('click', () => { S.cells = Math.min(3, S.cells + 1); draw(); });
  const root = document.documentElement;
  $('theme').value = root.dataset.theme || 'kr-seoul'; $('font').value = root.dataset.font || '';
  $('theme').addEventListener('change', e => { root.dataset.theme = e.target.value; save('ml-theme', e.target.value); });
  $('font').addEventListener('change', e => { if (e.target.value) root.dataset.font = e.target.value; else delete root.dataset.font; save('ml-font', e.target.value); });
}
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: the choice lasts for this visit */ } };
