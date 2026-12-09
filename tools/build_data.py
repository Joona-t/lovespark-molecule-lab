#!/usr/bin/env python3
"""Build data/elements.json, data/library.json and data/lattices.json from their sources.

    python3 tools/build_data.py            # fetch what tools/cache/ lacks from PubChem (0.35 s apart) and write data/
    python3 tools/build_data.py --offline  # rebuild from tools/cache/ and tools/reference/ only (no network)

Every cached file is listed in tools/cache/MANIFEST.json with its source URL, its sha256 and the day it was retrieved.
A cached file whose sha256 differs from the manifest stops the build. The values read from other sources are in
tools/reference/*.json, written by tools/fetch_reference.py with the URL, citation, retrieval day and sha256 of the page
each was read from. The "built" stamp in data/*.json is the latest retrieval day of the files this build read, so the
same inputs always give byte-identical data, on any day, in any time zone.

Sources (see CREDITS.md):
  elements    PubChem periodic table, https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON, corrected from:
              atomic weights and isotopes  CIAAW 2024 (tools/reference/atomic_weights.json, isotopes.json)
              lawrencium's configuration   NIST ASD (configurations.json)
              colours                      Jmol (colours.json)
              discovery years, phase facts Wikipedia, LANL, ITS-90 (discovery.json, phase_notes.json)
              crystal classes              Wikipedia "Periodic table (crystal structure)" (structure_classes.json)
              element order for formulas   IUPAC Red Book 2005, Table VI (element_sequence.json)
  crystals    COD records (tools/cache/cod-<id>.cif, each with the notice COD puts in it; chosen by the rule in
              tools/reference/crystals.json), and
              ASE reference_states (Ashcroft & Mermin, tools/ase_reference_states.json) where the drawn cell's density
              is within 3% of the listed density
  ion sizes   Shannon 1976, via the Imperial College database (ionic_radii.json)
  molecules   PubChem computed 3D conformers, PUG REST .../compound/name/<name>/SDF?record_type=3d, and for all of them
              together one property request, .../compound/cid/<cid,cid,...>/property/IUPACName,InChIKey/JSON;
              H2 and F2, which have no PubChem 3D record, at the experimental bond length NIST CCCBDB gives
              (tools/reference/geometry.json, from Huber and Herzberg 1979)
  version     data/version.json: package.json's version and the "built" stamp, shown in the page's footer, and the
              repository's address from package.json (the citation's address when the page is run locally)

Only the standard library is used. PubChem asks for at most 5 requests a second; this script stays under 3.
"""
import hashlib, json, math, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crystal  # noqa: E402  (tools/crystal.py: CIF reading and cell maths, shared with fetch_reference.py)

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / "cache"
REF = ROOT / "tools" / "reference"
MANIFEST = CACHE / "MANIFEST.json"
DATA = ROOT / "data"
OFFLINE = "--offline" in sys.argv
PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug"

# name shown in the app -> name asked of PubChem (None = same), and the formula as a chemist writes it (checked against
# the atoms in the build). Organic compounds are written in Hill order, which is how their molecular formulas are written.
# Order is the order of the quick-pick chips.
LIBRARY = [
    ("water", None, "H2O"), ("carbon dioxide", None, "CO2"), ("oxygen", None, "O2"), ("hydrogen", None, "H2"),
    ("nitrogen", None, "N2"), ("methane", None, "CH4"), ("ammonia", None, "NH3"), ("hydrogen peroxide", None, "H2O2"),
    ("ozone", None, "O3"), ("carbon monoxide", None, "CO"), ("hydrogen chloride", None, "HCl"), ("ethanol", None, "C2H6O"),
    ("methanol", None, "CH4O"), ("acetic acid", None, "C2H4O2"), ("glucose", "D-glucose", "C6H12O6"),
    ("fructose", "D-fructose", "C6H12O6"), ("sucrose", None, "C12H22O11"), ("caffeine", None, "C8H10N4O2"),
    ("aspirin", None, "C9H8O4"), ("vitamin C", "ascorbic acid", "C6H8O6"), ("citric acid", None, "C6H8O7"),
    ("ethane", None, "C2H6"), ("propane", None, "C3H8"), ("butane", None, "C4H10"), ("octane", None, "C8H18"),
    ("ethene", "ethylene", "C2H4"), ("ethyne", "acetylene", "C2H2"), ("benzene", None, "C6H6"), ("acetone", None, "C3H6O"),
    ("urea", None, "CH4N2O"), ("glycine", None, "C2H5NO2"), ("sulfuric acid", None, "H2SO4"), ("nitric acid", None, "HNO3"),
    ("carbonic acid", None, "H2CO3"), ("sulfur dioxide", None, "SO2"), ("hydrogen sulfide", None, "H2S"),
    ("fluorine", None, "F2"), ("chlorine", None, "Cl2"), ("bromine", None, "Br2"), ("iodine", None, "I2"),
    ("sulfur (S8 ring)", "octasulfur", "S8"), ("white phosphorus (P4)", "tetraphosphorus", "P4"),
]
# elements whose everyday form is a small molecule -> library key
ELEMENT_MOLECULES = {"H": "hydrogen", "N": "nitrogen", "O": "oxygen", "F": "fluorine", "Cl": "chlorine", "Br": "bromine",
                     "I": "iodine", "S": "sulfur (S8 ring)", "P": "white phosphorus (P4)"}
