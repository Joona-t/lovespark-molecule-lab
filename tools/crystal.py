"""Crystal records and cell maths, shared by tools/fetch_reference.py and tools/build_data.py. Standard library only.

read_cif(text)       the parts of a CIF the lab uses: cell, symmetry operators, atom sites, Z, formula, temperature
expand(cif)          every atom of one unit cell, as [symbol, x, y, z] in fractions of the cell edges
cell_volume(cell)    in cubic angstrom
density(...)         in g/cm3, from the atoms in one cell and their atomic weights
"""
import math, re

# The Avogadro constant, exact since the 2019 SI (BIPM, The International System of Units, 9th edition, table 1).
AVOGADRO = 6.02214076e23
ATOMS_PER_CELL = {"sc": 1, "bcc": 2, "fcc": 4, "diamond": 8, "hcp": 2}


def number(s):
    """'5.6393(7)' -> 5.6393; '?' or '.' -> None."""
    m = re.match(r"^\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)", s or "")
    return float(m.group(1)) if m else None


def tokens(text):
    """CIF tokens: quoted strings and ;-delimited text fields are one token each. Comments are dropped."""
    out, lines, i = [], text.splitlines(), 0
    while i < len(lines):
        line = lines[i]
        if line.startswith(";"):
            block = [line[1:]]
            i += 1
            while i < len(lines) and not lines[i].startswith(";"):
                block.append(lines[i])
                i += 1
            out.append("\n".join(block).strip())
            i += 1
            continue
        for m in re.finditer(r"'(?:[^']|'(?=\S))*'(?=\s|$)|\"[^\"]*\"|#.*$|\S+", line):
            t = m.group(0)
            if t.startswith("#"):
                break
            out.append(t[1:-1] if t[0] in "'\"" else t)
        i += 1
    return out


def read_cif(text):
    toks, items, loops, i = tokens(text), {}, [], 0
    while i < len(toks):
        t = toks[i]
        if t.lower() == "loop_":
            names, i = [], i + 1
            while i < len(toks) and toks[i].startswith("_"):
                names.append(toks[i].lower())
                i += 1
            values = []
            while i < len(toks) and not toks[i].startswith("_") and toks[i].lower() != "loop_" and not toks[i].lower().startswith("data_"):
                values.append(toks[i])
                i += 1
            rows = [dict(zip(names, values[k:k + len(names)])) for k in range(0, len(values) - len(names) + 1, len(names))]
            loops.append((names, rows))
        elif t.startswith("_") and i + 1 < len(toks):
            items[t.lower()] = toks[i + 1]
            i += 2
        else:
            i += 1
    cell = {k: number(items.get(f"_cell_{'length' if k in 'abc' else 'angle'}_{k}")) for k in ("a", "b", "c", "alpha", "beta", "gamma")}
    ops = next((r for n, r in loops if "_symmetry_equiv_pos_as_xyz" in n or "_space_group_symop_operation_xyz" in n), [])
    ops = [r.get("_symmetry_equiv_pos_as_xyz") or r.get("_space_group_symop_operation_xyz") for r in ops] or ["x,y,z"]
    sites = []
    formula_elements = set(re.findall(r"[A-Z][a-z]?", items.get("_chemical_formula_sum") or ""))
    for names, rows in loops:
        if "_atom_site_fract_x" not in names:
            continue
        for r in rows:
            label = r.get("_atom_site_label", "")
            el = re.match(r"[A-Za-z]{1,2}", r.get("_atom_site_type_symbol") or label).group(0)
            el = el[0].upper() + el[1:].lower()                     # "NA1", "CL1" -> Na, Cl
            if formula_elements and el not in formula_elements:
                el = el[0]                                          # "C1A" in a carbon record: the second letter was a label
            if formula_elements and el not in formula_elements:
                raise ValueError(f"site {label}: no element of {sorted(formula_elements)}")
            sites.append({"label": label, "el": el, "x": number(r["_atom_site_fract_x"]), "y": number(r["_atom_site_fract_y"]),
                          "z": number(r["_atom_site_fract_z"]), "occupancy": number(r.get("_atom_site_occupancy")) or 1.0})
    temp = number(items.get("_cell_measurement_temperature")) or number(items.get("_diffrn_ambient_temperature"))
    return {"cell": cell, "ops": ops, "sites": sites, "Z": number(items.get("_cell_formula_units_z")),
            "formula": (items.get("_chemical_formula_sum") or "").strip(), "temperature": temp, "code": items.get("_cod_database_code")}


def apply(op, p):
    """One symmetry operator ('-x+y,1/2+z,-y') applied to fractional coordinates p."""
    x, y, z = p
    out = []
    for part in op.lower().replace(" ", "").split(","):
        v, sign, k = 0.0, 1, 0
        for m in re.finditer(r"([+-]?)(\d+/\d+|\d*\.\d+|\d+)?(\*?)([xyz])?", part):
            if not m.group(0):
                continue
            s = -1 if m.group(1) == "-" else 1
            num = m.group(2)
            f = (int(num.split("/")[0]) / int(num.split("/")[1]) if num and "/" in num else float(num)) if num else None
            if m.group(4):
                v += s * (f if f is not None else 1) * {"x": x, "y": y, "z": z}[m.group(4)]
            elif f is not None:
                v += s * f
        out.append(v)
    return out


def expand(cif, tol=2e-3):
    """Every atom of one cell, [symbol, x, y, z] with 0 <= x, y, z < 1, duplicates removed. Partly occupied sites are refused."""
    out = []
    for s in cif["sites"]:
        if s["occupancy"] < 0.99:
            raise ValueError(f"site {s['label']} is only {s['occupancy']} occupied: this lab draws ordered crystals only")
        for op in cif["ops"]:
            p = [v % 1.0 for v in apply(op, (s["x"], s["y"], s["z"]))]
            p = [0.0 if abs(v - 1) < tol or abs(v) < tol else v for v in p]
            if not any(q[0] == s["el"] and all(min(abs(a - b), 1 - abs(a - b)) < tol for a, b in zip(q[1:], p)) for q in out):
                out.append([s["el"], *p])
    return sorted(out, key=lambda q: (q[0], q[3], q[2], q[1]))


def matrix(cell):
    """Cell edges as Cartesian vectors (rows), a along x, b in the xy plane."""
    a, b, c = cell["a"], cell["b"], cell["c"]
    al, be, ga = (math.radians(cell[k]) for k in ("alpha", "beta", "gamma"))
    cx = c * math.cos(be)
    cy = c * (math.cos(al) - math.cos(be) * math.cos(ga)) / math.sin(ga)
    return [[a, 0.0, 0.0], [b * math.cos(ga), b * math.sin(ga), 0.0], [cx, cy, math.sqrt(max(0.0, c * c - cx * cx - cy * cy))]]


def cell_volume(cell):
    m = matrix(cell)
    return abs(m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]))


def density(mass_in_cell, volume_a3):
    """g/cm3 from the total atomic weight of the atoms in one cell and the cell volume in cubic angstrom."""
    return mass_in_cell / (AVOGADRO * volume_a3 * 1e-24)


def density_of_type(kind, a, c_over_a, weight):
    """Density of a one-element crystal drawn from its structure type and cell edge (hcp: the hexagonal cell)."""
    vol = a ** 3 if kind != "hcp" else math.sqrt(3) / 2 * a * a * a * c_over_a
    return density(ATOMS_PER_CELL[kind] * weight, vol)
