// Molecule Lab: wires the periodic table, the search box and the 3D stage together.
// Data flow: data/*.json (built by tools/build_data.py) -> lookup(what was typed) -> a selection -> the viewer and the facts panel.
// A typed composition (C2H6O) is compiled to atom counts first, then every molecule with those counts is offered.
import { Viewer, PARTICLE, LABEL_LIMIT } from './viewer.js';
import { parseSDF, rescaleFlat, hillFormula, formulaText, molarMassText, pieceFacts, alternatingRing, describe, joins, atomLabels, measure, nameExample, crystalNeighbours, JOINS_LIMIT, buildLattice, latticeLabel, isotopeOf, normalise, parseFormula, hillParts, moleculeFormula, typedParts, withoutCount, capitalReading, pickCandidates, areIsomers, checkModel, checkCandidates, sup, supDigits, celsiusText, configParts, SHELL_TOL } from './chem.js';
import * as store from './store.js';
import { encodeView, decodeView, citeText, addressBreaks, captionLines, citeAddress, withChoice, pictureName, CELLS_MAX, NAME_MAX, REPO, CONF_MAX } from './share.js';
import { smilesReading, SEED_DEFAULT } from './smiles.js';
import { heavyRMSD, toMolfile, torsions, pickedMeasure, audit as auditGeometry } from './geometry.js';
import { readStructure, FormatError, EXPORTS, spinState, writeMolfile, pngWithText, FILE_MAX } from './formats.js';
import { pointGroup, TOL as PG_TOL } from './symmetry.js';
import { wireDraw } from './draw.js';

// for src/floor.js: this module was loaded and run, so the browser is not below the floor
document.documentElement.dataset.started = 'yes';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.filter(k => k != null));
  return n;
};
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/';
const MAX_SAME = 8;                                                 // molecules offered for one composition
const SEARCH_MAX = NAME_MAX;                                        // the search box's maxlength (index.html), and the longest name a link may carry
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

// by, byName and compounds have no prototype: a typed "constructor" or "__proto__" finds nothing, not Object's members.
// motion: boot.js set data-motion from the saved choice (ml-motion), or from the system's reduced-motion setting.
const S = { chargeColour: false, ens: null, picked: [], elements: [], by: Object.create(null), byName: Object.create(null), compounds: Object.create(null), known: new Set(), library: null, lattices: [], sel: null, comp: null, turn: 0, style: 'ball', labels: false, numbers: false, motion: root.dataset.motion !== 'off', motionPref: root.dataset.motion !== 'off', grabPaused: false, cells: 1, mine: [], kept: 0,
  linkCells: 1, version: null, place: null, builtinOnly: false, choiceKept: true };
S.builtinOnly = builtinChoice();
let viewer = null;
// a person's own selection pushes a history entry (Back returns to it); internal redraws and routing replace
let pushNext = false;
// aria-busy on the status line (and the search form) while anything a person started is still running: a search, a pick
// from the "same composition" strip, a chip. Screen readers read the final answer, not each step on the way, and the
// layout check waits for this signal instead of guessing how long a fetch takes (BUG-049).
let working = 0;
const work = d => { working += d; for (const id of ['search', 'msg']) { if (working) $(id).setAttribute('aria-busy', 'true'); else $(id).removeAttribute('aria-busy'); } };
const byHand = async fn => { pushNext = true; work(1); try { return await fn(); } finally { pushNext = false; work(-1); keepInView(); } };
/** After a person's action redraws the page above it, the control they used stays on screen (the page can grow above it). */
function keepInView() {
  const a = document.activeElement;
  if (!a || a === document.body || a.id === 'q') return;
  const r = a.getBoundingClientRect();
  if (r.bottom <= 0 || r.top >= innerHeight) a.scrollIntoView({ block: 'nearest' });
}