EXPECT_ATOMS = {"hydrogen": 2, "nitrogen": 2, "oxygen": 2, "fluorine": 2, "chlorine": 2, "bromine": 2, "iodine": 2,
                "sulfur (S8 ring)": 8, "white phosphorus (P4)": 4, "water": 3, "carbon dioxide": 3, "methane": 5,
                "glucose": 24, "caffeine": 24, "benzene": 12}

# Ionic and network solids: no single molecule, so the app builds the crystal. The cell edge comes from the COD record
# that tools/fetch_reference.py chose (tools/reference/crystals.json); the ion sizes from Shannon's table for the
# coordination number of the structure (6 rock salt, 8 caesium chloride, 4 zinc blende).
LATTICES = [
    {"key": "sodium chloride", "formula": "NaCl", "type": "rocksalt", "ions": ["Na", "Cl"], "charges": [1, -1], "ionNames": ["sodium", "chloride"],
     "names": ["sodium chloride", "table salt", "salt", "nacl", "halite"]},
    {"key": "potassium chloride", "formula": "KCl", "type": "rocksalt", "ions": ["K", "Cl"], "charges": [1, -1], "ionNames": ["potassium", "chloride"],
     "names": ["potassium chloride", "kcl", "sylvite"]},
    {"key": "lithium fluoride", "formula": "LiF", "type": "rocksalt", "ions": ["Li", "F"], "charges": [1, -1], "ionNames": ["lithium", "fluoride"],
     "names": ["lithium fluoride", "lif"]},
    {"key": "sodium fluoride", "formula": "NaF", "type": "rocksalt", "ions": ["Na", "F"], "charges": [1, -1], "ionNames": ["sodium", "fluoride"],
     "names": ["sodium fluoride", "naf"]},
    {"key": "potassium bromide", "formula": "KBr", "type": "rocksalt", "ions": ["K", "Br"], "charges": [1, -1], "ionNames": ["potassium", "bromide"],
     "names": ["potassium bromide", "kbr"]},
    {"key": "magnesium oxide", "formula": "MgO", "type": "rocksalt", "ions": ["Mg", "O"], "charges": [2, -2], "ionNames": ["magnesium", "oxide"],
     "names": ["magnesium oxide", "mgo", "magnesia", "periclase"]},
    {"key": "caesium chloride", "formula": "CsCl", "type": "cscl", "ions": ["Cs", "Cl"], "charges": [1, -1], "ionNames": ["caesium", "chloride"],
     "names": ["caesium chloride", "cesium chloride", "cscl"]},
    {"key": "zinc sulfide", "formula": "ZnS", "type": "zincblende", "ions": ["Zn", "S"], "charges": [2, -2], "ionNames": ["zinc", "sulfide"],
     "names": ["zinc sulfide", "zns", "zinc blende", "sphalerite"]},
    {"key": "diamond", "formula": "C", "type": "diamond", "ions": ["C"], "charges": [0], "names": ["diamond"]},
    {"key": "graphite", "formula": "C", "type": "cell", "ions": ["C"], "charges": [0], "names": ["graphite"], "pairs": [["C", "C"]], "complete": ["C"]},
    {"key": "quartz", "formula": "SiO2", "type": "cell", "ions": ["Si", "O"], "charges": [0, 0], "pairs": [["Si", "O"]], "complete": ["Si"],
     "names": ["quartz", "alpha quartz", "α-quartz", "silica", "silicon dioxide"]},
]
CN = {"rocksalt": "VI", "cscl": "VIII", "zincblende": "IV"}       # coordination number of each ion in the structure
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12}
# element crystals drawn from a COD cell (crystals.json keys) rather than from a structure type
ELEMENT_CELLS = {"C": "graphite", "Se": "Se", "Te": "Te", "La": "La", "Pr": "Pr", "Nd": "Nd"}
# bonds in a cell crystal: atoms closer than this many times the shortest distance between the paired species
CUTOFF = 1.15
NOBLE = {"He": 2, "Ne": 10, "Ar": 18, "Kr": 36, "Xe": 54, "Rn": 86}
# ideal-gas molar volume at 0 degC and 101.325 kPa, from exact SI constants (R = N_A k, 2019 SI), in litres
MOLAR_VOLUME = 6.02214076e23 * 1.380649e-23 * 273.15 / 101325 * 1000


def load_manifest():
    return json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"files": {}}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def retrieved(entry):
    """The day a cached file was fetched: exact for files fetched by this script, an upper bound for older ones."""
    return entry.get("retrieved") or entry["retrieved_on_or_before"]


USED = []                                                         # retrieval days of the files this build read


