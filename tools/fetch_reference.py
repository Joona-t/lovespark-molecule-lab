#!/usr/bin/env python3
"""Fetch the reference sources behind Molecule Lab's element and crystal data, and write our own derived files.

    python3 tools/fetch_reference.py          # needs the network; run rarely (when a source publishes new values)
    python3 tools/fetch_reference.py --pages  # re-derive from the pages already in tools/reference/pages/ (no network)

No number in data/ is typed in by hand. This script reads every value from a fetched page and writes it to
tools/reference/*.json with the page it came from: the URL, the citation, the day it was retrieved and the sha256 of
the page. tools/build_data.py --offline then builds data/ from tools/cache/ and tools/reference/ only.

The pages themselves are kept in tools/reference/pages/, which git ignores: most are copyrighted (CIAAW, NIST, LANL,
Jmol, the IUPAC Red Book, Wikipedia), and only the single facts we derive from them are committed, each with its
citation. Two kinds of file are committed whole, under tools/cache/ and listed in tools/cache/MANIFEST.json: COD crystal
records and PubChem answers. Each COD record carries its own notice, kept in the file: the records contributed to COD
directly say "All data on this site have been placed in the public domain by the contributors."; the records COD took
from the American Mineralogist Crystal Structure Database or IUCr Journals say "The file may be used within the
scientific community so long as proper attribution is given to the journal article from which the data were obtained."
(CREDITS.md names that article for every record). PubChem gives no single licence for its answers: each data source
sets its own terms, and PubChem pages also say "without restriction" and "may be copyrighted" (research/RESEARCH-data.md); PRE-PUBLIC-CHECKLIST.md leaves that question to Joona.

Manners: at most one request every 0.6 s to any host, a generic user agent, nothing personal in any request, and no
bot-wall bypassing. A source that cannot be fetched stops the script with its name; nothing is invented in its place.

Sources (see CREDITS.md):
  atomic weights      CIAAW, Standard Atomic Weights 2024 and Abridged Standard Atomic Weights 2024 (Prohaska et al. 2022)
  longest-lived       CIAAW, Radioactive elements (from the 2026 Nubase evaluation)
  isotopes            CIAAW, Isotopic Compositions of the Elements 2024
  lawrencium          NIST Atomic Spectra Database 5.12, ground state of Lr I
  colours             Jmol's element colour table (jmol_constants.js)
  ionic radii         Shannon 1976, Acta Cryst A32:751, through the Database of Ionic Radii (Imperial College)
  discovery           Wikipedia, "Timeline of chemical element discoveries"
  phase notes         LANL periodic table (arsenic, helium); Wikipedia "Carbon"; ITS-90 aluminium point via Wikipedia
  structure classes   Wikipedia, "Periodic table (crystal structure)"
  formula order       IUPAC Red Book 2005, Table VI (element sequence)
  crystals            Crystallography Open Database (COD), search and CIF records; each record's own notice
  fixtures            PubChem PUG REST answers used by the tests and the layout check
"""
import csv, hashlib, html, io, json, math, re, statistics, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "tools" / "reference"
PAGES = REF / "pages"
CACHE = ROOT / "tools" / "cache"
MANIFEST = CACHE / "MANIFEST.json"
OFFLINE = "--pages" in sys.argv
UA = "Mozilla/5.0 (compatible; reference-fetch/1.0)"
sys.path.insert(0, str(Path(__file__).resolve().parent))
import crystal  # noqa: E402  (tools/crystal.py: CIF reading and cell maths, shared with build_data.py)

INDEX_FILE = PAGES / "INDEX.json"
INDEX = json.loads(INDEX_FILE.read_text()) if INDEX_FILE.exists() else {}
LAST = {}                                                          # host -> time of the last request


def today():
    return time.strftime("%Y-%m-%d", time.gmtime())


