# Reading notes: topic gen-libs (JS and wasm cheminformatics libraries that could generate 3D structures)
Method: every source saved in full at research/sources/gen-<key>.txt; each quotation below is checked by `python3 research/check_quotes.py`. 'read: part' lists what was read versus searched.

## openchemlib-js README, cheminfo/Zakodium, openchemlib 9.26.0 (npm, 2026-11-11)
source file: research/sources/gen-ocl-js-readme.txt
read: full
> "JavaScript port of the [OpenChemLib](https://github.com/actelion/openchemlib) Java library."
> "Java JDK (Tested with version 25)"
> "[BSD-3-Clause](./LICENSE)"

Notes: OpenChemLib JS is a port of the Java library built with GWT from Java; the licence is BSD-3-Clause. Not a hand-written JS library, so it follows the Java code's behaviour.

## openchemlib package.json 9.26.0
source file: research/sources/gen-ocl-js-pkg.txt
read: full
> ""description": "Manipulate molecules""
> ""license": "BSD-3-Clause""
> ""build-js-min": "esbuild lib/index.js --minify --bundle --format=esm --outfile=dist/openchemlib.js""

Notes: Pure ESM bundle made with esbuild from GWT output; no wasm step in the build scripts. Licence field BSD-3-Clause.

## openchemlib-js LICENSE (cheminfo)
source file: research/sources/gen-ocl-js-license.txt
read: full
> "Redistributions in binary form must reproduce the above copyright notice,"
> "Neither the name of {{ project }} nor the names of its contributors"

Notes: Standard 3-clause BSD: redistribution allowed with the notice kept; commercial use is not restricted. Compatible with an MIT app if the notice ships with the vendored file (credits page).

## openchemlib.d.ts 9.26.0 (public API surface)
source file: research/sources/gen-ocl-js-dts.txt
read: part (read Resources, MoleculeFromSmilesOptions, Molecule.fromSmiles/fromMolfile/toMolfile, SmilesParser, ConformerGenerator, ForceFieldMMFF94, SDFileParser; grepped the rest of the 4100 lines for inchi, pdb, xyz, cif, charge)
> "Parse the provided `smiles` and return a `Molecule`."
> "@param molfile - MDL Molfile string in V2000 or V3000"
> "Fills all free valences of mol with explicit hydrogens and tries to"
> "New 3D-coordinates correctly reflect E/Z and R/S bond/atom parities."
> "static STRATEGY_LIKELY_SYSTEMATIC: number;"
> "constructor(seed: number);"
> "getOneConformerAsMolecule(mol: Molecule): Molecule | null;"
> "getNextConformerAsMolecule(mol?: Molecule): Molecule | null;"
> "Calculates the potential count of conformers by multiplying degrees of freedom"
> "static MMFF94S: 'MMFF94s';"
> "Can be `'MMFF94'`, `'MMFF94s'` or `'MMFF94s+'`."
> "minimise(options?: ForceFieldMinimiseOptions): number;"
> "Returns a MDL Molfile V3000 string."
> "Register the static resources."
> "This is needed for some APIs."
> "Fetch and register the static resources asynchronously from a URL."

Notes: Capabilities: input SMILES, MDL molfile V2000/V3000, SDF (SDFileParser), OpenChemLib idcode; output molfile V2000/V3000, SMILES. 3D: ConformerGenerator (torsion-set strategies, one conformer or an iterator of conformers, hydrogens added automatically, E/Z and R/S reproduced) and ForceFieldMMFF94 with energy and minimise (tables MMFF94, MMFF94s, MMFF94s+). The Resources object must be registered (fetch of resources.json) before the 3D and force-field code works. Not found in the d.ts (grep): InChI, PDB, XYZ, CIF/mmCIF parsers, and any partial-charge getter. [The charge claim is from a grep of the d.ts, not a source proof.]

## openchemlib 9.26.0 dist/resources.json: key list with sizes (computed by me from the file)
source file: research/sources/gen-ocl-js-resources-keys.txt
read: full
> "/resources/cod/torsionAngle.txt"
> "/resources/forcefield/mmff94/angle.csv"
> "/resources/forcefield/mmff94/94s/torsionPlus.csv"

Notes: The 1.35 MB resources.json carries the torsion database from the Crystallography Open Database (cod/) and the MMFF94 parameter tables, plus druglikeness and toxicity tables the conformer path does not need. The torsion and MMFF94 tables are 718 thousand characters of the 1.26 million in the file (about 57 percent), so a trimmed resources file is possible but untested [unverified].