def get(url, cache_name):
    """Fetch url, keeping a copy in tools/cache so a rebuild needs no network. Returns text, or None on HTTP 404."""
    f = CACHE / cache_name
    if f.exists():
        entry = MANIFEST_DATA["files"].get(cache_name)
        if entry is None:
            sys.exit(f"{cache_name} is in tools/cache but not in MANIFEST.json: add its URL, sha256 and retrieval day")
        if entry["sha256"] != sha256(f):
            sys.exit(f"{cache_name} does not match its sha256 in MANIFEST.json: it changed after it was retrieved")
        USED.append(retrieved(entry))
        t = f.read_text()
        return None if t == "404" else t
    if OFFLINE:
        sys.exit(f"offline and not cached: {cache_name}")
    time.sleep(0.35)
    req = urllib.request.Request(url, headers={"User-Agent": "molecule-lab-data-build/0.4"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            t = r.read().decode()
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        t = None
    CACHE.mkdir(parents=True, exist_ok=True)
    f.write_text(t if t is not None else "404")
    day = time.strftime("%Y-%m-%d", time.gmtime())                  # UTC: the same day wherever the build runs
    MANIFEST_DATA["files"][cache_name] = {"url": url, "sha256": sha256(f), "retrieved": day}
    MANIFEST.write_text(json.dumps(MANIFEST_DATA, indent=1, sort_keys=True) + "\n")
    USED.append(day)
    return t


def reference(name):
    """A derived file from tools/reference/, with every source it was read from counted toward the build stamp."""
    d = json.loads((REF / f"{name}.json").read_text())
    for s in d.get("sources", {}).values():
        USED.append(s["retrieved"])
    return d


def parse_sdf(text):
    """V2000 molfile block -> (atoms [[symbol, x, y, z]], bonds [[i, j, order]] zero-based, cid or None, extras).
    extras: {"charges": [[i, q]], "isotopes": [[i, A]], "radicals": [[i, r]]} from the M  CHG, M  ISO and M  RAD lines,
    read the same way as parseSDF in src/chem.js, so a built-in and a fetched record of the same compound say the same."""
    lines = text.splitlines()
    counts = lines[3]
    na, nb = int(counts[0:3]), int(counts[3:6])
    atoms = []
    for ln in lines[4:4 + na]:
        atoms.append([ln[31:34].strip(), round(float(ln[0:10]), 4), round(float(ln[10:20]), 4), round(float(ln[20:30]), 4)])
    bonds = []
    for ln in lines[4 + na:4 + na + nb]:
        bonds.append([int(ln[0:3]) - 1, int(ln[3:6]) - 1, int(ln[6:9])])
    extras = {}
    for ln in lines[4 + na + nb:]:
        if ln.startswith("M  END"):
            break
        key = {"M  CHG": "charges", "M  ISO": "isotopes", "M  RAD": "radicals"}.get(ln[:6])
        if not key:
            continue
        t = [int(x) for x in ln[9:].split()]
        for k in range(0, len(t) - 1, 2):
            if 1 <= t[k] <= na and t[k + 1]:
                extras.setdefault(key, []).append([t[k] - 1, t[k + 1]])
    m = re.search(r"> <PUBCHEM_COMPOUND_CID>\n(\d+)", text)
    return atoms, bonds, int(m.group(1)) if m else None, extras


def counts_of(formula):
    """'H2SO4' -> {'H': 2, 'S': 1, 'O': 4} (no brackets: the library formulas have none)."""
    out = {}
    for sym, n in re.findall(r"([A-Z][a-z]?)(\d*)", formula):
        out[sym] = out.get(sym, 0) + int(n or 1)
    return out


# ------------------------------------------------------------------ configurations
SUBSHELL = re.compile(r"(\d)([spdfg])(\d+)")


def normal_config(config):
    """One written form for every element: the noble-gas core, a space, then the subshells in filling (Madelung) order,
    lowest n + l first and lower n first within it, one space apart: '[Ar]4s2 3d6' and '[Rn] 5f12 7s2' alike become
    '[Ar] 4s2 3d6' and '[Rn] 7s2 5f12'. Returns (text, note) where note is 'calculated', 'predicted' or None."""
    note = next((w for w in ("calculated", "predicted") if f"({w})" in config), None)
    config = re.sub(r"\((calculated|predicted)\)", "", config).strip()
    core = re.match(r"\[(\w+)\]", config)
    parts = SUBSHELL.findall(config)
    assert re.sub(r"\[\w+\]|\d[spdfg]\d+|\s", "", config) == "", f"configuration {config!r} has something else in it"
    order = sorted(parts, key=lambda p: (int(p[0]) + "spdfg".index(p[1]), int(p[0])))
    text = " ".join(([f"[{core.group(1)}]"] if core else []) + [f"{n}{l}{e}" for n, l, e in order])
    return text, note


def shells_of(config):
    """'[Ar] 4s2 3d6' -> [2, 8, 14, 2] (electrons per shell n = 1, 2, 3, ...)."""
    shells = [0] * 7
    m = re.match(r"\[(\w+)\]", config)
    if m:
        for i, n in enumerate(shells_of(ELEMENT_CONFIG[m.group(1)])):
            shells[i] = n
    for n, _l, e in SUBSHELL.findall(config[m.end():] if m else config):
        shells[int(n) - 1] += int(e)
    while shells and shells[-1] == 0:
        shells.pop()
    return shells


def position(z):
    """Atomic number -> (row, column) on the 18-column table; the f block sits on rows 9 and 10, columns 3 to 17."""
    if z <= 2:
        return 1, (1 if z == 1 else 18)
    if z <= 10:
        return 2, (z - 2 if z <= 4 else z + 8)
    if z <= 18:
        return 3, (z - 10 if z <= 12 else z)
    if z <= 36:
        return 4, z - 18
    if z <= 54:
        return 5, z - 36
    if z <= 86:
        if z <= 56:
            return 6, z - 54
        if z <= 71:
            return 9, z - 54
        return 6, z - 68
    if z <= 88:
        return 7, z - 86
    if z <= 103:
        return 10, z - 86
    return 7, z - 100


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def decimals(text):
    return len(text.split(".")[1]) if "." in text else 0


# ------------------------------------------------------------------ crystals
def cod_cell(key, crystals):
    """A COD record chosen by fetch_reference.py -> (cif dict, atoms of one cell, source facts for the page)."""
    c = crystals["crystals"][key]
    assert c.get("cod"), f"{key}: no COD record was chosen ({c.get('why')})"
    name = f"cod-{c['cod']}.cif"
    text = get(c["url"], name)
    assert sha256(CACHE / name) == c["cifSha256"], f"{name} is not the record crystals.json was written from"
    cif = crystal.read_cif(text)
    src = {"cod": c["cod"], "authors": c["authors"], "year": c["year"], "journal": c["journal"], "volume": c.get("volume"),
           "pages": "-".join(p for p in (c.get("firstpage"), c.get("lastpage")) if p), "doi": c.get("doi"),
           "title": c.get("title"), "temperature": c.get("temperature"), "why": c["why"]}
    return c, cif, crystal.expand(cif), src


def edge(text):
    """'5.6393(7)' -> ('5.6393', 5.6393): the edge as the record writes it (trailing zeros kept) and as a number."""
    t = re.sub(r"\(\d+\)$", "", text)
    return t, float(t)


def cell_spec(key, crystals, weights, pairs, complete=()):
    """A crystal drawn from its published cell: lengths, angles, every atom of one cell, the bond rule and the density."""
    c, cif, atoms, src = cod_cell(key, crystals)
    cell = cif["cell"]
    m = crystal.matrix(cell)
    cart = lambda p: [sum(p[k] * m[k][i] for k in range(3)) for i in range(3)]
    # the shortest distance between each bonded pair of species, over this cell and its neighbours
    short = {}
    for el1, *f1 in atoms:
        for el2, *f2 in atoms:
            pair = tuple(sorted((el1, el2)))
            if list(pair) not in [sorted(p) for p in pairs]:
                continue
            for d in [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)]:
                q = cart([f2[n] + d[n] - f1[n] for n in range(3)])
                r = math.sqrt(sum(v * v for v in q))
                if r > 1e-6:
                    short[pair] = min(short.get(pair, 9e9), r)
    a_text, _ = edge(c["a"])
    c_text, _ = edge(c["c"])
    mass = sum(weights[el] for el, *_ in atoms)
    rho = crystal.density(mass, crystal.cell_volume(cell))
    return {"type": "cell", "a": a_text, "c": c_text,
            "cell": {k: cell[k] for k in ("a", "b", "c", "alpha", "beta", "gamma")},
            "sites": [[el, round(x, 6), round(y, 6), round(z, 6)] for el, x, y, z in atoms],
            "pairs": [[p[0], p[1], round(short[tuple(sorted(p))] * CUTOFF, 4)] for p in pairs],
            "complete": list(complete), "nn": round(min(short.values()), 4), "density": round(rho, 4), "source": src}


def coordination(spec):
    """For the build's checks: the number of bonded neighbours of each atom of one cell, by element (min, max)."""
    m = crystal.matrix(spec["cell"])
    cart = lambda p: [sum(p[k] * m[k][i] for k in range(3)) for i in range(3)]
    out = {}
    for el1, *f1 in spec["sites"]:
        n = 0
        for el2, *f2 in spec["sites"]:
            lim = next((p[2] for p in spec["pairs"] if sorted(p[:2]) == sorted([el1, el2])), None)
            if lim is None:
                continue
            for d in [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)]:
                q = cart([f2[k] + d[k] - f1[k] for k in range(3)])
                r = math.sqrt(sum(v * v for v in q))
                if 1e-6 < r <= lim:
                    n += 1
        lo, hi = out.get(el1, (99, 0))
        out[el1] = (min(lo, n), max(hi, n))
    return out