// ------------------------------------------------------------------ start
const ready = (async function start() {
  try {
    const [e, lib, lat, ver] = await Promise.all(['data/elements.json', 'data/library.json', 'data/lattices.json', 'data/version.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); })));
    S.elements = e.elements; S.library = lib; S.lattices = lat.lattices; S.version = ver;
    $('ver').textContent = `Molecule Lab ${ver.version}, data of ${ver.data}.`;
    for (const x of S.elements) { S.by[x.symbol] = x; S.byName[x.name.toLowerCase()] = x; S.known.add(x.symbol); }
    for (const [k, c] of Object.entries(lib.compounds)) S.compounds[k] = c;
    // every built-in gets its composition in Hill order, so a typed formula can find it without the network
    for (const c of Object.values(S.compounds)) c.hill = formulaText(hillFormula(c.atoms.map(a => ({ el: a[0] }))));
    for (const l of S.lattices) l.hill = formulaText(hillParts(parseFormula(l.formula, S.known).counts));
    S.cellOf = Object.fromEntries(S.lattices.map(l => [l.key, l]));
  } catch (err) {
    console.warn('Molecule Lab could not load its data:', err);
    // only the message and a Reload button: the search, the table and the viewer cannot work without the data
    document.body.classList.add('is-down');
    for (const id of ['search', 'picks-shelf', 'mine-shelf', 'stage', 'nav', 'keys']) $(id).hidden = true;
    $('down').hidden = false;
    $('reload').addEventListener('click', () => location.reload());
    $('title').textContent = 'Molecule Lab could not start';
    say('The lab’s data could not be loaded, so nothing can be shown. Check the connection and reload the page.', 'bad');
    wireMotion();
    return;
  }
  try {
    viewer = new Viewer($('stage'), { colorOf: s => S.by[s]?.color || '#b0a0b8', radiusOf: s => S.by[s]?.radius ?? null },
      { motion: S.motion, onMotion: on => setMotion(on, false, { fromGrab: true }), onLost: lost => { $('lost').hidden = !lost; } });
  } catch (err) {
    // no WebGL: the picture and every control that only acts on it go away; the skip link leads to the title
    console.warn('3D unavailable:', err);
    $('nogl').hidden = false; $('view').hidden = true;
    document.body.classList.add('no-3d');
    $('skip').textContent = 'Skip to the molecule';
  }
  buildTable(); buildPicks(); wire();
  // the page and its data kept for offline use (sw.js): network first, so a new version is used as soon as it is online
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(err => console.warn('No offline copy:', err));
  await refreshMine();
  window.addEventListener('popstate', () => byHand(route));         // before the first route: a link that fails can still be followed by a good one
  await route();
})();
// the layout check's handle on the page: only in a browser driven by automation (navigator.webdriver, which Chromium,
// Firefox and WebKit set under Playwright), never for a person's visit. NET counts every request pug() makes either way.
// pausing: how many retries are waiting (the layout check turns Built-in only on during that wait, never after a guessed time)
const NETCOUNT = { calls: 0, get pausing() { return waiting.size; } };
if (navigator.webdriver) window.molLab = { ready, state: S, stats: () => viewer?.stats(), get viewer() { return viewer; }, net: NETCOUNT, get gen() { return GEN; }, field: () => window.molLabField?.frames ?? null, picture: null, submits: 0, exported: null, png: null, opened: null, opens: 0, pick: null };

// ------------------------------------------------------------------ routing (the address bar remembers what is shown)
/**
 * Show what the address asks for: #e= an element, #f= a composition, #c= a compound or crystal by name.
 * An address with none of these (the skip link's #view) leaves the page as it is. Whenever a route ends with nothing
 * on screen (the first visit, or a link that failed), water is shown and the message about the failure stays.
 */
async function route() {
  pushNext = false;
  const d = decodeView(location.hash);
  try {
    const { e, f, c, smi } = d;
    if (d.tooLong) say(`The link names something longer than ${SEARCH_MAX} characters, so it was not opened.`, 'bad');
    if (d.place) {                                                 // a shared link: how it was shown comes back too
      S.style = d.style; S.labels = !!d.labels; S.numbers = d.labels === 'numbers';
      S.linkCells = d.cells;                                        // taken by the crystal's selection, so no address is written without it
    }
    if (smi != null && d.conf) await runConformers({ smiles: smi, seed: d.seed, count: d.conf }, d.k - 1, smi, false);
    else if (smi != null) await generateFrom({ smiles: smi, seed: d.seed }, false);
    else if (e != null) {
      const x = S.by[e];
      if (x) selectElement(x, d.v, false);
      else say(`“${e}” is not an element symbol, so the link could not be opened.`, 'bad');
    } else if (f != null) {
      const parsed = parseFormula(f, S.known);
      if (parsed.ok) await compose(f, parsed, false, d.n, d.cid);
      else say(`“${f}” does not compile as a formula: ${parsed.error}`, 'bad');
    } else if (c != null && d.cid != null) await openRecord(c, d.cid, false);
    else if (c != null) await lookup(c, false, false);
  } catch (err) {
    console.warn(err);
    say('Something went wrong while opening this link.', 'bad');
  }
  S.linkCells = 1;
  if (!S.sel) {
    const m = $('msg'), text = m.textContent, tone = m.dataset.tone;
    await lookup('water', false, false);
    if (text) say(text, tone);
  }
}
/** What is shown (params: e and v, f and n, or c, with cid for a PubChem record) and how, written to the address. */
function remember(params) {
  S.place = params;
  const how = { style: S.style, labels: S.labels ? (S.numbers ? 'numbers' : 'names') : null, cells: S.sel && crystalOf(S.sel) ? S.cells : 1 };
  const h = '#' + encodeView({ ...params, ...how });
  if (location.hash === h) return;
  if (pushNext) { history.pushState(null, '', h); pushNext = false; } else history.replaceState(null, '', h);
}

// ------------------------------------------------------------------ talking to PubChem
// Two kinds of failure, told apart in every message: PubChem could not be reached (no network, a timeout, an error
// status), or it answered with something that cannot be used (not JSON, a structure file that fails checkModel).
class Unreachable extends Error { constructor(m) { super(m); this.name = 'Unreachable'; } }
class Unreadable extends Error { constructor(m) { super(m); this.name = 'Unreadable'; } }
/** "Built-in only" is on: nothing is asked of PubChem, and every message says it is switched off, not unreachable. */
class SwitchedOff extends Unreachable { constructor() { super('switched off'); this.name = 'SwitchedOff'; } }
const unreachable = err => err instanceof Unreachable;
const noPubChem = () => (S.builtinOnly ? 'PubChem is switched off (Built-in only)' : 'Could not reach PubChem');
/**
 * Built-in only (decision 1): on when the address carries ?pubchem=off (it is then kept as the choice too), or when the
 * saved choice (ml-pubchem) is off. A link without the parameter never turns it back on: only the switch does.
 * S.choiceKept: false when this browser keeps nothing, and the address alone carries the choice.
 */
function builtinChoice() {
  if (new URLSearchParams(location.search).get('pubchem') === 'off') { S.choiceKept = save('ml-pubchem', 'off'); return true; }
  try { return localStorage.getItem('ml-pubchem') === 'off'; } catch { S.choiceKept = false; return false; }
}
/** Every in-site link, and the address itself, carry ?pubchem=off while Built-in only is on (and lose it when it is off). */
function carryChoice() {
  for (const a of document.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href');
    if (!/^([a-z][\w+.-]*:|\/\/|#)/i.test(h)) a.setAttribute('href', withChoice(h, S.builtinOnly));
  }
  // the whole path: at the site's root the last part is empty, and an address of only "#c=water" keeps the old query,
  // so turning the switch off never removed ?pubchem=off there and a reload turned it back on (0.4.0 fix round)
  const here = location.pathname + location.search + location.hash, want = withChoice(here, S.builtinOnly);
  if (want !== here) history.replaceState(history.state, '', want);
}
// Every request gives up after 15 s and is tried up to twice more, after a jittered wait, on a timeout or a 503 (busy).
// The layout check shortens these through window.molLabTune, read only in a browser driven by automation (RT-9).
const NET = { timeoutMs: 15000, retries: 2, retryMs: 800 };
const tune = () => (navigator.webdriver ? { ...NET, ...(window.molLabTune || {}) } : NET);
const inflight = new Map();                                       // url -> promise of { ok, status, text }: one request for identical asks
// Turning Built-in only on stops what is already on its way (RT-2): every request in flight is aborted, every wait
// before a retry ends at once, and each attempt checks the switch first, so nothing more reaches PubChem.
const running = new Set(), waiting = new Set();
const pause = ms => new Promise(resolve => {
  const done = () => { clearTimeout(t); waiting.delete(done); resolve(); };
  const t = setTimeout(done, ms); waiting.add(done);
});
function stopRequests() {
  for (const ctl of running) ctl.abort();
  for (const done of [...waiting]) done();
  running.clear(); inflight.clear();
}

/** GET url from PubChem: { ok, status, text }. Throws Unreachable. An identical request already on its way is shared. */
function pug(url) {
  NETCOUNT.calls++;                                                   // Built-in only is checked in request(), before every attempt
  if (!inflight.has(url)) inflight.set(url, request(url).finally(() => inflight.delete(url)));
  return inflight.get(url);
}
async function request(url) {
  const { timeoutMs, retries, retryMs } = tune();
  for (let attempt = 0; ; attempt++) {
    if (S.builtinOnly) throw new SwitchedOff();                       // checked before every attempt, retries included
    let res, timedOut = false;
    // one controller per attempt, aborted by its own timer or by the switch. Timed out is this page's own flag, not read
    // from the error: Safari (WebKit) and Chromium name a timed-out fetch differently (BUG-059)
    const ctl = new AbortController(), timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);
    running.add(ctl);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      res = { ok: r.ok, status: r.status, text: await r.text() };
    } catch (err) {
      if (timedOut && attempt < retries) { await pause(retryMs * 2 ** attempt * (0.5 + Math.random())); continue; }
      throw new Unreachable(timedOut ? 'timed out' : 'no connection');
    } finally { clearTimeout(timer); running.delete(ctl); }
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
  const m = $('msg');
  if (!offer && m.textContent === text && (m.dataset.tone || '') === tone && !m.querySelector('button')) return;   // the same words are not said again
  m.textContent = text; m.dataset.tone = tone;
  if (offer) { const b = el('button', { type: 'button', class: 'chip', text: offer.label }); b.addEventListener('click', () => byHand(async () => { await offer.run(); focusTitle(); })); m.append(' ', b); }
}
/** A short announcement for screen readers after a click that changes what is shown ("Showing iron, atom view"). */
function announce(text) {
  const live = $('live');
  live.textContent = live.textContent === text ? text + '\u00a0' : text;   // the same text twice is still a change
}
/** After a typed search: the title takes focus, and the heading above it is in view on every screen size. */
function focusTitle() {
  const t = $('title');
  t.focus({ preventScroll: true });
  const head = document.querySelector('.lab-head').getBoundingClientRect();
  if (head.top < 0 || t.getBoundingClientRect().bottom > innerHeight) document.querySelector('.lab-head').scrollIntoView({ block: 'start', behavior: S.motion ? 'smooth' : 'auto' });
}
const ORDINALS = ['th', 'st', 'nd', 'rd'];
const ordinal = n => n + (ORDINALS[(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
/** The field shows what did not compile: aria-invalid, described by the message, the fault selected. at: position in the formula without spaces. */
function markInvalid(at) {
  const q = $('q'), v = q.value, lead = v.length - v.trimStart().length;
  let i = lead, seen = 0;
  while (i < v.length && seen < at) { if (!/\s/.test(v[i])) seen++; i++; }
  while (i < v.length && /\s/.test(v[i])) i++;
  q.setAttribute('aria-invalid', 'true'); q.setAttribute('aria-describedby', 'msg');
  const end = Math.min(v.length, i + (/^[A-Z][a-z]/.test(v.slice(i, i + 2)) ? 2 : 1));
  if (document.activeElement === q || document.activeElement === document.body) { q.focus(); q.setSelectionRange(i, end); }
  return i - lead + 1;
}
function clearInvalid() { $('q').removeAttribute('aria-invalid'); $('q').removeAttribute('aria-describedby'); }
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = n => NUMBER_WORDS[n] || n.toLocaleString('en');
const cantReach = () => `${noPubChem()}. Built-in compounds and your earlier lookups still work offline.`;

/** Turn whatever was typed into something to show. Order: element, a composition, crystal, built-in compound, earlier lookup, a PubChem name. */
async function lookup(raw, focus = true, elements = true) {
  const typed = raw.trim(), key = normalise(typed), ask = ++asks;
  let turn = ++S.turn;
  stopGenerator();                                                   // a new request cancels a shape still being generated
  if (!key) { say('Type a composition such as C2H6O, or the name of an element or compound.', 'bad'); return; }
  // a typed "oxygen" opens the element (its atom, and O2 one tap away); a chip or a saved link asks for the compound itself
  const element = elements && (S.by[typed] || S.byName[key]);      // "Co" is cobalt; "CO" compiles to carbon monoxide
  if (element) return selectElement(element, 'atom', focus);
  if (elements && /^\d+$/.test(typed)) {                             // a bare atomic number: 26 is iron
    const z = +typed, e = S.elements[z - 1];
    if (e && e.z === z) return selectElement(e, 'atom', focus);
    say(`There is no element ${typed}: atomic numbers go from 1 to ${S.elements.length}.`, 'bad'); return;
  }
  // SMILES (0.5.0, the rule in src/smiles.js and the README): plainly SMILES is generated; "either" (CO, NO, OCO) is read
  // as a formula first and the message offers the SMILES reading
  const smiles = smilesReading(typed);
  if (smiles === 'smiles') return generateFrom({ smiles: typed, seed: SEED_DEFAULT }, focus, { either: false });
  const formula = parseFormula(typed, S.known);                     // names are lower case or fail to compile, so formulas go first
  const reading = formula.ok ? null : capitalReading(typed, S.known);
  const offerReading = () => say(`“${typed}” is not a formula as typed: element symbols start with a capital letter. Did you mean ${reading}?`, 'bad',
    { label: `Show ${reading}`, run: () => { $('q').value = reading; return lookup(reading, true); } });
  if (reading && /\d/.test(typed)) { offerReading(); return; }     // "h2o": a formula in lower case, not a name
  // a formula attempt (digits or brackets, no word in it) that does not compile is answered here, before any request
  const attempt = !formula.ok && !formula.hint && !reading && /[\d()[\]·•⋅∙^-]/.test(typed) && !/[a-z]{2}|[\s,]/.test(typed);
  if (attempt) {
    const where = focus ? markInvalid(formula.at) : null;
    say(`“${typed}” does not compile as a formula: ${formula.error.replace(/\.$/, '')}${where ? ` (the ${ordinal(where)} character)` : ''}. Example: C2H6O.`, 'bad');
    return;
  }
  if (formula.ok) {
    if (await compose(typed, formula, focus)) { if (smiles === 'either' && ask === asks) offerSmiles(typed); return; }
    if (!/^[A-Za-z]+$/.test(typed)) return;                         // a real formula with no match: compose() has said so
    turn = S.turn;                                                  // letters only ("BaCoN"): it may still be a name
  }
  const lattice = S.lattices.find(l => l.names.includes(key));
  if (lattice) return selectLattice(lattice, focus);
  const built = S.compounds[key] || Object.values(S.compounds).find(c => normalise(c.asked) === key);
  if (built) return selectCompound(built.name, fromArrays(built), focus);
  const saved = await store.get(key, checkStored);
  if (!saved && S.mine.some(r => r.key === key)) await refreshMine();   // a stored row that failed its check was removed
  if (turn !== S.turn) return;
  if (saved) return selectCompound(saved.name, saved.model, focus);
  if (!S.builtinOnly) say(`Asking PubChem for “${typed}”…`);
  try {
    const model = await sdf('name/' + encodeURIComponent(typed));      // PubChem's best match for the name
    if (turn !== S.turn) return;
    if (!model) {
      // looks like a formula attempt (digits or brackets, no word in it): explain what would not compile
      if (reading) { offerReading(); return; }                      // "nacl" is no name PubChem knows, but NaCl compiles
      if (formula.hint) { say(`“${typed}” does not compile as a formula: ${formula.error}`, 'bad', { label: `Show ${formula.hint}`, run: () => { $('q').value = formula.hint; return lookup(formula.hint, true); } }); return; }
      say(formula.ok ? `Nothing found for “${typed}”, as a composition or as a name.`
        : `PubChem has no compound called “${typed}”. Check the spelling, or type its formula with capital letters, like C2H6O.`, 'bad');
      return;
    }
    await store.put(key, typed, model);
    await refreshMine();
    if (turn !== S.turn) return;
    return selectCompound(typed, model, focus);
  } catch (err) {
    console.warn(err);
    if (turn === S.turn) say(unreachable(err) ? cantReach() : `PubChem’s answer for “${typed}” could not be read, so nothing new is shown.`, 'bad');
  }
}

/**
 * A link that names a record (#c=<name>&cid=<n>, decision 2). The name in the address is not trusted: it is used only to
 * find the person's own earlier lookup of that very record. Otherwise the record is shown under PubChem's own title for
 * it ("PubChem compound <n>" when there is none), and kept under its number (cid:<n>), never under the link's name, so a
 * link cannot change what a typed name shows later (RT-1).
 */
async function openRecord(name, cid, focus) {
  const turn = ++S.turn;
  const built = Object.values(S.compounds).find(c => c.cid === cid);
  if (built) return selectCompound(built.name, fromArrays(built), focus);
  const own = normalise(name) ? await store.get(normalise(name), checkStored) : null;   // a link this page wrote for a typed lookup
  const kept = own?.model.cid === cid ? own : await store.get(recordKey(cid), checkStored);
  if (turn !== S.turn) return;
  if (kept && kept.model.cid === cid) return selectCompound(kept.name, kept.model, focus);
  if (!S.builtinOnly) say(`Asking PubChem for its compound ${cid}…`);
  try {
    const model = await sdf('cid/' + cid);
    if (turn !== S.turn) return;
    if (!model || model.cid !== cid) { say(`PubChem has no compound ${cid}, so the link could not be opened.`, 'bad'); return; }
    const title = model.ids?.title || `PubChem compound ${cid}`;
    await store.put(recordKey(cid), title, model);
    await refreshMine();
    if (turn !== S.turn) return;
    return selectCompound(title, model, focus);
  } catch (err) {
    console.warn(err);
    if (turn === S.turn) say(unreachable(err) ? cantReach() : `PubChem’s answer for its compound ${cid} could not be read, so nothing new is shown.`, 'bad');
  }
}
const recordKey = cid => `cid:${cid}`;

/**
 * A compiled composition: gather every molecule with exactly these atoms (built-ins first, then PubChem), show the first
 * one that can be drawn, and list them all in the "same composition" strip. Returns false when nothing has this composition.
 */
async function compose(typed, parsed, focus, want, wantCid = null) {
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
    say(offline === 'unreachable' ? `${head} ${noPubChem()}, so no other molecules with this composition can be looked for.`
      : offline ? `${head} PubChem’s answer could not be read, so no molecules with this composition can be listed.`
      : `${head} PubChem lists no named, neutral compound with exactly this composition.`, 'bad');
    return false;
  }
  const comp = { typed, shown, hill, parts, head, cands, i: 0, more: found.more || local.length + fresh.length > cands.length, offline };
  const at = wantCid != null && cands.some(c => c.cid === wantCid) ? cands.findIndex(c => c.cid === wantCid) : cands.findIndex(c => want != null && normalise(c.label) === normalise(want));
  await pick(Math.max(0, at), focus, comp, true);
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
    const off = C.offline === 'unreachable' ? (S.builtinOnly ? ' (built-in only: PubChem is switched off)' : ' (built-in only: PubChem could not be reached)') : C.offline ? ' (built-in only: PubChem’s answer could not be read)' : '';
    say(`${C.head} ${count}${off}.${passed.length ? ' ' + passed.join(' ') : ''}`);
    if (!onward) announce(`Showing ${c.label}, ${j + 1} of ${C.cands.length}`);   // a pick from the strip: the list stays, focus stays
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
      return unreachable(err) ? { why: `${noPubChem()}, so ${c.label} cannot be fetched.`, stop: true } : { why: `PubChem’s answer for ${c.label} could not be read.` };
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
  let r = await pug(base + '3d'), model = null;
  if (r.ok) model = { ...readSDF(r.text), dim: 3, origin: 'pubchem-3d' };
  else {
    if (r.status !== 404) throw new Unreachable(`status ${r.status}`);
    r = await pug(base + '2d');
    if (r.ok) model = { ...rescaleFlat(readSDF(r.text)), dim: 2, origin: 'pubchem-2d' };
    else if (r.status !== 404) throw new Unreachable(`status ${r.status}`);
  }
  if (!model) return null;
  model.retrieved = new Date().toISOString().slice(0, 10);        // the day it was fetched (UTC), for the citation
  if (model.cid) model.ids = await identifiers(model.cid);
  return model;
}
/**
 * One more request per new record: its title, IUPAC name and InChIKey. When it fails, the record is still shown and the
 * facts say "not retrieved". The title names a record opened from a link (openRecord); a typed name keeps its own.
 */
async function identifiers(cid) {
  try {
    const r = await pug(`${PUG}cid/${cid}/property/Title,IUPACName,InChIKey/JSON`);
    const row = r.ok ? readJSON(r.text)?.PropertyTable?.Properties?.[0] : null;
    if (!row || row.CID !== cid) return null;
    const iupac = typeof row.IUPACName === 'string' && row.IUPACName.length <= 2000 ? row.IUPACName : null;
    const inchikey = typeof row.InChIKey === 'string' && /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(row.InChIKey) ? row.InChIKey : null;
    const title = typeof row.Title === 'string' && row.Title.trim() && row.Title.length <= SEARCH_MAX ? row.Title.trim() : null;
    return { iupac, inchikey, title };
  } catch (err) { console.warn('No identifiers for CID', cid, err); return null; }
}
/** A built-in compound as a model; its charges, isotope labels and unpaired electrons are read in the build exactly as parseSDF reads them. */
const fromArrays = c => {
  const atoms = c.atoms.map(([s, x, y, z]) => ({ el: s, x, y, z, q: 0 }));
  for (const [i, q] of c.charges || []) atoms[i].q = q;
  for (const [i, A] of c.isotopes || []) atoms[i].iso = A;
  for (const [i, r] of c.radicals || []) atoms[i].rad = r;
  return { atoms, bonds: c.bonds.map(([a, b, order]) => ({ a, b, order })), cid: c.cid, dim: c.dim, origin: c.origin, formula: c.formula,
    ids: c.ids || null, retrieved: c.retrieved || null, retrievedExact: !!c.retrievedExact, bondLength: c.bondLength || null };
};

// ------------------------------------------------------------------ generating a shape in the browser (0.5.0)
let asks = 0;                                                       // typed lookups started: a late answer never adds its offer to a newer one
/** A refusal from the generator, with its reason (src/generate.js says each one). */
class Refusal extends Error { constructor(m) { super(m); this.name = 'Refusal'; } }
class Cancelled extends Error { constructor() { super('cancelled'); this.name = 'Cancelled'; } }
// one worker (src/generate-worker.js) for the page; a new request while one runs terminates it and starts a fresh one
let generator = null, waitingFor = null;
const GEN = { started: 0, cancelled: 0, answered: 0 };                          // for the layout check (window.molLab.gen)
function stopGenerator() {
  if (!waitingFor) return;
  generator.terminate(); generator = null; GEN.cancelled++;
  const w = waitingFor; waitingFor = null; w.reject(new Cancelled());
}
function runGenerator(req) {
  stopGenerator();
  if (!generator) { generator = new Worker(new URL('./generate-worker.js', import.meta.url), { type: 'module' }); GEN.started++; }
  const g = generator;
  return new Promise((resolve, reject) => {
    waitingFor = { reject };
    const done = () => { waitingFor = null; g.onmessage = g.onerror = null; };
    g.onmessage = ({ data }) => { done(); GEN.answered++; if (data.ok) resolve(data.result); else reject(data.refused ? new Refusal(data.reason) : new Error(data.reason)); };
    g.onerror = ev => { ev.preventDefault?.(); done(); generator = null; g.terminate(); reject(new Error(ev.message || 'the generator could not start')); };
    g.postMessage(req);
  });
}
/**
 * Generate a 3D shape from req ({ smiles, seed } or { molfile, seed }) and show it. opts.from: the PubChem record it was
 * generated from ({ cid, name, model }), whose heavy-atom RMSD to the new shape is shown. opts.either: the text could
 * also be read as a formula, so the message offers that reading.
 */
async function generateFrom(req, focus, opts = {}) {
  const turn = ++S.turn, what = opts.from ? `${opts.from.name} (PubChem compound ${opts.from.cid})` : `the SMILES ${req.smiles}`;
  say(`Generating a 3D shape from ${what} in this browser (seed ${req.seed})…`);
  let r;
  try { r = await runGenerator(req); } catch (err) {
    if (err instanceof Cancelled || S.turn !== turn) return;     // the worker's stale-answer guards are written with S.turn first, so mutant A8 hits these (and 0.6.0's six) and A1 the lookups
    console.warn(err);
    const why = (err instanceof Refusal ? `Not drawn. ${err.message}` : `No shape was generated: ${err.message}`) + ' ' + stillShowing(opts.from);
    if (opts.either !== false && !opts.from && smilesReading(req.smiles) === 'either') say(why, 'bad', { label: `Read ${req.smiles} as a formula`, run: () => lookup(req.smiles, true, false) });
    else say(why, 'bad');
    return;
  }
  if (S.turn !== turn) return;
  const { model: g, ...gen } = r;
  if (opts.from) {
    gen.from = { cid: opts.from.cid, name: opts.from.name };
    gen.rmsd = heavyRMSD(opts.from.model, g);                        // null only when the atoms differ, which the generator would have refused
  }
  gen.input = opts.from ? r.smiles : req.smiles;
  if (opts.drawn) gen.drawn = true;                                  // 0.7.0: from the 2D editor; the provenance card says so
  const model = { atoms: g.atoms.map(a => ({ el: a.el, x: a.x, y: a.y, z: a.z, q: a.q || 0, ...(a.iso ? { iso: a.iso } : {}) })), bonds: g.bonds.map(b => ({ a: b.a, b: b.b, order: b.order })),
    dim: 3, origin: 'generated', gen, charges: r.charges };
  selectCompound(opts.from ? opts.from.name : req.smiles, model, focus);
  if (!opts.from && smilesReading(req.smiles) === 'either') say(`“${req.smiles}” is read here as SMILES.`, '', { label: `Read ${req.smiles} as a formula`, run: () => lookup(req.smiles, true, false) });
}
/** The stereo the input left open, named as on the picture and in the bond table (C2 is the second carbon): "C2 drawn as S". */
function undefinedStereo(m) {
  const names = atomLabels(m, S.by).short;
  return m.gen.stereo.undefined.map(u => `${u.kind === 'atom' ? names[+u.where] : u.where.split('-').map(i => names[+i]).join('=')} drawn as ${u.drawn}`);
}
/**
 * The provenance card: where the shape on screen comes from and how it was made, in exact words. For a generated shape
 * every input needed to make it again (SMILES, seed, versions) and what it is not (one conformer, in vacuo, not a global
 * minimum). PubChem's shapes keep PubChem's own description (the "A computed shape" note); the card names the source.
 */
function drawProvenance(m) {
  const box = $('prov'), here = $('gen-here');
  box.hidden = !m;
  here.hidden = $('gen-here-hint').hidden = !m || !canGenerateHere(m);
  drawStructureTools(m);
  if (!m) return;
  let rows;
  if (m.origin === 'generated') {
    const g = m.gen, a = g.audit;
    rows = [['Source', g.from ? `Generated in this browser from PubChem compound ${g.from.cid} (its structure read as the SMILES ${g.smiles})` : g.drawn ? `Generated in this browser from a drawing in the editor, read by OpenChemLib as the SMILES ${g.input}` : `Generated in this browser from the SMILES ${g.input}`],
      ['Method', `${g.method}, OpenChemLib ${g.versions.openchemlib}`],
      ['Force field', g.forceField],
      ['Minimised', g.converged ? `Yes, converged (limit ${g.iterationsCap.toLocaleString('en')} steps)` : `Yes, but not converged within ${g.iterationsCap.toLocaleString('en')} steps`],
      ['Final energy', `${g.energy.toFixed(2).replace(/^-/, '−')} kcal/mol (${g.forceField}, in vacuo)`],
      ['Seed', String(g.seed)],
      ['Stereo', `${g.stereo.checked ? `${g.stereo.checked} given in the input, each checked on the 3D shape` : 'none given in the input'}${g.stereo.undefined.length ? `; not given: ${undefinedStereo(m).join(', ')}` : ''}`],
      ['Geometry check', `Passed: worst bond ${a.worst.bond.toFixed(3)} Å and worst angle ${a.worst.angle.toFixed(1)}° from ideal, worst overlap ${Math.round(a.worst.clash * 100)}% (limits 0.2 Å, 12°, 30%; Friedrich et al. 2017)`],
      ...(g.from ? [['Compared with PubChem', g.rmsd ? `Heavy-atom RMSD ${g.rmsd.rmsd.toFixed(2)} Å to PubChem’s 3D shape (${g.rmsd.atoms} atoms, best rotation, equivalent atoms allowed to swap)` : 'Not compared: the atoms do not match one to one']] : []),
      ['What it is', 'In vacuo, one conformer, not a global minimum search.']];
    if (g.conf) {
      const c = g.conf;
      rows[0] = ['Source', `Conformer ${c.index} of ${c.kept} kept, generated in this browser from the SMILES ${g.input}`];
      rows.splice(1, 0, ['Conformers', `${c.requested} requested; ${c.generated} made${c.exhausted ? ' (the generator ran out of new torsion sets)' : ''}; ${c.dropped} failed a check; ${c.duplicates} duplicate${c.duplicates === 1 ? '' : 's'} removed (symmetry-aware heavy-atom RMSD under ${c.cutoff} Å); ${c.kept} kept`],
        ['Relative energy', `${c.rel.toFixed(2)} kcal/mol above the lowest conformer kept`]);
      rows[rows.length - 1] = ['What it is', 'A stochastic sample, not an exhaustive search: a conformation the generator did not reach is not in the list. Each conformer is in vacuo.'];
    }
  } else if (m.imp) {
    const i = m.imp, mn = i.minimised;
    rows = [['Source', `Imported file ${i.name}, ${mn ? 'minimised in this browser' : 'coordinates as given, not minimised'}`],
      ['Format', `${i.format}${i.records > 1 ? `, the first of ${i.records} records` : ''}`],
      ['Bonds', i.bondsPerceived ? 'Perceived from distances (1.2 times the sum of covalent radii), every bond single: the file gives no bond orders' : 'As given in the file'],
      ...(mn ? [['Method', `${mn.forceField} minimisation of the file’s own coordinates, OpenChemLib ${mn.openchemlib}`],
        ['Minimised', mn.converged ? `Yes, converged (limit ${mn.iterationsCap.toLocaleString('en')} steps)` : `Yes, but not converged within ${mn.iterationsCap.toLocaleString('en')} steps`],
        ['Final energy', `${mn.energy.toFixed(2).replace(/^-/, '−')} kcal/mol (${mn.forceField}, in vacuo)`],
        ['Moved', mn.rmsd ? `Heavy-atom RMSD ${mn.rmsd.rmsd.toFixed(2)} Å from the file’s coordinates` : 'Not compared']] : []),
      ['Stereo', i.stereo.labels ? (i.stereo.labels.length ? `Read from the coordinates: ${i.stereo.labels.join(', ')}` : 'No stereocentre or stereo double bond') : i.stereo.why],
      ['Geometry check', auditText(i.audit)],
      ['What it is', mn ? 'A new structure: the file’s coordinates after minimisation, in vacuo. The file itself is unchanged.' : 'The file’s own coordinates: Molecule Lab has not changed them.']];
  } else if (m.origin === 'pubchem-3d') rows = [['Source', `PubChem, compound ${m.cid}`], ['Method', 'Computed by PubChem (see “A computed shape”)'], ['What it is', 'One of PubChem’s computed conformers, not measured']];
  else if (m.origin === 'pubchem-2d') rows = [['Source', `PubChem, compound ${m.cid}`], ['Method', 'PubChem’s flat drawing, laid in space'], ['What it is', 'Not a 3D shape']];
  else if (m.origin === 'bond-length') rows = [['Source', 'NIST CCCBDB (Huber and Herzberg 1979)'], ['Method', 'Two atoms at the measured bond length'], ['What it is', 'Measured (equilibrium, re)']];
  else rows = [['Source', m.cid ? `PubChem, compound ${m.cid}, built into this lab` : 'Built into this lab'], ['What it is', m.dim === 2 ? 'A flat drawing' : 'A computed shape, not measured']];
  $('prov-list').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
}
/** After an ambiguous text was read as a formula: the message offers the SMILES reading, and says which was used. */
function offerSmiles(typed) {
  const m = $('msg'), was = m.textContent, tone = m.dataset.tone || '';
  say(`${was ? was + ' ' : ''}“${typed}” was read as a formula; it is also SMILES.`, tone, { label: `Read ${typed} as SMILES`, run: () => generateFrom({ smiles: typed, seed: SEED_DEFAULT }, true, { either: false }) });
}
/** "Generate here" on a PubChem 3D shape: the same molecule, generated in this browser, with its RMSD to PubChem's. */
/**
 * After a refusal the picture is still the one before it (BUG-115): say which, in the same message, so it is never
 * read as the refused input's shape. from: Generate here's PubChem record, whose own shape stays.
 */
function stillShowing(from) {
  if (from) return `Still showing PubChem's shape of ${from.name}.`;
  const shown = S.sel && $('title').textContent.trim();
  return shown ? `Still showing the previous molecule, ${shown}.` : 'Nothing new is drawn.';
}
function generateHere() {
  const sel = S.sel, m = sel.model;
  return generateFrom({ molfile: toMolfile(m, sel.name), seed: SEED_DEFAULT }, true, { from: { cid: m.cid, name: sel.name, model: m } });
}
/** Generate here is offered on PubChem's own 3D shapes of molecules the generator can take: one piece, its elements. */
const GEN_ELEMENTS = new Set(['H', 'C', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'Br', 'I']);
const canGenerateHere = m => m.origin === 'pubchem-3d' && !!m.cid && m.atoms.every(a => GEN_ELEMENTS.has(a.el) && !a.rad) && pieceFacts(m).pieces === 1;

// ------------------------------------------------------------------ 0.7.0: point group, colour by charge, the 2D editor
const PG_MAX = 300;                                                 // atoms: past this the point group is not looked for (said so)
/** "C2v" as C with a subscript 2v: the letter, then the rest lowered. */
const groupNodes = g => [text(g[0]), el('sub', { text: g.slice(1) })];
/**
 * The point group of the molecule on screen, with its tolerance and its symmetry elements in words (src/symmetry.js;
 * method in docs/POINT-GROUP.md). Molecules only: not atoms, gases or crystals. A flat drawing is not a 3D shape, so it
 * has none here.
 */
function drawPointGroup(model, spec) {
  const p = $('pg'), on = model.kind === 'structure' && !spec && model.atoms.length >= 2;
  p.hidden = !on;
  if (!on) { p.replaceChildren(); return; }
  if (model.dim === 2) { p.textContent = 'Point group: not determined, because this is a flat drawing, not a 3D shape.'; return; }
  if (model.atoms.length > PG_MAX) { p.textContent = `Point group: not determined for more than ${PG_MAX} atoms (this structure has ${model.atoms.length.toLocaleString('en')}).`; return; }
  const g = pointGroup(model.atoms, { tol: PG_TOL, massOf: e => S.by[e]?.mass });
  p.replaceChildren(el('strong', { text: 'Point group: ' }), ...groupNodes(g.group),
    text(` (tolerance ${PG_TOL} Å: centred on the centre of mass, each symmetry operation moves every atom to within ${PG_TOL} Å of an atom of the same element). Symmetry elements: ${g.text}.${g.linear ? '' : ' Rotation axes above C8 are not looked for.'}`));
}
const hasCharges = m => !!m && Array.isArray(m.charges) && m.charges.length === m.atoms.length;
/** A diverging scale for charges in e: red negative, blue positive, near-white zero (ColorBrewer RdBu); clamped at ±1 e. */
const CHARGE_STOPS = [[-1, '#b2182b'], [-0.5, '#ef8a62'], [0, '#f7f7f7'], [0.5, '#67a9cf'], [1, '#2166ac']];
function chargeColor(q) {
  const v = Math.max(-1, Math.min(1, q || 0));
  let k = 0;
  while (k < CHARGE_STOPS.length - 2 && v > CHARGE_STOPS[k + 1][0]) k++;
  const [q0, c0] = CHARGE_STOPS[k], [q1, c1] = CHARGE_STOPS[k + 1], t = (v - q0) / (q1 - q0);
  const ch = (c, i) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map(i => Math.round(ch(c0, i) + (ch(c1, i) - ch(c0, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** "+0.45 e", "−0.106 e", "0.00 e": three decimals, a last zero dropped (MMFF94's increments have at most three, OCL-2). */
const chargeText = q => `${q >= 0.0005 ? '+' : q <= -0.0005 ? '−' : ''}${Math.abs(q).toFixed(3).replace(/(\.\d\d)0$/, '$1')} e`;
const CHARGE_LEGEND = [[CHARGE_STOPS[0][1], '−1 e or below'], [CHARGE_STOPS[1][1], '−0.5 e'], [CHARGE_STOPS[2][1], '0 e'], [CHARGE_STOPS[3][1], '+0.5 e'], [CHARGE_STOPS[4][1], '+1 e or above']];
/** The Colour by charge button, its note, and every atom's charge as text (the picture's colours in words). */
function drawCharges(m, model) {
  const b = $('charge-colour'), molecule = !!m && model.kind === 'structure';
  b.hidden = !molecule;
  const ok = hasCharges(m);
  b.setAttribute('aria-disabled', !ok);
  b.setAttribute('aria-pressed', S.chargeColour && ok);
  $('charge-why').textContent = ok ? '' : 'Partial charges are computed for shapes generated or minimised in this browser (MMFF94). This shape comes from PubChem, the lab or a file as given, so it has none here.';
  if (ok || !molecule) $('charge-why').hidden = true;
  const show = S.chargeColour && ok;
  $('charge-note').hidden = $('charges').hidden = !show;
  if (!show) { $('charges-list').replaceChildren(); return; }
  const names = atomLabels(model, S.by).short;
  $('charges-list').replaceChildren(...m.charges.map((q, i) => el('li', { text: `${names[i]} ${chargeText(q)}` })));
}
/** Make 3D from the editor: the drawing's SMILES through the same generator as a typed SMILES. */
function makeFromDrawing(smiles) {
  // as Generate here: focus moves to the new shape's title only when one was drawn; a refusal leaves it on Make 3D
  return byHand(async () => { const before = S.sel; await generateFrom({ smiles, seed: SEED_DEFAULT }, false, { drawn: true, either: false }); if (before !== S.sel) focusTitle(); });
}

// ------------------------------------------------------------------ 0.6.0: conformers, files in and out, measuring picked atoms
const AUDIT_MAX = 2000;                                             // atoms: the geometry audit compares every pair, so a protein-sized file skips it (said so)
const STEREO_MAX = 1000;                                            // atoms sent to OpenChemLib to read R/S and E/Z from an imported file
/** The geometry audit's verdict in words, for the provenance card (an imported file is shown either way). */
function auditText(a) {
  if (!a) return `Not run: the file has more than ${AUDIT_MAX.toLocaleString('en')} atoms`;
  const worst = `worst bond ${a.worst.bond.toFixed(3)} Å and worst angle ${a.worst.angle.toFixed(1)}° from ideal, worst overlap ${Math.round(a.worst.clash * 100)}% (limits 0.2 Å, 12°, 30%; Friedrich et al. 2017)`;
  if (a.ok !== false) return `Passed: ${worst}`;
  return `For information, the file is shown as given: ${a.problems.length} problem${a.problems.length === 1 ? '' : 's'} (${a.problems.slice(0, 2).join('; ')}${a.problems.length > 2 ? '; …' : ''}); ${worst}`;
}
/** The provenance card's controls: conformers for a generated shape, Minimise for an imported file. */
function drawStructureTools(m) {
  const gen = !!m && m.origin === 'generated', imp = !!m && m.origin === 'imported';
  $('conf').hidden = !gen;
  $('imp-min').hidden = !imp || m.imp.bondsPerceived;
  $('imp-min-hint').hidden = !imp;
  if (imp) $('imp-min-hint').textContent = m.imp.bondsPerceived
    ? 'Minimising needs bond orders, which this file does not give (its bonds were perceived from distances), so it is not offered. Type the molecule’s SMILES to generate a minimised shape.'
    : 'Minimise these coordinates with MMFF94s in this browser. The result is a new structure, labelled as minimised; the file’s own coordinates stay as they were.';
  if (!gen) { $('conf-list').replaceChildren(); $('conf-step').hidden = true; return; }
  const c = m.gen.conf, ens = S.ens && c && S.ens.smiles === m.gen.input && S.ens.seed === m.gen.seed ? S.ens : null;
  $('conf-h').textContent = c ? `Conformers: ${c.kept} kept of ${c.requested} requested` : 'Conformers';
  $('conf-step').hidden = !ens;
  if (!ens) { $('conf-list').replaceChildren(); return; }
  const kept = ens.result.kept, pick = $('conf-pick');
  if (pick.options.length !== kept.length || pick.dataset.of !== ens.key) {
    pick.replaceChildren(...kept.map((k, i) => el('option', { value: String(i), text: `${i + 1}: ${energyText(k.rel)} kcal/mol` })));
    pick.dataset.of = ens.key;
    fitMenus();
  }
  pick.value = String(c.index - 1);
  $('conf-prev').setAttribute('aria-disabled', c.index <= 1); $('conf-next').setAttribute('aria-disabled', c.index >= kept.length);
  const row = (k, i) => {
    const tr = el('tr', {}, el('th', { scope: 'row', text: `${i + 1}${i === c.index - 1 ? ' (shown)' : ''}` }), el('td', { class: 'num', text: energyText(k.rel) }),
      el('td', { class: 'num', text: k.energy.toFixed(2).replace(/^-/, '−') }), el('td', { text: k.converged ? 'yes' : 'no' }), el('td', { class: 'num', text: String(k.duplicates) }));
    if (i === c.index - 1) { tr.className = 'conf-row-shown'; tr.setAttribute('aria-current', 'true'); }
    return tr;
  };
  const t = el('table', { class: 'mtable' }, el('caption', { text: `Conformers, lowest energy first (${ens.result.forceField}, kcal/mol)` }),
    el('thead', {}, el('tr', {}, ...[['Conformer'], ['Relative', true], ['Energy', true], ['Converged'], ['Duplicates removed', true]].map(([h, num]) => el('th', { scope: 'col', class: num ? 'num' : '', text: h })))),
    el('tbody', {}, ...kept.map(row)));
  const r = ens.result;
  $('conf-list').replaceChildren(scroller('Conformers', t),
    el('p', { class: 'hint', text: `${r.requested} requested from OpenChemLib’s conformer generator (seed ${r.seed}): ${r.generated} made${r.exhausted ? `, after which it had no new torsion set (it estimates ${r.potential.toLocaleString('en')} in all)` : ''}, ${r.dropped.length} failed a check, ${r.duplicates} duplicate${r.duplicates === 1 ? '' : 's'} removed (symmetry-aware heavy-atom RMSD under ${r.cutoff} Å), ${kept.length} kept. A stochastic sample, not an exhaustive search.` }));
}
const energyText = v => (v < 0.005 ? '0.00' : `+${v.toFixed(2)}`);

/**
 * Make a conformer ensemble in the worker and show conformer k (0-based) of it. req: { smiles, seed, count }. name: the
 * title (the shape's name, or the SMILES). Busy while it runs (byHand); Stop or any new request cancels it.
 */
async function runConformers(req, k, name, focus) {
  const turn = ++S.turn;
  say(`Making ${req.count} conformer${req.count === 1 ? '' : 's'} of ${name} in this browser (seed ${req.seed}): each is minimised with MMFF94s, so this can take a while…`);
  $('conf-stop').hidden = false; $('conf-run').setAttribute('aria-disabled', 'true');
  let r;
  try { r = await runGenerator({ kind: 'conformers', ...req }); }
  catch (err) {
    if (err instanceof Cancelled || S.turn !== turn) { if (err instanceof Cancelled && S.turn === turn) say(`Stopped: no conformers were made. ${stillShowing()}`); return; }
    console.warn(err);
    say(`${err instanceof Refusal ? 'No conformers.' : 'No conformers were made:'} ${err.message} ${stillShowing()}`, 'bad');
    return;
  } finally { $('conf-stop').hidden = true; $('conf-run').removeAttribute('aria-disabled'); }
  if (S.turn !== turn) return;
  S.ens = { smiles: req.smiles, seed: req.seed, count: req.count, name, result: r, key: `${req.smiles}|${req.seed}|${req.count}` };
  let at = k;
  if (!(at >= 0 && at < r.kept.length)) at = 0;
  showConformer(at, focus);
  say(`${r.kept.length} conformer${r.kept.length === 1 ? '' : 's'} kept of ${req.count} requested${k !== at ? `. The link asked for conformer ${k + 1}, but only ${r.kept.length} ${r.kept.length === 1 ? 'was' : 'were'} kept, so conformer 1 is shown` : ''}. Showing conformer ${at + 1}, ${energyText(r.kept[at].rel)} kcal/mol from the lowest.`);
}
/** Show conformer k (0-based) of the ensemble on the page: a generated shape, with gen.conf saying which one it is. */
function showConformer(k, focus = false) {
  const ens = S.ens, r = ens.result, c = r.kept[k];
  const gen = { smiles: r.smiles, input: ens.smiles, seed: r.seed, forceField: r.forceField, iterationsCap: r.iterationsCap, method: r.method, versions: r.versions,
    energy: c.energy, converged: c.converged, stereo: c.stereo, audit: c.audit, attempts: c.attempts,
    conf: { index: k + 1, kept: r.kept.length, requested: r.requested, generated: r.generated, duplicates: r.duplicates, dropped: r.dropped.length, cutoff: r.cutoff, rel: c.rel, exhausted: r.exhausted } };
  const g = c.model;
  const model = { atoms: g.atoms.map(a => ({ el: a.el, x: a.x, y: a.y, z: a.z, q: a.q || 0, ...(a.iso ? { iso: a.iso } : {}) })), bonds: g.bonds.map(b => ({ a: b.a, b: b.b, order: b.order })), dim: 3, origin: 'generated', gen, charges: c.charges };
  selectCompound(ens.name, model, focus);
}
async function makeConformers() {
  const m = S.sel?.model;
  if (!m || m.origin !== 'generated') return;
  const n = $('conf-n'), count = Number(n.value);
  if (!(Number.isInteger(count) && count >= 1 && count <= CONF_MAX)) {
    n.setAttribute('aria-invalid', 'true');
    say(`Ask for a whole number of conformers from 1 to ${CONF_MAX}.`, 'bad');
    return;
  }
  n.removeAttribute('aria-invalid');
  await runConformers({ smiles: m.gen.input, seed: m.gen.seed, count }, 0, S.sel.name, false);
}
function stepConformer(d) {
  const c = S.sel?.model?.gen?.conf;
  if (!c || !S.ens) return;
  const k = c.index - 1 + d;
  if (k < 0 || k >= S.ens.result.kept.length) { announce(d < 0 ? 'This is the first conformer' : 'This is the last conformer'); return; }
  showConformer(k);
  announce(`Conformer ${k + 1} of ${S.ens.result.kept.length}, ${energyText(S.ens.result.kept[k].rel)} kcal/mol`);
}

// files in: read here, never uploaded
const FORMAT_NAMES = { xyz: 'XYZ', pdb: 'PDB' };
async function openFile(file) {
  if (!file) return;
  if (window.molLab) window.molLab.opens++;                          // for the layout check: a file was handed to the page
  const turn = ++S.turn;
  stopGenerator();
  const refuse = why => { say(`Not opened: ${file.name}. ${why} ${stillShowing()}`, 'bad'); if (window.molLab) window.molLab.opened = { name: file.name, refused: why }; };
  if (file.size > FILE_MAX) { refuse(`The file is ${(file.size / 1048576).toFixed(0)} MB, more than the ${FILE_MAX / 1048576} MB the lab reads.`); return; }
  let text, r;
  try { text = await file.text(); } catch (err) { console.warn(err); refuse('This browser could not read it.'); return; }
  if (S.turn !== turn) return;
  try { r = readStructure(file.name, text); } catch (err) {
    if (!(err instanceof FormatError)) { console.warn(err); refuse('It could not be read as a structure file.'); return; }
    refuse(err.message.replace(/([^.])$/, '$1.')); return;
  }
  const v3 = r.format === 'mol' && /V3000/.test(text.split(/\r?\n/, 4)[3] || '');
  const format = r.format === 'mol' ? `${/\.sdf?$/i.test(file.name) || r.records > 1 ? 'SDF' : 'MOL'} ${v3 ? 'V3000' : 'V2000'}` : FORMAT_NAMES[r.format];
  const model = { atoms: r.model.atoms, bonds: r.model.bonds, dim: 3, origin: 'imported',
    imp: { name: file.name, format, notes: r.notes, bondsPerceived: r.bondsPerceived, records: r.records, title: r.title } };
  model.imp.audit = model.atoms.length <= AUDIT_MAX ? auditGeometry(model) : null;
  say(`Reading ${file.name}…`);
  try { model.imp.stereo = await perceiveStereo(model); } catch (err) { if (err instanceof Cancelled) return; throw err; }
  if (S.turn !== turn) return;
  selectCompound(file.name, model, false);
  if (window.molLab) window.molLab.opened = { name: file.name, format, atoms: model.atoms.length, bonds: model.bonds.length };
  say(`Opened ${file.name} (${format}): ${model.atoms.length.toLocaleString('en')} atoms, coordinates as given, not minimised.${r.notes.length ? ' See “About the file” below.' : ''}`);
}
/** R/S and E/Z read from an imported file's coordinates by OpenChemLib, in the worker; or why they were not. */
async function perceiveStereo(model) {
  if (model.imp.bondsPerceived) return { why: 'Not perceived: the file gives no bond orders, and R/S and E/Z depend on them' };
  if (model.atoms.length > STEREO_MAX) return { why: `Not perceived: the file has more than ${STEREO_MAX.toLocaleString('en')} atoms` };
  let r;
  try { r = await runGenerator({ kind: 'analyse', molfile: writeMolfile(model) }); } catch (err) { if (err instanceof Cancelled) throw err; return { why: `Not perceived: ${err.message}` }; }
  if (!r.smiles) return { why: `Not perceived: ${r.why}` };
  // OpenChemLib numbers its atoms with plain hydrogens last and the others in the file's order (src/generate.js analyse)
  const others = model.atoms.map((a, i) => i).filter(i => !(model.atoms[i].el === 'H' && !model.atoms[i].iso && !model.atoms[i].q)), short = atomLabels(model, S.by).short;
  const name = k => short[others[+k]] ?? `atom ${+k + 1}`;
  const word = v => (v === '?' ? 'unspecified' : /^p\d$/.test(v) ? 'a configuration without a CIP label' : /^cis-/.test(v) ? 'a ring cis/trans centre' : v);
  return { smiles: r.smiles, labels: [...Object.entries(r.stereo.atoms).map(([k, v]) => `${name(k)} ${word(v)}`), ...Object.entries(r.stereo.bonds).map(([k, v]) => `${k.split('-').map(name).join('=')} ${word(v)}`)] };
}
/** "Minimise with MMFF94s" on an imported file: a new structure, labelled as minimised; the file's coordinates are untouched. */
async function minimiseShown() {
  const sel = S.sel, m = sel?.model;
  if (!m || m.origin !== 'imported') return;
  const turn = ++S.turn;
  say(`Minimising the coordinates of ${m.imp.name} with MMFF94s in this browser…`);
  let r;
  try { r = await runGenerator({ kind: 'minimise', molfile: writeMolfile(m, { title: sel.name }) }); }
  catch (err) {
    if (err instanceof Cancelled || S.turn !== turn) return;
    console.warn(err);
    say(`Not minimised. ${err.message} Still showing the file’s own coordinates.`, 'bad');
    return;
  }
  if (S.turn !== turn) return;
  const g = r.model;
  const model = { atoms: g.atoms.map(a => ({ el: a.el, x: a.x, y: a.y, z: a.z, q: a.q || 0, ...(a.iso ? { iso: a.iso } : {}) })), bonds: g.bonds.map(b => ({ a: b.a, b: b.b, order: b.order })), dim: 3, origin: 'minimised', charges: r.charges,
    imp: { ...m.imp, notes: [], minimised: { energy: r.energy, converged: r.converged, forceField: r.forceField, iterationsCap: r.iterationsCap, openchemlib: r.versions.openchemlib, smiles: r.smiles, rmsd: heavyRMSD(m, g) },
      audit: { ok: true, worst: r.audit.worst }, stereo: { labels: null, why: r.stereo.checked ? `${r.stereo.checked} read from the file’s coordinates, each kept by the minimisation` : 'None in the file’s coordinates' } } };
  selectCompound(`${sel.name} (minimised)`, model, false);
  say(`Minimised with MMFF94s: a new structure, labelled as minimised. ${m.imp.name} itself is unchanged; open it again to see its own coordinates.`);
}

// files out
/** The provenance every exported file carries, in one line: where the shape came from, how it was made, its energy, the lab and the date. */
function provenanceText() {
  const sel = S.sel, sh = S.shown, m = sel.type === 'compound' ? sel.model : null, version = S.version?.version || '';
  let method = 'as drawn by the lab', energy = 'not computed by Molecule Lab';
  if (m?.origin === 'generated') {
    method = `OpenChemLib ${m.gen.versions.openchemlib} conformer generator, seed ${m.gen.seed}${m.gen.conf ? `, conformer ${m.gen.conf.index} of ${m.gen.conf.kept} kept of ${m.gen.conf.requested} requested` : ''}, minimised with ${m.gen.forceField} (${m.gen.converged ? 'converged' : 'not converged'})`;
    energy = `${m.gen.energy.toFixed(2)} kcal/mol (${m.gen.forceField}, in vacuo)`;
  } else if (m?.origin === 'minimised') {
    method = `${m.imp.minimised.forceField} minimisation of the file's coordinates, OpenChemLib ${m.imp.minimised.openchemlib} (${m.imp.minimised.converged ? 'converged' : 'not converged'})`;
    energy = `${m.imp.minimised.energy.toFixed(2)} kcal/mol (${m.imp.minimised.forceField}, in vacuo)`;
  } else if (m?.origin === 'imported') method = 'coordinates as given in the file, not minimised';
  else if (m?.origin === 'pubchem-3d') method = 'PubChem computed 3D conformer';
  else if (m?.origin === 'bond-length') method = 'two atoms at the measured bond length';
  const input = m?.origin === 'generated' ? `; SMILES ${m.gen.input}` : '';
  return `Molecule Lab ${version}, ${new Date().toISOString().slice(0, 10)}. Source: ${sh.source}${input}. Method: ${method}. Energy: ${energy}.`;
}
/** Why the shown picture has no structure file, or null when it has one. */
function noFileWhy() {
  const sh = S.shown, m = sh?.model;
  if (!m) return 'Nothing is shown.';
  if (sh.spec) return 'A crystal is a pattern that repeats without end, not one molecule, so it is not written to a molecule file. The picture can be saved as a PNG below.';
  if (m.kind === 'atom') return 'This picture is a model of one atom’s particles, not a structure with coordinates, so it is not written to a molecule file. It can be saved as a PNG below.';
  if (m.kind === 'gas') return 'These are separate atoms of a gas drawn close together for the picture, not a structure, so they are not written to a molecule file. The picture can be saved as a PNG below.';
  if (m.dim === 2) return 'This is a flat drawing laid in space, not 3D coordinates, so it is not written to a structure file: its coordinates would mean nothing to another program. The picture can be saved as a PNG below.';
  return null;
}
function drawExport() {
  const why = noFileWhy();
  $('export').hidden = !viewer || !S.shown;
  $('export-files').hidden = !!why;
  $('export-what').textContent = why || 'Save this structure as a file, with a comment saying where it came from and how it was made. Everything is written in this browser.';
  drawSpin();
}
/** The charge and multiplicity of a quantum-chemistry input, computed from the structure; asked for when they are ambiguous. */
function drawSpin() {
  const id = $('export-format').value, qm = !!EXPORTS[id]?.qm, m = S.shown?.model;
  const on = qm && !noFileWhy();
  $('spin-row').hidden = $('qm-note').hidden = !on;
  $('spin-why').hidden = true;
  if (!on) return;
  const st = spinState(m), sel = $('export-mult'), kept = sel.dataset.of === S.shown.title ? sel.value : '';
  const NAMES = { 1: 'singlet', 2: 'doublet', 3: 'triplet', 4: 'quartet', 5: 'quintet', 6: 'sextet', 7: 'septet' };
  sel.replaceChildren(...(st.ambiguous ? [el('option', { value: '', text: 'Choose…' })] : []), ...st.allowed.map(v => el('option', { value: String(v), text: `${v}, ${NAMES[v]}` })));
  sel.dataset.of = S.shown.title;
  fitMenus();
  sel.value = kept && st.allowed.includes(+kept) ? kept : st.ambiguous ? '' : String(st.mult);
  $('export-charge').textContent = `Charge ${String(st.charge).replace(/^-/, '−')} (the sum of the formal charges), ${st.electrons} electrons.`;
  $('spin-why').hidden = false;
  $('spin-why').textContent = st.ambiguous
    ? `Choose the multiplicity: ${st.why}. The lowest the electrons allow is ${st.suggested}.`
    : 'Singlet: an even number of electrons and none marked unpaired. A molecule whose ground state is not a singlet (oxygen, O2, is a triplet) is not detected: choose its multiplicity here.';
}
function exportSay(t) { const p = $('export-status'); p.textContent = t; p.hidden = !t; if (t) announce(t); }
function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const fileStem = title => pictureName(title).replace(/-molecule-lab\.png$/, '');
function saveExport() {
  const id = $('export-format').value, x = EXPORTS[id], m = S.shown?.model;
  if (!x || noFileWhy()) return;
  let charge, mult;
  if (x.qm) {
    const st = spinState(m);
    charge = st.charge; mult = Number($('export-mult').value);
    if (!mult) { exportSay(`Not saved: choose the multiplicity first (${st.why}).`); $('export-mult').focus(); return; }
  }
  let body;
  try { body = x.write(m, { title: S.shown.title, comment: provenanceText(), version: S.version?.version || '', date: new Date(), charge, mult }); }
  catch (err) { console.warn(err); exportSay(`Not saved: ${err.message}`); return; }
  const name = `${fileStem(S.shown.title)}.${x.ext}`;
  download(new Blob([body], { type: 'text/plain' }), name);
  if (window.molLab) window.molLab.exported = { name, format: id, text: body };
  exportSay(`Saved ${name}${x.qm ? ': edit its method line before you run it' : ''}`);
}
async function savePNG() {
  if (!viewer) return;
  const choice = $('png-size').value, { w: sw, h: sh } = viewer.screenSize();
  let w, h;
  if (choice === 'w') {
    w = Number($('png-width').value);
    if (!(Number.isInteger(w) && w >= 64 && w <= 8192)) { $('png-width').setAttribute('aria-invalid', 'true'); exportSay('Not saved: type a width from 64 to 8192 pixels.'); return; }
    $('png-width').removeAttribute('aria-invalid');
    h = Math.max(1, Math.round(w * sh / sw));
  } else { w = Math.round(sw * Number(choice)); h = Math.round(sh * Number(choice)); }
  const clear = $('png-clear').checked;
  let canvas;
  try { canvas = viewer.image(w, h, { transparent: clear }); } catch (err) { console.warn(err); exportSay(`Not saved: ${err.message}`); return; }
  if (!canvas) { exportSay('Not saved: there is no picture to save.'); return; }
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (!blob) { exportSay('Not saved: this browser could not make the PNG.'); return; }
  const text = provenanceText(), bytes = pngWithText(new Uint8Array(await blob.arrayBuffer()), 'Comment', text);
  const name = `${fileStem(S.shown.title)}-${w}x${h}.png`;
  download(new Blob([bytes], { type: 'image/png' }), name);
  if (window.molLab) {
    window.molLab.png = { name, width: w, height: h, bytes: bytes.length, transparent: clear, text };
  }
  exportSay(`Saved ${name}, ${w} by ${h} pixels${clear ? ', transparent background' : ''}`);
}

// measuring between picked atoms: clicks on the picture, or names typed in the box
const MEASURE_WORD = { distance: 'distance', angle: 'angle', dihedral: 'dihedral angle' };
function drawPick() {
  const sh = S.shown, m = sh?.model, ok = !!viewer && !$('view').hidden && m?.kind === 'structure' && !sh.spec && m.dim !== 2;
  $('pick').hidden = !ok;
  S.picked = [];
  $('pick-atoms').value = ''; $('pick-atoms').removeAttribute('aria-invalid'); $('pick-out').textContent = '';
  if (viewer) { viewer.picked = []; viewer.onPick = ok ? pickAtom : null; }
  if (window.molLab) window.molLab.pick = null;
}
function pickAtom(i) {
  const at = S.picked.indexOf(i);
  if (at >= 0) S.picked.splice(at, 1);                              // a picked atom clicked again is unpicked
  else if (S.picked.length >= 4) S.picked = [i];                  // a fifth starts again
  else S.picked.push(i);
  showPick(true);
}
/** The typed names ("C1 c2, C3") as atoms: case does not matter; a name that is not there is said, with an example. */
function readPicked() {
  const m = S.shown.model, short = atomLabels(m, S.by).short, by = new Map(short.map((n, i) => [n.toLowerCase(), i]));
  const words = $('pick-atoms').value.split(/[\s,;–—]+/).filter(Boolean), out = [];
  for (const w of words) {
    const i = by.get(w.toLowerCase());
    if (i == null) return { error: `There is no atom called “${w.slice(0, 20)}” here. Use the names Numbers shows on the picture, such as ${short.slice(0, 2).join(' and ')}.` };
    if (out.includes(i)) return { error: `${short[i]} is named twice.` };
    out.push(i);
  }
  if (out.length > 4) return { error: 'Name at most 4 atoms: 2 for a distance, 3 for an angle, 4 for a dihedral angle.' };
  return { atoms: out };
}
function showPick(fromClick) {
  const m = S.shown.model, short = atomLabels(m, S.by).short, box = $('pick-atoms');
  if (fromClick) box.value = S.picked.map(i => short[i]).join(' ');
  box.removeAttribute('aria-invalid');
  viewer?.setPicked(S.picked);
  let t = '', r = null;
  if (S.picked.length === 1) t = `${short[S.picked[0]]} picked. Pick 1 to 3 more atoms.`;
  else if (S.picked.length > 1) {
    r = pickedMeasure(m, S.picked);
    const v = r.kind === 'distance' ? `${r.value.toFixed(3)} Å` : `${r.value.toFixed(1).replace(/^-/, '−')}°`;
    t = `${MEASURE_WORD[r.kind][0].toUpperCase() + MEASURE_WORD[r.kind].slice(1)} ${S.picked.map(i => short[i]).join(' – ')}: ${v}${r.kind === 'dihedral' ? ' (IUPAC sign)' : ''}`;
  }
  $('pick-out').textContent = t;
  if (t) announce(t);                                               // the page's one live region (#live) says it; #pick-out is not another
  if (window.molLab) window.molLab.pick = { atoms: [...S.picked], text: t, kind: r?.kind ?? null, value: r?.value ?? null };
}
function typedPick() {
  const r = readPicked();
  if (r.error) { $('pick-atoms').setAttribute('aria-invalid', 'true'); $('pick-out').textContent = r.error; announce(r.error); if (window.molLab) window.molLab.pick = { atoms: [], text: r.error, kind: null, value: null }; return; }
  S.picked = r.atoms; showPick(false);
}

function wireStructures() {
  $('conf-run').addEventListener('click', () => { if ($('conf-run').getAttribute('aria-disabled') === 'true') return; byHand(makeConformers); });
  $('conf-stop').addEventListener('click', () => { stopGenerator(); $('conf-run').focus(); });
  $('conf-prev').addEventListener('click', () => stepConformer(-1));
  $('conf-next').addEventListener('click', () => stepConformer(1));
  $('conf-pick').addEventListener('change', () => { showConformer(Number($('conf-pick').value)); $('conf-pick').focus(); });
  $('imp-min').addEventListener('click', () => byHand(async () => { await minimiseShown(); if (S.sel?.model?.origin === 'minimised') focusTitle(); }));
  $('import-open').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', () => { const f = $('import-file').files[0]; $('import-file').value = ''; byHand(() => openFile(f)); });
  const box = $('viewer-box');
  box.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); box.classList.add('dropping'); } });
  box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('dropping'); });
  box.addEventListener('drop', e => { box.classList.remove('dropping'); const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); byHand(() => openFile(f)); });
  $('export-format').addEventListener('change', () => { drawSpin(); exportSay(''); });
  $('export-save').addEventListener('click', () => byHand(async () => saveExport()));
  $('png-size').addEventListener('change', () => { const w = $('png-size').value === 'w'; $('png-width').hidden = $('png-width-label').hidden = !w; });
  $('png-save').addEventListener('click', () => byHand(savePNG));
  $('pick-atoms').addEventListener('change', typedPick);
  $('pick-atoms').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); typedPick(); } });
  $('pick-clear').addEventListener('click', () => { S.picked = []; $('pick-atoms').value = ''; showPick(false); $('pick-atoms').focus(); });
}