def http(url, timeout=40):
    host = urllib.parse.urlparse(url).netloc
    wait = 0.6 - (time.time() - LAST.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    LAST[host] = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def page(name, url, citation, mirrors=()):
    """The bytes of a source page, fetched once and kept in tools/reference/pages/. Returns (bytes, source record)."""
    PAGES.mkdir(parents=True, exist_ok=True)
    f = PAGES / name
    if not f.exists():
        if OFFLINE:
            sys.exit(f"--pages: {name} is not in tools/reference/pages/")
        err = None
        for u in (url, *mirrors):
            try:
                data = http(u)
                break
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                err = f"{u}: {e}"
        else:
            sys.exit(f"could not fetch {name}: {err}")
        f.write_bytes(data)
        INDEX[name] = {"url": u, "retrieved": today()}
        INDEX_FILE.write_text(json.dumps(INDEX, indent=1, sort_keys=True) + "\n")
    data = f.read_bytes()
    meta = INDEX[name]
    return data, {"url": meta["url"], "citation": citation, "retrieved": meta["retrieved"], "sha256": hashlib.sha256(data).hexdigest()}


def text_of(data):
    """An HTML page as plain text, one table cell or paragraph per line."""
    t = data.decode("utf-8", "replace")
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", t, flags=re.S | re.I)
    t = re.sub(r"<(br|/tr|/p|/li|/h\d|tr)\b[^>]*>", "\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = html.unescape(t).replace("\xa0", " ")
    return re.sub(r"[ \t]+", " ", t)


def write(name, obj):
    REF.mkdir(parents=True, exist_ok=True)
    (REF / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False, sort_keys=True) + "\n")
    print(f"wrote tools/reference/{name}")


# ------------------------------------------------------------------ CIAAW: atomic weights, isotopes
CIAAW_CITE = "CIAAW. Standard Atomic Weights 2024; Prohaska T et al. Standard atomic weights of the elements 2021 (IUPAC Technical Report). Pure Appl Chem 2022;94(5):573-600. doi:10.1515/pac-2019-0603"
SYMBOL_ROW = r"(?m)^\s*(\d{1,3})\s+([A-Z][a-z]?)\s+([a-z]+)\s+"


def atomic_weights():
    ab, s_ab = page("ciaaw-abridged.html", "https://www.ciaaw.org/abridged-atomic-weights.htm", "CIAAW. Abridged Standard Atomic Weights 2024. " + CIAAW_CITE)
    st, s_st = page("ciaaw-standard.html", "https://www.ciaaw.org/atomic-weights.htm", CIAAW_CITE)
    ra, s_ra = page("ciaaw-radioactive.html", "https://www.ciaaw.org/radioactive-elements.htm", "CIAAW. Radioactive elements: most stable known isotopes, from the 2026 Nubase evaluation")
    out = {}
    t = text_of(ab)
    for m in re.finditer(SYMBOL_ROW + r"(?:([\d.]+)\s*±\s*([\d.]+)|—)", t):
        z, sym = int(m.group(1)), m.group(2)
        out[sym] = {"z": z, "name": m.group(3)}
        if m.group(4):
            out[sym].update(value=m.group(4), uncertainty=m.group(5), src="ciaaw-abridged")
    assert len(out) == 118, f"CIAAW abridged table: {len(out)} rows, not 118"
    t = text_of(st)
    intervals = 0
    for m in re.finditer(SYMBOL_ROW + r"\[\s*([\d. ]+),\s*([\d. ]+)\]", t):
        sym = m.group(2)
        out[sym]["interval"] = [m.group(4).replace(" ", ""), m.group(5).replace(" ", "")]
        intervals += 1
    assert intervals == 14, f"CIAAW standard table: {intervals} interval elements, not 14"
    # one <tr> per isotope; the first row of an element carries Z, symbol and name (rowspan), the rows after it only A and half-life
    current = None
    unit = {"ms": 1e-3, "s": 1, "min": 60, "h": 3600, "d": 86400, "a": 31556952, "ka": 31556952e3, "Ma": 31556952e6}
    for tr in re.findall(r"<tr\b.*?</tr>", ra.decode("utf-8", "replace"), flags=re.S | re.I):
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).replace("\xa0", " ").strip() for c in re.findall(r"<td\b[^>]*>(.*?)</td>", tr, flags=re.S | re.I)]
        if len(cells) == 5 and cells[1] in out:
            current = cells[1]
            out[current].update(massNumbers=[], halfLives=[], src="ciaaw-radioactive")
            cells = cells[3:]
        if len(cells) != 2 or not current or not re.fullmatch(r"\d{1,3}", cells[0]):
            continue
        hl = re.fullmatch(r"([\d.]+)\([\d.]+\)\s*(ms|s|min|h|d|a|ka|Ma)", cells[1])
        assert hl, f"CIAAW radioactive: half-life {cells[1]!r} of {current}-{cells[0]} not understood"
        out[current]["massNumbers"].append(int(cells[0]))
        out[current]["halfLives"].append(cells[1])
        secs = float(hl.group(1)) * unit[hl.group(2)]
        if secs > out[current].get("_longest", (-1, 0))[0]:
            out[current]["_longest"] = (secs, int(cells[0]))
    for e in out.values():
        if "_longest" in e:
            e["longestLived"] = e.pop("_longest")[1]
    none = [s for s, e in out.items() if "value" not in e]
    with_numbers = [s for s in none if "massNumbers" in out[s]]
    assert len(none) == 34 and len(with_numbers) == 34, (len(none), len(with_numbers), sorted(set(none) - set(with_numbers)))
    write("atomic_weights.json", {"sources": {"ciaaw-abridged": s_ab, "ciaaw-standard": s_st, "ciaaw-radioactive": s_ra},
                                  "note": "value and uncertainty: abridged standard atomic weight. interval: the standard atomic weight interval (14 elements); for these the abridged value replaces the former conventional atomic weight (Prohaska et al. 2022, section on Table 1, columns 7 and 8). massNumbers: elements with no standard atomic weight; mass numbers and half-lives of the most stable known isotopes, in CIAAW's order (several are listed where the half-lives agree within their uncertainties); longestLived: the one with the longest stated half-life",
                                  "elements": out})
    return out


