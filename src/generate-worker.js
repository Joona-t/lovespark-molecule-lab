// The generator's own thread (0.5.0): OpenChemLib makes and minimises the shape here, so the page never freezes. The page
// starts this module worker, sends one request at a time and terminates it to cancel (src/app.js, runGenerator).
// Request:  { smiles, seed } or { molfile, seed } (a PubChem shape, for "Generate here": its SMILES is read from it here)
//           0.6.0: { kind: 'conformers', smiles, seed, count }, { kind: 'analyse', molfile } (an imported file's stereo),
//           { kind: 'minimise', molfile } (an imported file's own coordinates, minimised with MMFF94s)
//           0.7.0: { kind: 'draw-smiles', molfile } (the 2D editor's drawing to SMILES), { kind: 'draw-load', smiles }
//           (a SMILES laid out in 2D for the editor); the editor has a worker of its own (src/draw.js)
// Answer:   { ok: true, result } (src/generate.js) or { ok: false, reason } (a refusal, said as it is); 0.7.0: each
//           answer carries the request's id back, when it had one (the editor pairs answers by it, BUG-133)
// Nothing here makes a request except the one for OpenChemLib's own resource file, from this site.
import { register, generate, conformers, analyse, minimiseImported, smilesOfMolfile, smilesOfDrawing, drawingOfSmiles, Refused } from './generate.js';

const ready = fetch(new URL('../vendor/openchemlib/resources.json', import.meta.url))
  .then(r => { if (!r.ok) throw new Error(`OpenChemLib's resource file: status ${r.status}`); return r.text(); })
  .then(register);

self.onmessage = async ({ data }) => {
  try {
    await ready;
    let result;
    if (data.kind === 'conformers') result = conformers({ smiles: data.smiles, seed: data.seed, count: data.count });
    else if (data.kind === 'analyse') result = analyse(data.molfile);
    else if (data.kind === 'minimise') result = minimiseImported({ molfile: data.molfile });
    else if (data.kind === 'draw-smiles') result = smilesOfDrawing(data.molfile);
    else if (data.kind === 'draw-load') result = drawingOfSmiles(data.smiles);
    else {
      const smiles = typeof data.molfile === 'string' ? smilesOfMolfile(data.molfile) : data.smiles;
      result = generate({ smiles, seed: data.seed });
    }
    self.postMessage({ ok: true, result, id: data.id });
  } catch (err) {
    self.postMessage({ ok: false, id: data.id, refused: err instanceof Refused, reason: err instanceof Refused ? err.reason : `The generator stopped with an error: ${String(err?.message || err)}` });
  }
};