// ------------------------------------------------------------------ selections
function resumeMotionOnSelect() {
  if (S.grabPaused && S.motionPref) setMotion(true, false);
}
function selectElement(e, view, focus) {
  const drawable = e.form.kind !== 'none';
  S.turn++; S.comp = null;
  S.sel = { type: 'element', e, view: view === 'form' && drawable ? 'form' : 'atom' };
  S.cells = S.linkCells; S.linkCells = 1;
  resumeMotionOnSelect();
  remember({ e: e.symbol, v: S.sel.view });
  say('');
  draw(focus);
}
/** keep: the selection is one of the compiled composition's molecules, so the strip stays. */
function selectCompound(name, model, focus, keep = false) {
  if (!keep) { S.turn++; S.comp = null; say(''); }
  S.sel = { type: 'compound', name, model };
  resumeMotionOnSelect();
  // a record from PubChem (not a built-in) carries its CID, so the link opens exactly this record
  const cid = model.cid && !isBuiltIn(name) ? model.cid : undefined;
  if (model.origin === 'generated') remember({ smi: model.gen.input, seed: model.gen.seed, ...(model.gen.conf ? { conf: model.gen.conf.requested, k: model.gen.conf.index } : {}) });
  else if (model.imp) remember({});                                  // a link cannot carry a file from this computer (Copy link says so)
  else remember(S.comp ? { f: S.comp.typed, n: name, cid } : { c: name, cid });
  draw(focus);
}
const isBuiltIn = name => !!(S.compounds[normalise(name)] || Object.values(S.compounds).some(c => normalise(c.asked) === normalise(name)));
function selectLattice(l, focus, keep = false) {
  if (!keep) { S.turn++; S.comp = null; say(''); }
  S.sel = { type: 'lattice', l };
  S.cells = S.linkCells; S.linkCells = 1;
  resumeMotionOnSelect();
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
    recordLink(COD_PAGE(src.cod), 'Open the record')];
}
/**
 * A link to a record on PubChem or the COD. While Built-in only is on it is plain text, the address readable but not a
 * link, with the reason beside it (decision 1): the switch promises that nothing is sent to PubChem. fillRecord redraws
 * it when the switch changes.
 */
