#!/usr/bin/env python3
"""Build data/elements.json, data/library.json and data/lattices.json from their sources.

    python3 tools/build_data.py            # fetch what tools/cache/ lacks from PubChem (0.35 s apart) and write data/
    python3 tools/build_data.py --offline  # rebuild from tools/cache/ only (no network)

Every cached file is listed in tools/cache/MANIFEST.json with its source URL, its sha256 and the day it was retrieved.
A cached file whose sha256 differs from the manifest stops the build. The "built" stamp in data/*.json is the latest
retrieval day of the files this build read, so the same cache always gives byte-identical data, on any day, in any
time zone.

Sources (see CREDITS.md):
  elements   PubChem periodic table, https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON
  crystals   ASE reference_states (from Ashcroft & Mermin), tools/ase_reference_states.json
  molecules  PubChem computed 3D conformers, PUG REST .../compound/name/<name>/SDF?record_type=3d
  salts      lattice constants from the table in Wikipedia "Lattice constant" (values copied below with the row cited)

Only the standard library is used. PubChem asks for at most 5 requests a second; this script stays under 3.
"""
import hashlib, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / "cache"
MANIFEST = CACHE / "MANIFEST.json"
DATA = ROOT / "data"
OFFLINE = "--offline" in sys.argv
PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug"

# name shown in the app -> name asked of PubChem (None = same). Order is the order of the quick-pick chips.
LIBRARY = [
    ("water", None), ("carbon dioxide", None), ("oxygen", None), ("hydrogen", None), ("nitrogen", None),
    ("methane", None), ("ammonia", None), ("hydrogen peroxide", None), ("ozone", None), ("carbon monoxide", None),
    ("hydrogen chloride", None), ("ethanol", None), ("methanol", None), ("acetic acid", None), ("glucose", "D-glucose"),
    ("fructose", "D-fructose"), ("sucrose", None), ("caffeine", None), ("aspirin", None), ("vitamin C", "ascorbic acid"),
    ("citric acid", None), ("ethane", None), ("propane", None), ("butane", None), ("octane", None),
    ("ethene", "ethylene"), ("ethyne", "acetylene"), ("benzene", None), ("acetone", None), ("urea", None),
    ("glycine", None), ("sulfuric acid", None), ("nitric acid", None), ("carbonic acid", None), ("sulfur dioxide", None),
    ("hydrogen sulfide", None), ("fluorine", None), ("chlorine", None), ("bromine", None),
    ("iodine", None), ("sulfur (S8 ring)", "octasulfur"), ("white phosphorus (P4)", "tetraphosphorus"),
]
# elements whose everyday form is a small molecule -> library key
ELEMENT_MOLECULES = {"H": "hydrogen", "N": "nitrogen", "O": "oxygen", "F": "fluorine", "Cl": "chlorine", "Br": "bromine",
                     "I": "iodine", "S": "sulfur (S8 ring)", "P": "white phosphorus (P4)"}
EXPECT_ATOMS = {"hydrogen": 2, "nitrogen": 2, "oxygen": 2, "fluorine": 2, "chlorine": 2, "bromine": 2, "iodine": 2,
                "sulfur (S8 ring)": 8, "white phosphorus (P4)": 4, "water": 3, "carbon dioxide": 3, "methane": 5,
                "glucose": 24, "caffeine": 24, "benzene": 12}