def isotopes(weights):
    data, src = page("ciaaw-isotopic.html", "https://www.ciaaw.org/isotopic-abundances.htm",
                     "CIAAW. Isotopic Compositions of the Elements 2024 (representative isotopic composition)")
    t = text_of(data)
    t = t[t.find("Isotopic Compositions of the Elements"):]
    comp, cur = {}, None
    for line in t.splitlines():
        m = re.match(r"\s*(\d{1,3})\s+([A-Z][a-z]?)\s+[a-z]+\s+(.*)$", line)
        rest = None
        if m:
            cur = m.group(2)
            comp.setdefault(cur, {})
            rest = m.group(3)
        elif cur and re.match(r"\s*\d", line):
            rest = line.strip()
        if rest is None:
            continue
        a = re.match(r"(\d{1,3})\s+(\[[^\]]*\]|[\d. ]+(?:\(\d+\))?|1)\s*", rest)
        if not a:
            continue
        A, ab = int(a.group(1)), a.group(2).strip()
        if ab.startswith("["):
            lo, hi = [float(x.replace(" ", "")) for x in ab.strip("[]").split(",")]
            mid = (lo + hi) / 2
        else:
            mid = float(re.sub(r"\(\d+\)", "", ab).replace(" ", ""))
        comp[cur][A] = {"text": ab, "fraction": mid}
    out = {}
    for sym, w in weights.items():
        nat = comp.get(sym, {})
        if "massNumbers" in w:
            out[sym] = {"A": w["longestLived"], "kind": "longest-lived", "src": "ciaaw-radioactive"}
            continue
        assert nat, f"no isotopic composition for {sym}"
        top = max(nat, key=lambda A: nat[A]["fraction"])
        out[sym] = {"A": top, "kind": "most-common", "abundance": nat[top]["text"], "fraction": round(nat[top]["fraction"], 6),
                    "natural": sorted(nat), "src": "ciaaw-isotopic"}
    assert len(out) == 118
    write("isotopes.json", {"sources": {"ciaaw-isotopic": src, "ciaaw-radioactive": json.loads((REF / "atomic_weights.json").read_text())["sources"]["ciaaw-radioactive"]},
                            "note": "A: mass number of the most abundant natural isotope (fraction: the representative abundance, or the middle of CIAAW's interval), or for elements with no standard atomic weight the isotope with the longest half-life among those CIAAW lists as most stable",
                            "elements": out})


# ------------------------------------------------------------------ NIST: lawrencium
def lawrencium():
    url = ("https://physics.nist.gov/cgi-bin/ASD/ie.pl?spectra=Lr+I&units=1&format=1&at_num_out=on&sp_name_out=on"
           "&ion_charge_out=on&el_name_out=on&shells_out=on&conf_out=on&level_out=on&e_out=0&biblio=on")
    data, src = page("nist-asd-lr.html", url, "Kramida A, Ralchenko Yu, Reader J and NIST ASD Team (2024). NIST Atomic Spectra Database (ver. 5.12). doi:10.18434/T4W30F")
    t = text_of(data)
    m = re.search(r"103\s*\|\s*Lr I\s*\|\s*0\s*\|\s*Lawrencium\s*\|\s*(\[Rn\][^|]+?)\s*\|", t)
    assert m, "NIST ASD: no Lr I row"
    shells = m.group(1).strip()                                     # "[Rn].5f14.7s2.7p"
    parts = [p if re.search(r"\d[spdf]\d+$", p) else p + "1" for p in shells.split(".")[1:]]
    write("configurations.json", {"sources": {"nist-asd-lr": src},
                                  "note": "Ground-state configuration of the neutral atom, used where PubChem's table differs from NIST (lawrencium only, by script against all 108 NIST rows during the 2026-12-04 audit)",
                                  "elements": {"Lr": {"config": "[Rn] " + " ".join(parts), "nist": shells, "src": "nist-asd-lr"}}})


