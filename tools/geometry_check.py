#!/usr/bin/env python3
"""A published check of the shapes: the bundled PubChem conformers of five small molecules against experimental bond
lengths and angles from the NIST Computational Chemistry Comparison and Benchmark Database (CCCBDB). It also reads the
experimental bond lengths of H2 and F2, which PubChem keeps no 3D record for: tools/build_data.py draws those two
molecules at these lengths (0.4.0; before, they came from ASE's reference states, whose source for them is not known).

    python3 tools/geometry_check.py --fetch   # fetch the CCCBDB pages not yet in tools/reference/geometry.json (network,
                                              # 1 request a second, generic user agent) into tools/reference/pages/
                                              # (ignored by git), and write the values read from them, with each page's
                                              # address, retrieval day and sha256, to tools/reference/geometry.json
    python3 tools/geometry_check.py           # offline: read tools/reference/geometry.json and data/library.json and
                                              # write docs/GEOMETRY-CHECK.md
    python3 tools/geometry_check.py --check   # offline: exit 1 if docs/GEOMETRY-CHECK.md is not what this script writes

The shapes are measured exactly as the page measures them (measure() in src/chem.js: the distance between two bonded
atoms, the angle at an atom between two of its bonds), from the same coordinates. Nothing in data/ is changed: the point
is to say how far the computed shapes are from experiment, not to make them agree.
"""
import hashlib, html, json, math, re, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "tools" / "reference"
PAGES = REF / "pages"
OUT = ROOT / "docs" / "GEOMETRY-CHECK.md"
# library key -> CAS number CCCBDB files the molecule under
MOLECULES = [("water", "7732185"), ("ammonia", "7664417"), ("methane", "74828"), ("carbon dioxide", "124389"), ("ethanol", "64175")]
# library key -> CAS number of the two molecules drawn from their experimental bond length (no PubChem 3D record)
DIATOMICS = [("hydrogen", "1333740"), ("fluorine", "7782414")]
URL = "https://cccbdb.nist.gov/expgeom2x.asp?casno={cas}&charge=0"
CITATION = ("NIST Computational Chemistry Comparison and Benchmark Database, NIST Standard Reference Database Number 101, "
            "Release 22, May 2022, Editor: Russell D. Johnson III, http://cccbdb.nist.gov/, DOI: 10.18434/T47C7Z")
SYMBOL = {"H": "H", "C": "C", "N": "N", "O": "O"}


def text_of(raw):
    t = re.sub(r"<script.*?</script>|<style.*?</style>", "", raw, flags=re.S)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", t))
    return [w.strip() for w in t.split("\n") if w.strip()]


def parse(raw):
    """The internal coordinates table of one CCCBDB experimental geometry page, the atoms and the references."""
    words = text_of(raw)
    start = next(i for i, w in enumerate(words) if w.startswith("Internal coordinates"))
    end = next(i for i, w in enumerate(words) if w.startswith("Bond descriptions"))
    rows, i, body = [], start, words[start:end]
    i = 0
    while i < len(body):
        w = body[i]
        if re.fullmatch(r"[rad][A-Z][A-Za-z]*", w) and i + 1 < len(body) and re.fullmatch(r"-?\d+(\.\d+)?", body[i + 1]):
            row = {"name": w, "value": body[i + 1], "atoms": []}
            j = i + 2
            while j < len(body) and re.fullmatch(r"\d+", body[j]):
                row["atoms"].append(int(body[j])); j += 1
            row["ref"] = body[j] if j < len(body) else None
            j += 1
            if j < len(body) and not re.fullmatch(r"[rad][A-Z][A-Za-z]*", body[j]):
                row["comment"] = body[j]; j += 1
            rows.append(row)
            i = j
        else:
            i += 1
    # atom labels with their coordinates: "O1", x, y, z
    atoms = []
    k = next(i for i, w in enumerate(words) if w.startswith("z (Å)") or w == "z (&Aring;)" or w.startswith("z ("))
    while k + 4 < len(words) and re.fullmatch(r"[A-Z][a-z]?\d+", words[k + 1]):
        atoms.append({"label": words[k + 1], "el": re.match(r"[A-Z][a-z]?", words[k + 1]).group(0), "xyz": [float(words[k + 2]), float(words[k + 3]), float(words[k + 4])]})
        k += 4
    refs = {}
    r0 = next((i for i, w in enumerate(words) if w == "squib"), None)
    if r0 is not None:
        for row in rows:
            ref = row["ref"]
            at = next((i for i in range(r0, len(words)) if ref and words[i] in (ref, ref.split(":")[0])), None)
            if at is not None:
                doi = words[at + 2] if at + 2 < len(words) and words[at + 2].startswith("10.") else None
                refs[ref] = words[at + 1] + (f" doi:{doi}" if doi else "")
    return rows, atoms, refs


