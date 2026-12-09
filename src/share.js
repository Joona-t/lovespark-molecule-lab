// What a shared link carries, and the words that go with a picture: the citation and the caption under a saved picture.
// Pure functions (no page, no network), so tests/share.test.mjs checks them under node.
import { SEED_DEFAULT, validSeed } from './smiles.js';

/** The project's address; the citation names it beside the page's own address. */
export const REPO = 'https://github.com/Joona-t/lovespark-molecule-lab';
/** PubChem's primary citation, as its citation guidelines give it (research/sources/pc-doc-citation-guidelines.txt). */
export const PUBCHEM_PAPER = 'Kim S, Chen J, Cheng T, et al. PubChem 2025 update. Nucleic Acids Res. 2025;53(D1):D1516-D1525. doi:10.1093/nar/gkae1059';
/** The paper behind PubChem's computed 3D shapes. */
export const PUBCHEM3D_PAPER = 'Bolton EE, Chen J, Kim S, et al. PubChem3D: A new resource for scientists. J Cheminform. 2011;3(1):32. doi:10.1186/1758-2946-3-32';
/** The force field the generator minimises with (0.5.0). Cited from its bibliographic record; the paper itself is paywalled and was not read. */
export const MMFF94S_PAPER = 'Halgren TA. MMFF VI. MMFF94s option for energy minimization studies. J Comput Chem. 1999;20(7):720-729.';
/** The library that generates and minimises the shape in the browser. */
export const OPENCHEMLIB = 'https://github.com/cheminfo/openchemlib-js';
/** The COD's own paper (research/sources/cod-nar2012.txt, its PubMed Central page). */
export const COD_PAPER = 'Gražulis S, et al. Crystallography Open Database (COD): an open-access collection of crystal structures and platform for world-wide collaboration. Nucleic Acids Res. 2012;40(Database issue):D420-D427. doi:10.1093/nar/gkr900';
export const CELLS_MAX = 3;
/** The longest name or formula looked up: the search box's maxlength (index.html), and the same for one from a link (RT-8). */
export const NAME_MAX = 400;
/** The most conformers one request may ask for (src/generate.js CONFORMERS_MAX; tests/share.test.mjs keeps the two equal). */
export const CONF_MAX = 50;
/** A conformer count or index in a link: a whole number from 1 to CONF_MAX, written without leading zeros. */
const validConf = v => /^[1-9]\d?$/.test(String(v ?? '')) && +v <= CONF_MAX;

/**
 * The address's part after # for what is shown and how: e (element symbol) + v (atom or form), f (a typed composition)
 * + n (which of its molecules), c (a compound or crystal by name), cid (the PubChem record, so a shared link opens
 * exactly that record), s=fill (space filling), l=names or l=numbers (labels), b (block size of a crystal, 2 or 3).
 * The defaults (ball and stick, no labels, 1 cell) are left out, so a plain link stays short.
 */
export function encodeView({ e, v, f, n, c, cid, smi, seed, conf, k, style, labels, cells } = {}) {
  const h = new URLSearchParams();
  // smi + seed: a shape generated in the browser (0.5.0); the seed is always written, so the link draws the same coordinates
  if (smi != null) {
    h.set('smi', smi); h.set('seed', String(validSeed(String(seed)) ?? SEED_DEFAULT));
    // conf + k (0.6.0): one conformer of an ensemble of conf requested, the k-th kept (1-based, lowest energy first)
    if (validConf(conf) && validConf(k)) { h.set('conf', String(conf)); h.set('k', String(k)); }
  }
  else if (e != null) { h.set('e', e); h.set('v', v === 'form' ? 'form' : 'atom'); }
  else if (f != null) { h.set('f', f); if (n != null) h.set('n', n); }
  else if (c != null) h.set('c', c);
  if (cid != null && e == null && smi == null) h.set('cid', String(cid));
  if (style === 'fill') h.set('s', 'fill');
  if (labels === 'names' || labels === 'numbers') h.set('l', labels);
  if (cells > 1 && cells <= CELLS_MAX) h.set('b', String(cells));
  return h.toString();
}

/**
 * The address read back. Anything malformed is dropped (a cid must be a whole number, a block 1 to CELLS_MAX), never
 * trusted. A name, formula or pick longer than NAME_MAX is dropped too, and tooLong says so: it is never sent anywhere.
 */
