// Is what was typed in the search box a SMILES string? Pure (no DOM, no OpenChemLib), so tests/generate.test.mjs runs it.
//
// The rule (README, "How the search box reads what you type"):
//   1. An element's symbol or name, or an atomic number, is that element (as before 0.5.0).
//   2. Text that is not valid SMILES syntax is a formula or a name (as before).
//   3. Valid SMILES that carries a mark no formula has is SMILES: a bond sign (= # $ / \), a stereo mark (@), a ring
//      number (C1CC1), a branch in brackets (CC(C)C), an atom in square brackets ([NH4+]), an aromatic atom in lower case
//      next to a digit or another atom (c1ccccc1), a dot between pieces, or the same atom written twice in a row (CCO):
//      formulas count atoms with numbers, they do not repeat a symbol.
//   4. Anything else that is valid SMILES (CO, NO, CN, OCO) is also a formula: it is read as a formula, and the message
//      offers the SMILES reading with one button. A word of only letters with a lower-case letter in it ("bob", "noon")
//      is a name, never SMILES.

const ORGANIC = ['Cl', 'Br', 'B', 'C', 'N', 'O', 'P', 'S', 'F', 'I'];
const AROMATIC = ['b', 'c', 'n', 'o', 'p', 's'];
const BRACKET = /^\[(\d{1,3})?([A-Z][a-z]?|se|as|te|b|c|n|o|p|s)(@@?)?(H\d?)?([+-]\d{0,2}|\+\+|--)?(:\d{1,4})?\]/;

/**
 * Tokens of a SMILES string, or null when it is not valid SMILES syntax: atoms, bonds, branches and ring closures in the
 * order of the grammar (OpenSMILES), with ring numbers paired and brackets balanced. Valences and aromaticity are not
 * checked here: OpenChemLib does that, and says so when it refuses.
 */
export function smilesTokens(text) {
  const s = String(text);
  if (!s || s.length > 400 || /\s/.test(s)) return null;
  const out = [], open = new Set();
  let i = 0, depth = 0, prev = null;                               // prev: kind of the last token
  while (i < s.length) {
    const rest = s.slice(i);
    let m;
    if ((m = BRACKET.exec(rest))) { out.push({ kind: 'atom', text: m[0], bracket: true }); i += m[0].length; prev = 'atom'; continue; }
    const org = ORGANIC.find(a => rest.startsWith(a));
    if (org) { out.push({ kind: 'atom', text: org }); i += org.length; prev = 'atom'; continue; }
    if (AROMATIC.includes(s[i])) { out.push({ kind: 'atom', text: s[i], aromatic: true }); i++; prev = 'atom'; continue; }
    if ('-=#$:/\\'.includes(s[i])) { if (prev !== 'atom' && prev !== 'ring' && prev !== 'open' && prev !== 'close') return null; out.push({ kind: 'bond', text: s[i] }); i++; prev = 'bond'; continue; }
    if (s[i] === '(') { if (prev !== 'atom' && prev !== 'ring' && prev !== 'close') return null; depth++; out.push({ kind: 'open' }); i++; prev = 'open'; continue; }
    if (s[i] === ')') { if (!depth || prev === 'open' || prev === 'bond') return null; depth--; out.push({ kind: 'close' }); i++; prev = 'close'; continue; }
    if (s[i] === '.') { if (prev !== 'atom' && prev !== 'ring' && prev !== 'close') return null; if (depth) return null; out.push({ kind: 'dot' }); i++; prev = 'dot'; continue; }
    if ((m = /^(\d|%\d\d)/.exec(rest))) {
      if (prev !== 'atom' && prev !== 'ring' && prev !== 'bond') return null;
      const n = m[0];
      if (open.has(n)) open.delete(n); else open.add(n);
      out.push({ kind: 'ring', text: n }); i += n.length; prev = 'ring'; continue;
    }
    return null;
  }
  if (depth || open.size || !out.length || prev === 'bond' || prev === 'dot' || out[0].kind !== 'atom') return null;
  return out;
}

/** Is this valid SMILES that no formula could be? (rule 3 above) */
export function plainlySmiles(tokens) {
  if (!tokens) return false;
  return tokens.some((t, k) => t.kind === 'bond' || t.kind === 'ring' || t.kind === 'open' || t.kind === 'dot' || t.bracket
    || (t.aromatic && tokens.length > 1)
    || (k > 0 && t.kind === 'atom' && tokens[k - 1].kind === 'atom' && tokens[k - 1].text === t.text));
}

/**
 * How the search box reads text: 'smiles' (rule 3), 'either' (rule 4: valid SMILES that is also read as a formula) or
 * 'not' (rule 2, or a word with a lower-case letter: a name). Element symbols and names are decided before this.
 */
export function smilesReading(text) {
  const t = String(text).trim();
  // letters only with a lower-case letter: a name, unless every lower-case letter belongs to Cl or Br (ClCCl, BrCBr)
  if (/^[A-Za-z]+$/.test(t) && /[a-z]/.test(t.replace(/Cl|Br/g, ''))) return 'not';
  const tokens = smilesTokens(t);
  if (!tokens) return 'not';
  return plainlySmiles(tokens) ? 'smiles' : 'either';
}

/** The seed a link may carry: a whole number from 0 to 2^31 - 1 (anything else is dropped). */
export const SEED_DEFAULT = 42;
export const validSeed = v => (/^\d{1,10}$/.test(String(v)) && +v <= 2147483647 ? +v : null);
