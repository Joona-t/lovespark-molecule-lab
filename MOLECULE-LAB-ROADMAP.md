# Molecule Lab roadmap

Read weeks after launch, when choosing what to build next. Last updated 2026-12-04.

Everything below is a proposal. Nothing here is promised, and Joona decides the order.

## Proposals

### 1. Crystal views for the elements without one

43 of the 118 elements have no "pure element" view: 23 with nothing known about the solid, 18 with a crystal type the lab does not draw yet, caesium (no record whose cell matches its density) and mercury, a liquid. Since 0.2.0 any published cell can be drawn (graphite, selenium, tellurium, α-lanthanum and quartz already are), so a first step is COD records for the common complex structures (for example the rhombohedral and orthorhombic ones). The data would come from a cited crystallographic source and go through `tools/build_data.py`.

- **Done when:** the remaining elements show a structure or a clear reason, and the layout check covers one of each new type.

### 2. More lattice types for common salts

Today 8 salts have lattice data (rock salt, caesium chloride and zinc blende types). Others are drawn flat from PubChem. Candidates: fluorite (CaF2), rutile (TiO2), wurtzite (ZnO), perovskite (CaTiO3), calcite.

- **Done when:** each new type has a cited cell edge, a unit test of its nearest-neighbour count, and a state in the layout check.

### 3. Charges and ions in formulas

`parseFormula` refuses `+` and `-` today. Accept charges such as `SO4^2-` or `NH4+`, and search PubChem with the charge.

- **Done when:** the unit tests cover charged formulas and their mistakes, and a charged search shows the ion.

### 4. A reaction view

Type `2H2 + O2 -> 2H2O`, check that it balances, and show the molecules on each side.

- **Done when:** a balanced and an unbalanced equation each give the right message, and the layout check covers both.

### 5. SparkyBridge

Let Sparky, the LoveSpark knowledge hub, record what was looked up, so a lookup here can become a note there. Local only, opt-in, against Sparky's schema (v002+), with no account.

- **Done when:** a lookup can be sent to Sparky, and nothing is sent when the option is off.

## Deferred from the pre-public audit, with the reason

From `docs/AUDIT-2026-12-04.md` (sections 3 and 6). Each was left out of 0.4.0 on purpose.

- **A Zenodo DOI** (C12): needs the repository public and a Zenodo account action, which are Joona's. `CITATION.cff` is ready for it.
- **Think-aloud sessions with learners**, four to six per level (audit section 6): need people; the most valuable thing not yet tested.
- **Real screen readers, real phones and Windows High Contrast** (audit section 6): cannot be run from a headless check; `ACCESSIBILITY.md` lists them as not tested.
- **Picking an atom on the picture** (B23): the Bonds and angles table and the numbered labels name every atom; picking needs its own design for keyboard and screen-reader use, so that it adds nothing a mouse alone can reach.
- **Isomers side by side** (B24): a new view, with its own layout at every width; Full screen and Save picture shipped.
- **Embed mode and a teacher task sheet** (C23): new features; the evidence for them is single studies.
- **A comparison view beside the Bohr picture** (audit section 6): same reason.
- **The dark theme chosen from the system's colour scheme** (B26): it changes the default look, which is Joona's call.
- **Exact browser minimum versions**: the page states what it needs (JavaScript modules, WebGL 2) and is checked only in Playwright's current Chromium and WebKit (Firefox is in the gates but has not yet run to the end). Testing older versions would need those browsers.
- **Firefox and WebKit in the full matrix**: today WebKit runs a smoke pass, and Firefox's smoke pass waits on a machine where it starts (every state, one theme, font and size). The full matrix in three engines would triple the check's time.

## Principles that stay

- Free, no ads, no data collected, MIT licensed.
- No build step and no new network hosts beyond PubChem.
- Every new view gets a state in `tools/check_layout.py` before it ships.