export function decodeView(hash) {
  const h = new URLSearchParams(String(hash).replace(/^#/, ''));
  let tooLong = false;
  const short = k => { const v = h.get(k); if (v != null && v.length > NAME_MAX) { tooLong = true; return null; } return v; };
  const out = { e: short('e'), v: h.get('v') === 'form' ? 'form' : 'atom', f: short('f'), n: short('n'), c: short('c'), cid: null,
    smi: short('smi'), seed: validSeed(h.get('seed') ?? '') ?? SEED_DEFAULT, conf: null, k: null,
    style: h.get('s') === 'fill' ? 'fill' : 'ball', labels: ['names', 'numbers'].includes(h.get('l')) ? h.get('l') : null, cells: 1 };
  out.tooLong = tooLong;
  const cid = h.get('cid');
  if (cid != null && /^[1-9]\d{0,11}$/.test(cid)) out.cid = +cid;
  if (out.smi != null && validConf(h.get('conf')) && validConf(h.get('k'))) { out.conf = +h.get('conf'); out.k = +h.get('k'); }
  const b = h.get('b');
  if (b != null && /^\d$/.test(b) && +b >= 1 && +b <= CELLS_MAX) out.cells = +b;
  out.place = out.e != null || out.f != null || out.c != null || out.smi != null;
  return out;
}

/**
 * The address a citation gives (decision 13). A copy served from this computer (localhost, 127.0.0.1, [::1], or a file)
 * has an address nobody else can open, so the citation gives the project's repository instead and says the copy was
 * run locally. href: the page's address; repo: the repository's address.
 */
export function citeAddress(href, repo) {
  let u = null;
  try { u = new URL(href); } catch { /* not an address: treated as local */ }
  const local = !u || u.protocol === 'file:' || /^(localhost|127(\.\d{1,3}){3}|\[::1\]|)$/.test(u.hostname) || u.hostname.endsWith('.localhost');
  return local ? { address: repo, local: true } : { address: href, local: false };
}

/**
 * Built-in only rides on the address as ?pubchem=off (decision 1), so it survives a browser that keeps nothing.
 * href: an in-site address (relative, or this site's own); on: the switch. Returns it with the parameter added or
 * removed; the rest of the address (the part after #) is kept.
 */
export function withChoice(href, on) {
  const [head, hash = null] = String(href).split(/#(.*)/s);
  const [path, query = ''] = head.split('?');
  const q = new URLSearchParams(query);
  if (on) q.set('pubchem', 'off'); else q.delete('pubchem');
  const qs = q.toString();
  return `${path}${qs ? '?' + qs : ''}${hash != null ? '#' + hash : ''}`;
}

/** The file name of a saved picture: the title's letters and digits in any script, words joined by "-" (RT-10). */
export function pictureName(title) {
  const stem = String(title).normalize('NFC').replace(/[^\p{L}\p{N}\- ]+/gu, '').trim().replace(/\s+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return `${stem || 'molecule'}-molecule-lab.png`;
}

/** PubChem's address for one record's 3D shape or flat drawing, as its citation guidelines write it. */
export const pubchemRecordURL = (cid, dim) => `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}#section=${dim === 2 ? '2D-Structure' : '3D-Conformer'}`;
const COD_URL = id => `https://www.crystallography.net/cod/${id}.html`;
const when = (date, exact) => (date ? `Retrieved ${exact ? '' : 'on or before '}${date}.` : 'Retrieval date not recorded.');

/**
 * The citation for what is on screen, as lines of plain text. what: { title, address, local, version, kind, ... }
 *   local: the page was served from this computer, and address is the repository's (citeAddress)
 *   kind 'pubchem'  cid, dim (2 or 3), iupac, inchikey, retrieved, retrievedExact
 *   kind 'cod'      source (a COD record: cod, authors, year, journal, volume, pages, doi)
 *   kind 'ase'      element and lattice from ASE's reference states
 *   kind 'element'  element data from the PubChem periodic table
 *   kind 'generated' a shape generated in the browser: gen { smiles, seed, forceField, converged, energy, versions, from? }
 *   kind 'imported' a structure file opened in the browser: imported { name, format, minimised? { forceField, openchemlib, converged, energy } }
 *   kind 'bond'     a two-atom molecule drawn at its measured bond length: bond { value, kind, source, reference, url, retrieved }
 */
export function citeText(what) {
  const head = what.local ? `${what.title}. Molecule Lab ${what.version}, run locally from its source code: ${what.address}.`
    : `${what.title}. Molecule Lab ${what.version}. ${what.address}. Source code: ${REPO}.`;
  const lines = [head];
  if (what.kind === 'pubchem') {
    lines.push(`${what.dim === 2 ? 'Flat drawing' : '3D shape'}: PubChem Identifier: CID ${what.cid}. URL: ${pubchemRecordURL(what.cid, what.dim)}. ${when(what.retrieved, what.retrievedExact)}`);
    if (what.iupac) lines.push(`IUPAC name (as computed by PubChem): ${what.iupac}.`);
    if (what.inchikey) lines.push(`InChIKey: ${what.inchikey}.`);
    lines.push(PUBCHEM_PAPER);
    if (what.dim !== 2) lines.push(PUBCHEM3D_PAPER);
  } else if (what.kind === 'cod') {
    const s = what.source;
    lines.push(`Crystal structure: ${s.authors} (${s.year}). ${s.journal}${s.volume ? ` ${s.volume}` : ''}${s.pages ? `, ${s.pages}` : ''}.${s.doi ? ` doi:${s.doi}` : ''}`);
    lines.push(`Via the Crystallography Open Database, record ${s.cod}: ${COD_URL(s.cod)}.`);
    lines.push(COD_PAPER);
  } else if (what.kind === 'generated') {
    // a shape generated in the browser (0.5.0): how it was made, enough to make it again (the same SMILES and seed)
    const g = what.gen;
    if (g.conf) lines.push(`3D shape generated in the browser from the SMILES ${g.smiles}: conformer ${g.conf.index} of ${g.conf.kept} kept from ${g.conf.requested} requested, OpenChemLib ${g.versions.openchemlib} conformer generator (seed ${g.seed}), each minimised with ${g.forceField} (this one ${g.converged ? 'converged' : 'not converged'}; final energy ${g.energy.toFixed(2)} kcal/mol, ${g.conf.rel.toFixed(2)} kcal/mol above the lowest kept). Duplicates removed below ${g.conf.cutoff} Å heavy-atom RMSD. A stochastic sample, not an exhaustive search; in vacuo.`);
    else lines.push(`3D shape generated in the browser from the SMILES ${g.smiles}: OpenChemLib ${g.versions.openchemlib} conformer generator (seed ${g.seed}), minimised with ${g.forceField} (${g.converged ? 'converged' : 'not converged'}; final energy ${g.energy.toFixed(2)} kcal/mol). One conformer, in vacuo, not a global minimum search.`);
    if (g.from) lines.push(`Generated from the structure of PubChem compound ${g.from.cid}: ${pubchemRecordURL(g.from.cid, 3)}.`);
    lines.push(`OpenChemLib: ${OPENCHEMLIB}.`);
    lines.push(MMFF94S_PAPER);
  } else if (what.kind === 'bond') {
    // a two-atom molecule drawn at its measured bond length (CHEM-1, decision 9): the database it was read from, and the
    // work that database gives as the value's source
    const b = what.bond;
    lines.push(`Bond length ${b.value} Å (${b.kind === 're' ? 'equilibrium, re' : b.kind}): ${b.source}. URL: ${b.url}. Retrieved ${b.retrieved}.`);
    lines.push(`Value from: ${b.reference}.`);
  } else if (what.kind === 'imported') {
    // a structure file opened in this browser (0.6.0): the file is the source; the lab only drew it (and minimised it, when asked)
    const i = what.imported;
    lines.push(i.minimised ? `3D shape: the coordinates of the file ${i.name} (${i.format}), minimised in the browser with ${i.minimised.forceField}, OpenChemLib ${i.minimised.openchemlib} (${i.minimised.converged ? 'converged' : 'not converged'}; final energy ${i.minimised.energy.toFixed(2)} kcal/mol). Cite the file's own source as well.`
      : `3D shape: the coordinates of the file ${i.name} (${i.format}), as given, not minimised. Cite the file's own source; Molecule Lab only drew it.`);
  } else if (what.kind === 'ase') {
    lines.push('Crystal type and cell edge: Ashcroft and Mermin, Solid State Physics (1976), as given in the reference states of ASE, the Atomic Simulation Environment.');
  } else if (what.kind === 'element') {
    lines.push('Element data: PubChem periodic table, https://pubchem.ncbi.nlm.nih.gov/periodic-table/, with atomic weights and isotopes from CIAAW.');
    lines.push(PUBCHEM_PAPER);
  }
  return lines;
}

/**
 * One citation line cut where a phone may wrap it: after each run of / # = ? & . - inside an address (https://, www., doi:),
 * so "compound/" | "2519#" | "section=" | "3D-" | "Conformer", never "compoun" | "d/2519". The pieces join back to the
 * line exactly: the page puts a <wbr> between them, which adds no character to what is copied or selected (BUG-102).
 */
export function addressBreaks(line) {
  const cuts = [];
  for (const m of line.matchAll(/(?:https?:\/\/|www\.|doi:)\S+/g)) {
    for (const r of m[0].matchAll(/[/#=?&.-]+/g)) { const at = m.index + r.index + r[0].length; if (at < m.index + m[0].length) cuts.push(at); }
  }
  return [0, ...cuts].map((at, k) => line.slice(at, cuts[k] ?? line.length));
}

/** The strip of text under a saved picture: name, formula, where the data comes from, and which Molecule Lab drew it. */
export function captionLines({ title, formula, source, version }) {
  return [formula ? `${title} · ${formula}` : title, source, `Molecule Lab ${version}`];
}