# Ionic and network solids: no single molecule, so the app builds the crystal from the structure type and the cell edge a (in angstrom).
# a values: Wikipedia "Lattice constant", table "Lattice constants for various materials at 300 K" (fetched 2026-12-04).
LATTICES = [
    {"key": "sodium chloride", "formula": "NaCl", "type": "rocksalt", "a": 5.64, "ions": ["Na", "Cl"], "charges": [1, -1],
     "names": ["sodium chloride", "table salt", "salt", "nacl", "halite"]},
    {"key": "potassium chloride", "formula": "KCl", "type": "rocksalt", "a": 6.29, "ions": ["K", "Cl"], "charges": [1, -1],
     "names": ["potassium chloride", "kcl", "sylvite"]},
    {"key": "lithium fluoride", "formula": "LiF", "type": "rocksalt", "a": 4.03, "ions": ["Li", "F"], "charges": [1, -1],
     "names": ["lithium fluoride", "lif"]},
    {"key": "sodium fluoride", "formula": "NaF", "type": "rocksalt", "a": 4.63, "ions": ["Na", "F"], "charges": [1, -1],
     "names": ["sodium fluoride", "naf"]},
    {"key": "potassium bromide", "formula": "KBr", "type": "rocksalt", "a": 6.60, "ions": ["K", "Br"], "charges": [1, -1],
     "names": ["potassium bromide", "kbr"]},
    {"key": "magnesium oxide", "formula": "MgO", "type": "rocksalt", "a": 4.212, "ions": ["Mg", "O"], "charges": [2, -2],
     "names": ["magnesium oxide", "mgo", "magnesia", "periclase"]},
    {"key": "caesium chloride", "formula": "CsCl", "type": "cscl", "a": 4.123, "ions": ["Cs", "Cl"], "charges": [1, -1],
     "names": ["caesium chloride", "cesium chloride", "cscl"]},
    {"key": "zinc sulfide", "formula": "ZnS", "type": "zincblende", "a": 5.420, "ions": ["Zn", "S"], "charges": [2, -2],
     "names": ["zinc sulfide", "zns", "zinc blende", "sphalerite"]},
    {"key": "diamond", "formula": "C", "type": "diamond", "a": 3.567, "ions": ["C", "C"], "charges": [0, 0],
     "names": ["diamond"]},
]

NOBLE = {"He": 2, "Ne": 10, "Ar": 18, "Kr": 36, "Xe": 54, "Rn": 86}


def load_manifest():
    return json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"files": {}}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def retrieved(entry):
    """The day a cached file was fetched: exact for files fetched by this script, an upper bound for older ones."""
    return entry.get("retrieved") or entry["retrieved_on_or_before"]


USED = []                                                         # retrieval days of the cached files this build read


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
    req = urllib.request.Request(url, headers={"User-Agent": "molecule-lab-data-build/0.1"})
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


def parse_sdf(text):
    """V2000 molfile block -> (atoms [[symbol, x, y, z]], bonds [[i, j, order]] zero-based, cid or None)."""
    lines = text.splitlines()
    counts = lines[3]
    na, nb = int(counts[0:3]), int(counts[3:6])
    atoms = []
    for ln in lines[4:4 + na]:
        atoms.append([ln[31:34].strip(), round(float(ln[0:10]), 4), round(float(ln[10:20]), 4), round(float(ln[20:30]), 4)])
    bonds = []
    for ln in lines[4 + na:4 + na + nb]:
        bonds.append([int(ln[0:3]) - 1, int(ln[3:6]) - 1, int(ln[6:9])])
    m = re.search(r"> <PUBCHEM_COMPOUND_CID>\n(\d+)", text)
    return atoms, bonds, int(m.group(1)) if m else None


def shells_of(config):
    """'[Ar]4s2 3d6' -> [2, 8, 14, 2] (electrons per shell n = 1, 2, 3, ...)."""
    config = config.replace("(predicted)", "").replace("(calculated)", "").strip()
    shells = [0] * 7
    m = re.match(r"\[(\w+)\]", config)
    if m:
        core = shells_of(ELEMENT_CONFIG[m.group(1)])
        for i, n in enumerate(core):
            shells[i] = n
        config = config[m.end():]
    for n, _l, e in re.findall(r"(\d)([spdfg])(\d+)", config):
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


def plain_state(state):
    """PubChem writes "Expected to be a Gas": shown as plain words, "Expected to be a gas". "Solid" stays "Solid"."""
    return state[:1] + state[1:].lower()


