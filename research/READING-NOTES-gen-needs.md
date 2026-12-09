# Reading notes: what scientists need from a 3D molecule structure builder/viewer (topic "needs")

Read by Claude itself (no reading agents). Each block names its saved full text; `python3 research/check_quotes.py` checks every quotation.

## Avogadro: an advanced semantic chemical editor, visualization, and analysis platform. Hanwell, Curtis, Lonie, Vandermeersch, Zurek, Hutchison. J. Cheminformatics 4:17 (2012)
source file: research/sources/gen-needs-avogadro2012.txt
read: full (abstract to conclusions; the reference list and availability section skimmed)
> "Typical uses include building molecular structures, formatting input files, and analyzing output of a wide variety of computational chemistry packages."
> "The field of molecular graphics is dominated by viewers with little or no editing capabilities"
> "Furthermore, in most cases, these programs use custom, proprietary file formats, and semantic and chemical data can be lost in conversion to other data formats."
> "Measure Tool"
> "Determine bond lengths, angles, and dihedrals"
> "Auto Optimize Tool"
> "Continuously optimize molecular geometry using molecular mechanics"
> "Use Open Babel’s force fields for geometry optimization and conformer searches"
> "Users can also insert a SMILES"
> "a rough 3D geometry is generated using Open Babel and a quick force field optimization."
> "By clicking on “Extensions” and “Optimize Geometry” a fast geometry optimization is performed on the molecule."
> "This workflow is typical when building up a small molecular structures for use as input to quantum calculations, or publication quality figures."
> "If the “Adjust Hydrogens” box is checked, the number of hydrogens bonded to each atom is automatically adjusted to satisfy valency."
> "The “bond centric manipulate” tool can be used to select a bond, and then adjust all atoms positions relative to the selected bond in various ways (e.g., altering the bond length, bond angles, or dihedral angles)."
> "insert pre-built fragments of common molecules, ligands, or amino-acid sequences"
> "Table of all dihedral angles (editable)"
> "Show and animate molecular vibrations"
> "Create surface meshes from molecular orbital/ electron density data"
> "Charge Color"
> "Color based on predicted electrostatic partial charge"
> "Expand atoms with space group, replicate specified repeats and perform simple bonding"
> "Ray-trace the displayed structure using POV-Ray"
> "to provide higher quality renderings for publication"
> "Python bindings are provided for all of the core API."
> "Avogadro has used CML"
> "as its default file format from a very early stage"
> "Thanks to the Open Babel library"
> "Avogadro supports a large portion of the chemical file formats that are in common use."
> "The preview of the input file at the bottom of each dialog is updated as options are changed."
> "This mouse tool facilitates the alignment of a molecular structure with the coordinate origin if one atom is selected, and along the specified axis if two atoms are selected."
> "Allow the user to click on a menu item to fetch by chemical name"
> "While more must be done, particularly in regards to documentation, tutorials, ease-of-use, and automation"
Notes: Avogadro's own account of what a "builder" is: draw atom by atom or insert fragments/SMILES, fix valence with automatic hydrogens, force-field geometry optimisation (and live "sculpting"), bond/angle/dihedral measure and edit, then output for quantum-code input, surfaces/orbitals, vibrations, crystals, ray-traced publication images, scripting. Note the SMILES path is "rough 3D geometry ... and a quick force field optimization": a single force-field minimum, not a conformer search (conformer search is offered through the same Molecular Mechanics extension, which uses Open Babel). The authors present no accuracy validation of geometries in this paper.

