// The generator's own thread (0.5.0): OpenChemLib makes and minimises the shape here, so the page never freezes. The page
// starts this module worker, sends one request at a time and terminates it to cancel (src/app.js, runGenerator).
// Request:  { smiles, seed } or { molfile, seed } (a PubChem shape, for "Generate here": its SMILES is read from it here)
// Answer:   { ok: true, result } (src/generate.js, generate()) or { ok: false, reason } (a refusal, said as it is)
// Nothing here makes a request except the one for OpenChemLib's own resource file, from this site.
import { register, generate, smilesOfMolfile, Refused } from './generate.js';

const ready = fetch(new URL('../vendor/openchemlib/resources.json', import.meta.url))
  .then(r => { if (!r.ok) throw new Error(`OpenChemLib's resource file: status ${r.status}`); return r.text(); })
  .then(register);

self.onmessage = async ({ data }) => {
  try {
    await ready;
    const smiles = typeof data.molfile === 'string' ? smilesOfMolfile(data.molfile) : data.smiles;
    self.postMessage({ ok: true, result: generate({ smiles, seed: data.seed }) });
  } catch (err) {
    self.postMessage({ ok: false, refused: err instanceof Refused, reason: err instanceof Refused ? err.reason : `The generator stopped with an error: ${String(err?.message || err)}` });
  }
};