def fetch():
    """Fetch only what geometry.json lacks, so a value already read keeps its page, day and checksum."""
    PAGES.mkdir(parents=True, exist_ok=True)
    f = REF / "geometry.json"
    out = json.loads(f.read_text()) if f.exists() else {"source": {"citation": CITATION, "retrieved": time.strftime("%Y-%m-%d", time.gmtime())}, "molecules": {}}
    out.setdefault("diatomics", {})
    for group, items in (("molecules", MOLECULES), ("diatomics", DIATOMICS)):
        for key, cas in items:
            if key in out[group]:
                continue
            url = URL.format(cas=cas)
            req = urllib.request.Request(url, headers={"User-Agent": "molecule-lab-geometry-check/0.4"})
            with urllib.request.urlopen(req, timeout=40) as r:
                raw = r.read()
            day = time.strftime("%Y-%m-%d", time.gmtime())
            page = PAGES / f"cccbdb-{cas}.html"
            page.write_bytes(raw)
            rows, atoms, refs = parse(raw.decode("latin1"))
            entry = {"cas": cas, "url": url, "retrieved": day, "sha256": hashlib.sha256(raw).hexdigest(), "coordinates": rows, "atoms": atoms, "references": refs}
            if group == "diatomics":
                bonds = [r for r in rows if r["name"].startswith("r")]
                assert len(bonds) == 1, f"{key}: expected one bond length on {url}, found {len(bonds)}"
                b = bonds[0]
                # the row as the page prints it, so the value can be checked against the page without the page
                entry["quote"] = " | ".join([b["name"], b["value"], *map(str, b["atoms"]), b.get("ref") or "", b.get("comment", "")])
            out[group][key] = entry
            print(key, len(rows), "coordinates", ", ".join(f"{r['name']} {r['value']}" for r in rows))
            time.sleep(1.0)
    f.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")


def measured(c):
    """Every bond length and every angle at an atom with two or more neighbours, as src/chem.js measure() works them out."""
    atoms, bonds = c["atoms"], c["bonds"]
    pos = [(a[1], a[2], a[3]) for a in atoms]
    near = [[] for _ in atoms]
    for a, b, _ in bonds:
        near[a].append(b); near[b].append(a)
    lengths = [(atoms[a][0], atoms[b][0], math.dist(pos[a], pos[b])) for a, b, _ in bonds]
    angles = []
    for i, ns in enumerate(near):
        for x in range(len(ns)):
            for y in range(x + 1, len(ns)):
                p, q = ns[x], ns[y]
                u = [pos[p][k] - pos[i][k] for k in range(3)]
                v = [pos[q][k] - pos[i][k] for k in range(3)]
                cos = sum(u[k] * v[k] for k in range(3)) / (math.hypot(*u) * math.hypot(*v))
                angles.append((atoms[p][0], atoms[i][0], atoms[q][0], math.degrees(math.acos(max(-1, min(1, cos))))))
    return lengths, angles


def torsion(p0, p1, p2, p3):
    """The dihedral angle p0-p1-p2-p3 in degrees, -180 to 180."""
    sub = lambda a, b: [a[k] - b[k] for k in range(3)]
    cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    dot = lambda a, b: sum(a[k] * b[k] for k in range(3))
    b0, b1, b2 = sub(p0, p1), sub(p2, p1), sub(p3, p2)
    b1 = [v / math.hypot(*b1) for v in b1]
    v = [b0[k] - dot(b0, b1) * b1[k] for k in range(3)]             # the two outer bonds, projected off the middle one
    w = [b2[k] - dot(b2, b1) * b1[k] for k in range(3)]
    return math.degrees(math.atan2(dot(cross(b1, v), w), dot(v, w)))


def conformer(t):
    """anti near 180 degrees, gauche near 60, as chemists name the H-O-C-C rotamers of ethanol."""
    a = abs(t)
    return "anti" if a >= 150 else "gauche" if 30 <= a <= 90 else f"neither anti nor gauche ({t:.0f}°)"