## A Survey of Educational Uses of Molecular Visualization Freeware. Craig, Michel, Bateman. Biochem. Mol. Biol. Educ. 41(3):193-205 (2013) (n = 116 survey, 12 interviews)
source file: research/sources/gen-needs-edu-survey2013.txt
read: full (references skimmed)
> "Participants (n = 116) were asked to complete 11 multiple choice and 3 open ended questions."
> "mentioned 32 different visualization tools used, with Jmol and PyMOL clearly standing out as the most frequently used programs at the present time."
> "The most common uses of molecular visualization in teaching were lecture and lab illustrations, followed by exam questions, in-class or in-laboratory exercises, and student projects"
> "This study has focused on freeware since neither students nor faculty are usually willing (or able) to pay for commercial molecular visualization software when freeware applications are available."
> "most users (75%) created their own materials."
> "a 3D molecular model builder on a web page"
> "The most common request was for a simple way to create animations/morphs between structures (7 of 41 responses)"
> "One frequent request was for a centralized online resource containing tutorials, quizzes, and homework assignments that can be readily shared with others."
> "Others asked for access to their preferred molecular visualization programs on their mobile devices so that students could easily access the programs during class."
> "it is important that students understand the limitations of molecular visualization programs (i.e., what the software shows and what it does not or cannot show)."
> "Further, such expertise would require an understanding of the limitations of the model itself as well as the experimental limitations of the information on which the model is based."
> "all of the survey and interview participants are active practitioners of molecular visualization, so the results are from a self-selected group"
> "Molecular visualization was used most frequently in biochemistry courses (62%)"
> "organic chemistry (12%)"
> "Windows (all versions, 70%) was the most popular operating system, followed by Macintosh OS X (32%) and Linux (29%)"
> "Physical models are sort of making a comeback."
> "computer software will eventually become obsolete and unsupported, as the Chime to Jmol transition illustrates"
Notes: The only published survey found of instructors' use. Caveats that matter: biochemistry focus (62% biochemistry, 12% organic chemistry), self-selected volunteers recruited from molecular-visualization mailing lists, 2013, and it studies viewers (freeware visualization of proteins), not structure generators. Still useful: instructors build their own materials (75%), want a web-based model builder, morphs between structures, shareable teaching resources, mobile access, and need students to learn what a model does not show. Free/no-licence matters to both students and faculty.

## 3Dmol.js: molecular visualization with WebGL. Rego, Koes. Bioinformatics 31(8):1322-1324 (2015)
source file: research/sources/gen-needs-3dmol2015.txt
read: full
> "Molecular visualization is an essential tool for computational chemists and biologists."
> "the restrictive nature of the software licenses, introduces hurdles to the sharing of molecular data."
> "supported file formats include pdb, sdf, mol2, xyz and cube."
> "Molecular styles include lines, crosses, sticks, spheres and cartoons, and atoms and surfaces can be colored by user specified properties, such as partial charge or atom type."
> "This allows users to easily share complex scenes without requiring that the recipients have any software other than a modern web browser."
> "3Dmol.js can be used to view molecular data by web application developers, HTML authors and end users."
Notes: The authors frame the need as (a) viewing and sharing 3D data with nothing but a browser, (b) hardware-accelerated performance, (c) a scripting API, (d) property colouring (partial charge). It is a viewer: no building, no force field, no geometry generation. Shows scenes shared as a URL.

## NGL viewer: web-based molecular graphics for large complexes. Rose, Bradley, Valasatava, Duarte, Prlic, Rose. Bioinformatics 34(21):3755-3758 (2018)
source file: research/sources/gen-needs-ngl2018.txt
read: full
> "Displaying molecular structures on the web makes them accessible to all scientists, educators, and students, not just to experts with access to dedicated networking, hardware and software."
> "The Viewer supports common molecular representations, including spacefill, ball & stick, cartoon and surfaces."
> "It can parse and render volumetric data showing electron densities and electrostatic potentials."
> "Multi-model files and trajectories from molecular dynamics simulations can be loaded and animated."
> "Overviews of current web-based molecular graphics and modeling software are given by Pirhadi et al. (2016) and Yuan et al. (2017)."
Notes: Scaling and macromolecules (MMTF, million-atom complexes), not small-molecule generation. Relevant only as the statement of what a web viewer is expected to render: the common representations, volumes (density/electrostatics), multi-model/trajectory animation. Points to Pirhadi 2016 (read below) as a survey of web tools.