## openchemlib.debug.js 9.26.0 (readable GWT output, 3.49 MB), searched for CSP-relevant constructs
source file: research/sources/gen-ocl-js-debugjs.txt
read: part (searched, not read end to end: eval(, new Function, new Worker, importScripts, WebAssembly, XMLHttpRequest, Resources)
> "throw new Error("static resources must be registered first");"
> "return new BufferedReader(new InputStreamReader_0(getResourceAsStream("/resources/" + sDatabase + resourceName)"

Notes: grep found 0 occurrences of eval(, new Worker, importScripts, WebAssembly, XMLHttpRequest; the only 'new Function' hits are Java class names (Function$lambda). So the bundle needs no 'unsafe-eval', no 'wasm-unsafe-eval' and no worker-src; it is plain script. The only network need is one same-origin fetch of resources.json (connect-src 'self'). The torsion database is read from the registered resources, and the code throws if they are not registered.

## actelion/openchemlib README (Java original)
source file: research/sources/gen-ocl-java-readme.txt
read: full
> "conformer generation, support for molfile and SMILES formats, energy minimization"
> "Its main focus is on organics chemistry and small molecules."

Notes: The authors state the focus is organic small molecules. That is the limit to tell users about (no promise for metals, inorganics, crystals).

## actelion/openchemlib LICENSE
source file: research/sources/gen-ocl-java-license.txt
read: full
> "Redistributions in binary form must reproduce the above copyright notice,"
> "3. Neither the name of the the copyright holder nor the"

Notes: BSD 3-clause (GitHub API reports NOASSERTION only because the text has the Actelion copyright header, not an SPDX file). Allows MIT-licensed redistribution and commercial use with the notice.

## ConformerGenerator.java (OpenChemLib, Thomas Sander)
source file: research/sources/gen-ocl-java-confgen.txt
read: part (read the class comment, constructors, getOneConformer, initialize; searched the remaining 46 KB)
> "* <li>All rotatable, non-ring bonds are determined."
> "* <li>For every rotatable bond a list of preferred torsion angles is determined based on from a COD statistics"
> "* of similar bond environments."
> "* <li>A dedicated (systematic, biased or random) torsion set strategy delivers collision-free torsion sets, i.e. conformers."
> "then a ConformerGenerator randomly takes one of the possible stereo isomers and generates conformers"
> "the ones not found in the cache are generated by self organization and not minimized afterawrds."
> "if (mol.getOccupiedValence(atom) > mol.getMaxValence(atom))"
> "mTorsionSetStrategy.setMaxTotalCount(400);"

Notes: Method: rigid fragments (self-organisation, cached) joined at rotatable non-ring bonds with torsions chosen from COD statistics, accepted when collision free. This is a fragment and torsion-database builder, not distance geometry. Notes: undefined stereocentres are resolved at random; rigid fragments are not force-field minimised unless the optimise flag is set; invalid valences return null; getOneConformer tries at most 400 torsion sets.

## ForceFieldMMFF94.java (OpenChemLib)
source file: research/sources/gen-ocl-java-ffmmff.txt
read: part (read the class comment, constructor, options; skimmed minimise)
> "* The MMFF ForceField class is the top level class used to perform"
> "* energy calculations/minimisation on a molecule."
> "public static final String MMFF94SPLUS = "MMFF94s+";"
> "throws BadAtomTypeException,BadRingAromException {"

Notes: MMFF94, MMFF94s and a variant MMFF94s+ are implemented, with seven energy terms and options for cutoff and dielectric. The constructor throws BadAtomTypeException or BadRingAromException when atom typing fails, so the caller must catch that and fall back (skip minimisation) for odd molecules.

## mmff/type/Atom.java (OpenChemLib MMFF atom typer)
source file: research/sources/gen-ocl-java-mmffatom.txt
read: part (read the ending of the switch and the zero fall-through; skimmed the rest)
> "// ----- Zinc -----"
> "// ----- Iodine -----"
> "// Fail with 0."

Notes: The MMFF atom typer returns 0 (failure) for anything it cannot type. The element branches I saw end at Zn, Br, I (and Na, Mg, Si, P, S, Cl, K, Ca, Fe, Cu by the case numbers 11 to 30 [unverified list]). Metals other than these will not minimise.

## MolfileCreator.java (OpenChemLib)
source file: research/sources/gen-ocl-java-molfilecreator.txt
read: part
> "mBuilder.append("OCL MolfileCreator  "+(mol.is3D()?"3D":"2D")+nl+nl);"

Notes: The molfile writer marks the file 3D or 2D from the molecule, so a molecule with generated 3D coordinates exports as a 3D molfile.

## @rdkit/rdkit README (RDKit MinimalLib, 2026.9.3)
source file: research/sources/gen-rdkit-js-readme.txt
read: full
> "The core WASM module comes from RDKit's [MinimalLib]"
> "`RDKit_minimal.wasm` - The compiled RDKit MinimalLib WASM binary"
> "That means the package has zero dependencies"
> "The binary is compiled directly from RDKit, so the license is unchanged."
> "BSD 3-Clause."

Notes: Official RDKit.js is a thin build of MinimalLib; BSD 3-Clause, zero dependencies, one wasm file.

## @rdkit/rdkit RDKit_minimal.d.ts 2026.9.3 (the complete JS API)
source file: research/sources/gen-rdkit-js-dts.txt
read: full
> "add_hs(): string;"
> "set_new_coords(): boolean;"
> "get_new_coords(): string;"
> "get_molblock(): string;"
> "get_v3Kmolblock(): string;"
> "get_inchi(): string;"
> "get_mol(input: EmbindString, details_json: EmbindString): Mol | null;"
> "use_legacy_stereo_perception(value: boolean): boolean;"

Notes: I read all 280 lines. The API has add_hs and set_new_coords/get_new_coords (2D depiction only), mol block output V2000 and V3000, InChI output, SMILES in, drawing, fingerprints, substructure, MCS, reactions. There is no embed, no conformer, no MMFF, no UFF, no force field of any kind. So the official npm package cannot make 3D shapes from SMILES.

## @rdkit/rdkit package.json
source file: research/sources/gen-rdkit-js-pkg.txt
read: full
> ""description": "RDKit MinimalLib compiled to WebAssembly""
> ""license": "BSD-3-Clause""

Notes: Licence BSD-3-Clause confirmed in the package metadata.

## RDKit Code/MinimalLib/CMakeLists.txt
source file: research/sources/gen-rdkit-ml-cmake.txt
read: full
> "set(MINIMAL_LIB_LIBRARIES "MolInterchange;Abbreviations;""
> ""SmilesParse;GraphMol;RDGeometryLib;""
> "MolStandardize DistGeomHelpers ForceFieldHelpers DistGeometry"

Notes: The MinimalLib (JS) target links MolInterchange, Abbreviations, CIPLabeler, MolDraw2D, Depictor, Descriptors, SubstructMatch, FileParsers, SmilesParse, GraphMol, Fingerprints and RGroupDecomposition. DistGeomHelpers, ForceFieldHelpers and DistGeometry (ETKDG and MMFF) appear only in the separate C-API (cffi) target. This is the cause of the missing 3D in RDKit.js, not an omission in the docs.

## RDKit MinimalLib common.h (mol_from_input)
source file: research/sources/gen-rdkit-ml-common-h.txt
read: part (lines 88 to 270 read; grep for the rest)
> "if (input.find("M  END") != std::string::npos) {"
> "input.find("commonchem") != std::string::npos ||"
> "res = MolBlockToMol(input, false, false, strictParsing);"
> "res = SmilesToMol(input, ps);"

Notes: Input detection: anything containing 'M  END' is a mol block, 'commonchem' or 'rdkitjson' is RDKit JSON, everything else is SMILES. No InChI, PDB, XYZ, mmCIF, MOL2 readers in the JS entry point (the include list has FileParsers but only MolBlockToMol is used for text input).

## RDKit MinimalLib minilib.cpp (set_new_coords)
source file: research/sources/gen-rdkit-ml-minilib-cpp.txt
read: part (read set_new_coords/get_new_coords/add_hs; grep for the rest)
> "RDDepict::compute2DCoords(get());"
> "std::string JSMolBase::get_new_coords(bool useCoordGen) const {"

Notes: set_new_coords calls compute2DCoords (CoordGen or the RDKit depictor): flat 2D layout, not 3D.

## RDKit MinimalLib docker/03_build.Dockerfile (official build recipe)
source file: research/sources/gen-rdkit-ml-dockerbuild.txt
read: full
> "-DRDK_BUILD_INCHI_SUPPORT=ON"
> "-s ALLOW_MEMORY_GROWTH=1 -s MAXIMUM_MEMORY=4GB -s MODULARIZE=1"
> "-s USE_PTHREADS=0"
> "emcmake cmake -DRDK_BUILD_FREETYPE_SUPPORT=ON -DRDK_BUILD_MINIMAL_LIB=ON"

Notes: The official build uses wasm exceptions (-fwasm-exceptions), no pthreads (so no SharedArrayBuffer, no COOP/COEP headers needed), memory growth to 4 GB. A custom build that also links DistGeomHelpers and ForceFieldHelpers is the documented way to add ETKDG; the megane-rdkit wrapper below did exactly that.

## RDKit Getting Started in Python (GettingStartedInPython.rst, master)
source file: research/sources/gen-rdkit-gettingstarted.txt
read: part (embedding and force-field sections, lines 680 to 800)
> "Since the 2018.09 release of the RDKit, ETKDG is the default conformer"
> "generation method. Since the 2024.03 release ETKDGv3 is the default."
> "Note that the conformers that result from this procedure tend to be fairly ugly."
> "*Disclaimer/Warning*: Conformer generation is a difficult and subtle task."
> "however, that the newer ETKDG method [#riniker2]_ is suitable for most purposes."

Notes: RDKit's own position: ETKDG is suitable for most purposes; the older plain distance geometry gives ugly conformers needing a force field; conformer generation 'is a difficult and subtle task' and is not a replacement for a real conformer analysis tool. Use as the honest wording for the app.

## RDKit Book, Conformer Generation chapter (RDKit_Book.rst, master)
source file: research/sources/gen-rdkit-book.txt
read: part (lines 2700 to 2800)
> "methods.  The original method used distance geometry."
> "from the Cambridge Structural Database (CSD) to correct the conformers after"
> "generally good enough to allow them to be used "as is""
> "- ``useRandomCoords``: (default False)"
> "- ``enforceChirality``: (default True)"

Notes: ETKDG = distance geometry plus CSD torsion preferences, usable without a further minimisation for many applications; useRandomCoords is the fallback for hard molecules; enforceChirality default true. ETKDGv3 adds small-ring and macrocycle torsions.

## megane-rdkit README (hodakamori, npm 0.1.0, 2026-09-20)
source file: research/sources/gen-megane-readme.txt
read: full
> "the official RDKit.js"
> "(`@rdkit/rdkit`, MinimalLib) exposes only 2D coordinate"
> "generation (`set_new_coords`)"
> "3D conformer embedding (ETKDG) with MMFF94/UFF"
> "a pure-JS alternative (openchemlib-js) measured 10–50× slower than"
> "`embed` takes tens to hundreds of"
> "milliseconds for drug-sized molecules, so in the browser load and call it"
> "`embed` accepts a SMILES or an MDL mol block (auto-detected)."
> "Open Babel was ruled out for being GPL-2."

Notes: A third party independently confirms the gap in RDKit.js and fills it with a 3.5 MB wasm that links only DistGeomHelpers, ForceFieldHelpers, FileParsers and SmilesParse. Inputs SMILES or mol block; MMFF94s default, MMFF94 or UFF or none; conformer count; seed; output one V2000 mol block per conformer. The '10 to 50 times slower than RDKit' for openchemlib-js is the author's own measurement, unpublished data in this README [unverified]; it is about speed, not quality. Caveat: version 0.1.0, one release, one maintainer, 0 stars, created 2026-09-20.

## megane-rdkit CMakeLists.txt
source file: research/sources/gen-megane-cmake.txt
read: full
> ""-fwasm-exceptions""
> ""-sALLOW_MEMORY_GROWTH=1""
> ""-sFILESYSTEM=0""
> ""-sENVIRONMENT=web,worker,node""

Notes: Build flags: wasm exceptions, memory growth, no filesystem, web, worker and node. No pthreads, no eval-based glue (modularised ES6 export). Needs 'wasm-unsafe-eval' in CSP like any wasm.

## megane-rdkit THIRD_PARTY_LICENSES.md
source file: research/sources/gen-megane-third.txt
read: full
> "Eigen (`EIGEN_TAG`, https://eigen.tuxfamily.org)"
> "Mozilla"
> "Public"
> "License 2.0 (file-level copyleft on Eigen's own sources"
> "Boost Software License 1.0."

Notes: The wasm statically links RDKit (BSD-3), Boost (BSL-1.0), zlib, Eigen (MPL-2.0 header only, unmodified) and the Emscripten runtime (MIT). MPL-2.0 is file-level copyleft: ship Eigen's notice and keep a link to its source; that does not force the app to change licence.

## megane-rdkit index.d.ts (API)
source file: research/sources/gen-megane-dts.txt
read: full
> "forceField?: "MMFF94s" | "MMFF94" | "UFF" | "none";"
> "embed(input: string, options?: EmbedOptions): EmbedResult;"
> "molblocks: string[];"
> "energies: (number | null)[];"
> "retryWithRandomCoords?: boolean;"

Notes: Whole API is one function embed(input, options) returning mol blocks, energies in kcal/mol, convergence flags and warnings. No stereo-check function, no InChI, no format conversion beyond SMILES and mol block in.

## megane-rdkit package.json
source file: research/sources/gen-megane-pkg.txt
read: full
> ""license": "BSD-3-Clause""
> ""version": "0.1.0""

Notes: Licence BSD-3-Clause, version 0.1.0.

## megane-rdkit src/megane_rdkit.cpp
source file: research/sources/gen-megane-cpp.txt
read: part (header comment, Options, parseInput)
> "// The official RDKit MinimalLib (RDKit.js) exposes only 2D coordinate"
> "// generation; this wrapper exists to make ETKDG available without Python."
> "// Add the hydrogens the valences call for before embedding (ETKDG needs them)."
> "std::string forceField = "MMFF94s";"
> "// (RDKit's own advice for large or strained molecules)."

Notes: Confirms the design: parse, add hydrogens, ETKDG, then MMFF94s or UFF, retry with random coordinates on failure. This is the recipe to follow if we build our own wasm from RDKit.

## sci-form README (jigonzalez930209, npm sci-form-wasm 3.1.0)
source file: research/sources/gen-sciform-readme.txt
read: part (features, quick start, conformer pipeline, benchmark; not the 30 KB of chemistry-module detail)
> "Generates chemically valid 3D coordinates from SMILES strings with RDKit-quality accuracy (ETKDGv2)"
> "| Embed success | 97.7% |"
> "| Average RMSD | 0.064 Å |"
> "Zero runtime dependencies"
> "**Stable** | *(default)* | ETKDG, UFF/MMFF94"

Notes: A new pure-Rust ETKDGv2 implementation compiled to wasm, MIT. Accuracy numbers are the author's own: embed success 97.7 percent on 131 molecules; heavy-atom pairwise-distance RMSD against RDKit of 0.064 Å average. No independent evaluation found [unverified]. 1,279 commits by one author in nine months, 4 stars: very young. Input is SMILES only in the small build.

## sci-form-conformer README
source file: research/sources/gen-sciform-conformer-readme.txt
read: full
> "Lightweight, JSON-free WebAssembly build of sci-form's conformer generation"
> "and UFF force-field paths."

Notes: A conformer-only npm build: 478 KB wasm (174 KB gzip). Exports embed_typed(smiles, seed) and UFF energy and gradient only (see the d.ts), no MMFF minimiser, no molfile input.

## sci-form-conformer d.ts
source file: research/sources/gen-sciform-conformer-dts.txt
read: full
> "export function embed_typed(smiles: string, seed: bigint): Embedding;"
> "export function compute_uff_energy_typed(smiles: string, coords: Float64Array): number;"

Notes: Complete public API of the small build: embed_typed, compute_uff_energy_typed, compute_uff_energy_and_gradient_typed. Coordinates come back as a Float64Array with element numbers.

## sci-form-wasm package.json
source file: research/sources/gen-sciform-pkg.txt
read: full
> ""license": "MIT""
> ""description": "WASM/TypeScript bindings for high-performance 3D molecular conformer generation""

Notes: MIT licence.

## chematic-wasm README (@kent-tokyo/chematic 1.3.3)
source file: research/sources/gen-chematic-readme.txt
read: full
> "WebAssembly bindings for [chematic](https://github.com/kent-tokyo/chematic), a pure-Rust cheminformatics library."
> "PDB, XYZ, and MOL2 readers return `RdkitReadResult`"
> "at most 512 atoms for ETKDG/bounds"
> "The gradient check is not a geometry or stereo guarantee"
> "Opt-in — does not change behavior of any existing 3D API"

Notes: Another pure-Rust wasm toolkit: SMILES and SDF, XYZ, PDB, MOL2 readers; opt-in ETKDG and MMFF94 pipeline with diagnostics; browser limit 512 atoms for ETKDG. 4.4 MB gzip wasm (11.9 MB raw). npm licence 'MIT OR Apache-2.0', GitHub says Apache-2.0 (mismatch, check before use [unverified]). 37 stars, one main author, created 2026-05-26; the 3D API is labelled opt-in or experimental.

## chematic npm package.json
source file: research/sources/gen-chematic-pkg.txt
read: full
> ""license": "MIT OR Apache-2.0""

Notes: Licence field MIT OR Apache-2.0.

## Kekule.js README (npm kekule 1.0.4)
source file: research/sources/gen-kekule-readme.txt
read: full
> "Kekule.js is an open source JavaScript toolkit for chemoinformatics released under MIT license."
> "to read, write, display and edit chemical objects"
> "The toolkit is released under [MIT]"

Notes: Kekule.js proper is MIT and covers IO, display, editing and algorithms (rings, aromaticity, stereo perception, substructure search). The README lists no 3D structure generation.

## Kekule.js LICENSE
source file: research/sources/gen-kekule-license.txt
read: full
> "MIT License"
> "Copyright (c) 2017 Chen Jiang"

Notes: MIT. npm metadata leaves the licence field empty, the file is MIT.

## jsDelivr file listing for kekule 1.0.4 (io and extras)
source file: research/sources/gen-kekule-files.txt
read: full
> "4097831 /dist/extra/openbabel.wasm"
> "2853362 /dist/extra/openbabel.data"
> "5463482 /dist/extra/indigo.wasm"
> "169430 /src/io/cml/kekule.io.cml.js"
> "31005 /src/io/smiles/kekule.io.smiles.js"

Notes: Core IO modules in the package: CML, CMLSpect, JCAMP, MDL 2000 and 3000, native, SMILES. Anything else (mol2, xyz, pdb, 3D) goes through the optional extras: OpenBabel wasm (4.1 MB) plus data (2.9 MB) plus 1.4 MB glue, Indigo wasm 5.5 MB, InChI wasm 0.6 MB.

## Kekule OpenBabel structure helpers (kekule.openbabel.structures.js)
source file: research/sources/gen-kekule-ob-struct.txt
read: part (read generate3DStructure and _gen3DByObOperation)
> "var gen3d = Module['OBOp'].FindType('Gen3D');"
> "var r = _obGen.generate3DStructure(obMol, forceFieldName || 'MMFF94');"

Notes: Kekule's 3D generation is a thin wrapper over OpenBabel's Gen3D operation and an OB3DGenWrapper; it is not Kekule's own algorithm.

## Kekule worker for OpenBabel 3D generation
source file: research/sources/gen-kekule-ob-worker.txt
read: part
> "Web worker to generator 3D structure from 2D one by OpenBabel library."
> "importScripts(msgData.url);"

Notes: The OpenBabel path runs in a Web Worker that calls importScripts: CSP needs worker-src 'self' and script-src 'self' plus 'wasm-unsafe-eval'.

## Open Babel README
source file: research/sources/gen-ob-readme.txt
read: full
> "Read, write and convert over 90 chemical file formats"
> "Generate 2D and 3D coordinates for SMILES, InChI and other formats"
> "Open Babel is distributed under the GNU General Public License (GPL)."
> "the Free Software Foundation version 2 of the License."

Notes: OpenBabel offers the widest format list and 3D generation from SMILES and InChI, but it is GPL version 2 only.

## Open Babel COPYING
source file: research/sources/gen-ob-copying.txt
read: part (preamble; the licence is the standard GPL v2 text)
> "GNU GENERAL PUBLIC LICENSE"
> "Version 2, June 1991"

Notes: GPL-2.0. Compiling OpenBabel to wasm and shipping it inside an MIT app makes the distributed combination GPL-2; our rule is MIT, so OpenBabel (and Kekule's OpenBabel extra, which is the same code) is out unless Joona decides to relicense the app, which contradicts the project's MIT rule. This is my reading of the GPL, not legal advice [unverified by a lawyer].

## Open Babel src/ops/gen3d.cpp
source file: research/sources/gen-ob-gen3d.txt
read: part (read the 3D generation operation and speed levels)
> "// 1 is best quality, slowest"
> "// 5 is fastest   (only OBBuilder)"
> "// 6 is DistanceGeometry"
> "Warning: 3D builder failed, using distance geometry instead"

Notes: OpenBabel's 3D: rule-based OBBuilder with ring templates, optional force-field cleanup and rotor search, distance geometry fallback (needs Eigen). Five speed levels.

## O'Boyle NM, Banck M, James CA, Morley C, Vandermeersch T, Hutchison GR. Open Babel: An open chemical toolbox. J Cheminform 3:33 (2011), PMC3198950
source file: research/sources/gen-openbabel-paper2011.txt
read: part (the 3D coordinate section and licence statement; abstract and architecture skimmed)
> "Coordinate generation in 3D was introduced in Open Babel version 2.2, and improved in version 2.3"
> "the results may be poor for molecules with more complex ring systems or organometallic species."
> "License: GNU GPL v2"

Notes: The authors themselves warn that the OpenBabel 3D builder may give poor results for complex ring systems and organometallics (2011; the builder has since been improved, see strained2026 for a 2026 test).

## 3Dmol.js README (npm 3dmol 3.0.0, 2026-11-22)
source file: research/sources/gen-3dmol-readme.txt
read: part (first 100 lines)
> "3Dmol.js is an object-oriented, WebGL accelerated JavaScript library for online molecular visualization."
> "support for pdb, sdf, mol2, xyz, cif, cdjson, mmtf, prmtop, gro, pqr, cube, and vasp formats"

Notes: A viewer. Reads many formats, generates nothing.

## 3Dmol.js src/parsers/index.ts
source file: research/sources/gen-3dmol-parsers-index.txt
read: full
> "@prop sdf MDL MOL/SDF format, including V2000, V3000, multiple models, and metadata"
> "@prop xyz XYZ cartesian coordinates format"
> "@prop mcif,cif Crystallographic Information File, including macromolecular mmCIF"
> "@prop pqr PDB-like format with charge and radius"

Notes: 3Dmol parses SDF (V2000 and V3000), XYZ, PDB, mmCIF and CIF, MOL2, PQR (charges), CUBE, and others. Useful as a reader reference; our own viewer is three.js so we would implement our own readers.

## 3Dmol.js LICENSE
source file: research/sources/gen-3dmol-license.txt
read: full
> "is licensed under a BSD-3-Clause license."
> "License: dual license of MIT or LGPL3"

Notes: BSD-3-Clause for 3Dmol; bundled GLmol is MIT or LGPL3 dual, three.js and jQuery MIT. GitHub's SPDX shows NOASSERTION because of the multi-part file. Fine for MIT redistribution with notices.

## 3Dmol-min.js 3.0.0 (580 KB), searched for CSP-relevant constructs
source file: research/sources/gen-3dmol-minjs.txt
read: part (grep only)
> "new Worker($3Dmol.SurfaceWorker)"
> "$3Dmol.SurfaceWorker=window.URL?window.URL.createObjectURL(new Blob([$3Dmol.workerString]"
> "callback=eval("("+callback+")")"

Notes: 3Dmol builds a surface worker from a Blob URL, so a strict CSP needs worker-src blob:, and it has an eval( path for string callbacks (runs only if used). Our current CSP (no worker-src, no unsafe-eval) would block the surface worker. Another reason not to add 3Dmol next to three.js.

## NGL README (npm ngl 2.5.0)
source file: research/sources/gen-ngl-readme.txt
read: part
> "Molecular structures (mmCIF, PDB, PQR, GRO, SDF, MOL2, MMTF)"

Notes: NGL reads those structure formats. A viewer, no generation. MIT licence in package.json.

## jsDelivr listing of ngl 2.5.0 dist/declarations/parser
source file: research/sources/gen-ngl-parser-list.txt
read: full
> "/dist/declarations/parser/sdf-parser.d.ts"
> "/dist/declarations/parser/mol2-parser.d.ts"
> "/dist/declarations/parser/pdb-parser.d.ts"
> "/dist/declarations/parser/cif-parser.d.ts"

Notes: NGL has parsers for sdf, mol2, pdb, cif, gro, pqr, mmtf, cube and volume and trajectory formats. There is no xyz-parser file in the list.

## Mol* README
source file: research/sources/gen-molstar-readme.txt
read: part (first 60 lines)
> "The goal of **Mol\*** (_/'mol-star/_) is to provide a technology stack"
> "[![License](http://img.shields.io/badge/license-MIT-blue.svg?style=flat)](./LICENSE)"

Notes: MIT licence; a data and analysis stack for macromolecular structure; a viewer, no small-molecule generation.

## Mol* lib/mol-plugin-state/formats/trajectory.js (5.13.1)
source file: research/sources/gen-molstar-traj-formats.txt
read: part (format providers)
> "stringExtensions: ['xyz'],"
> "stringExtensions: ['sdf', 'sd'],"
> "stringExtensions: ['mol2'],"
> "stringExtensions: ['pdb', 'ent'],"
> "stringExtensions: ['cif', 'mmcif', 'mcif'],"

Notes: Mol* reads mmCIF, CIF core, PDB, PDBQT, GRO, XYZ, SDF, MOL2. A very large package (6508 files, 5.3 MB viewer bundle); not a generator.

## jsDelivr file name search of molstar, 3dmol and ngl for smiles/conformer/embed/force-field
source file: research/sources/gen-viewers-nogen-check.txt
read: full
> "jsDelivr file listing for 3dmol@3.0.0: 388 files;"
> "jsDelivr file listing for ngl@2.5.0: 310 files;"

Notes: No file in 3Dmol or NGL has smiles, conformer, embed, etkdg, forcefield or mmff in its name; Mol* only matched 'embedded.html'. A file-name search is weak evidence, but together with the READMEs and the parser lists it supports: none of the three viewers can create 3D coordinates.

## MDN: Content-Security-Policy script-src (markdown source)
source file: research/sources/gen-mdn-script-src.txt
read: part (the wasm-unsafe-eval section)
> "If a page has a CSP header and `'wasm-unsafe-eval'` isn't specified in the `script-src` directive, WebAssembly is blocked from loading and executing on the page."
> "If the `'unsafe-eval'` source keyword is used, then this overrides any occurrence of `'wasm-unsafe-eval'` in the CSP policy."

Notes: Any wasm library needs 'wasm-unsafe-eval' added to script-src (our CSP today: script-src 'self' only). That is the one CSP change for RDKit-wasm, sci-form, chematic. Pure-JS OpenChemLib needs none.

## Demuth T, Schnizer J, Svatunek D. strainedSMILES2xyz: a workflow for reliable 3D structures of strained molecules from SMILES. J Cheminform 2026, PMC13282850 (CC BY 4.0)
source file: research/sources/gen-strained2026.txt
read: full
> "Many established tools, including the widely used RDKit, frequently fail or produce incorrect geometries for these systems."
> "Here RDKit produces the cis-cycloheptene instead of the trans-cycloheptene."
> "While Open Babel and ChemDoodle 3D succeeded in generating geometries for all molecules, they also produced a higher number of incorrect geometries."
> "From a workflow perspective, failed structure generation is preferable to incorrect geometries"
> "we constructed a benchmark dataset consisting of 32 strained and unstrained ring systems."

Notes: Independent 2026 test (32 strained and unstrained ring molecules): RDKit ETKDG often fails and gives a few wrong stereo-geometries; OpenBabel and ChemDoodle 3D always return a structure but more often a wrong one. So: after generating, the app must compare the 3D result with the input stereo (E/Z and R/S) and say plainly when it cannot. Not tested here: OpenChemLib.

## McNutt AT, Bisiriyu F, Song S, Vyas A, Hutchison GR, Koes DR. Conformer Generation for Structure-Based Drug Design: How Many and How Good? J Chem Inf Model 2023, PMC10647020
source file: research/sources/gen-conf-sbdd2023.txt
read: part (introduction, methods for ETKDG, the energy-minimisation discussion)
> "consistently performs as well as or better than other approaches such as Balloon, Confab, Frog2, Multiconf-DOCK, CREST, ConfGen, OMEGA, and MOE"
> "Energy Minimization Is a Valuable Postprocessing Step"
> "Conventional Methods Remain Preferable to Deep Generative Models for Practical Applications"

Notes: Secondary evidence (it cites Friedrich 2017, 2019 and Folmsbee 2021, which I could not read: paywalled): RDKit ETKDG is the benchmark conformer generator among free tools; classical beats deep-learning generators; minimising helps weaker generators more than ETKDGv3. This was drug-like molecules versus bioactive conformations, not textbook molecules.

## GitHub API repo metadata (created, last push, stars, SPDX) for all candidates
source file: research/sources/gen-github-meta.txt
read: full
> "openbabel/openbabel: created 2008-12-26T04:52:22Z pushed 2026-09-14T13:06:15Z stars 1421 open_issues 608 license_spdx GPL-2.0"
> "hodakamori/megane-rdkit: created 2026-09-20T07:55:05Z pushed 2026-09-20T09:25:04Z stars 0 open_issues 0 license_spdx BSD-3-Clause"
> "jigonzalez930209/sci-form: created 2026-03-06T12:08:28Z pushed 2026-12-07T12:47:53Z stars 4 open_issues 0 license_spdx MIT"
> "rdkit/rdkit: created 2013-05-12T06:19:15Z pushed 2026-12-05T05:39:48Z stars 3733 open_issues 159 license_spdx BSD-3-Clause"
> "cheminfo/openchemlib-js: created 2014-08-26T09:46:57Z pushed 2026-12-01T06:34:43Z stars 93 open_issues 30 license_spdx BSD-3-Clause"
> "actelion/openchemlib: created 2015-01-27T18:33:02Z pushed 2026-12-07T14:06:46Z stars 138 open_issues 15 license_spdx NOASSERTION"

Notes: All active in the last 3 months except NGL (last push 2026-09-03). RDKit is by far the largest project (3.7k stars); OpenChemLib small but steadily released; the three wasm newcomers are months old with one author each.

## npm registry release history (registry.npmjs.org), fetched 2026-12-09
source file: research/sources/gen-npm-maintenance.txt
read: full
> "openchemlib releases in the 12 months before 2026-12-09: 12"
> "@rdkit/rdkit releases in the 12 months before 2026-12-09: 5"
> "kekule releases in the 12 months before 2026-12-09: 1"
> "molstar releases in the 12 months before 2026-12-09: 12"
> "megane-rdkit releases in the 12 months before 2026-12-09: 1"

Notes: Maintenance: OpenChemLib 12 releases in a year, latest 2026-11-11; RDKit.js 5, latest 2026-11-26; Mol* 12; 3Dmol 3 (3.0.0 on 2026-11-22); NGL 1 (2.5.0 on 2026-09-03); Kekule 1 (2026-05-22); megane-rdkit 1 (2026-09-20).

## jsDelivr HEAD requests: gzip transfer sizes
source file: research/sources/gen-gzip-sizes.txt
read: full
> "@rdkit/rdkit@2026.9.3 dist/RDKit_minimal.wasm: content-encoding gzip content-length 2439042"
> "megane-rdkit@0.1.0 dist/megane-rdkit.wasm: content-encoding gzip content-length 998229"
> "openchemlib@9.26.0 dist/openchemlib.js: content-encoding gzip content-length 342303"
> "openchemlib@9.26.0 dist/resources.json: content-encoding gzip content-length 466509"
> "sci-form-conformer@3.1.0 sci_form_conformer_wasm_bg.wasm: content-encoding gzip content-length 174430"

Notes: Transfer sizes: OpenChemLib 0.34 MB + 0.47 MB resources = 0.81 MB gzip (1.10 MB + 1.35 MB raw); RDKit.js official wasm 2.44 MB gzip (7.49 MB raw) with no 3D; megane-rdkit wasm 1.0 MB gzip (3.47 MB raw) with 3D; sci-form-conformer 0.17 MB gzip (0.48 MB raw); sci-form-wasm full 2.25 MB gzip; chematic 4.44 MB gzip. Static hosting of a GitHub Pages site with gzip is the case measured; not measured for the user's host [unverified].