def hocc(pos, near, els):
    """The H-O-C-C torsion of the first O that carries an H and a C whose C has another C; None if there is none."""
    for o, e in (els.items() if isinstance(els, dict) else enumerate(els)):
        if e != "O":
            continue
        hs = [n for n in near[o] if els[n] == "H"]
        cs = [n for n in near[o] if els[n] == "C"]
        for c in cs:
            cc = [n for n in near[c] if els[n] == "C"]
            if hs and cc:
                return torsion(pos[hs[0]], pos[o], pos[c], pos[cc[0]])
    return None


def pair(a, b):
    return "–".join(sorted([a, b], key=lambda e: ("C", "N", "O", "H").index(e) if e in "CNOH" else 9))


def report():
    ref = json.loads((REF / "geometry.json").read_text())
    lib = json.loads((ROOT / "data" / "library.json").read_text())["compounds"]
    lines = ["# Geometry check: the bundled shapes against experiment", "",
             "Generated by `tools/geometry_check.py` from `data/library.json` and `tools/reference/geometry.json`. Do not edit by hand.", "",
             "The 3D shapes Molecule Lab shows come from PubChem, which computes them (PubChem3D, with OpenEye's OMEGA) and says each one "
             "\"is not at an energy minimum and may not represent the lowest energetic form\". This page measures the bundled shapes of five "
             "small molecules the same way the page's \"Bonds and angles\" table does, and sets them beside experimental values. "
             "Nothing was adjusted to make them agree.", "",
             f"Reference: {ref['source']['citation']}. Experimental geometry pages retrieved {ref['source']['retrieved']}; "
             "the address of each page and the paper CCCBDB names for each value are listed below. Only the values are used; no CCCBDB table is copied.", "",
             "How to read it: \"PubChem shape\" is the mean over every bond or angle of that kind in the bundled record, with the range when they differ. "
             "Differences are PubChem minus experiment. Experimental bond lengths are of different kinds (CCCBDB marks them, for example equilibrium "
             "r<sub>e</sub> or zero-point r<sub>0</sub>); the kind is given in the comment column where CCCBDB states it.", ""]
    summary = {}
    for key, cas in MOLECULES:
        m, c = ref["molecules"][key], lib[key]
        lengths, angles = measured(c)
        lines += [f"## {key} (PubChem CID {c['cid']})", "", f"CCCBDB page: {m['url']}", ""]
        labels = {i + 1: a["el"] for i, a in enumerate(m["atoms"])}
        # the H-O-C-C rotamer of each structure: an angle at or next to the O differs between rotamers, so it is only
        # compared when both structures are the same rotamer (CHEM-2: CCCBDB's ethanol is anti, PubChem's gauche)
        near_exp = {i + 1: [] for i in range(len(m["atoms"]))}
        for row in m["coordinates"]:
            if row["name"].startswith("r") and len(row["atoms"]) == 2 and all(n in near_exp for n in row["atoms"]):
                a, b = row["atoms"]; near_exp[a].append(b); near_exp[b].append(a)
        t_exp = hocc({i + 1: a["xyz"] for i, a in enumerate(m["atoms"])}, near_exp, labels)
        near_pc = [[] for _ in c["atoms"]]
        for a, b, _ in c["bonds"]:
            near_pc[a].append(b); near_pc[b].append(a)
        t_pc = hocc([a[1:] for a in c["atoms"]], near_pc, [a[0] for a in c["atoms"]])
        unlike = t_exp is not None and t_pc is not None and conformer(t_exp) != conformer(t_pc)
        if t_exp is not None and t_pc is not None:
            lines += [f"H–O–C–C torsion: {t_exp:.1f}° in the experimental structure ({conformer(t_exp)}), {t_pc:.1f}° in the PubChem shape "
                      f"({conformer(t_pc)})." + (" They are different rotamers, so the angles at the O and at the carbon bonded to it are shown "
                      "but not compared, and are left out of the summary." if unlike else ""), ""]
        lines += ["| Coordinate | Experiment (CCCBDB) | PubChem shape | Difference | CCCBDB reference | Comment |", "|---|---|---|---|---|---|"]
        for row in m["coordinates"]:
            els = [labels.get(n, "?") for n in row["atoms"]]
            exp = float(row["value"])
            if "?" in els or row["name"].startswith("aX"):
                lines.append(f"| {row['name']} | {row['value']}° | not compared: an angle to a point on the symmetry axis, not between two bonds | — | {row.get('ref') or ''} | {row.get('comment', '')} |")
                continue
            if row["name"].startswith("r") and len(els) == 2:
                got = [d for a, b, d in lengths if pair(a, b) == pair(*els)]
                unit, digits, what = " Å", 3, f"{pair(*els)} bond length"
            elif row["name"].startswith("a") and len(els) == 3:
                got = [t for p, i, q, t in angles if i == els[1] and sorted([p, q]) == sorted([els[0], els[2]])]
                unit, digits, what = "°", 1, f"{els[0]}–{els[1]}–{els[2]} angle"
            else:
                got, unit, digits, what = [], "", 3, row["name"]
            ref_text = row.get("ref") or ""
            rotamer = unlike and unit == "°" and "O" in els
            if got:
                mean = sum(got) / len(got)
                shown = f"{mean:.{digits}f}{unit}" + (f" ({min(got):.{digits}f} to {max(got):.{digits}f})" if max(got) - min(got) >= 10 ** -digits else "")
                diff = f"{mean - exp:+.{digits}f}{unit}" + (" (different rotamers: not compared)" if rotamer else "")
                if not rotamer:
                    # one entry per kind of coordinate: three experimental C-H rows against one PubChem mean are one comparison
                    summary[(key, what)] = max(summary.get((key, what), (0, unit)), (abs(mean - exp), unit))
            else:
                shown, diff = "not in the bundled record", "—"
            lines.append(f"| {what} | {row['value']}{unit} | {shown} | {diff} | {ref_text} | {row.get('comment', '')} |")
        if key == "ethanol":
            lines += ["", "CCCBDB gives three C–H lengths (two kinds of methyl C–H and the methylene C–H); the PubChem value in each of those rows is the mean of all five C–H bonds in the record, so only the mean is compared."]
        lines += ["", "References named by CCCBDB on this page:", ""]
        lines += [f"- {sq}: {txt}" for sq, txt in sorted(m["references"].items())]
        lines.append("")
    worst_r = max((d for d, u in summary.values() if u == " Å"), default=0)
    worst_a = max((d for d, u in summary.values() if u == "°"), default=0)
    lines += ["## H2 and F2: drawn at their experimental bond length", "",
              "PubChem keeps no 3D record for these two molecules, so the page draws each as two atoms at the experimental bond length "
              "below (`tools/build_data.py`), with the decimals CCCBDB gives. Nothing is computed for them, so there is nothing to compare.", "",
              "| Molecule | Bond length (CCCBDB) | CCCBDB reference | Comment | Drawn at | CCCBDB page, retrieved |", "|---|---|---|---|---|---|"]
    for key, cas in DIATOMICS:
        d, c = ref["diatomics"][key], lib[key]
        row = next(r for r in d["coordinates"] if r["name"].startswith("r"))
        drawn = math.dist(c["atoms"][0][1:], c["atoms"][1][1:])
        lines.append(f"| {key} ({c['formula']}) | {row['value']} Å | {row.get('ref') or ''} | {row.get('comment', '')} | "
                     f"{drawn:.{len(row['value'].split('.')[1])}f} Å | {d['url']}, {d['retrieved']} |")
    refs = sorted({(sq, txt) for key, _ in DIATOMICS for sq, txt in ref["diatomics"][key]["references"].items()})
    lines += ["", "References named by CCCBDB on these pages:", ""] + [f"- {sq}: {txt}" for sq, txt in refs] + [""]
    lines += ["## In short", "",
              f"Over the {len(summary)} kinds of coordinate compared (the three ethanol C–H rows count as one), the largest bond-length difference is {worst_r:.3f} Å and the largest angle "
              f"difference is {worst_a:.1f}°. The shapes are close enough to show which way the atoms point and roughly how long the bonds "
              "are; they are not a measurement, and the page says so next to every computed shape.", "",
              "Not compared: molecules other than these five; the angles at ethanol's O and at the carbon bonded to it (different rotamers); "
              "vibrational averaging; the experimental uncertainties (CCCBDB gives them on the papers it cites, not on these pages).", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    if "--fetch" in sys.argv:
        fetch()
    text = report()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            sys.exit("docs/GEOMETRY-CHECK.md is not what tools/geometry_check.py writes: run it and commit the result")
        print("GEOMETRY OK: docs/GEOMETRY-CHECK.md matches")
    else:
        OUT.write_text(text)
        print(f"wrote {OUT.relative_to(ROOT)}")