## Mol* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures. Sehnal et al. Nucleic Acids Res. 2021 (volume and pages not in the saved text [unverified])
source file: research/sources/gen-needs-molstar2021.txt
read: full (reference list skimmed)
> "Measurements and labels: geometric measurements (distances, angles, dihedrals) and their labelling."
> "Session state saving: save the current molecular scene to reload it later."
> "Animation export: video export of molecular dynamics simulations, rotating molecules, and 3D state transitions (such as zooming to a binding site)."
> "Screenshots: custom-sized, high-resolution, anti-aliased screenshots with preview, automatic cropping, and transparent background support."
> "High-quality rendering: advanced rendering options for beautiful images and improved perception of details, such as lighting (matte, metallic, glossy, plastic), outlines, fog/depth cue, and ambient occlusion"
> "Structures (21): PDBx/mmCIF"
> "sdf (https://discover.3ds.com/sites/default/files/2020–08/biovia_ctfileformats_2020.pdf), mol"
> "cube (http://paulbourke.net/dataformats/cube/)"
> "Further molecular characteristics, for example, molecular orbitals, non-covalent interactions, and membrane orientation, can be shown."
> "Molecular orbitals and electron density of atorvastatin."
> "Mol* Viewer is available for free at https://molstar.org/, under the MIT license"
Notes: The current frontier web viewer lists, as its headline analysis features, measurements (distance, angle, dihedral), saved sessions, publication-grade images (custom size, transparent background, ambient occlusion), animation/video export, and many file formats (sdf, mol, mol2, cube). Molecular orbitals shown via an external semiempirical (GFN1-xTB) calculation. Again a viewer of given coordinates, not a generator. MIT licence like ours.

## Open Source Molecular Modeling. Pirhadi et al. J. Mol. Graph. Model. 69:127 (2016) (survey of 208 packages)
source file: research/sources/gen-needs-pirhadi2016.txt
read: part (methods, cheminformatics, visualization, quantum chemistry and discussion sections read; the long tables, QSAR, dynamics and docking catalogues skimmed)
> "In this review we categorize, enumerate, and describe available open source software packages for molecular modeling and computational chemistry."
> "conformer generators for converted 2D information into 3D molecular structures (some of which have been critically evaluated [7])"
> "Avogadro [54] is a 3D molecular viewer and editor with a modular plugin architecture with both Python and C++ bindings that includes interactive structure optimization for real-time editing."
> "CH5M3D [63] uses JavaScript and HTML5 to provide visualization and editing of 3D structures of small molecules."
> "Chemozart [64] is a WebGL-based web application for 3D editing of small molecules."
> "Jmol [67] is a Java applet for interactive 3D visualization that provides significant cheminformatics support and a custom scripting language."
> "Open Babel [22] is substantial cheminformatics toolkit written in C++ with Python, Perl, Java, Ruby, R, PHP, and Scala bindings. Its capabilities include support for more than 100 chemical file formats"
> "It has absorbed the Confab [47] conformer generator which produces 3D structures through the systematic enumeration of torsions and energy minimization."
> "RDKit is a substantial cheminformatics toolkit written in C++ with Python, Java and C# bindings. Its capabilities include file handling, manipulation of molecular data, chemical reactions, substantial support for fingerprinting, substructure and similarity search, 3D conformer generation, property determination, force field support"
> "This inherently enables reproducibility and lets scientists “stand on the shoulders of giants” instead of reinventing the wheel."
> "we limit ourselves to a survey of true open source software and exclude source-available software that may place restrictions on the publication of reproducible research results."
> "We have cataloged 208 open-source packages for molecular modeling that provide a wide range of capabilities."
> "78% of the packages cataloged have a corresponding citeable publication"
> "Psi4 [108] is a suite of ab initio quantum chemistry programs"
> "cclib [113] provides a consistent interface for parsing and interpreting the results of a number of quantum chemistry packages."
Notes: A catalogue, not a user study, but it shows where a 3D structure builder sits in the research toolchain: cheminformatics toolkits (Open Babel, RDKit, CDK) and conformer generators feed quantum codes (Psi4, NWChem, ORCA family), whose outputs viewers display. In 2016 the web-based category held only a handful of tools that edit small molecules in 3D (CH5M3D, Chemozart, ChemDoodle Web Components) beside Jmol/JSmol; 3Dmol.js, NGL and PV are viewers. The authors tie open source to reproducibility and cite-ability.