def ionic_radius(radii, el, charge, cn):
    """Shannon's ionic radius for this ion at this coordination number, or at the nearest one Shannon lists."""
    key = f"{el}{'+' if charge > 0 else '-'}{abs(charge) if abs(charge) > 1 else ''}"
    rows = radii["ions"][key]["rows"]
    want = ROMAN[cn]
    row = min(rows, key=lambda r: (abs(ROMAN[r["cn"]] - want), ROMAN[r["cn"]]))
    return {"r": row["ionic"], "cn": row["cn"], "asked": cn, "src": radii["ions"][key]["src"]}


def build_lattices(crystals, weights, radii, listed):
    out = []
    for spec in LATTICES:
        l = dict(spec)
        if l["type"] == "cell":
            l.update(cell_spec(l["key"], crystals, weights, l.pop("pairs"), l.pop("complete", ())))
        else:
            c, cif, atoms, src = cod_cell(l["key"], crystals)
            a_text, a = edge(c["a"])
            l.update(a=a_text, source=src)
            # the record's own atoms must be the structure type drawn: same count and the same density
            per = {"rocksalt": 8, "cscl": 2, "zincblende": 8, "diamond": 8}[l["type"]]
            assert len(atoms) == per, f"{l['key']}: COD {c['cod']} has {len(atoms)} atoms in its cell, the {l['type']} type has {per}"
            l["density"] = round(crystal.density(sum(weights[el] for el, *_ in atoms), a ** 3), 4)
        if l["type"] in CN:
            l["radii"] = {el: ionic_radius(radii, el, q, CN[l["type"]]) for el, q in zip(l["ions"], l["charges"])}
            cat, an = l["radii"][l["ions"][0]]["r"], l["radii"][l["ions"][1]]["r"]
            l["radiusNote"] = "" if cat < an else "the positive ion is the larger here"
        out.append(l)
    by = {l["key"]: l for l in out}
    # the drawn diamond and graphite cells against the listed density of carbon's forms: graphite is the standard state
    assert abs(by["graphite"]["density"] / listed["C"] - 1) <= 0.03, ("graphite", by["graphite"]["density"], listed["C"])
    co = coordination(by["graphite"])
    assert co == {"C": (3, 3)}, ("graphite: every carbon has 3 bonded neighbours", co)
    co = coordination(by["quartz"])
    assert co == {"Si": (4, 4), "O": (2, 2)}, ("quartz: every silicon 4 oxygens, every oxygen 2 silicons", co)
    for l in out:
        if "radii" in l:
            assert l["radii"]["Cl" if "Cl" in l["radii"] else l["ions"][1]]["r"] > 0
    na_cl = by["sodium chloride"]["radii"]
    assert na_cl["Cl"]["r"] > na_cl["Na"]["r"], "chloride must be drawn larger than sodium"
    return out