# ------------------------------------------------------------------ Jmol colours
def colours():
    data, src = page("jmol_constants.js", "https://jmol.sourceforge.net/jscolors/jmol_constants.js",
                     "Jmol: an open-source Java viewer for chemical structures in 3D. Default element colours ('CPK' colours), https://jmol.sourceforge.net/jscolors/")
    out = {}
    for m in re.finditer(r"elemParams\[(\d+)\]\s*=\s*\['([A-Za-z]+)','([0-9A-Fa-f]{6})'", data.decode("latin-1")):
        out[m.group(2)] = {"z": int(m.group(1)), "hex": m.group(3).upper()}
    assert len(out) >= 100, len(out)
    write("colours.json", {"sources": {"jmol": src}, "note": "Jmol's default element colour (second column of elemParams)", "elements": out})


# ------------------------------------------------------------------ Shannon ionic radii
IONS = {"Na": 1, "K": 1, "Li": 1, "Cs": 1, "Mg": 2, "Zn": 2, "Cl": -1, "F": -1, "Br": -1, "O": -2, "S": -2}
ROMAN = {"II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12, "XIV": 14, "IVSQ": 4, "IIIPY": 3, "IVPY": 4}


def ionic_radii():
    out, sources = {}, {}
    for el, charge in IONS.items():
        data, src = page(f"shannon-{el}.html", f"http://abulafia.mt.ic.ac.uk/shannon/radius.php?Element={el}",
                         "Shannon RD. Revised effective ionic radii and systematic studies of interatomic distances in halides and chalcogenides. Acta Cryst A 1976;32:751-767. doi:10.1107/S0567739476001551; values as given by the Database of Ionic Radii, Atomistic Simulation Group, Imperial College London")
        sources[f"shannon-{el}"] = src
        rows, ion, q = [], None, None
        for tr in re.findall(r"<tr\b.*?</tr>", data.decode("utf-8", "replace"), flags=re.S | re.I):
            cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).replace("\xa0", " ").strip() for c in re.findall(r"<td\b[^>]*>(.*?)</td>", tr, flags=re.S | re.I)]
            if len(cells) == 7:                              # the first row of an ion: Ion and Charge span the rows below
                ion, q = cells[0], cells[1]
                cells = cells[2:]
            elif len(cells) == 6:                            # the first row of another charge of the same ion
                q = cells[0]
                cells = cells[1:]
            if len(cells) != 5 or ion != el or not re.fullmatch(r"-?\d+", q or "") or int(q) != charge:
                continue
            try:
                rows.append({"cn": cells[0].upper(), "spin": cells[1], "crystal": float(cells[2]), "ionic": float(cells[3]), "key": cells[4]})
            except ValueError:
                pass
        assert rows, f"Shannon: no {el}{charge:+d} rows"
        out[f"{el}{'+' if charge > 0 else '-'}{abs(charge) if abs(charge) > 1 else ''}"] = {"el": el, "charge": charge, "rows": rows, "src": f"shannon-{el}"}
    write("ionic_radii.json", {"sources": sources, "note": "Every row Shannon gives for the ion; cn is the coordination number in Roman numerals, radii in angstrom", "ions": out})


# ------------------------------------------------------------------ Wikipedia: discovery, structure classes; phase facts
WIKI = "https://en.wikipedia.org/w/index.php?title={}&action=raw"


def wiki(title):
    return page(f"wikipedia-{title}.txt", WIKI.format(title), f"Wikipedia, \"{title.replace('_', ' ')}\" (wikitext), CC BY-SA 4.0")


DISCOVERY_FIX = ["F", "Al", "Si", "Ca", "Ru", "No", "Rf", "Bh"]     # wrong in PubChem's table (audit 2026-12-04, finding A15)


def discovery():
    data, src = wiki("Timeline_of_chemical_element_discoveries")
    t = data.decode()
    rows = {}
    for r in re.split(r"\n\|-[^\n]*\n", t):
        cells = [c.strip() for c in re.split(r"\n\|\s?", "\n" + r)[1:]]
        if len(cells) >= 3 and re.fullmatch(r"\d{1,3}", cells[0] or ""):
            rows[int(cells[0])] = cells

    def year(cell):
        cell = re.sub(r"<!--.*?-->", "", cell)
        cell = re.sub(r"data-sort-value=[^|]*\|", "", cell)
        if "BC" in cell:
            return "BC"
        m = re.search(r"\b(\d{3,4})\b", cell)
        return int(m.group(1)) if m else None

    weights = json.loads((REF / "atomic_weights.json").read_text())["elements"]
    out, ancient = {}, {}
    for sym, w in weights.items():
        c = rows.get(w["z"])
        if not c:
            continue
        seen, isolated = year(c[2]), (year(c[4]) if len(c) > 4 and re.search(r"\d", c[4] or "") else None)
        ancient[sym] = seen == "BC" or (isinstance(seen, int) and seen < 500)
        if sym in DISCOVERY_FIX:
            out[sym] = {"recognised": seen, "isolated": isolated, "src": "wikipedia-timeline"}
    assert sorted(out) == sorted(DISCOVERY_FIX), sorted(out)
    write("discovery.json", {"sources": {"wikipedia-timeline": src},
                             "note": "recognised: the year in the timeline's first column (first observed or recognised; for elements made in a laboratory, first reported); isolated: the year it was first isolated, where the timeline gives one. ancient: the timeline dates the element before AD 500",
                             "elements": out, "ancient": ancient})