## Open Babel: An open chemical toolbox. O'Boyle, Banck, James, Morley, Vandermeersch, Hutchison. J. Cheminformatics 3:33 (2011)
source file: research/sources/gen-needs-openbabel2011.txt
read: part (background, features, coordinate generation, stereochemistry, force fields read; implementation and applications skimmed)
> "A frequent problem in computational modeling is the interconversion of chemical structures between different formats."
> "Open Babel version 2.3 interconverts over 110 formats."
> "line notations like Daylight SMILES [1] do not offer coordinate information, while crystallographic or quantum mechanical formats frequently do not store chemical bonding data."
> "Hydrogen atoms are frequently omitted from x-ray crystallography due to the difficulty in establishing coordinates"
> "this can be considered a 0D structure (only connectivity and stereochemical information)."
> "After an initial structure is generated, the stereochemistry (cis/trans and tetrahedral) is corrected to match the input structure. Finally, the energy of the structure is minimized using the MMFF94 forcefield [27-31] and a low energy conformer found using a weighted rotor search."
> "the results may be poor for molecules with more complex ring systems or organometallic species."
> "The MMFF94(s) force field can be used for organic or drug-like molecules [27-31]. For molecules containing any element of the periodic table or complex geometry (i.e. not supported by MMFF94), the UFF force field can be used instead [33]."
> "Since a systematic search may not be feasible for a molecule with multiple rotatable bonds, a number of stochastic search methods are also available"
Notes: The standard open "SMILES to 3D" pipeline (template build, stereochemistry check, MMFF94, rotor search) and its authors' own stated failure modes: complex ring systems and organometallics. A generator that cannot do an element or ring system must say so. The tool also defines the 0D/2D/3D vocabulary a researcher expects.

## Jmol home page (jmol.sourceforge.net), Jmol/JSmol feature list and citation guidance
source file: research/sources/gen-needs-jmol-home.txt
read: full
> "Jmol is a free, open source viewer of molecular structures useful for students, educators and researchers in chemistry, biochemistry and other fields dealing with molecular structure."
> "The recommended way to cite Jmol is:"
> "Support for unit cell and symmetry operations"
> "Measurements"
> "torsion angle"
> "Exports to jpg, png, gif, ppm, pdf, POV-Ray, Gaussian, Maya, vrml, x3d, stl, idtf, web page."
> "Support for RasMol/Chime scripting language"
> "High-performance 3D rendering with no hardware requirements"
> "Many file formats are supported"
> "Files which are compressed with gzip will automatically be decompressed"
> "JSmol is the HTML5 modality of Jmol, able to be embedded into web pages."
Notes: Jmol (the most-used tool in the 2013 education survey) advertises: very many input formats incl. quantum-chemistry outputs, orbitals, surfaces, vibrations, symmetry, measurements incl. torsion, scripting, export to print/3D-print/rendering formats (stl, x3d, POV-Ray, Gaussian input) and a stated way to cite it.

## Jmol/JSmol interactive scripting documentation (Hanson, chemapps.stolaf.edu/jmol/docs), command reference
source file: research/sources/gen-needs-jmol-docs-cmds.txt
read: part (about 1 MB of reference text; read the passages on SMILES loading, minimize, partial charges, point group and symmetry, 2D loading, dragMinimize, found by search; not read end to end)
> "You can load SMILES strings, and Jmol will turn them into 3D models using the {https://cactus.nci.nih.gov~NIH Cactus server}."
> "and if the conformation is not to your liking, switching to {#.set modelkitMode~} or using {#.set picking~set picking dragMinimize} you can quickly adjust the model to the desired conformation."
> "Minimizes the structure using the MMFF94 force field"
> "the UFF force field will automatically be used if atoms are not fo types recognized by MMFF94"
> "Calculates relatively reasonable partial charges using the MMFF94 charge model."
> "Jmol has a full set of analysis and visualization tools for space group and point group symmetry."
> "load :methane;print (!@2).pointGroup().name will report"
> "C3v"
> "loads the structure with added hydrogens but without converting to 3D"
> "move atom and minimize molecule"
> "Compares the specified subset of atoms of two models, minimizing the RMSD of paired atom coordinates."
Notes: Jmol itself documents: SMILES to 3D by a remote service (NIH Cactus), minimisation with MMFF94 and fallback to UFF, MMFF94 partial charges ("relatively reasonable"), point group analysis (methane C3v after removing a hydrogen), superposition by RMSD, drag-and-minimise editing. Our app currently has none of minimise, charges, point group or superposition.