def element_form(sym, state, ref, library, crystals, weights, classes, listed):
    """How the pure element is drawn at room temperature and normal pressure."""
    if sym in ELEMENT_MOLECULES and ELEMENT_MOLECULES[sym] in library:
        return {"kind": "molecule", "key": ELEMENT_MOLECULES[sym]}
    if sym in NOBLE:
        return {"kind": "atoms"}                                    # a gas of single atoms
    if state == "Liquid":
        return {"kind": "none", "why": "liquid"}                    # mercury: no fixed arrangement to draw
    if state != "Solid":
        return {"kind": "none", "why": "unknown"}
    cls = classes["elements"].get(sym)
    structure = {"class": cls["class"].replace("centered", "centred"), "type": cls["type"]} if cls else None
    if sym in ELEMENT_CELLS:
        key = ELEMENT_CELLS[sym]
        if key == "graphite":
            return {"kind": "lattice", "crystal": "graphite"}       # drawn from the graphite entry of lattices.json
        if crystals["crystals"].get(key, {}).get("cod"):
            pairs = [[sym, sym]]
            metal = structure and structure["type"] == "α-La"
            spec = cell_spec(key, crystals, weights, pairs, () if metal else (sym,))   # chains: every atom shows its 2 bonds
            if structure and structure["type"] == "α-La":
                spec["label"] = "double hexagonal close-packed"
            elif structure and structure["type"] == "γ-Se":
                spec["label"] = "hexagonal chain"
            return {"kind": "lattice", **spec}
        return {"kind": "none", "why": "complex", "structure": structure or {"class": "double hexagonal close-packed", "type": ""}}
    cod = crystals["crystals"].get(sym)
    if cod is not None:                                             # the ASE cell failed the density check: a COD cell or nothing
        if not cod.get("cod"):
            return {"kind": "none", "why": "no-cell", "structure": structure}
        c, cif, atoms, src = cod_cell(sym, crystals)
        a_text, a = edge(c["a"])
        typ = cod["type"]
        assert len(atoms) == crystal.ATOMS_PER_CELL[typ], (sym, len(atoms))
        return {"kind": "lattice", "type": typ, "a": a_text, "source": src,
                "density": round(crystal.density_of_type(typ, a, None, weights[sym]), 4)}
    if ref and ref.get("symmetry") in ("fcc", "bcc", "hcp", "diamond", "sc") and ref.get("a") and ref.get("basis", 0) is not None:
        form = {"kind": "lattice", "type": ref["symmetry"], "a": str(ref["a"]), "source": "ase"}
        if ref["symmetry"] == "hcp":
            form["c_over_a"] = ref["c/a"]
            form["c"] = f"{ref['a'] * ref['c/a']:.{decimals(str(ref['a']))}f}"
        form["density"] = round(crystal.density_of_type(ref["symmetry"], ref["a"], ref.get("c/a"), weights[sym]), 4)
        return form
    if structure:
        return {"kind": "none", "why": "complex", "structure": structure}
    if ref and ref.get("symmetry"):
        word = {"bct": "body-centred tetragonal"}.get(ref["symmetry"], ref["symmetry"])
        return {"kind": "none", "why": "complex", "structure": {"class": word, "type": ""}}
    return {"kind": "none", "why": "unknown"}