def structure_classes():
    data, src = wiki("Periodic_table_(crystal_structure)")
    t = data.decode()
    stp = t[t.find("==Standard temperature and pressure=="):]
    stp = stp[:stp.find("\n==", 10)]
    legend = {}
    for m in re.finditer(r"\{\{legend\|([a-z]+)\|\[\[[^|\]]*\|([^\]]+)\]\] structures", stp):
        legend[m.group(1)] = m.group(2).lower()
    out = {}
    for m in re.finditer(r"background-color:([a-z]+);[^|]*\|\s*(\d{1,3})<br\s*/?>\s*\[\[[^|\]]*\|([A-Z][a-z]?)\]\]\s*<br\s*/?>\s*'''([^']+)'''", stp):
        colour, sym, label = m.group(1), m.group(3), m.group(4)
        if colour in legend:
            out[sym] = {"class": legend[colour], "type": label, "src": "wikipedia-crystal"}
    assert out.get("B", {}).get("class") == "rhombohedral", out.get("B")
    write("structure_classes.json", {"sources": {"wikipedia-crystal": src},
                                     "note": "The crystal class and structure type of each element solid at standard temperature and pressure, from the table's colour legend",
                                     "elements": out})


def phase_notes():
    lanl = {}
    for name in ("arsenic", "helium"):
        data, src = page(f"lanl-{name}.html", f"https://www.lanl.gov/science-engineering/periodic-table/element/{name}",
                         f"Los Alamos National Laboratory, Periodic Table of Elements: {name}")
        lanl[name] = (re.sub(r"\s+", " ", text_of(data)), src)
    carbon, s_c = wiki("Carbon")
    its, s_its = wiki("International_Temperature_Scale_of_1990")
    t_as, s_as = lanl["arsenic"]
    q_as = re.search(r"Because arsenic isn’t a metal, it doesn’t melt when heated, but sublimes", t_as)
    t_he, s_he = lanl["helium"]
    q_he = re.search(r"it’s the only element that can’t be solidified or frozen at normal atmospheric pressure", t_he)
    c = carbon.decode()
    q_c = re.search(r"At \[\[atmospheric pressure\]\] it has no melting point, as its \[\[triple point\]\] is at \{\{convert\|([\d.]+)\|±\|[\d.]+\|MPa[^}]*\}\} and \{\{convert\|(\d+)\|±\|\d+\|K", c)
    he_p = re.search(r"Pressures above about \{\{convert\|(\d+)\|atm", wiki("Helium")[0].decode())
    s_he_wp = wiki("Helium")[1]
    q_al = re.search(r"freezing point of aluminium \(\{\{val\|([\d.]+)\|u=K\}\}", its.decode())
    assert q_as and q_he and q_c and he_p and q_al, (bool(q_as), bool(q_he), bool(q_c), bool(he_p), bool(q_al))
    write("phase_notes.json", {
        "sources": {"lanl-arsenic": s_as, "lanl-helium": s_he, "wikipedia-carbon": s_c, "wikipedia-helium": s_he_wp, "wikipedia-its90": s_its},
        "note": "Facts that change how a melting or boiling point may be shown. quote: the sentence it rests on, as written in the source",
        "elements": {
            "As": {"sublimes": True, "quote": q_as.group(0), "src": "lanl-arsenic"},
            "He": {"meltsOnlyUnderPressure": True, "pressureAtm": int(he_p.group(1)), "quote": q_he.group(0), "src": ["lanl-helium", "wikipedia-helium"]},
            "C": {"sublimes": True, "triplePointMPa": float(q_c.group(1)), "triplePointK": int(q_c.group(2)), "quote": "At atmospheric pressure it has no melting point", "src": "wikipedia-carbon"},
            "Al": {"melt": float(q_al.group(1)), "quote": "the freezing point of aluminium (933.473 K)", "src": "wikipedia-its90",
                   "primary": "Preston-Thomas H. The International Temperature Scale of 1990 (ITS-90). Metrologia 1990;27:3-10. doi:10.1088/0026-1394/27/1/002"},
        }})