## Jmol SMILES and Jmol SMARTS: specifications and applications. Hanson. J. Cheminformatics 8:50 (2016)
source file: research/sources/gen-needs-jmol-smiles2016.txt
read: part (abstract, background, implementation, SMILES stereochemistry and the eight practical examples read; syntax tables skimmed)
> "Given two 3D structures, what is their isomeric relationship?"
> "What would I need to do to the given conformation of Structure A to match it conformationally with Structure B? or with some substructure within B?"
> "Given a 3D structure, what is its conformation? For example, if it is a cyclohexane, is it in the chair or boat form? Are substituents axial or equatorial?"
> "In the case of on-line browser-based applications, these answers can be obtained completely within the standard browser client, without access to external dedicated cheminformatics services."
> "efficient MMFF94 atom typing, conformational identification, SMILES comparisons without canonicalization, identification of stereochemical relationships"
> "Did the student draw a ketone (as was requested, perhaps)?"
Notes: Shows the kind of questions a chemistry user asks of a 3D structure that go beyond looking at it: isomer relationship (identical, enantiomers, diastereomers, constitutional isomers), conformation identification (chair/boat, axial/equatorial), conformational fitting, checking a student's drawing. All client-side in a browser, which fits our privacy rule.

## Visualizing and teaching crystallographic symmetry using Jmol. Johnston, Hanson, Kennedy. Acta Cryst. C 82 (2026) (PMC13237484)
source file: research/sources/gen-needs-jmol-symmetry2026.txt
read: full
> "Jmol occupies a unique position due to its extensive capabilities, flexibility, and scripting language."
> "Accessibility in this context refers to electronic materials that have no requirements beyond a web browser."
> "users can construct representations and share them as a ‘pngj’ file, a standard PNG image format that also contains the full Jmol state"
> "so users can share a particular space group or structure by simply copying the current URL."
> "users can just drag and drop a CIF file onto the Jmol display of the web page and the structure will load"
> "Teaching crystallographic symmetry requires the communication of three-dimensional concepts using primarily two-dimensional representations."
> "The opportunity for students to build or physically interact with models can lead to insights and understanding about how molecules are arranged in unit cells and their symmetry relationships."
> "Atoms in special positions can only be dragged within the constraints defining their Wyckoff position"
Notes: A 2026 teaching tool built on Jmol. Teaching needs shown: browser-only access, drag-and-drop of local files, shareable state (URL, a PNG that carries the whole scene), symmetry elements overlaid, atoms dragged with constraints enforced and a warning when a move is illegal, tutorials. Crystal-symmetry specific, but "constrained dragging with feedback" is a general teaching pattern.

## CH5M3D: an HTML5 program for creating 3D molecular structures. Earley. J. Cheminformatics 5:46 (2013)
source file: research/sources/gen-needs-ch5m3d2013.txt
read: full (the user-defined-function section skimmed)
> "While a number of programs and web-based applications are available for the interactive display of 3-dimensional molecular structures, few of these provide the ability to edit these structures."
> "While our primary interest in developing this application was for educational use, it may also prove useful to researchers who want a light-weight application for viewing and editing small molecular structures."
> "Information about the structure (bond lengths, bond angles, and dihedral angles) can be obtained using a mouse or other pointing device."
> "most of these students will not be consistently using this type of program for an extended period of time."
> "A very crude geometry optimization routine has been implemented"
> "This optimization is not a true molecular mechanics optimization, but simply optimizes bond lengths based on covalent radii, bond angles based on simple VSEPR theory, and minimizes torsional stress by changing dihedral angles."
> "Currently, only.xyz files (such as those created by Open Babel [21]) containing cartesian coordinates are supported."
> "no attempt is made to determine the bond order in the current version of this library."
Notes: Closest prior art in spirit (browser, 3D editing, students first). Honest about its limits: the "optimisation" is VSEPR and covalent-radius heuristics, not a force field; bond orders not perceived; XYZ only. This is the line a Molecule Lab generator must not cross without saying so.

