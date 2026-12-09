#!/usr/bin/env python3
"""The patches Molecule Lab applies to OpenChemLib's compiled build, and the only way they are applied.

    python3 tools/patch_openchemlib.py SRC DST     # SRC: package/dist/openchemlib.js of openchemlib@9.26.0; DST: the patched copy

Each patch is one exact text replacement in the minified ES module build, with the number of times the text must be
found (a build where it is not found exactly that often is refused, never patched by guess). Why each patch exists, the
Java source it corresponds to and the proof are in vendor/openchemlib/PATCHES.md.
"""
import sys

PATCHES = [
    # OCL-1: MMFF94 atom typing. A terminal oxygen on a carbon that carries two terminal oxygens was typed O2CM (32,
    # carboxylate oxygen) whatever that carbon's degree, so carbon dioxide's oxygens were 32; no MMFF94 bond row 4-32
    # exists, and the empirical rule gave C=O an r0 of 1.405 A. A carboxylate carbon has three neighbours: with that
    # condition CO2's oxygens are O=C (7) and the bond takes MMFF94's own row 4-7 (r0 1.176 A, kb 14.916).
    # Java: org.openmolecules.chem.forcefield.mmff / com.actelion.research.chem.forcefield.mmff.type.Atom,
    #   isCarboxylateO = nOtoS == 2;   ->   isCarboxylateO = nOtoS == 2 && degree(mol, nbr) == 3;
    ("OCL-1", "t.D[lt]==6&&(K=Pn==2,", "t.D[lt]==6&&(K=Pn==2&&t.e[lt]+It(t,lt)==3,", 1),
]


def patch(text):
    for pid, old, new, n in PATCHES:
        found = text.count(old)
        if found != n:
            sys.exit(f"patch_openchemlib: {pid}: its text is in the build {found} times, not {n}: this is not the build the patch was made for")
        text = text.replace(old, new)
    return text


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, dst = sys.argv[1:]
    with open(src, encoding="utf-8") as f:
        out = patch(f.read())
    with open(dst, "w", encoding="utf-8") as f:
        f.write(out)
    print(f"patch_openchemlib: {len(PATCHES)} patch(es) applied: {src} -> {dst}")