def build_elements(library, crystals, weights_ref):
    pt = json.loads(get(f"{PUG}/periodictable/JSON", "periodictable.json"))["Table"]
    cols = pt["Columns"]["Column"]
    rows = [dict(zip(cols, r["Cell"])) for r in pt["Row"]]
    aw, iso = weights_ref["elements"], reference("isotopes")["elements"]
    configs = reference("configurations")["elements"]
    colours = reference("colours")["elements"]
    disc = reference("discovery")
    phase = reference("phase_notes")["elements"]
    classes = reference("structure_classes")
    seq = reference("element_sequence")["sequence"]
    for r in rows:
        ELEMENT_CONFIG[r["Symbol"]] = normal_config(configs.get(r["Symbol"], {}).get("config") or r["ElectronConfiguration"])[0]
    weights = {s: float(e["value"]) if "value" in e else float(iso[s]["A"]) for s, e in aw.items()}
    listed = {r["Symbol"]: num(r["Density"]) for r in rows}
    ase = ASE
    out = []
    for r in rows:
        z, sym = int(r["AtomicNumber"]), r["Symbol"]
        row, col = position(z)
        state = r["StandardState"]
        ref = ase["states"][z] if z < len(ase["states"]) else None
        assert ase["symbols"][z] == sym, (z, sym, ase["symbols"][z])
        w, nuc = aw[sym], iso[sym]
        assert w["z"] == z, (sym, w["z"], z)
        # atomic weight: CIAAW's abridged value, or the mass number of the longest-lived isotope in brackets
        if "value" in w:
            mass = {"mass": float(w["value"]), "massText": w["value"], "massDecimals": decimals(w["value"]), "massKind": "standard",
                    "massUncertainty": w["uncertainty"]}
            if "interval" in w:
                mass.update(massKind="interval", massInterval=w["interval"])
        else:
            assert nuc["kind"] == "longest-lived" and nuc["A"] in w["massNumbers"], sym
            mass = {"mass": float(nuc["A"]), "massText": f"[{nuc['A']}]", "massDecimals": 0, "massKind": "mass-number",
                    "massNumbers": w["massNumbers"], "halfLives": w["halfLives"]}
        A = nuc["A"]
        assert 1 <= A and z <= A <= 3 * z, (sym, z, A)
        if nuc["kind"] == "most-common":
            assert A in nuc["natural"], (sym, A, nuc["natural"])
        isotope = {"A": A, "kind": nuc["kind"]}
        if nuc["kind"] == "most-common":
            isotope["abundance"] = nuc["abundance"]
        # configuration: PubChem's, or NIST's where they differ (lawrencium), in one written form
        raw = configs.get(sym, {}).get("config") or r["ElectronConfiguration"]
        config, config_note = normal_config(raw)
        if sym in configs:
            config_note = None
        shells = shells_of(config)
        assert sum(shells) == z, (sym, shells)
        # state: Rf to Mt have never been made in amounts that could be seen, so their state is expected, not observed
        state_text = state[:1] + state[1:].lower()
        if 104 <= z <= 109 and state == "Solid":
            state_text = "Expected to be solid"
        state_text = state_text.replace("Expected to be a solid", "Expected to be solid").replace("Expected to be a gas", "Expected to be a gas")
        # melting and boiling points, with the facts that change how they may be shown
        melt, boil, phase_note = num(r["MeltingPoint"]), num(r["BoilingPoint"]), None
        p = phase.get(sym, {})
        if "melt" in p:
            melt = p["melt"]
        if sym == "As":
            melt, phase_note = None, {"kind": "sublimes", "src": p["src"]}
        elif sym == "C":
            melt, boil, phase_note = None, None, {"kind": "sublimes", "triplePointK": p["triplePointK"], "triplePointMPa": p["triplePointMPa"], "src": p["src"]}
        elif sym == "He":
            melt, phase_note = None, {"kind": "pressure", "pressureAtm": p["pressureAtm"], "src": p["src"]}
        if melt is not None and boil is not None:
            assert melt <= boil or phase_note, f"{sym}: melting point {melt} K above boiling point {boil} K with no note"
        # density: gases in g/L, with 0 degC and normal pressure stated only when the value fits an ideal gas there
        density, density_unit, density_note = num(r["Density"]), "g/cm³", None
        if state == "Gas" and density is not None:
            atoms_per = 2 if sym in ("H", "N", "O", "F", "Cl") else 1
            ideal = atoms_per * weights[sym] / MOLAR_VOLUME
            density, density_unit = round(density * 1000, 6), "g/L"
            density_note = "stp" if abs(density / ideal - 1) <= 0.02 else "none-given"
        # discovery: the year PubChem gives, corrected where Wikipedia's timeline shows it wrong
        found = r["YearDiscovered"]
        discovered = {"text": found}
        if sym in disc["elements"]:
            d = disc["elements"][sym]
            discovered = {"text": str(d["recognised"]), "isolated": d["isolated"], "src": d["src"]}
        elif found == "Ancient":
            assert disc["ancient"].get(sym), f"{sym}: PubChem says Ancient, the timeline does not"
            discovered = {"text": "Known since ancient times"}
        out.append({
            "z": z, "symbol": sym, "name": r["Name"], **mass, "isotope": isotope,
            "color": None, "config": config, "configNote": config_note, "shells": shells,
            "category": r["GroupBlock"], "group": col if row <= 7 else None, "period": row if row <= 7 else row - 3,
            "state": state_text, "radius": num(r["AtomicRadius"]),
            "electronegativity": num(r["Electronegativity"]), "melt": melt, "boil": boil, "phaseNote": phase_note,
            "density": density, "densityUnit": density_unit, "densityNote": density_note, "discovered": discovered,
            "seq": seq.index(sym) if sym in seq else seq.index("La" if 57 <= z <= 71 else "Ac"),
            "row": row, "col": col,
            "form": element_form(sym, state, ref, library, crystals, weights, classes, listed),
        })
        # colour: Jmol's table; PubChem's (zero-padded) for elements Jmol leaves out
        e = out[-1]
        pc = r["CPKHexColor"]
        hexa = (colours.get(sym) or {}).get("hex") or (pc.zfill(6) if pc else None)
        e["color"] = "#" + hexa.upper() if hexa else None
        assert e["color"] is None or re.fullmatch(r"#[0-9A-F]{6}", e["color"]), (sym, e["color"])
    assert len(out) == 118 and len({(e["row"], e["col"]) for e in out}) == 118
    # every drawn element crystal must match the listed density within 3%
    for e in out:
        f = e["form"]
        if f["kind"] != "lattice" or "crystal" in f:
            continue
        lst = listed[e["symbol"]]
        assert lst, f"{e['symbol']}: drawn but no listed density to check it against"
        assert abs(f["density"] / lst - 1) <= 0.03, f"{e['symbol']}: drawn cell gives {f['density']} g/cm3, listed {lst}"
    by = {e["symbol"]: e for e in out}
    # the auditor's 12 elements whose old neutron count was a nuclide absent from nature now show a natural isotope
    for sym, A in (("Ni", 58), ("Cu", 63), ("Zn", 64), ("Ga", 69), ("Se", 80), ("Br", 79), ("Ag", 107), ("Sb", 121),
                   ("Eu", 153), ("Re", 187), ("Ir", 193), ("Tl", 205)):
        assert by[sym]["isotope"]["A"] in iso[sym]["natural"], sym
    assert by["Lr"]["shells"] == [2, 8, 18, 32, 32, 8, 3], by["Lr"]["shells"]
    return out