## Chemozart: a web-based 3D molecular structure editor and visualizer platform. Mohebifar, Sajadi. J. Cheminformatics 7:56 (2015)
source file: research/sources/gen-needs-chemozart2015.txt
read: full
> "When it comes to web applications capable of constructing 3D chemical structures, there are not many available."
> "Such software can be used to by students to understand stereochemical concepts [1]."
> "Different molecular mechanics force-field methods like MMFF94, UFF and Ghemical are available to evaluate the energy."
> "The Build menu comprises of two options which are known as Build 3D and Add Hydrogens."
> "The Builder and Hydrogen Adder options use OpenBabel-Node via a RESTful API."
> "This application requires a web server since it has some functions that use OpenBabel-Node."
> "All the drawn structures are also saved in browser’s local storage."
> "In addition, more OpenBabel features will be used such as force field clean-up."
Notes: A web 3D editor that needs a server for the chemistry (Open Babel on node). Fails our no-server, no-data-leaving rule, but shows the minimal expected menu: Build 3D, Add Hydrogens, force-field energy (MMFF94/UFF/Ghemical), import/export of SMILES, CML, HIN, SD, mol2, PDB, local save.

## ChemDoodle Web Components: HTML5 toolkit for chemical graphics, interfaces, and informatics. Burger. J. Cheminformatics 7:35 (2015)
source file: research/sources/gen-needs-cwc2015.txt
read: part (introduction, technology, 2D and 3D graphics, file support read; the remaining component descriptions skimmed)
> "chemistry educators need forward compatible tools for digital natives."
> "there are fewer security concerns since the code is sand-boxed in the browser"
> "XYZ, PDB, CIF and JCAMP files can be read, and MDL MOLfiles, RXN files and chemical markup language (CML) can be read and written."
> "the Editor3D component, an interface for exploring 3D molecular models."
> "CWC is freely available for in-house use and is open source (GPL v3) for all other uses."
Notes: A commercial-backed web toolkit; shows the expected pairing of a 2D sketcher with 3D view, spectra components, and file I/O (MOL, CML, XYZ, PDB, CIF, JCAMP).

## Chemcraft home page: Graphical program for visualization of quantum chemistry computations
source file: research/sources/gen-needs-chemcraft-home.txt
read: full
> "Chemcraft itself does not perform calculations, but can significantly facilitate the use of widespread quantum chemistry packages."
> "utility for setting a symmetry point group"
> "Producing publication-ready images of molecules in customizable display modes, containing required designations (labels, lines, etc.);"
> "Some additional utilities for preparing input files: construction of Z-matrices, automatic generation of input files with non-standard basis sets"
> "animation of vibrational modes, graphical representation of gradient (forces on nuclei), visualization of molecular orbitals in form of isosurfaces or colored planes"
> "Chemcraft is a commercial software."
Notes: Vendor description (marketing, not a paper) of what quantum-chemistry users want from a viewer/builder: set a point group, publication images with labels, Z-matrix and input-file writing, orbitals, vibrations, forces. Academic price stated as 290 USD, so a free alternative has a place.

## IQmol home page
source file: research/sources/gen-needs-iqmol-home.txt
read: full
> "IQmol is a free open-source molecular editor and visualization package."
> "It offers a range of features including a molecular editor, surface generation (orbitals and densities) and animations (vibrational modes and reaction pathways)."
> "offers an intuitive enviroment to set up, run, and analyse Q-Chem calculations."
Notes: Short vendor page; same feature core as Avogadro: editor, orbital and density surfaces, vibration and reaction-path animation, job setup for a quantum code.

