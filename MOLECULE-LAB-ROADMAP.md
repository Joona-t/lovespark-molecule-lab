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

## Principles that stay

- Free, no ads, no data collected, MIT licensed.
- No build step and no new network hosts beyond PubChem.
- Every new view gets a state in `tools/check_layout.py` before it ships.