function recordLink(href, label) {
  const box = el('span', { class: 'record' });
  box.dataset.href = href; box.dataset.label = label;
  return fillRecord(box);
}
function fillRecord(box) {
  const { href, label } = box.dataset;
  box.replaceChildren(...(S.builtinOnly
    ? [el('span', { class: 'record-off', text: href.replace(/^https:\/\//, '') }), text(' (not a link while Built-in only is on: opening it would contact that site)')]
    : [el('a', { href, target: '_blank', rel: 'noopener noreferrer', text: label }, el('span', { class: 'sr', text: ' (opens in a new tab)' }))]));
  return box;
}
const cap = t => t[0].toUpperCase() + t.slice(1);

function draw(focus = false) {
  const sel = S.sel, spec = crystalOf(sel);
  let model, title, kind, formula = [], formulaLabel = null, facts = [], notes = [], legend = [], source = [], desc = '', joinsAll = null;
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
      legend = [[PARTICLE.proton, `${e.z} proton${e.z === 1 ? '' : 's'}, marked +`, 'plus'], [PARTICLE.neutron, `${n} neutron${n === 1 ? '' : 's'}, plain`], [PARTICLE.electron, `${e.z} electron${e.z === 1 ? '' : 's'}`]];
      desc = `One ${name} atom (${iso.label}): a nucleus of ${e.z} proton${e.z === 1 ? '' : 's'} (marked +) and ${n} neutron${n === 1 ? '' : 's'}, with ${e.z} electron${e.z === 1 ? '' : 's'} in ${e.shells.length} shell${e.shells.length === 1 ? '' : 's'} (${e.shells.join(', ')}, counted from the inside).`;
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
      joinsAll = joins(model, S.by);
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
        facts.splice(1, 0, ['Ions', [...ionNodes(cat, l.charges[0]), text(' and '), ...ionNodes(an, l.charges[1])]]);
        facts.push(['Ion sizes', [...ionNodes(cat, l.charges[0]), text(` ${spec.radii[cat].r} Å, `), ...ionNodes(an, l.charges[1]), text(` ${spec.radii[an].r} Å`)]]);
        notes.push(['note', 'No molecules here', `${l.formula} is a ratio, not a molecule: the crystal is one repeating pattern of ions. The sticks join nearest neighbours; they are not shared-electron bonds.`]);
        const other = l.ions.map((x, i) => [l.ionNames[i], l.charges[i], spec.radii[x]]).filter(([, , r]) => r.cn !== r.asked);
        const bigger = spec.radii[an].r > spec.radii[cat].r ? ` ${cap(l.ionNames[1])} ions are bigger than ${l.ionNames[0]} ions: an atom that gains electrons swells, one that loses them shrinks.` : '';
        notes.push(['note', 'About the ion sizes', `Each ball is drawn to its ion's radius (Shannon 1976), at half size in ball and stick so the sticks show; “Space filling” shows them full size.${bigger}${other.map(([x, q, r]) => ` Shannon lists the ${x} ion with ${ROMAN_WORDS[r.cn]} neighbours, not ${ROMAN_WORDS[r.asked]}, so that radius is used here.`).join('')}`]);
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
      if (salt) source.push(el('span', { class: 'src-line', text: 'Ion sizes: Shannon, Acta Crystallographica A 32 (1976).' }));
    } else {
      const e = sel.e, metal = METALS.has(e.category);
      const what = spec.key === 'graphite' ? 'graphite' : label;
      facts.push(['Crystal', what], edges, ['Nearest neighbours', `${m.nn.toFixed(2)} Å apart`]);
      desc = `Solid ${e.name.toLowerCase()}: ${m.atoms.length} atoms of a ${what} crystal, ${block}. The pattern repeats in every direction.`;
      // what the sticks join, read from the same shells as the Bonds and angles table (BUG-096: zinc's picture joins two
      // distances, 6 at 2.66 Å and 6 at 2.91 Å, while this note said "nearest neighbours" and the table said only 6 are)
      const shells = metal ? (crystalNeighbours(spec)[0]?.shells || []) : [];
      const joins = shells.length > 1
        ? `Each atom has a stick to ${shells.reduce((t, s) => t + s.n, 0)} others: ${shells.map((s, i) => `${s.n}${i ? '' : ' neighbours'} at ${s.d.toFixed(2)} Å`).join(' and ')}. Only the first ${shells[0].n} are its nearest neighbours.`
        : 'The sticks join nearest neighbours.';
      notes.push(['note', 'About the sticks', metal ? `${joins} In a metal the outer electrons are shared by the whole crystal, not one bond per stick. Try “Space filling” to see how the atoms touch.`
        : spec.key === 'graphite' ? 'Each stick is a real bond. Carbon at room temperature and normal pressure is graphite: flat sheets of hexagons, held to each other only weakly. Diamond is another form.'
        : spec.type === 'cell' ? `Each stick is a real bond. The atoms form long spiral chains, and the chains lie side by side, held only weakly.`
        : 'Each stick is a real bond between two atoms.']);
      source = crystalSource(spec.source, 'Cell');
    }
    // a salt's ions by their ion names, as the description and Facts say them: "Chloride ions", never "Chlorine ions" (BUG-099)
    const ionName = s => (salt && sel.type === 'lattice' ? cap(sel.l.ionNames[sel.l.ions.indexOf(s)]) : null);
    legend = drawn.map(p => [S.by[p.el]?.color, `${ionName(p.el) || S.by[p.el]?.name || p.el}${salt ? ' ions' : ''} (${p.n} drawn)`]);
  }

  if (sel.type === 'compound') {
    const m = sel.model, parts = hillFormula(m.atoms, true), byEl = hillFormula(m.atoms), mass = molarMassText(parts, S.by), flat = m.dim === 2, pf = pieceFacts(m);
    const labelled = parts.some(p => p.iso);
    model = { kind: 'structure', atoms: m.atoms, bonds: m.bonds, dim: m.dim, origin: m.origin, bondLength: m.bondLength || null, gen: m.gen || null, imp: m.imp || null };
    title = sel.name; kind = flat ? 'Compound · flat drawing' : m.origin === 'generated' ? (m.gen.conf ? `Compound · conformer ${m.gen.conf.index} of ${m.gen.conf.kept}, generated here` : 'Compound · shape generated here')
      : m.origin === 'imported' ? 'Compound · from a file, as given' : m.origin === 'minimised' ? 'Compound · from a file, minimised here' : 'Compound';
    // the molecule's own formula, never the typed text: a typed CH3OCH3 is a composition that ethanol shares (decision 3)
    const own = moleculeFormula(m, S.by);
    formula = own.parts; if (own.label !== 'Formula') formulaLabel = own.label;
    facts = [[formulaLabel || 'Formula', formulaNodes(formula)], ['Molar mass', mass == null ? '—' : mass.text], ['Atoms', String(m.atoms.length)], ['Bonds drawn', String(m.bonds.length)], ...recordFacts(m)];
    const charged = m.atoms.filter(a => a.q);
    if (charged.length) facts.push(['Charges', charged.flatMap((a, i) => [...(i ? [text(', ')] : []), ...ionNodes(a.el, a.q)])]);
    if (pf.unpaired) facts.push(['Unpaired electrons', String(pf.unpaired)]);
    desc = describe(model, S.by);
    joinsAll = joins(model, S.by);
    legend = byEl.map(p => [S.by[p.el]?.color, `${S.by[p.el]?.name || p.el} (${p.n})`]);
    // 0.7.0: colour by MMFF94 partial charge, for shapes generated or minimised here (the only ones with charges)
    if (S.chargeColour && hasCharges(m)) { model.atomColors = m.charges.map(chargeColor); legend = CHARGE_LEGEND; }
    if (flat) notes.push(['caveat', 'Flat, not 3D', `PubChem has no 3D shape for this compound, so this is its flat drawing laid in space. ${PUBCHEM_LIMITS}`]);
    if (labelled) notes.push(['note', 'An isotope label', `The small number before a symbol is a mass number: ${parts.filter(p => p.iso).map(p => `${supDigits(p.iso)}${p.el} is ${S.by[p.el].name.toLowerCase()}-${p.iso}, with ${p.iso - S.by[p.el].z} neutron${p.iso - S.by[p.el].z === 1 ? '' : 's'}`).join('; ')}. The molar mass uses the mass number, so it is approximate.`]);
    if (pf.ions) notes.push(['note', 'Made of ions', 'The separate pieces carry opposite charges: they are ions. In the real solid they pack into a crystal with no single molecule.']);
    else if (pf.pieces > 1) notes.push(['note', 'Separate units', `This record is ${pf.pieces} separate units with no bonds drawn between them${pf.metalApart ? '. PubChem’s record leaves out the bonds to the metal atom, so it is drawn apart from the groups around it; in the real compound they are bonded' : ', such as water molecules held in a crystal'}.`]);
    if (pf.formal) notes.push(['note', 'Formal charges', 'The + and − on some atoms are formal charges: bookkeeping for one way of drawing the bonds. The molecule as a whole is neutral, and the real molecule shares its electrons more evenly than the drawing shows.']);
    if (pf.unpaired) notes.push(['note', 'An unpaired electron', `This ${pf.unpaired > 1 ? 'record marks atoms that each have' : 'molecule has'} an unpaired electron, which makes ${pf.unpaired > 1 ? 'them' : 'it'} very reactive.`]);
    if (alternatingRing(m) || m.bonds.some(b => b.order === 4)) notes.push(['note', 'One drawing of a ring', 'The ring is drawn with single and double bonds taking turns, but in the real molecule its electrons are shared evenly: every bond in the ring is the same length.']);
    if (!flat && !['bond-length', 'generated', 'imported', 'minimised'].includes(m.origin)) notes.push(['note', 'A computed shape', COMPUTED_SHAPE]);
    if (m.imp) for (const t of m.imp.notes) notes.push(['note', 'About the file', t]);
    if (m.origin === 'generated' && m.gen.stereo.undefined.length) notes.push(['caveat', 'Stereo not given', `The SMILES does not say which way ${m.gen.stereo.undefined.length === 1 ? 'one stereocentre or double bond points' : `${m.gen.stereo.undefined.length} stereocentres or double bonds point`}, so the generator picked: ${undefinedStereo(m).join('; ')}. The other ${m.gen.stereo.undefined.length === 1 ? 'choice is' : 'choices are'} just as possible.`]);
    source = sourceOf(m);
  }

  const C = S.comp;
  if (C) {
    if (sel.type !== 'compound' && C.shown !== C.hill) facts.push(['Formula (Hill order)', formulaNodes(C.parts)]);   // a crystal's ratio, as searched
    if (C.cands.length > 1) notes.unshift(areIsomers(C.cands) && !C.cands.some(c => c.lattice)
      ? ['note', 'Same atoms, different molecules', 'Some of the molecules here are made of exactly the same atoms, joined differently. Chemists call them isomers. Pick each one above the viewer to compare.']
      : ['note', 'Records with this composition', 'PubChem has more than one record made of exactly these atoms. Pick each one above the viewer to compare.']);
  }

  // header
  $('title').replaceChildren(...breakable(title)); $('kind').textContent = kind;
  $('formula').replaceChildren(el('span', { class: 'sr', text: `${formulaLabel || 'Formula'}: ` }), ...formulaNodes(formula));
  document.title = `${title[0].toUpperCase() + title.slice(1)} · Molecule Lab`;
  // panels
  $('legend').replaceChildren(...legend.map(([c, t, mark]) => { const d = el('span', { class: mark ? `dot dot--${mark}` : 'dot' }); d.style.setProperty('--c', c || '#b0a0b8'); return el('li', {}, d, el('span', { text: t })); }));
  $('legend').hidden = !legend.length;                              // no empty named list
  $('desc').textContent = desc;
  drawPointGroup(model, spec);
  drawCharges(sel.type === 'compound' ? sel.model : null, model);
  // past JOINS_LIMIT the description summarises; every atom and its neighbours is one click away
  const many = !!joinsAll && joinsAll.length > JOINS_LIMIT;
  $('joins').hidden = !many;
  $('joins-list').textContent = many ? joinsAll.map(j => j.text[0].toUpperCase() + j.text.slice(1)).join('. ') + '.' : '';
  $('facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { text: k }), typeof v === 'string' ? el('dd', { text: v }) : el('dd', {}, ...v)]));
  $('notes').replaceChildren(...notes.map(([tone, head, body]) => el('div', { class: tone === 'caveat' ? 'note note--caveat' : 'note' }, el('p', { class: 'note-h', text: head }), el('p', { text: body }))));
  // the molecules that share the compiled composition
  $('same').hidden = !C;
  if (C && sameBuilt === C) {
    // the same list: only which one is current changes, so the button that was pressed keeps focus
    $('same-list').querySelectorAll('.chip').forEach((b, i) => setCurrent(b, i === C.i));
  } else if (C) {
    $('same-h').replaceChildren(document.createTextNode(C.cands.length === 1 ? 'One match for ' : `${C.more ? 'First ' : ''}${C.cands.length} matches for `), el('span', { class: 'same-f' }, ...typedNodes(C.typed)));
    $('same-list').replaceChildren(...C.cands.map((c, i) => {
      const b = el('button', { type: 'button', class: 'chip', text: c.label });
      setCurrent(b, i === C.i);
      b.addEventListener('click', () => byHand(() => pick(i, false)));
      return el('li', {}, b);
    }));
  }
  sameBuilt = C;
  $('source').replaceChildren(...source);
  drawProvenance(sel.type === 'compound' ? sel.model : null);
  S.shown = { title, model, spec, source: sourceLine(sel, spec), formula: formula.length ? formulaText(formula) : '' };
  shareSay('');
  drawMeasure(); drawCite(); drawExport(); drawPick();
  // controls that depend on what is shown
  const isEl = sel.type === 'element';
  $('views').hidden = !isEl;
  if (isEl) { $('view-atom').checked = sel.view === 'atom'; $('view-form').checked = sel.view === 'form'; $('view-form').disabled = sel.e.form.kind === 'none'; }
  $('cells').hidden = !spec;
  $('cells-n').textContent = `${S.cells} cell${S.cells > 1 ? 's' : ''} wide`;
  // at a limit the button says so (aria-disabled) and keeps focus; disabled would drop focus to the page
  $('cells-less').setAttribute('aria-disabled', S.cells <= 1); $('cells-more').setAttribute('aria-disabled', S.cells >= CELLS_MAX);
  const styled = model.kind === 'structure' && (!model.hetero || !!model.radii);   // molecules, one-element crystals and salts drawn to their ion sizes
  $('styles').hidden = !styled;
  $('labels').hidden = model.kind === 'atom';
  const atoms = model.kind === 'structure' ? model.atoms.length : model.kind === 'gas' ? model.count : 0, tooMany = atoms > LABEL_LIMIT;
  $('labels').setAttribute('aria-disabled', tooMany);
  $('labels-why').hidden = !tooMany || model.kind === 'atom';
  $('labels-why').textContent = tooMany ? `Labels are drawn for up to ${LABEL_LIMIT} atoms; this drawing has ${atoms.toLocaleString('en')}, so none are shown.` : '';
  // numbers on the atoms, the same names as the text description and the bond table: molecules only, not crystals or gases
  const numbered = model.kind === 'structure' && !spec;
  if (numbered) model.names = atomLabels(model, S.by).short;
  $('numbers').hidden = !numbered || !S.labels || tooMany;
  $('save').hidden = $('view').hidden;
  syncTools();
  // table and chips
  for (const b of document.querySelectorAll('.el')) { const on = isEl && b.dataset.symbol === sel.e.symbol; setCurrent(b, on); if (on || !b.contains(document.activeElement)) b.tabIndex = on ? 0 : -1; }
  if (!document.querySelector('.el[tabindex="0"]')) (document.activeElement?.closest?.('.el') || document.querySelector('.el')).tabIndex = 0;
  const shown = sel.type === 'compound' ? normalise(sel.name) : sel.type === 'lattice' ? sel.l.key : sel.type === 'element' && sel.view === 'form' && sel.e.form.kind === 'molecule' ? sel.e.form.key : null;
  for (const c of document.querySelectorAll('.chip[data-key]')) setCurrent(c, c.dataset.key === shown);
  // stage
  if (viewer) { viewer.style = styled ? S.style : 'ball'; viewer.labels = S.labels && model.kind !== 'atom'; viewer.numbers = S.numbers && numbered; viewer.motion = S.motion; viewer.show(model); }
}
/** Exclusive choices (the table, the chips, the matches) mark the one shown with aria-current, not a pressed toggle. */
const setCurrent = (b, on) => { if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); };
let sameBuilt = null;                                               // the composition whose list of matches is on the page
const text = t => document.createTextNode(t);
/** An ion as text: the symbol and its superscript charge for the eye, the charge in words for a screen reader ("Na plus"). */
function ionNodes(symbol, q) {
  const words = `${Math.abs(q) > 1 ? Math.abs(q) + ' ' : ''}${q > 0 ? 'plus' : 'minus'}`;
  return [text(symbol), el('span', { 'aria-hidden': 'true', text: sup(q) }), el('span', { class: 'sr', text: ` ${words}` })];
}

/** A chemical name with a line-break chance after each ) ] and comma, so "(4-hydroxyphenyl)propanoic" wraps at the bracket, not mid-word. */
// (no lookbehind in the pattern: Safari before 16.4 cannot parse one, and one such pattern stops the whole module)
const breakable = name => (String(name).match(/[^)\],]+[)\],]*|[)\],]+/g) || ['']).flatMap((part, i) => (i ? [el('wbr'), document.createTextNode(part)] : [document.createTextNode(part)]));
const formulaNodes = parts => parts.flatMap(p => [p.iso ? el('sup', { text: String(p.iso) }) : null, document.createTextNode(p.el), p.n > 1 ? el('sub', { text: String(p.n) }) : null]).filter(Boolean);
/** A typed formula as typed, with real subscripts: "CuSO4·5H2O" (the parsing is typedParts in chem.js). */
const typedNodes = text => typedParts(text).map(p => (p.sub ? el('sub', { text: p.sub }) : document.createTextNode(p.text)));
const ROMAN_WORDS = { II: '2', III: '3', IV: '4', VI: '6', VIII: '8' };
/** "[Ar]4s2 3d6" -> [Ar] 4s² 3d⁶ with real superscripts (the parsing is configParts in chem.js). */
const configNodes = config => configParts(config).flatMap(p => [document.createTextNode(p.text), p.sup ? el('sup', { text: p.sup }) : null]).filter(Boolean);