## Molden manual (1994 text manual, version of 1991 code) and README
source file: research/sources/gen-needs-molden-manual1994.txt
read: part (opening description only; the keyword reference was not read; the current Molden web pages could not be fetched and its modern paper is behind a paywall)
> "MOLDEN is a package for displaying molecular density."
Notes: Too old to say what researchers need now. Recorded so no one assumes Molden was covered. The Avogadro paper (read above) says Molden suffers from "a restrictive license" and "an antiquated graphical toolkit".

## PubChem3D: a new resource for scientists. Bolton, Chen, Kim, Han et al. J. Cheminformatics 3:32 (2011)
source file: research/sources/gen-needs-pubchem3d2011.txt
read: full except the example sections (similarity case studies), which were skimmed
> "(1) Not too large (with ≤ 50 non-hydrogen atoms)."
> "(2) Not too flexible (with ≤ 15 rotatable bonds)."
> "(3) Consists of only supported elements (H, C, N, O, F, Si, P, S, Cl, Br, and I)."
> "(4) Has only a single covalent unit (i.e., not a salt or a mixture)."
> "(6) Has fewer than six undefined atom or bond stereo centers."
> "All conformers were generated by the OpenEye Scientific Software, Inc., OMEGA software [27-31] using the C++ interface, the MMFF94s force field [24-26] minus coulombic terms, and an energy filter of 25 kcal/mol."
> "It is important to note that the conformers produced are not stationary points on a potential energy hypersurface."
> "one can readily achieve lower-energy conformations of a given chemical structure by performing an all-atom energy minimization to remove any bond, angle, or torsion strain present in vacuo."
> "The PubChem3D conformer model for a chemical structure is meant to represent all possible biologically-relevant conformations that the molecule may have."
> "In the case of a PubChem Compound record, this corresponds to the first diverse conformer, which is the default conformer."
> "On average there are approximately 110 conformers per compound in the PubChem3D system"
> "the largest category (representing 1.48 million or 4.9% of the total archive) consists of structures with more than 15 rotatable bonds."
> "Limiting to 100,000 conformations per stereo isomer can be a significant factor in limiting exploration of the conformational space."
> "the conformation count is reduced by sampling using root-mean-square-distance (RMSD)"
Notes: What precomputed conformers are: gas-phase (in vacuo) MMFF94s-without-electrostatics conformers from OMEGA, diversity-sampled by RMSD so a deliberately redundant-free set meant for 3D similarity and docking-style use, with the shown "default conformer" the lowest-energy one of that model; not relaxed minima (hydrogens relaxed with heavy atoms frozen), not DFT-quality, not solvent or crystal geometries. 89.6 percent of PubChem Compound records had a 3D model in June 2011 (92.3 percent counting the parents of salts); the rest are too flexible, too large, unsupported elements, mixtures or undefined stereo. A researcher must be told all of this; PubChem's 3D layer was designed for similarity searching, not as reference geometries.

## PubChem3D: Conformer generation. Bolton, Kim, Bryant. J. Cheminformatics 3:4 (2011)
source file: research/sources/gen-needs-pubchem3d-confgen2011.txt
read: part (abstract, background, results introduction, parameter study and conclusion read; the numeric parameter tables were not studied)
> "Overall average accuracy of reproduction of bioactive conformations was remarkably linear with respect to both non-hydrogen atom count ("size") and effective rotor count ("flexibility")."
> "There is currently no way to prove with any absolute degree of certainty that all theoretical conformers produced will be biologically relevant"
> "Most "experimental" 3-D coordinates for small molecules provided by the PDB are, in essence, theoretical models derived from fitting electron density"
> "Given that conformer models are produced in vacuum, is it beneficial to remove bias towards conformers with intra-molecular interaction to improve accuracy?"
> "This limit is more than adequate for small or inflexible structures but for flexible compounds this limitation is of concern."
Notes: Validation of the PubChem conformer models is against 25,972 PDB ligands (bound, protein-fitted geometries), a different question from gas-phase minimum geometry. The authors themselves caution that even the reference "experimental" coordinates are model-derived.