# ------------------------------------------------------------------ IUPAC Red Book: element sequence (Table VI)
def element_sequence():
    data, src = page("iupac-red-book-2005.pdf", "https://iupac.org/wp-content/uploads/2016/07/Red_Book_2005.pdf",
                     "Connelly NG, Damhus T, Hartshorn RM, Hutton AT (eds). Nomenclature of Inorganic Chemistry: IUPAC Recommendations 2005. RSC Publishing; Table VI (element sequence) and IR-2.15.3.1")
    txt = subprocess.run(["pdftotext", "-layout", str(PAGES / "iupac-red-book-2005.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    i = txt.find("Table VI Element sequence")
    block = txt[i:txt.find("TABLE VI", i)].splitlines()[1:]
    cols = {}                                                       # x position -> symbols top to bottom
    for line in block:
        for m in re.finditer(r"\b([A-Z][a-z]?)\b", line):
            if m.group(1) == "H":
                continue                                            # H has its own place (IR-2.15.3.1)
            cols.setdefault(m.start(), []).append(m.group(1))
    # columns run from the right (the least metallic, group 17) to the left (group 18 is drawn first in each row)
    xs = sorted(cols, reverse=True)
    seq = []
    for x in xs:
        if cols[x][0] == "N":
            seq.append("H")                                         # after group 16 (O..Po), before group 15
        seq.extend(cols[x])
    assert re.search(r"encountered\s+last\s+when\s+following\s+the\s+arrow", txt), "Red Book: the ordering rule of IR-2.15.3.1 is not in the text"
    # the source's own examples must come out right: the element met later is written first
    rank = {s: k for k, s in enumerate(seq)}
    for first, second in [("S", "Cl"), ("O", "Cl"), ("H", "Te"), ("Al", "H"), ("Rb", "Br"), ("N", "H"), ("H", "S"), ("O", "F")]:
        assert rank[first] > rank[second], (first, second)
    write("element_sequence.json", {"sources": {"iupac-red-book": src},
                                    "note": "Table VI order, the first element met first. In the formula of a binary compound the element met later is written first (IR-2.15.3.1(a)). Lanthanoids and actinoids other than La, Lu, Ac, Lr are not in the table",
                                    "sequence": seq})


# ------------------------------------------------------------------ COD: crystal records
COD = ["https://www.crystallography.net/cod/", "http://qiserver.ugr.es/cod/"]
COD_DOWN = set()
COD_CITE = "Crystallography Open Database (COD), each record under the notice in its file. Grazulis S et al. Crystallography Open Database (COD): an open-access collection of crystal structures and platform for world-wide collaboration. Nucleic Acids Res 2012;40:D420-D427"


def cod_get(path, name):
    """A COD file from the main server, or its Granada mirror when the main server does not answer."""
    urls = [b + path for b in COD if b not in COD_DOWN]
    for u in urls:
        try:
            return page(name, u, COD_CITE)
        except SystemExit:
            COD_DOWN.add(u[:u.index("/cod/") + 5])
    sys.exit(f"COD: could not fetch {path}")


def cod_search(formula):
    slug = formula.replace(" ", "")
    data, src = cod_get(f"result.php?formula={urllib.parse.quote(formula)}&format=csv", f"cod-search-{slug}.csv")
    rows = list(csv.DictReader([l for l in data.decode("utf-8", "replace").splitlines() if not l.startswith("#")]))
    return rows, src


def flt(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def choose(rows, sg, check=None, prefer=None, why_prefer=""):
    """The record the rule picks (audit 2026-12-04, change-set B):
    candidates are records of the right space group at normal pressure (none stated, or at most 110 kPa); a record whose
    cell edge a (or c) is more than 1% from the median of the candidates is set aside as a different phase or a bad
    record. Records that state a temperature outside 288 to 303 K are left out first. Then: prefer a record that states a temperature between 288 and 303 K; among those, one that states an
    uncertainty for a, then the temperature closest to 298 K, then the lowest COD number. Otherwise the Wyckoff record."""
    cands = []
    for r in rows:
        if int(r["sgNumber"] or 0) not in sg:
            continue
        p = [flt(r[k]) for k in ("cellpressure", "diffrpressure") if flt(r[k]) is not None]
        if p and max(p) > 110:
            continue
        if check and not check(r):
            continue
        t = next((flt(r[k]) for k in ("celltemp", "diffrtemp") if flt(r[k]) is not None), None)
        if t is not None and not 288 <= t <= 303:
            continue                                         # measured cold or hot: never chosen, and it would skew the median
        cands.append(r)
    if not cands:
        return None, "no record of this space group at normal pressure"
    for k in ("a", "c"):
        med = statistics.median(flt(r[k]) for r in cands)
        cands = [r for r in cands if abs(flt(r[k]) / med - 1) <= 0.01]
    temp = lambda r: next((flt(r[k]) for k in ("celltemp", "diffrtemp") if flt(r[k]) is not None), None)
    warm = [r for r in cands if temp(r) is not None and 288 <= temp(r) <= 303]
    if warm:
        warm.sort(key=lambda r: (0 if r["siga"] else 1, abs(temp(r) - 298), int(r["file"])))
        r = warm[0]
        return r, f"states {temp(r):g} K" + (" and an uncertainty" if r["siga"] else "") + f"; {len(warm)} of {len(cands)} candidates state 288 to 303 K"
    wy = sorted([r for r in cands if "Wyckoff" in (r["authors"] or "")], key=lambda r: int(r["file"]))
    if wy:
        return wy[0], f"no candidate states 288 to 303 K; the Wyckoff record ({len(cands)} candidates)"
    if prefer and any(r["file"] == prefer for r in cands):
        return next(r for r in cands if r["file"] == prefer), f"no candidate states 288 to 303 K and none is from Wyckoff; {why_prefer}"
    return None, f"no candidate states 288 to 303 K and none is from Wyckoff ({len(cands)} candidates)"


def cache_file(name, data, url):
    """A file committed under tools/cache/, with its manifest entry (each COD record keeps its own notice; see the top)."""
    man = json.loads(MANIFEST.read_text())
    f = CACHE / name
    sha = hashlib.sha256(data).hexdigest()
    old = man["files"].get(name)
    if old and old["sha256"] == sha:
        return
    f.write_bytes(data)
    man["files"][name] = {"url": url, "sha256": sha, "retrieved": INDEX.get(name, {}).get("retrieved", today())}
    MANIFEST.write_text(json.dumps(man, indent=1, sort_keys=True) + "\n")


# What to draw from COD. sg: space-group numbers of the phase; check: a further test of the phase.
HEX_C = lambda lo, hi: (lambda r: lo <= flt(r["c"]) / flt(r["a"]) <= hi)
CRYSTALS = [
    # the 8 salts and diamond (replacing the Wikipedia cell edges)
    {"key": "sodium chloride", "formula": "Cl Na", "sg": [225], "type": "rocksalt"},
    {"key": "potassium chloride", "formula": "Cl K", "sg": [225], "type": "rocksalt"},
    {"key": "lithium fluoride", "formula": "F Li", "sg": [225], "type": "rocksalt"},
    {"key": "sodium fluoride", "formula": "F Na", "sg": [225], "type": "rocksalt"},
    {"key": "potassium bromide", "formula": "Br K", "sg": [225], "type": "rocksalt"},
    {"key": "magnesium oxide", "formula": "Mg O", "sg": [225], "type": "rocksalt"},
    {"key": "caesium chloride", "formula": "Cl Cs", "sg": [221], "type": "cscl"},
    {"key": "zinc sulfide", "formula": "S Zn", "sg": [216], "type": "zincblende", "prefer": "9000107",
     "whyPrefer": "Skinner 1961, the study of sphalerite cell edges named first in research/RESEARCH-data.md table 3"},
    {"key": "diamond", "formula": "C", "sg": [227], "type": "diamond"},
    # crystals drawn from their cell: carbon's standard form, a network solid, chains, double hexagonal metals
    {"key": "graphite", "formula": "C", "sg": [194, 186], "type": "cell", "check": HEX_C(2.6, 2.8)},
    {"key": "quartz", "formula": "O2 Si", "sg": [152, 154], "type": "cell"},
    {"key": "Se", "formula": "Se", "sg": [152, 154], "type": "cell"},
    {"key": "Te", "formula": "Te", "sg": [152, 154], "type": "cell"},
    {"key": "La", "formula": "La", "sg": [194], "type": "cell", "check": HEX_C(3.0, 3.4)},
    {"key": "Pr", "formula": "Pr", "sg": [194], "type": "cell", "check": HEX_C(3.0, 3.4)},
    {"key": "Nd", "formula": "Nd", "sg": [194], "type": "cell", "check": HEX_C(3.0, 3.4)},
]
SG_OF_TYPE = {"bcc": [229], "fcc": [225], "hcp": [194], "diamond": [227], "sc": [221]}


def failing_elements(weights):
    """Elements whose ASE cell gives a density more than 3% from PubChem's listed density: they need a COD cell."""
    ase = json.loads((ROOT / "tools" / "ase_reference_states.json").read_text())
    pt = json.loads((CACHE / "periodictable.json").read_text())["Table"]
    cols = pt["Columns"]["Column"]
    rows = {r["Cell"][1]: dict(zip(cols, r["Cell"])) for r in pt["Row"]}
    out = []
    for z, ref in enumerate(ase["states"]):
        sym = ase["symbols"][z]
        if not ref or ref.get("symmetry") not in SG_OF_TYPE or not ref.get("a") or ref.get("basis", 0) is None:
            continue
        if rows[sym]["StandardState"] != "Solid" or not flt(rows[sym]["Density"]) or "value" not in weights[sym]:
            continue
        rho = crystal.density_of_type(ref["symmetry"], ref["a"], ref.get("c/a"), float(weights[sym]["value"]))
        if abs(rho / float(rows[sym]["Density"]) - 1) > 0.03:
            out.append((sym, ref["symmetry"], rho, float(rows[sym]["Density"])))
    return out


def crystals(weights):
    plan = list(CRYSTALS)
    failing = failing_elements(weights)
    for sym, typ, rho, listed in failing:
        if not any(c["key"] == sym for c in plan):
            plan.append({"key": sym, "formula": sym, "sg": SG_OF_TYPE[typ], "type": typ, "aseDensity": round(rho, 4), "listedDensity": listed})
    out, sources = {}, {}
    for c in plan:
        rows, src = cod_search(c["formula"])
        sources[f"cod-search-{c['formula'].replace(' ', '')}"] = src
        r, why = choose(rows, c["sg"], c.get("check"), c.get("prefer"), c.get("whyPrefer", ""))
        entry = {"formula": c["formula"], "type": c["type"], "spaceGroups": c["sg"], "why": why}
        for k in ("aseDensity", "listedDensity"):
            if k in c:
                entry[k] = c[k]
        if r is None:
            entry["cod"] = None
            out[c["key"]] = entry
            print(f"  {c['key']}: none chosen ({why})")
            continue
        cid = r["file"]
        data, s_cif = cod_get(f"{cid}.cif", f"cod-{cid}.cif")
        cache_file(f"cod-{cid}.cif", data, s_cif["url"])
        # the cell edges and temperature as the record writes them ("6.6000", "5.6393(7)", "298(2)"): the CSV drops trailing zeros
        raw = lambda tag: (re.search(rf"^{tag}\s+(\S+)", data.decode("utf-8", "replace"), re.M) or [None, None])[1]
        temp = raw("_cell_measurement_temperature") or raw("_diffrn_ambient_temperature")
        entry.update(cod=int(cid), a=raw("_cell_length_a"), c=raw("_cell_length_c"), temperature=temp,
                     authors=r["authors"], title=r["title"], journal=r["journal"], year=r["year"], volume=r["volume"],
                     firstpage=r["firstpage"], lastpage=r["lastpage"], doi=r["doi"] or None, url=s_cif["url"], cifSha256=s_cif["sha256"])
        out[c["key"]] = entry
        print(f"  {c['key']}: COD {cid}, a = {entry['a']}, c = {entry['c']}, T = {temp} ({why})")
    write("crystals.json", {"sources": sources, "rule": choose.__doc__.split("\n", 1)[1].strip().replace("\n    ", " "),
                            "densityFailures": [{"symbol": s, "type": t, "aseDensity": round(d, 4), "listedDensity": l} for s, t, d, l in failing],
                            "crystals": out})


# ------------------------------------------------------------------ PubChem fixtures for the tests and the layout check
PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/"
FIXTURES = [
    ("3d-cid-24602.sdf", PUG + "cid/24602/SDF?record_type=3d"),            # heavy water: M  ISO
    ("3d-cid-7416.sdf", PUG + "cid/7416/SDF?record_type=3d"),              # nitrobenzene: formal charges in one piece
    ("2d-cid-10219726.sdf", PUG + "cid/10219726/SDF?record_type=2d"),      # ferrocene: neutral pieces, the metal apart
    ("2d-cid-145068.sdf", PUG + "cid/145068/SDF?record_type=2d"),          # nitric oxide: M  RAD
]
FORMULA_FIXTURES = ["C6H12O6", "CCaO3", "O3", "H2O4S", "O2Si", "C2H6O"]
FORMULA_PROPS = "Title,Charge,IsotopeAtomCount,CovalentUnitCount,ConnectivitySMILES"


def fixtures():
    for name, url in FIXTURES + [(f"formula3-{f}.json", f"{PUG}fastformula/{f}/property/{FORMULA_PROPS}/JSON?MaxRecords=60") for f in FORMULA_FIXTURES]:
        data, src = page(name, url, "PubChem PUG REST")
        if name.endswith(".json"):
            rows = json.loads(data)["PropertyTable"]["Properties"]
            assert any("ConnectivitySMILES" in r for r in rows), f"{name}: PubChem sent no ConnectivitySMILES"
        cache_file(name, data, url)
        print(f"  fixture {name}")


if __name__ == "__main__":
    w = atomic_weights()
    isotopes(w)
    lawrencium()
    colours()
    ionic_radii()
    discovery()
    structure_classes()
    phase_notes()
    element_sequence()
    crystals(w)
    fixtures()
    print("hosts:", ", ".join(sorted(LAST)) or "none (all pages were already kept)")