function sourceOf(m) {
  // a two-atom molecule drawn at its measured bond length: the value, as many decimals as the source gives, and where from
  if (m.origin === 'bond-length') return [document.createTextNode(`Bond length: ${m.bondLength.value} Å, measured (equilibrium, re), from NIST CCCBDB, which cites Huber and Herzberg (1979). PubChem keeps no 3D record for this molecule. `),
    el('a', { href: m.bondLength.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open the CCCBDB page' }, el('span', { class: 'sr', text: ' (opens in a new tab)' }))];
  if (m.origin === 'generated') return [document.createTextNode(`3D shape: generated in this browser with OpenChemLib ${m.gen.versions.openchemlib} and ${m.gen.forceField} (seed ${m.gen.seed}).${m.gen.from ? ` Made from the structure of PubChem compound ${m.gen.from.cid}. ` : ''}`),
    ...(m.gen.from ? [recordLink(`https://pubchem.ncbi.nlm.nih.gov/compound/${m.gen.from.cid}`, 'Open its PubChem page')] : [])];
  if (m.imp) return [document.createTextNode(`3D shape: the file ${m.imp.name}, opened in this browser (nothing was uploaded)${m.origin === 'minimised' ? `, minimised here with ${m.imp.minimised.forceField}` : ', coordinates as given'}.`)];
  const what = m.origin === 'pubchem-2d' ? 'Flat drawing' : '3D shape';
  if (!m.cid) return [document.createTextNode(`${what}: PubChem.`)];
  return [document.createTextNode(`${what}: PubChem, compound ${m.cid}. `), recordLink(`https://pubchem.ncbi.nlm.nih.gov/compound/${m.cid}`, 'Open its PubChem page')];
}

// PubChem's own words on its computed shapes (https://pubchem.ncbi.nlm.nih.gov/docs/pubchem3d, read 2026-12-04)
const COMPUTED_SHAPE = 'PubChem computed this shape; it was not measured. PubChem says each computed shape “is not at an energy minimum and may not represent the lowest energetic form in vacuum, solvent, or a binding pocket.” It is one plausible pose: real molecules bend, twist and vibrate all the time.';
const PUBCHEM_LIMITS = 'PubChem computes a 3D shape only for a compound that “is not too large (<= 50 non-hydrogen atoms), is not too flexible (<= 15 rotatable bonds), consists of only organic elements (H, C, N, O, F, Si, P, S, Cl, Br, and I), has a single covalent unit (i.e., not a salt or a mixture), and contains only atom types recognized by the MMFF94s force field”, so salts and metal compounds are drawn flat.';

/** The record's identity, for a molecule from PubChem: its CID, IUPAC name, InChIKey and when it was fetched. */
function recordFacts(m) {
  if (!m.cid || !/^pubchem/.test(m.origin || '')) return [];
  const got = m.retrieved ? (m.retrievedExact === false ? `on or before ${m.retrieved}` : m.retrieved) : 'not recorded';
  return [['PubChem CID', String(m.cid)], ['IUPAC name', m.ids?.iupac ? breakable(m.ids.iupac) : 'not retrieved'],
    ['InChIKey', m.ids?.inchikey ? [el('span', { class: 'key', text: m.ids.inchikey })] : 'not retrieved'], ['Retrieved', got]];
}

/** One line saying where the picture's data comes from, for the caption of a saved picture. */
function sourceLine(sel, spec) {
  if (spec) { const src = sel.type === 'lattice' ? sel.l.source : spec.source; return src && src !== 'ase' ? `Crystal: COD ${src.cod}` : 'Crystal: Ashcroft and Mermin, via ASE'; }
  const m = sel.type === 'compound' ? sel.model : sel.type === 'element' && sel.view === 'form' && sel.e.form.kind === 'molecule' ? fromArrays(S.compounds[sel.e.form.key]) : null;
  if (!m) return 'Element data: PubChem periodic table';
  if (m.origin === 'bond-length') return 'Bond length: NIST CCCBDB';
  if (m.origin === 'generated') return `Generated here: OpenChemLib ${m.gen.versions.openchemlib}, ${m.gen.forceField}, seed ${m.gen.seed}${m.gen.conf ? `, conformer ${m.gen.conf.index} of ${m.gen.conf.kept}` : ''}`;
  if (m.imp) return `File ${m.imp.name}${m.origin === 'minimised' ? `, minimised here with ${m.imp.minimised.forceField}` : ', coordinates as given'}`;
  return m.cid ? `PubChem CID ${m.cid}${m.dim === 2 ? ' (flat drawing)' : ' (computed 3D shape)'}` : 'PubChem';
}

/** "Bonds and angles": measured on the drawing, built only while the disclosure is open (a big molecule has thousands of angles). */
function drawMeasure() {
  const box = $('measure'), out = $('measure-body'), sh = S.shown, m = sh?.model;
  const show = !!m && m.kind === 'structure';
  box.hidden = !show;
  $('torsion-all-row').hidden = !show || !!sh.spec || m.dim === 2;   // a crystal has no torsions listed; a flat drawing none that mean anything
  if (!show || !box.open) { out.replaceChildren(); return; }
  const fmt = (v, d) => (Number.isFinite(v) ? v.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  // short cells ("C1 – N2", "single", "1.093 Å") that never break inside a word; numbers right-aligned under their
  // headers; past the card's width the table scrolls sideways in its own scroller, a tab stop only while it scrolls
  const table = (caption, heads, rows) => scroller(caption, el('table', { class: 'mtable' }, el('caption', { text: caption }),
    el('thead', {}, el('tr', {}, ...heads.map(([h, num]) => el('th', { scope: 'col', class: num ? 'num' : '', text: h })))),
    el('tbody', {}, ...rows.map(r => el('tr', {}, el('th', { scope: 'row', text: r[0] }), ...r.slice(1).map((c, i) => el('td', { class: heads[i + 1][1] ? 'num' : '', text: c })))))));
  if (sh.spec) {
    const found = crystalNeighbours(sh.spec), name = el => S.by[el]?.name || el;
    const rows = found.flatMap(r => r.shells.map(x => [name(r.el), String(x.n), `${fmt(x.d, 2)} Å`]));
    const kids = [el('p', { text: `Measured on the crystal as drawn, from its published cell: for an atom deep inside the crystal, how many neighbours it has and how far away they are. Distances within ${SHELL_TOL * 100}% of each other count as one distance. The first row of each atom is its nearest neighbours; how many there are is its coordination number.` }),
      table('Nearest neighbours', [['Atom'], ['Neighbours', true], ['Distance', true]], rows)];
    // zinc and cadmium: 6 at the nearest distance and 6 a little further, never "12 nearest neighbours" (CHEM-3)
    for (const r of found.filter(x => x.shells.length > 1)) {
      const [a, b] = r.shells;
      kids.push(el('p', { text: `${name(r.el)} has ${a.n} neighbours at ${fmt(a.d, 2)} Å and ${b.n} at ${fmt(b.d, 2)} Å, ${Math.round((b.d / a.d - 1) * 100)}% further: only the first ${a.n} are its nearest neighbours.` }));
    }
    out.replaceChildren(...kids);
    return;
  }
  if (m.dim === 2) { out.replaceChildren(el('p', { text: 'This is a flat drawing laid in space, not a 3D shape, so its bond lengths and angles say nothing about the real molecule. None are measured.' })); return; }
  const r = measure(m, S.by), bondWord = { 1: 'single', 2: 'double', 3: 'triple', 4: 'aromatic' };
  const what = m.origin === 'bond-length' ? 'Measured on the drawing, whose one bond is drawn at the experimental bond length from NIST CCCBDB.'
    : m.origin === 'generated' ? `Measured on the shape generated in this browser (OpenChemLib, ${m.gen.forceField}), not measured in a laboratory.`
    : 'Measured on the computed shape from PubChem, not measured in a laboratory.';
  const names = `Atoms are named by symbol and number, as on the picture: ${nameExample(m, S.by)}. Turn on Labels, then Numbers, to see the names on the picture.`;
  const kids = [el('p', { text: `${what} ${names}` }), table('Bond lengths', [['Bond'], ['Kind'], ['Length', true]], r.bonds.map(b => [`${b.tag[0]} – ${b.tag[1]}`, bondWord[b.order] || 'other', `${fmt(b.length, m.bondLength ? m.bondLength.digits : 3)} Å`]))];
  if (r.angles.length) kids.push(table('Angles at atoms with two or more bonds', [['Angle'], ['At'], ['Size', true]], r.angles.map(a => [`${a.tag[0]} – ${a.tag[1]} – ${a.tag[2]}`, a.tag[1], `${fmt(a.degrees, 1)}°`])));
  else kids.push(el('p', { text: 'No atom here has two bonds, so there are no angles to measure.' }));
  // 0.6.0: dihedral angles, A–B–C–D over each bond B–C, heavy atoms only unless the box asks for hydrogens too
  const all = $('torsion-all').checked, tors = torsions(m, { heavy: !all }), short = atomLabels(m, S.by).short;
  if (tors.length) {
    kids.push(el('p', { text: 'Dihedral angles use IUPAC’s sign: looking along the middle bond, the angle is positive when the near bond turns clockwise to cover the far one, from −180° to 180°.' }));
    kids.push(table(`Dihedral angles${all ? '' : ', heavy atoms only'}`, [['Dihedral'], ['Around'], ['Angle', true]],
      tors.map(t => [t.atoms.map(i => short[i]).join(' – '), `${short[t.atoms[1]]} – ${short[t.atoms[2]]}`, `${fmt(t.degrees, 1).replace(/^-/, '−')}°`])));
  } else kids.push(el('p', { text: all ? 'No chain of four bonded atoms here, so there are no dihedral angles to measure.' : 'No chain of four bonded heavy atoms here, so there are no dihedral angles to measure. Tick the box above to include hydrogen atoms.' }));
  out.replaceChildren(...kids);
}
/** A table in its own sideways scroller (as the periodic table's): named by its caption, a tab stop only while it scrolls. */
function scroller(caption, table) {
  const box = el('div', { class: 'scroll-x mscroll', role: 'region', 'aria-label': `${caption}, scrolls sideways when it is wider than the page` }, table);
  box.dataset.scrollX = '';
  // while it scrolls, a visible line says so: a table cut at the card's edge ("Lengt", "Siz") looked finished (BUG-098)
  const cue = el('p', { class: 'hint mcue', text: 'Scroll sideways to see the rest of the table.' });
  const stop = () => { const wide = box.scrollWidth > box.clientWidth + 1; if (wide) box.tabIndex = 0; else box.removeAttribute('tabindex'); cue.hidden = !wide; };
  const watch = new ResizeObserver(stop); watch.observe(box); watch.observe(table);   // the table too: a new font widens it, not the box
  return el('div', {}, cue, box);                                  // above the table: read before its cut columns, not after its last row
}

/** "Cite this": the citation for what is on screen, from the record's own identifiers. */
function citeFor() {
  const sel = S.sel, sh = S.shown, title = sh.title, version = S.version?.version || '';
  // a copy served from this computer is cited by the repository's address, never the local one (decision 13)
  const { address, local } = citeAddress(location.href, S.version?.repository || REPO);
  const base = { title: title[0].toUpperCase() + title.slice(1), address, local, version };
  if (sh.spec) { const src = sel.type === 'lattice' ? sel.l.source : sh.spec.source; return citeText(src && src !== 'ase' ? { ...base, kind: 'cod', source: src } : { ...base, kind: 'ase' }); }
  const m = sel.type === 'compound' ? sel.model : sel.type === 'element' && sel.view === 'form' && sel.e.form.kind === 'molecule' ? fromArrays(S.compounds[sel.e.form.key]) : null;
  if (!m) return citeText({ ...base, kind: 'element' });
  if (m.origin === 'bond-length') return citeText({ ...base, kind: 'bond', bond: m.bondLength });
  if (m.origin === 'generated') return citeText({ ...base, kind: 'generated', gen: { ...m.gen, smiles: m.gen.input } });
  if (m.imp) return citeText({ ...base, kind: 'imported', imported: { name: m.imp.name, format: m.imp.format, minimised: m.imp.minimised || null } });
  if (!m.cid) return citeText({ ...base, kind: 'element' });
  return citeText({ ...base, kind: 'pubchem', cid: m.cid, dim: m.dim, iupac: m.ids?.iupac, inchikey: m.ids?.inchikey, retrieved: m.retrieved, retrievedExact: m.retrievedExact !== false });
}
// each address may wrap only after / # = ? & . - (a <wbr>, never an inserted character: Copy citation copies citeFor()'s text)
function drawCite() { $('cite-text').replaceChildren(...citeFor().map(t => el('p', {}, ...addressBreaks(t).flatMap((piece, i) => (i ? [el('wbr'), text(piece)] : [text(piece)]))))); }

function syncTools() {
  $('style-ball').checked = S.style === 'ball';
  $('style-fill').checked = S.style === 'fill';
  $('labels').setAttribute('aria-pressed', S.labels);
  $('numbers').setAttribute('aria-pressed', S.numbers);
  $('motion').setAttribute('aria-pressed', S.motion);
  const play = $('play');
  if (play) {
    play.setAttribute('aria-pressed', S.motion);
    const lbl = S.motion ? 'Pause animation' : 'Play animation';
    play.setAttribute('aria-label', lbl);
    play.title = lbl;
    $('play-ico').textContent = S.motion ? '⏸' : '▶';
    $('play-txt').textContent = S.motion ? 'Pause' : 'Play';
  }
}

// ------------------------------------------------------------------ motion: one control for the model and the background
/** on: turn both the model and the glyph field; persist: save it as the person's choice (ml-motion), read by boot.js. */
function setMotion(on, persist, { fromGrab = false } = {}) {
  S.motion = on;
  if (fromGrab) {
    S.grabPaused = !on;
  } else {
    S.motionPref = on;
    S.grabPaused = false;
  }
  root.dataset.motion = on ? 'on' : 'off';                          // the glyph field watches this attribute
  viewer?.setMotion(on);
  if (persist) save('ml-motion', on ? 'on' : 'off');
  syncTools();
}
function wireMotion() {
  const toggle = () => { setMotion(!S.motion, true); announce(S.motion ? 'Motion on' : 'Motion off'); };
  $('motion').addEventListener('click', toggle);
  $('play')?.addEventListener('click', toggle);
  // a live change of the system setting is followed at once, and from then on it is what counts
  reducedMQ.addEventListener('change', () => { try { localStorage.removeItem('ml-motion'); } catch { /* blocked */ } setMotion(!reducedMQ.matches, false); });
}

// ------------------------------------------------------------------ the hint under the stage: only what this device can do
function keysHint() {
  const fine = matchMedia('(any-pointer: fine)').matches, coarse = matchMedia('(any-pointer: coarse)').matches;
  const parts = [];
  if (fine) parts.push('Drag to turn. To zoom, scroll while the picture has focus (click it first), or hold Ctrl and scroll.');
  if (coarse) parts.push('Two fingers turn and pinch to zoom; one finger scrolls the page.');
  parts.push('The buttons above turn and zoom too.', 'With a keyboard, on the picture: arrow keys turn, + and − zoom, 0 resets.');
  $('keys').textContent = parts.join(' ');
}

// ------------------------------------------------------------------ printing: the picture again at print size, on white
function printSheet(on) {
  if (on) {
    $('print-link').textContent = `This page: ${location.href}`;
    const url = viewer?.snapshot(1000, 720);
    if (url) { $('shot').src = url; $('shot').alt = `3D picture: ${$('title').textContent}`; $('shot').hidden = false; }
  } else { $('shot').hidden = true; $('shot').removeAttribute('src'); }
}

// ------------------------------------------------------------------ building the page
const CATEGORIES = ['Alkali metal', 'Alkaline earth metal', 'Transition metal', 'Post-transition metal', 'Metalloid', 'Nonmetal', 'Halogen', 'Noble gas', 'Lanthanide', 'Actinide'];

function buildTable() {
  const grid = $('ptable'), cells = [];
  for (const e of S.elements) {
    const b = el('button', { type: 'button', class: 'el', tabIndex: -1 }, el('span', { class: 'z', text: String(e.z) }), el('span', { class: 'sym', text: e.symbol }));
    b.dataset.symbol = e.symbol; b.dataset.cat = e.category; b.title = e.name;
    // the name carries where the cell is: period and group (the f-block has no group number)
    b.setAttribute('aria-label', `${e.name}, ${e.symbol}, atomic number ${e.z}, period ${e.period}, ${e.group == null ? 'f-block' : `group ${e.group}`}, ${e.category.toLowerCase()}`);
    b.style.gridRow = e.row; b.style.gridColumn = e.col;
    b.addEventListener('click', () => byHand(() => { selectElement(e, 'atom', false); announce(`Showing ${e.name.toLowerCase()}, its atom`); }));
    cells.push(b);
  }
  const gap = (row, shown, label) => { const s = el('span', { class: 'fgap', title: label }, el('span', { 'aria-hidden': 'true', text: shown }), el('span', { class: 'sr', text: label })); s.style.gridRow = row; s.style.gridColumn = 3; return s; };
  grid.replaceChildren(...cells, gap(6, '57–71', 'Elements 57 to 71, the lanthanides, are in the row below the table'), gap(7, '89–103', 'Elements 89 to 103, the actinides, are in the last row'));
  grid.addEventListener('keydown', e => {
    const cur = S.by[document.activeElement?.dataset?.symbol];
    if (!cur) return;
    const next = tableMove(cur, e.key, e.ctrlKey || e.metaKey);
    if (next === undefined) return;
    e.preventDefault();
    if (!next) return;
    for (const b of cells) b.tabIndex = -1;
    const target = cells[next.z - 1]; target.tabIndex = 0; target.focus();
  });
  // the table's scroller is a tab stop only while it scrolls (keyboard users need it then, and only then)
  const sc = $('ptable-scroll'), stop = () => { if (sc.scrollWidth > sc.clientWidth + 1) sc.tabIndex = 0; else sc.removeAttribute('tabindex'); };
  new ResizeObserver(stop).observe(sc); stop();
  $('cats').replaceChildren(...CATEGORIES.map(c => { const li = el('li', {}, el('span', { class: 'sw', 'aria-hidden': 'true' }), el('span', { text: c })); li.dataset.cat = c; return li; }));
}

/**
 * Where a key moves in the table: the element, null (a key of the table with nowhere to go) or undefined (not a table key).
 * Arrows go to the nearest element in that direction, as the table is drawn. Left and right also follow the atomic number
 * where the table breaks for the f-block: Ba → La, Lu → Hf, Ra → Ac, Lr → Rf, and back. Home and End: the ends of the
 * row; with Ctrl, the first and last element.
 */
const F_JUMPS = { '56>': 57, '71>': 72, '88>': 89, '103>': 104, '57<': 56, '72<': 71, '89<': 88, '104<': 103 };
function tableMove(cur, key, ctrl) {
  const els = S.elements;
  if (key === 'Home' || key === 'End') {
    if (ctrl) return key === 'Home' ? els[0] : els[els.length - 1];
    const row = els.filter(x => x.row === cur.row).sort((p, q) => p.col - q.col);
    return key === 'Home' ? row[0] : row[row.length - 1];
  }
  const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key];
  if (!move) return undefined;
  const jump = move[0] === 0 && F_JUMPS[`${cur.z}${move[1] > 0 ? '>' : '<'}`];
  if (jump) return els[jump - 1];
  return els.filter(x => move[0] ? Math.sign(x.row - cur.row) === move[0] && x.col === cur.col : x.row === cur.row && Math.sign(x.col - cur.col) === move[1])
    .sort((p, q) => Math.abs(p.row - cur.row) + Math.abs(p.col - cur.col) - (Math.abs(q.row - cur.row) + Math.abs(q.col - cur.col)))[0] || null;
}

/** open: what the chip shows (a lookup of key, or for a record kept from a link, that record by its number). */
function chip(label, key, open = () => lookup(key, false, false)) {
  const b = el('button', { type: 'button', class: 'chip', text: label });
  b.dataset.key = key;
  // focus stays on the chip; the change is announced
  b.addEventListener('click', () => byHand(async () => { await open(); if (S.sel && normalise(S.sel.name || S.sel.l?.key || '') === normalise(key)) announce(`Showing ${label}`); }));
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
  [S.mine, S.kept] = await Promise.all([store.entries(), store.count()]);
  drawMine();
}
function drawMine() {
  $('mine-shelf').hidden = !S.kept && !S.mine.length;
  $('mine').hidden = !S.mine.length;
  $('mine').replaceChildren(...S.mine.map(({ key, name }) => {
    const cid = /^cid:(\d+)$/.exec(key);
    return cid ? chip(name, normalise(name), () => openRecord(name, +cid[1], false)) : chip(name, normalise(name));
  }));
  $('mine-only-searches').hidden = !!S.mine.length;
}

function wire() {
  $('search').addEventListener('submit', async e => {
    e.preventDefault();
    work(1);                                                         // busy until focus has moved to the answer
    const before = S.sel;
    clearInvalid();
    try {
      await byHand(() => lookup($('q').value, true));
      if (S.sel !== before) focusTitle();                            // only a typed search moves focus, after its final message
    }
    catch (err) { console.warn(err); say('Something went wrong with that search. Try again, or reload the page.', 'bad'); }
    finally { work(-1); }
  });
  // Enter always searches. Safari (WebKit) spends an Enter on closing the list of suggestions (the datalist) when the
  // typed text matches one, so "water" + Enter did nothing (BUG-061). An Enter whose keydown did not lead to a submit
  // submits on its keyup, after the browser's own handling (and any suggestion chosen) is done
  let enterPending = false;
  $('search').addEventListener('submit', () => { enterPending = false; if (window.molLab) window.molLab.submits++; }, true);
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) enterPending = true; });
  $('q').addEventListener('keyup', e => {
    if (e.key !== 'Enter' || !enterPending) return;
    enterPending = false;
    $('search').querySelector('button[type="submit"]').click();
  });
  $('q').addEventListener('input', () => {
    clearInvalid();
    if ($('q').value.length >= SEARCH_MAX) say(`Only the first ${SEARCH_MAX} characters are kept in the search box.`, 'bad');
  });
  // through byHand like every handler that awaits: the page is busy until focus is in the search box (decision 14)
  $('forget').addEventListener('click', () => byHand(async () => { await store.clear(); await refreshMine(); say('Your lookups were removed from this browser.'); $('q').focus(); }));
  for (const r of document.querySelectorAll('#views input')) r.addEventListener('change', () => byHand(() => {
    selectElement(S.sel.e, r.value, false); announce(`Showing ${S.sel.e.name.toLowerCase()}, ${r.value === 'atom' ? 'its atom' : 'the pure element'}`);
  }));
  for (const r of document.querySelectorAll('#styles input')) r.addEventListener('change', () => { S.style = r.value; syncTools(); viewer?.setStyle(S.style); remember(S.place); });
  $('labels').addEventListener('click', () => {
    if ($('labels').getAttribute('aria-disabled') === 'true') { announce($('labels-why').textContent); return; }
    S.labels = !S.labels; if (!S.labels) S.numbers = false;
    relabel();
  });
  $('numbers').addEventListener('click', () => { S.numbers = !S.numbers; relabel(); announce(S.numbers ? 'Atom numbers shown' : 'Element symbols shown'); });
  $('charge-colour').addEventListener('click', () => {
    if ($('charge-colour').getAttribute('aria-disabled') === 'true') { $('charge-why').hidden = false; announce($('charge-why').textContent); return; }
    S.chargeColour = !S.chargeColour;
    draw();
    announce(S.chargeColour ? 'Atoms coloured by MMFF94 partial charge: red negative, blue positive. The charge of every atom is listed under the legend.' : 'Atoms coloured by element');
  });
  const drawn = wireDraw({ $, announce, make: makeFromDrawing });
  if (window.molLab) window.molLab.draw = drawn;
  $('measure').addEventListener('toggle', drawMeasure);
  $('torsion-all').addEventListener('change', drawMeasure);
  wireStructures();
  $('cite-copy').addEventListener('click', () => byHand(async () => { announce(await copyText(citeFor().join('\n'), $('cite-text')) ? 'Citation copied' : 'Could not copy: the citation is selected, press Ctrl+C or Command+C to copy it'); }));
  // each share button says what happened on screen as well as to a screen reader (RT-5)
  $('copy-link').addEventListener('click', () => byHand(async () => {
    if (S.sel?.model?.imp) { shareSay(`A link cannot carry a file opened from this computer, so there is no link to ${S.sel.model.imp.name}. Save it with Export, and share the file.`); return; }
    if (await copyText(location.href, null)) { shareSay('Link copied'); return; }
    const box = $('link-box');
    box.value = location.href; box.hidden = false; box.focus(); box.select();
    shareSay('Could not copy the link. It is selected in the box below: press Ctrl+C or Command+C to copy it.', true);
  }));
  // the button goes away once the shape is generated (it is offered on PubChem's shapes only), so focus moves to the title
  $('gen-here').addEventListener('click', () => byHand(async () => { const before = S.sel; await generateHere(); if (before !== S.sel) focusTitle(); }));   // a refusal leaves focus on the button (mutant C22)
  $('save').addEventListener('click', () => byHand(async () => { shareSay(await savePicture() ? 'Picture saved as a PNG file' : 'The picture could not be saved'); }));
  const fsBox = $('viewer-box'), fsOK = !!(document.fullscreenEnabled && fsBox.requestFullscreen);
  $('full').hidden = !fsOK;
  $('full').addEventListener('click', () => byHand(async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await fsBox.requestFullscreen(); }
    catch (err) { console.warn(err); shareSay('Full screen is not available here'); }
  }));
  document.addEventListener('fullscreenchange', () => {
    const on = document.fullscreenElement === fsBox;
    $('full').setAttribute('aria-pressed', on); $('full-label').textContent = on ? 'Leave full screen' : 'Full screen';
    shareSay(on ? 'Full screen. Press Escape or the button to leave.' : 'Full screen closed');
  });
  $('builtin').checked = S.builtinOnly; builtinNote(); carryChoice();
  $('builtin').addEventListener('change', () => byHand(async () => {
    S.builtinOnly = $('builtin').checked;
    if (S.builtinOnly) stopRequests();                                // nothing already on its way reaches PubChem (RT-2)
    S.choiceKept = save('ml-pubchem', S.builtinOnly ? 'off' : 'on');
    builtinNote(); carryChoice();
    for (const box of document.querySelectorAll('.record')) fillRecord(box);
    announce(S.builtinOnly ? 'Built-in only: PubChem switched off' : 'PubChem switched on');
  }));
  wireMotion();
  $('reset').addEventListener('click', () => viewer?.reset());
  const cellsBy = d => () => {
    const n = Math.min(CELLS_MAX, Math.max(1, S.cells + d));
    if (n === S.cells) { announce(d > 0 ? `${CELLS_MAX} cells wide is the largest block` : '1 cell is the smallest block'); return; }
    S.cells = n; draw(); remember(S.place);
  };
  $('cells-less').addEventListener('click', cellsBy(-1));
  $('cells-more').addEventListener('click', cellsBy(1));
  // turn and zoom buttons: one step per press, repeating while held (pointer or Enter), the same code as the keys
  for (const b of document.querySelectorAll('.navb[data-step]')) {
    let timer = 0, fromPointer = false;
    const stop = () => { clearTimeout(timer); timer = 0; };
    const run = () => viewer?.step(b.dataset.step);
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      fromPointer = true; run(); stop();
      const again = delay => { timer = setTimeout(() => { run(); again(70); }, delay); };
      again(400);
    });
    for (const k of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(k, stop);
    b.addEventListener('click', () => { if (fromPointer) { fromPointer = false; return; } run(); });
    b.addEventListener('contextmenu', e => e.preventDefault());       // a long press on touch repeats; it does not open a menu
  }
  // the skip link moves focus to the picture (or the title when there is none) and never changes the address
  $('skip').addEventListener('click', e => {
    e.preventDefault();
    const target = $('view').hidden ? $('title') : $('view');
    target.focus();
  });
  keysHint();
  for (const q of ['(any-pointer: fine)', '(any-pointer: coarse)']) matchMedia(q).addEventListener('change', keysHint);
  addEventListener('beforeprint', () => printSheet(true));
  addEventListener('afterprint', () => printSheet(false));
  matchMedia('print').addEventListener('change', e => printSheet(e.matches));
  const themeSel = $('theme'), fontSel = $('font');
  themeSel.value = root.dataset.theme || 'kr-seoul'; fontSel.value = root.dataset.font || '';
  themeSel.addEventListener('change', e => { root.dataset.theme = e.target.value; save('ml-theme', e.target.value); });
  fontSel.addEventListener('change', e => { if (e.target.value) root.dataset.font = e.target.value; else delete root.dataset.font; save('ml-font', e.target.value); fitMenus(); });
  themeSel.addEventListener('change', fitMenus);
  document.fonts?.addEventListener?.('loadingdone', fitMenus);   // a web font that arrives late is wider or narrower than its fallback
  fitMenus();
}
/**
 * The structure tools' menus are as wide as their widest choice, measured in the menu's own font as it is now (BUG-125):
 * a browser's own sizing of a drawn menu came out 1 to 7 px short of its bold text in OpenDyslexic, and Windows draws that
 * font wider still. Each menu keeps max-width 100%, so it never pushes past its card.
 */
