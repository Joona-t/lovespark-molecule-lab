# Pre-public checklist

Read in one focused session before the repo goes public. Tick boxes, don't think.

Last updated 2026-12-04 (0.4.0).

## Needs Joona

Decisions and actions only Joona can take. Nothing in 0.4.0 assumes their answers.

- [ ] **PubChem's terms for the element table.** `data/elements.json` starts from the PubChem periodic table. Confirm its terms allow redistributing the derived table, and note the answer and its source in `CREDITS.md`.
- [ ] **The mascot's licence.** The pages say only "LoveSpark's own artwork by Joona" and state no licence. Decide whether Sparky is MIT with the code, under its own terms, or all rights reserved, and say so in `CREDITS.md`.
- [ ] **A Zenodo DOI.** Once the repository is public, connect it to Zenodo (an account action) so each release gets a DOI; add the DOI to `CITATION.cff`.
- [ ] **Think-aloud sessions** with four to six learners per level.
- [ ] **Real screen readers and real phones**: VoiceOver on a Mac and an iPhone, NVDA or JAWS on Windows, TalkBack on Android, and Windows High Contrast itself.
- [ ] **Private vulnerability reporting.** `SECURITY.md` points to GitHub's private reporting on the Security tab; it must be switched on in the repository's settings once it is public.
- [ ] **The Firefox smoke run.** Firefox could not start in the sandbox where 0.4.0 was checked, so it has no result. Run `python3.13 tools/check_layout.py --smoke --browser firefox` in an ordinary terminal (or read the "Firefox and WebKit smoke" job in CI) and fix what it finds before saying the page works in Firefox.
- [ ] **A host of its own.** Browser storage belongs to the origin: on a GitHub Pages project page (`<account>.github.io/lovespark-molecule-lab/`) every other project page of the account can read and change Your lookups and the Built-in only choice (`PRIVACY.md` says so). Host Molecule Lab on an origin of its own (a custom domain, or a dedicated host) before promising that what it keeps is its alone, then narrow the "A shared host" paragraph in `PRIVACY.md`.
- [ ] **Disk space on this MacBook**: about 12 GiB free during the 0.4.0 work, under the 30 GB floor (outside this repository's work, so not cleaned here).

## Licences and data terms

- [ ] Confirm PubChem's data-use terms allow redistributing the bundled structures in `data/library.json` (40 computed 3D conformers) and the element table in `data/elements.json`. Note the answer and its source in `CREDITS.md`.
- [ ] Confirm ASE's licence position for the reference values copied into `tools/ase_reference_states.json` (ASE is LGPL; are plain numeric reference values covered?). Note the answer in `CREDITS.md`.
- [x] ASE's source credits these values to Ashcroft and Mermin (comment above `reference_states` in `ase/data/__init__.py`, read 2026-12-04); `CREDITS.md` updated.
- [ ] **The COD records' notices.** 16 of the 18 records committed whole in `tools/cache/cod-*.cif` (the ones COD took from the American Mineralogist Crystal Structure Database and IUCr Journals) say "The file may be used within the scientific community so long as proper attribution is given to the journal article from which the data were obtained."; the other two say their data "have been placed in the public domain by the contributors". `CREDITS.md` and the page name each record's article. Decide whether a public repository and a page for learners count as use "within the scientific community", or whether to keep only the derived cells (`tools/reference/crystals.json`) and fetch the files at build time.
- [x] Every font in `fonts/` has its family's OFL text beside it, with its copyright line and Reserved Font Name; subsets that would claim a reserved name are renamed (`fonts/SOURCES.md`, 0.4.0).
- [ ] `vendor/THREE-LICENSE` is present and matches the vendored version (0.187.0).

## Repo hygiene

- [ ] Run the public-repo path grep from the repo root. It must print nothing. (The brackets match the same paths but keep the pattern from matching this line.)
  ```sh
  grep -rnE '/User[s]/[^/]+/|/hom[e]/[^/]+/|claude-[0-9]+|scratch-workspace[s]' . --exclude-dir=.git --exclude-dir=vendor
  ```
- [ ] Before the first push: `git diff origin/HEAD...HEAD | grep -nE '/User[s]/[^/]+/|/hom[e]/[^/]+/|claude-[0-9]+|scratch-workspace[s]'` is empty.
- [ ] Commit identity is the GitHub noreply address.
- [ ] `README.md`, `LICENSE`, `CREDITS.md`, `BUGS_AND_ITERATIONS.md`, `CHANGELOG.md`, `CITATION.cff`, `SECURITY.md`, `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` are present and current (`tools/check_docs.py` checks the facts it can).

## Checks

- [ ] `tools/gates.sh`: ends `GATES OK: 11 of 11 passed`. It runs the unit tests, the offline rebuild diff, the vendor checksums, the local-path search, the docs check (`DOCS OK`), the full layout check (`LAYOUT OK: 0 problems`), the Firefox and WebKit smoke runs, both injected-defect runs (`INJECT 1 OK`, `INJECT 2 OK`) and the mutation gate (`MUTANTS OK`).
- [ ] The same gates pass in CI (`.github/workflows/check.yml`) on the first push.
- [ ] Look at the screenshots from `--shots` in a light theme and in Neon Usagi, at 1440 and 390 px.
- [ ] Open the page with `./start.sh` in Chrome, Firefox and Safari. Try `C2H6O`, `Ca(OH)2`, `CuSO4·5H2O`, `caffeine`, `iron`, and a typo.
- [ ] Try it with the network off: built-ins and earlier lookups still work.
- [ ] Keyboard only: search, chips, viewer keys, periodic table arrows, theme and font menus.

## Hosting

- [ ] Decide where it is hosted (GitHub Pages is the plain choice: static files, no build).
- [ ] The Content Security Policy still allows only the page itself and PubChem once hosted.
