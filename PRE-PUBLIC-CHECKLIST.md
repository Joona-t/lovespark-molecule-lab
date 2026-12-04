# Pre-public checklist

Read in one focused session before the repo goes public. Tick boxes, don't think.

Last updated 2026-12-04.

## Licences and data terms

- [ ] Confirm PubChem's data-use terms allow redistributing the bundled structures in `data/library.json` (40 computed 3D conformers) and the element table in `data/elements.json`. Note the answer and its source in `CREDITS.md`.
- [ ] Confirm ASE's licence position for the reference values copied into `tools/ase_reference_states.json` (ASE is LGPL; are plain numeric reference values covered?). Note the answer in `CREDITS.md`.
- [x] ASE's source credits these values to Ashcroft and Mermin (comment above `reference_states` in `ase/data/__init__.py`, read 2026-12-04); `CREDITS.md` updated.
- [ ] Wikipedia attribution for the lattice table: the article "Lattice constant", its table of lattice constants at 300 K, the date fetched, and the CC BY-SA 4.0 licence named in `CREDITS.md`.
- [ ] Every font in `fonts/` has its OFL copyright line, and no line names a font that is not shipped.
- [ ] `vendor/THREE-LICENSE` is present and matches the vendored version (0.187.0).

## Repo hygiene

- [ ] Run the public-repo path grep from the repo root. It must print nothing. (The brackets match the same paths but keep the pattern from matching this line.)
  ```sh
  grep -rnE '/User[s]/[^/]+/|/hom[e]/[^/]+/|claude-[0-9]+|scratch-workspace[s]' . --exclude-dir=.git --exclude-dir=vendor
  ```
- [ ] Before the first push: `git diff origin/HEAD...HEAD | grep -nE '/User[s]/[^/]+/|/hom[e]/[^/]+/|claude-[0-9]+|scratch-workspace[s]'` is empty.
- [ ] Commit identity is the GitHub noreply address.
- [ ] `README.md`, `LICENSE`, `CREDITS.md` and `BUGS_AND_ITERATIONS.md` are present and current.

## Checks

- [ ] `tools/gates.sh`: ends `GATES OK: 8 of 8 passed`. It runs the unit tests, the offline rebuild diff, the vendor checksums, the local-path search, the full layout check (`LAYOUT OK: 0 problems`), both injected-defect runs (`INJECT 1 OK`, `INJECT 2 OK`) and the mutation gate (`MUTANTS OK`).
- [ ] The same gates pass in CI (`.github/workflows/check.yml`) on the first push.
- [ ] Look at the screenshots from `--shots` in a light theme and in Neon Usagi, at 1440 and 390 px.
- [ ] Open the page with `./start.sh` in Chrome, Firefox and Safari. Try `C2H6O`, `Ca(OH)2`, `CuSO4·5H2O`, `caffeine`, `iron`, and a typo.
- [ ] Try it with the network off: built-ins and earlier lookups still work.
- [ ] Keyboard only: search, chips, viewer keys, periodic table arrows, theme and font menus.

## Hosting

- [ ] Decide where it is hosted (GitHub Pages is the plain choice: static files, no build).
- [ ] The Content Security Policy still allows only the page itself and PubChem once hosted.