const FITTED = ['png-size', 'conf-pick', 'export-format', 'export-mult'];
function fitMenus() {
  for (const id of FITTED) {
    const s = $(id);
    if (!s || !s.options.length) continue;
    s.style.width = '';
    const cs = getComputedStyle(s), probe = document.createElement('span');
    for (const k of ['font', 'letterSpacing', 'wordSpacing', 'textTransform', 'fontKerning']) probe.style[k] = cs[k];
    probe.style.position = 'absolute'; probe.style.whiteSpace = 'pre'; probe.style.visibility = 'hidden';
    document.body.append(probe);
    let need = 0;
    for (const o of s.options) { probe.textContent = o.text; need = Math.max(need, probe.getBoundingClientRect().width); }
    probe.remove();
    const extra = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((t, k) => t + parseFloat(cs[k] || 0), 0);
    s.style.width = `${Math.ceil(need + extra) + 4}px`;          // 4 px: sub-pixel rounding, never a guess at another font
  }
}
/** Keep a choice in this browser; false when it keeps nothing (storage blocked): the choice then lasts for this visit. */
function save(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

/** Labels or numbers changed: the picture keeps its angle, the Numbers button shows only while labels are on a molecule. */
function relabel() {
  const m = viewer?.model ?? null, numbered = !!S.shown && S.shown.model.kind === 'structure' && !S.shown.spec;
  $('numbers').hidden = !numbered || !S.labels || $('labels').getAttribute('aria-disabled') === 'true';
  syncTools();
  if (viewer && m) { viewer.numbers = S.numbers && numbered; viewer.setLabels(S.labels && m.kind !== 'atom'); }
  remember(S.place);
}

function builtinNote() {
  $('builtin-note').hidden = !S.builtinOnly;
  // what the switch promises, exactly: nothing is sent to PubChem. The site's own server still serves the page (T1).
  $('builtin-note').textContent = S.builtinOnly ? `PubChem is switched off: nothing is sent to PubChem. Elements, crystals, the built-in compounds and your earlier lookups still open; a new name or formula cannot be looked up. Record links to PubChem and the Crystallography Open Database show as plain text. This site’s own server still serves the page.${S.choiceKept ? '' : ' This browser does not keep the choice, so the address carries it (?pubchem=off): reload or bookmark this address to keep it.'}` : '';
}
/** The result of Copy link, Save picture or Full screen, shown beside the buttons and announced (RT-5). keepBox: the link box stays. */
function shareSay(t, keepBox = false) {
  const p = $('share-status');
  p.textContent = t; p.hidden = !t;
  if (!keepBox) $('link-box').hidden = true;
  if (t) announce(t);
}

/** Copy text: the clipboard when the browser allows it, else the text in box is selected for the person to copy. */
async function copyText(t, box) {
  try { await navigator.clipboard.writeText(t); return true; } catch (err) { console.warn('Clipboard refused:', err); }
  if (box) { const r = document.createRange(); r.selectNodeContents(box); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
  return false;
}

/**
 * Save the picture as a PNG: the 3D picture drawn again on white (as for printing), with a strip under it naming what it
 * is, its formula, where the data comes from, and which Molecule Lab drew it. Returns false when there is no picture.
 */
async function savePicture() {
  const W = 1200, H = 900, url = viewer?.snapshot(W / 2, H / 2);
  if (!url) return false;
  const img = new Image(); img.src = url; await img.decode();
  const lines = captionLines({ title: cap(S.shown.title), formula: S.shown.formula, source: S.shown.source, version: S.version?.version || '' });
  const strip = 40 + lines.length * 40, c = document.createElement('canvas'); c.width = W; c.height = H + strip;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, W, H);
  g.fillStyle = '#1c1020'; g.fillRect(0, H, W, 2);
  g.textBaseline = 'top';
  lines.forEach((t, i) => { g.font = `${i ? 400 : 700} ${i ? 24 : 30}px system-ui, sans-serif`; g.fillText(t, 32, H + 22 + i * 40, W - 64); });
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) return false;
  const name = pictureName(S.shown.title);
  if (window.molLab) window.molLab.picture = { lines, width: c.width, height: c.height, strip, bytes: blob.size, name };
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