def build_elements(library):
    pt = json.loads(get(f"{PUG}/periodictable/JSON", "periodictable.json"))["Table"]
    cols = pt["Columns"]["Column"]
    rows = [dict(zip(cols, r["Cell"])) for r in pt["Row"]]
    for r in rows:
        ELEMENT_CONFIG[r["Symbol"]] = r["ElectronConfiguration"]
    ase = ASE
    out = []
    for r in rows:
        z, sym = int(r["AtomicNumber"]), r["Symbol"]
        row, col = position(z)
        state = r["StandardState"]
        ref = ase["states"][z] if z < len(ase["states"]) else None
        assert ase["symbols"][z] == sym, (z, sym, ase["symbols"][z])
        # how the element exists at room temperature
        if sym in ELEMENT_MOLECULES and ELEMENT_MOLECULES[sym] in library:
            form = {"kind": "molecule", "key": ELEMENT_MOLECULES[sym]}
        elif sym in NOBLE:
            form = {"kind": "atoms"}                       # a gas of single atoms
        elif state == "Liquid":
            form = {"kind": "none", "why": "liquid"}       # mercury: no fixed arrangement to draw
        elif state == "Solid" and ref and ref.get("symmetry") in ("fcc", "bcc", "hcp", "diamond", "sc") and ref.get("a"):
            form = {"kind": "lattice", "type": ref["symmetry"], "a": ref["a"]}
            if ref["symmetry"] == "hcp":
                form["c_over_a"] = ref["c/a"]
        elif state == "Solid" and ref and ref.get("symmetry"):
            form = {"kind": "none", "why": "complex", "structure": ref["symmetry"]}
        else:
            form = {"kind": "none", "why": "unknown"}
        shells = shells_of(r["ElectronConfiguration"])
        assert sum(shells) == z, (sym, shells)
        out.append({
            "z": z, "symbol": sym, "name": r["Name"], "mass": num(r["AtomicWeight"]), "massText": r["AtomicWeight"],
            "color": "#" + (r["CPKHexColor"] or "B0A0B8"), "config": r["ElectronConfiguration"], "shells": shells,
            "category": r["GroupBlock"], "state": plain_state(state), "radius": num(r["AtomicRadius"]),
            "electronegativity": num(r["Electronegativity"]), "melt": num(r["MeltingPoint"]), "boil": num(r["BoilingPoint"]),
            "density": num(r["Density"]), "discovered": r["YearDiscovered"], "row": row, "col": col, "form": form,
        })
    assert len(out) == 118 and len({(e["row"], e["col"]) for e in out}) == 118
    return out


def build_library():
    lib, missing = {}, []
    for key, ask in LIBRARY:
        q = urllib.parse.quote(ask or key)
        slug = re.sub(r"[^a-z0-9]+", "-", (ask or key).lower()).strip("-")
        sdf = get(f"{PUG}/compound/name/{q}/SDF?record_type=3d", f"3d-{slug}.sdf")
        if sdf is None:
            # PubChem keeps no 3D conformer for H2 or F2: build the pair from the measured bond length instead
            sym = {v: k for k, v in ELEMENT_MOLECULES.items()}.get(key)
            ref = ASE["states"][ASE["symbols"].index(sym)] if sym else None
            if ref and ref.get("symmetry") == "diatom":
                d = ref["d"]
                lib[key] = {"name": key, "asked": ask or key, "cid": None, "dim": 3, "origin": "bond-length",
                            "atoms": [[sym, -d / 2, 0, 0], [sym, d / 2, 0, 0]], "bonds": [[0, 1, 1]]}
            else:
                missing.append(key)
            continue
        atoms, bonds, cid = parse_sdf(sdf)
        if key in EXPECT_ATOMS:
            assert len(atoms) == EXPECT_ATOMS[key], (key, len(atoms))
        lib[key] = {"name": key, "asked": ask or key, "cid": cid, "dim": 3, "origin": "pubchem-3d", "atoms": atoms, "bonds": bonds}
    return lib, missing


ELEMENT_CONFIG = {}
MANIFEST_DATA = load_manifest()
ASE = json.loads((ROOT / "tools" / "ase_reference_states.json").read_text())

if __name__ == "__main__":
    library, missing = build_library()
    elements = build_elements(library)
    DATA.mkdir(exist_ok=True)
    stamp = max(USED)                                               # from the manifest, never today's date
    (DATA / "elements.json").write_text(json.dumps({"source": "PubChem periodic table; crystal forms from ASE reference_states (Ashcroft & Mermin)", "built": stamp, "elements": elements}, separators=(",", ":")))
    (DATA / "library.json").write_text(json.dumps({"source": "PubChem computed 3D conformers (PUG REST)", "built": stamp, "order": [k for k, _ in LIBRARY if k in library], "compounds": library}, separators=(",", ":")))
    (DATA / "lattices.json").write_text(json.dumps({"source": "Wikipedia: Lattice constant (table of lattice constants at 300 K)", "built": stamp, "lattices": LATTICES}, separators=(",", ":")))
    from collections import Counter
    kinds = Counter(e["form"]["kind"] + (":" + e["form"].get("type", e["form"].get("why", "")) if e["form"]["kind"] in ("lattice", "none") else "") for e in elements)
    print(f"elements {len(elements)}  library {len(library)}  lattices {len(LATTICES)}")
    print("element forms:", dict(kinds))
    print("no 3D record on PubChem:", missing or "none")