def build_library():
    lib, missing = {}, []
    for key, ask, formula in LIBRARY:
        q = urllib.parse.quote(ask or key)
        slug = re.sub(r"[^a-z0-9]+", "-", (ask or key).lower()).strip("-")
        sdf = get(f"{PUG}/compound/name/{q}/SDF?record_type=3d", f"3d-{slug}.sdf")
        if sdf is None:
            # PubChem keeps no 3D conformer for H2 or F2: build the pair from the experimental bond length CCCBDB gives
            # (tools/reference/geometry.json, read by tools/geometry_check.py --fetch), with that value's own digits
            sym = {v: k for k, v in ELEMENT_MOLECULES.items()}.get(key)
            exp = GEOMETRY.get("diatomics", {}).get(key)
            if sym and exp:
                row = next(r for r in exp["coordinates"] if r["name"].startswith("r"))
                assert row["name"] == f"r{sym}{sym}", (key, row["name"])
                USED.append(exp["retrieved"])
                d = float(row["value"])
                ref_text = exp["references"].get(row.get("ref"), row.get("ref"))
                lib[key] = {"name": key, "asked": ask or key, "formula": formula, "cid": None, "dim": 3, "origin": "bond-length",
                            "atoms": [[sym, -d / 2, 0, 0], [sym, d / 2, 0, 0]], "bonds": [[0, 1, 1]],
                            "bondLength": {"value": row["value"], "digits": len(row["value"].split(".")[1]), "kind": row.get("comment"),
                                           "source": "NIST CCCBDB (Computational Chemistry Comparison and Benchmark Database, NIST Standard Reference Database 101, Release 22, May 2022), doi:10.18434/T47C7Z",
                                           "reference": ref_text, "url": exp["url"], "retrieved": exp["retrieved"]}}
            else:
                missing.append(key)
            continue
        atoms, bonds, cid, extras = parse_sdf(sdf)
        if key in EXPECT_ATOMS:
            assert len(atoms) == EXPECT_ATOMS[key], (key, len(atoms))
        have = {}
        for a in atoms:
            have[a[0]] = have.get(a[0], 0) + 1
        assert counts_of(formula) == have, (key, formula, have)
        entry = MANIFEST_DATA["files"][f"3d-{slug}.sdf"]
        lib[key] = {"name": key, "asked": ask or key, "formula": formula, "cid": cid, "dim": 3, "origin": "pubchem-3d",
                    "retrieved": retrieved(entry), "retrievedExact": "retrieved" in entry, "atoms": atoms, "bonds": bonds, **extras}
    # the IUPAC name and InChIKey of every built-in that has a PubChem record: one request for all of them (0.4.0)
    cids = sorted({c["cid"] for c in lib.values() if c["cid"]})
    props = json.loads(get(f"{PUG}/compound/cid/{','.join(map(str, cids))}/property/IUPACName,InChIKey/JSON", "properties-builtins.json"))
    by_cid = {row["CID"]: row for row in props["PropertyTable"]["Properties"]}
    lacking = [cid for cid in cids if cid not in by_cid]
    assert not lacking, f"tools/cache/properties-builtins.json has no row for CIDs {lacking}: remove it (and its MANIFEST entry) and fetch again"
    for c in lib.values():
        if c["cid"]:
            row = by_cid[c["cid"]]
            assert re.fullmatch(r"[A-Z]{14}-[A-Z]{10}-[A-Z]", row["InChIKey"]), (c["name"], row["InChIKey"])
            c["ids"] = {"iupac": row.get("IUPACName"), "inchikey": row["InChIKey"]}
    return lib, missing