## PubChem3D: conformer ensemble accuracy. Kim, Bolton, Bryant. J. Cheminformatics 5:1 (2013)
source file: research/sources/gen-needs-pubchem3d-confaccuracy2013.txt
read: part (abstract, background, size and flexibility analysis, conclusion read; the five accuracy measures and figures were not studied in detail)
> "On average, the effect of clustering decreased the conformer model accuracy, increasing the conformer ensemble’s RMSD to the bioactive conformer (by 0.18 ± 0.12 Å)"
> "there is a linear degradation of average accuracy with respect to molecular size and flexibility."
> "beyond 25 heavy atoms and six rotatable bonds, exploration of conformational space in some PubChem3D conformer models may be truncated due to this limitation."
> "On average, the structures had 18.3 ± 10.5 non-hydrogen (heavy) atoms, 4.7 ± 3.5 rotatable bonds, and 5.4 ± 3.7 effective rotors."
Notes: Quantifies the cost of storing a small ensemble: mean RMSD to the bioactive conformer worsens by 0.18 Å from clustering, and accuracy falls steadily as molecules grow and become flexible. Past about 25 heavy atoms and 6 rotatable bonds the ensemble may be incomplete.

## From wireframes to immersive reality: a historical perspective on molecular visualization software. Briefings in Bioinformatics (2026), PMC13549435 (review)
source file: research/sources/gen-needs-history2026.txt
read: part (abstract, introduction, web-based platforms section and conclusions read; the history of desktop and VR tools skimmed)
> "The balance between visual realism and scientific accuracy must be preserved to avoid esthetic distortion of molecular data."
> "Standardization of file formats, APIs, and metadata is essential to ensure interoperability among tools and databases."
> "transparency of algorithms and reproducibility of visual analyses must be prioritized within FAIR data principles."
> "However, new users may face a steep learning curve due to the richness of its features and the depth of options."
> "export high-resolution renderings or movie frames for publication"
> "iCn3D emphasizes integrated annotation and shareable state URLs"
Notes: A recent secondary review (structural-biology focus), useful for three framing statements: realism must not distort accuracy, algorithms must be transparent, and rich viewers have a steep learning curve (a gap for a simple tool). Not a user study.

## Reproducibility in cheminformatics and computational chemistry research: certainly we can do better than this. J. Cheminformatics 5 (2013), PMC3606304 (conference abstract only)
source file: research/sources/gen-needs-repro2013.txt
read: full (the saved text is an abstract of about 150 words, not a paper)
> "The research report and the data collected should contain sufficient detail and reference to public sources of information to permit a trained professional to reproduce the experimental observations"
Notes: Only the abstract is available. It quotes the American Chemical Society's ethical guidelines: a report must give enough detail to reproduce. Applied to us: a structure shared from the app should carry how its geometry was made.

## The 3Dmol.js learning environment: a classroom response system for 3D chemical structures. J. Chem. Educ. 2020, PMC9416521
source file: research/sources/gen-needs-3dmol-classroom2020.txt
read: part (abstract, introduction, user interface, case study, implementation, future plans read; reference list skimmed)
> "In particular, it is not easy to deploy molecular representations except as static images."
> "having constructed a scene by loading the appropriate molecular data and applying the desired styles using the provided edit panel (Figure 1), it is possible to share the URL with students (e.g. as a QR code) so they can see the identical scene and interact with it."
> "Molecular data is loaded into the viewer by specifying a PubChem compound id (the PubChem entry must have an associated 3D structure), a Protein Data Bank identifier, or a URL to an externally hosted file."
> "which require the student to have a good understanding of the 3D structures and the ability to analyze these structures."
> "students were asked to click all the carbons to count the number of carbon atoms in the molecule."
> "Currently, if a molecule is not available in a public database, the user must host the molecular data themselves."
Notes: An organic-chemistry lecturer's need, tested in a class of about 80: show real 3D structures live, share the exact scene by URL or QR code, ask questions answered by clicking atoms (stereochemistry, nomenclature of carbohydrates). The authors name the gap that a molecule missing from PubChem cannot be shown without hosting a file elsewhere: a built-in generator closes it.