ELEMENT_CONFIG = {}
MANIFEST_DATA = load_manifest()
ASE = json.loads((ROOT / "tools" / "ase_reference_states.json").read_text())
GEOMETRY = json.loads((REF / "geometry.json").read_text())         # CCCBDB experimental geometries (tools/geometry_check.py)

if __name__ == "__main__":
    library, missing = build_library()
    crystals = reference("crystals")
    weights_ref = reference("atomic_weights")
    iso = json.loads((REF / "isotopes.json").read_text())["elements"]
    weights = {s: float(e["value"]) if "value" in e else float(iso[s]["A"]) for s, e in weights_ref["elements"].items()}
    elements = build_elements(library, crystals, weights_ref)
    listed = {e["symbol"]: e["density"] for e in elements if e["densityUnit"] == "g/cm³"}
    lattices = build_lattices(crystals, weights, reference("ionic_radii"), listed)
    DATA.mkdir(exist_ok=True)
    stamp = max(USED)                                               # from the manifest and the reference files, never today's date
    (DATA / "elements.json").write_text(json.dumps({"source": "PubChem periodic table, corrected from CIAAW 2024, NIST ASD, Jmol, Wikipedia and LANL (tools/reference/); crystals from COD records or ASE reference_states (Ashcroft & Mermin)", "built": stamp, "elements": elements}, separators=(",", ":"), ensure_ascii=False))
    (DATA / "library.json").write_text(json.dumps({"source": "PubChem computed 3D conformers (PUG REST)", "built": stamp, "order": [k for k, _, _ in LIBRARY if k in library], "compounds": library}, separators=(",", ":"), ensure_ascii=False))
    # the version the page shows in its footer, the day of its data, and the repository's address (the page's "Cite this"
    # gives it instead of a local address when the page is run locally): one file, checked against package.json by
    # tools/check_docs.py
    pkg = json.loads((ROOT / "package.json").read_text())
    repo = re.sub(r"^git\+|\.git$", "", pkg["repository"]["url"])
    assert re.fullmatch(r"https://github\.com/[\w.-]+/[\w.-]+", repo), f"package.json repository.url gives {repo!r}, not a GitHub address"
    (DATA / "version.json").write_text(json.dumps({"version": pkg["version"], "data": stamp, "repository": repo}) + "\n")
    (DATA / "lattices.json").write_text(json.dumps({"source": "Cells from COD records, each under the notice in its file and citing its paper; ion sizes from Shannon 1976", "built": stamp, "lattices": lattices}, separators=(",", ":"), ensure_ascii=False))
    from collections import Counter
    kinds = Counter(e["form"]["kind"] + (":" + e["form"].get("type", e["form"].get("crystal", e["form"].get("why", ""))) if e["form"]["kind"] in ("lattice", "none") else "") for e in elements)
    print(f"elements {len(elements)}  library {len(library)}  lattices {len(lattices)}")
    print("element forms:", dict(kinds))
    print("no 3D record on PubChem:", missing or "none")
