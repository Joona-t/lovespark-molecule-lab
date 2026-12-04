# Reading notes: tools evidence base (2026-12-04)

Each quotation is verified by script against the saved source text.

## Sehnal D, Bittrich S, Deshpande M, et al. Mol* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures. Nucleic Acids Research 49(W1):W431-W437, 2021.

URL: https://academic.oup.com/nar/article/49/W1/W431/6270780 (text via Europe PMC PMC8262734)
source file: research/sources/molstar2021.txt
Read: read in full (Europe PMC full-text XML, body text and captions; reference list not read)

1. Primary viewer of the two main structure archives; embeddable.
> "It is the primary 3D structure viewer used by PDBe and RCSB PDB. It can be easily integrated into third-party services."

2. Why the web: no install, platform independent.
> "Web-based tools are platform-independent and require little or no local software installation, making them available to virtually everyone in both the scientific and non-scientific community"

3. Stated purpose includes educational material.
> "the creation of visually interesting, engaging, and interactive educational materials"

4. Small-molecule file formats accepted (relevant to PubChem SDF).
> "sdf (https://discover.3ds.com/sites/default/files/2020–08/biovia_ctfileformats_2020.pdf), mol"

5. Licence and embedding.
> "Mol* Viewer is available for free at https://molstar.org/, under the MIT license, a permissive Open Source license, to facilitate code sharing and collaboration."

6. Scope is macromolecules and very large systems (not a small-molecule teaching tool).
> "Mol* Viewer can visualize markedly larger molecular systems than other currently available web visualization tools."

7. Adoption evidence stated by the authors (usage claim, not measured in the paper).
> "Mol* Viewer was integrated into PDBe and RCSB PDB as the primary 3D viewer where it is actively used by thousands of users daily."

## Rego N, Koes D. 3Dmol.js: molecular visualization with WebGL. Bioinformatics 31(8):1322-1324, 2015.

URL: https://academic.oup.com/bioinformatics/article/31/8/1322/213186 (text via Europe PMC PMC4393526)
source file: research/sources/3dmol2015.txt
Read: read in full (Application Note; body text and captions; reference list not read)

1. Motivation: desktop viewers and licences hinder sharing.
> "The need to install specialized applications and, in some cases, the restrictive nature of the software licenses, introduces hurdles to the sharing of molecular data."

2. Jmol was the most used web viewer in 2015; Java applets declined.
> "Currently, Jmol (Hanson, 2010) (http://www.jmol.org) is the most used web-based molecular viewer."

3. Java security problems drove JSmol; JSmol is slower on large scenes.
> "However, particularly for large and complex visualizations, the performance of JSmol lags behind that of Jmol."

4. Formats and embedding in plain HTML.
> "supported file formats include pdb, sdf, mol2, xyz and cube."

5. HTML authors can embed with a class name, no JavaScript.
> "3Dmol.js will automatically turn any HTML element annotated with the viewer_3Dmoljs class into a viewer."

6. Interaction speed after scene build (WebGL).
> "interactions with the scene that do not change its fundamental geometry, such as rotating, translating and zooming, are extremely fast (a few milliseconds)"

7. Benchmark limits: one scene, one old laptop.
> "Firefox 31 on a 2.4 GHz Core Duo 2008 MacBook with 4 GB of RAM running OS X 10.9.5 was used to time the operations"

8. Licence.
> "3Dmol.js is an high-performance interactive viewer for 3D molecular data that requires no plugins to work in modern desktop and mobile web browsers."

## Rose AS, Hildebrand PW. NGL Viewer: a web application for molecular visualization. Nucleic Acids Research 43(W1):W576-W579, 2015.

URL: https://academic.oup.com/nar/article/43/W1/W576/2467885 (text via Europe PMC PMC4489237)
source file: research/sources/ngl2015.txt
Read: read in full (body text and captions; reference list not read)

1. Plugins (Java, Flash) were being retired; WebGL is the replacement.
> "is also unaffected by the retirement of third-party plug-ins like Flash and Java Applets"

2. WebGL is not guaranteed; JSmol is the fallback for old hardware.
> "Note that while WebGL is widely adopted by web browsers, there are still installations in which WebGL is not available, either due to missing software updates or older, unsupported hardware."

3. Input file formats supported by the NGL parsers (no SDF listed).
> "Parsers are currently implemented for the PDB, GRO and mmCIF file-formats."

4. Picking atoms is a core interaction and is done on the GPU.
> "Picking atoms with pixel-level accuracy is implemented GPU-based by rendering the scene off screen with colors that uniquely identify all pickable elements."

5. Embedding with one script file.
> "The viewer can be embedded into other websites by including a single JavaScript file and then calling API methods to create a stage instance"

6. Openness: free, no login, open source.
> "The web application is free and open to all users and there is no log-in requirement."

7. Scope: macromolecules.
> "The NGL Viewer (http://proteinformatics.charite.de/ngl) is a web application for the visualization of macromolecular structures."

## Rose AS, Bradley AR, Valasatava Y, Duarte JM, Prlic A, Rose PW. NGL viewer: web-based molecular graphics for large complexes. Bioinformatics 34(21):3755-3758, 2018.

URL: https://academic.oup.com/bioinformatics/article/34/21/3755/5014211 (text via PMC PMC6198858)
source file: research/sources/ngl2018.txt
Read: read in full (abstract, introduction, methods, results, discussion; reference list not read)

1. The authors name research and education as targets.
> "making it a tool of choice for web-based molecular visualization in research and education."

2. Why web viewers: access for non-experts.
> "Displaying molecular structures on the web makes them accessible to all scientists, educators, and students, not just to experts with access to dedicated networking, hardware and software."

3. Licence and distribution (MIT, npm).
> "The source code is freely available under the MIT license at github.com/arose/ngl and distributed on NPM (npmjs.com/package/ngl)."

4. List of competing web viewers in 2018 (field map).
> "These include, JSmol, the Jmol port to JavaScript/HTML 5 (Hanson, 2010) and the WebGL-based viewers 3Dmol.js (Rego and Koes, 2015), ChemDoodle (Burger, 2015), iCn3D github.com/ncbi/icn3d"

5. Efficient formats matter for big data, not for small molecules.
> "MMTF files are about one third to one quarter the size of the corresponding gzipped mmCIF files, which speeds up the download of structures."

6. Common representations offered (spacefill, ball and stick).
> "The Viewer supports common molecular representations, including spacefill, ball & stick, cartoon and surfaces."

7. Adoption evidence: default viewer of the RCSB PDB site, replacing a mobile app.
> "NGL Viewer has been selected as the default 3D viewer for the RCSB PDB website (rcsb.org)"

## Bolton EE, Chen J, Kim S, Han L, He S, Shi W, Simonyan V, Sun Y, Thiessen PA, Wang J, Yu B, Zhang J, Bryant SH. PubChem3D: a new resource for scientists. Journal of Cheminformatics 3:32, 2011.

URL: https://jcheminf.biomedcentral.com/articles/10.1186/1758-2946-3-32 (text via Europe PMC PMC3269824)
source file: research/sources/pubchem3d_resource2011.txt
Read: read in full (abstract, background, coverage, conformer models, properties, utility, examples, conclusions; reference list not read). Figures not seen. Numbers are as of June 2011 and may have changed.

1. PubChem says plainly that not every compound can have a 3-D record.
> "it does not make sense nor is it possible to compute a 3-D description for all chemical structures in PubChem (e.g., complexes and mixtures)."

2. Size limit for a 3-D record.
> "(1) Not too large (with ≤ 50 non-hydrogen atoms)."

3. Flexibility limit.
> "(2) Not too flexible (with ≤ 15 rotatable bonds)."

4. Element limit: no metals, no sodium, no noble gases in the 2011 rule (check current PubChem before relying on it).
> "(3) Consists of only supported elements (H, C, N, O, F, Si, P, S, Cl, Br, and I)."

5. Salts and mixtures get no 3-D record of their own.
> "(4) Has only a single covalent unit (i.e., not a salt or a mixture)."

6. Stereo limit.
> "(6) Has fewer than six undefined atom or bond stereo centers."

7. Coverage in June 2011: most flexibility-related gaps.
> "there are nearly 27.2 million records with a 3-D description. This represents 89.6% of the PubChem Compound contents (92.3% when considering that 2.7% are salts whose parent structure has a 3-D description)."

8. The coordinates are computed in vacuum, are not energy minima, and represent a set of plausible shapes (not one true shape).
> "It is important to note that the conformers produced are not stationary points on a potential energy hypersurface."

9. What the conformers are for, in PubChem's own words.
> "The PubChem3D conformer model for a chemical structure is meant to represent all possible biologically-relevant conformations that the molecule may have."

10. PubChem's own 3-D viewer at that time used rotating images, not Java or plug-ins.
> "operates without the need for a web browser plug-in (and does not use Java, for support related reasons) by means of displaying a series of images to simulate molecule rotation."

11. Default conformer is the first of a diverse ordering, starting from the lowest energy one.
> "Using the lowest energy conformer in the ensemble as the initial default conformer, the conformer most dissimilar to the first is selected as the second diverse conformer."

## Kim S, Bolton EE, Bryant SH. PubChem3D: Conformer generation. Journal of Cheminformatics 3:4, 2011.

URL: https://jcheminf.biomedcentral.com/articles/10.1186/1758-2946-3-4 (text via Europe PMC PMC3042967)
source file: research/sources/pubchem3d_conformers2011.txt
Read: read in full (abstract, background, all results sections, conclusion, methods; reference list and figures not read)

1. The generator is validated against bound ligands from the PDB, not against isolated-molecule experiments.
> "theoretical 3-D conformer models were generated for 25,972 small-molecule ligands, whose 3-D structures were experimentally determined."

2. Accuracy falls with size and flexibility.
> "indicating that the accuracy of conformer model decreases as a function of both the molecular size and flexibility."

3. All 3-D data is pre-computed, which sets the main limit.
> "it requires all 3-D information to be pre-computed and stored. This requirement is a primary limiting factor."

4. The calculation is in vacuum.
> "Given that conformer models are produced in vacuum, is it beneficial to remove bias towards conformers with intra-molecular interaction to improve accuracy?"

5. A cap of 100,000 conformers can cut off the search for flexible molecules.
> "the conformer space of some chemical structures was not fully explored due to this "100-k limit.""

6. The cap starts to bite for moderate molecules.
> "the 100-k limit cases begin appearing for molecules with moderate size and flexibility (e.g., with ~15 non-hydrogen atoms and ~7 effective rotors)."

7. The authors admit the PDB reference data itself is uncertain.
> "Most "experimental" 3-D coordinates for small molecules provided by the PDB are, in essence, theoretical models derived from fitting electron density"

8. Aim is bioactive-conformation coverage, with no absolute proof of relevance.
> "There is currently no way to prove with any absolute degree of certainty that all theoretical conformers produced will be biologically relevant"

9. Quantified accuracy: mean RMSD near 0.4 angstrom at chosen settings.
> "The overall average RMSD and ST at these energy windows were 0.40 and 0.944, respectively."

## Kim S, Chen J, Cheng T, Gindulyte A, He J, He S, Li Q, Shoemaker BA, Thiessen PA, Yu B, Zaslavsky L, Zhang J, Bolton EE. PubChem 2025 update. Nucleic Acids Research 53(D1):D1516-D1525, 2025.

URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC11701573/ (doi 10.1093/nar/gkae1059)
source file: research/sources/pubchem2025.txt
Read: read in part: abstract, introduction, summary, and the sections on data content, summary pages and PubChemRDF were read; the reference list was only skimmed. A search of the whole text for 3D, conformer, education, teaching and student found no hits, so the paper does not describe the 3-D layer.

1. Scale: PubChem is a public NIH resource with over a thousand sources.
> "With additions from over 130 new sources, PubChem contains >1000 data sources, 119 million compounds, 322 million substances and 295 million bioactivities."

2. Audience includes the general public.
> "it serves as a key information resource for the scientific community as well as the general public."

3. Compound records come from standardised depositor structures.
> "Compound stores unique chemical structures extracted from Substance through chemical structure standardization (5)."

4. Usage is reported as millions of users per month, programmatic included.
> "Number of monthly unique users who visited PubChem. The statistics in this Figure include both interactive and programmatic users."

5. Not every record has a discrete structure, so some cannot be drawn in 3-D.
> "because some records in the Substance collection (e.g. biologics, minerals, UVCBs, polymers and glycans) do not have discrete chemical structures to standardize, they cannot be entered into the Compound collection."

6. Machine-readable data is offered (RDF), supporting reuse.
> "PubChem provides its data in a machine-readable format, using the resource description framework (RDF)"

7. Public-domain status of the paper (US Government work).
> "This work is written by (a) US Government employee(s) and is in the public domain in the US."

8. Record counts change; the paper points to a live statistics page.
> "The up-to-date record counts are available at the PubChem Statistics page (https://pubchem.ncbi.nlm.nih.gov/docs/statistics)"

## Wilkinson MD, Dumontier M, Aalbersberg IJ, et al. The FAIR Guiding Principles for scientific data management and stewardship. Scientific Data 3:160018, 2016.

URL: https://www.nature.com/articles/sdata201618 (text via PMC PMC4792175)
source file: research/sources/fair2016.txt
Read: read in full (Comment, Box 2 principles, examples, initiatives; reference list not read)

1. The principles apply to tools and workflows too, not only data.
> "it is our intent that the principles apply not only to ‘data’ in the conventional sense, but also to the algorithms, tools, and workflows that led to that data."

2. Findable: persistent identifier.
> "F1. (meta)data are assigned a globally unique and persistent identifier"

3. Accessible: open protocol.
> "A1.1 the protocol is open, free, and universally implementable"

4. Interoperable: shared language.
> "I1. (meta)data use a formal, accessible, shared, and broadly applicable language for knowledge representation."

5. Reusable: licence.
> "R1.1. (meta)data are released with a clear and accessible data usage license"

6. Reusable: provenance.
> "R1.2. (meta)data are associated with detailed provenance"

7. Reusable: community standards.
> "R1.3. (meta)data meet domain-relevant community standards"

8. FAIR is a guide, not a certification or standard.
> "the Principles are not, themselves, a standard or a specification."

## McKagan SB, Perkins KK, Wieman CE. Why we should teach the Bohr model and how to teach it effectively. Physical Review Special Topics - Physics Education Research 4, 010103, 2008 (arXiv:0707.1541).

URL: https://arxiv.org/abs/0707.1541
source file: research/sources/mckagan2008.txt
Read: read in full except the reference list (abstract, previous research, study design, results, conclusion, both appendices). Study is of university modern-physics classes (n = 179, 175, 90, 147 by semester), not school pupils. Authors are the PhET group, so they have an interest in simulations.

1. Core claim: the evidence that the Bohr model must be avoided is weak.
> "Although the evidence for this claim is weak, many have accepted it."

2. Result: without links between models, students keep a Bohr-like picture.
> "if the curriculum does not include sufficient connections between different models, many students still have a Bohr-like view of atoms, rather than a more accurate Schrödinger model."

3. Result: with comparison between models, most students used the quantum picture.
> "with an improved curriculum designed to develop model-building skills and with better integration between different models, it is possible to get most students to describe atoms using the Schrödinger model."

4. The key design feature is comparing and contrasting models.
> "comparing and contrasting different models is a key feature of a curriculum that helps students move beyond the Bohr model and adopt Schrödinger’s view of the atom."

5. Conclusion in the authors' words.
> "This study has answered the original research question, “Is teaching the Bohr model an obstacle to learning the Schrödinger model of the atom?” in the negative."

6. Standards are silent about which atom model to teach (US context, 2008).
> "Thus, both national and district standards are silent on the question of which model(s) should be used to describe atoms."

7. Experts use several models, which supports teaching the Bohr model with its limits.
> "real experts are able to use multiple models simultaneously, recognizing the strengths and limitations of each one and applying them appropriately."

8. Avoidance does not work; address the misconception directly.
> "research shows that avoiding discussion of topics likely to lead to misconceptions doesn’t work."

9. Limitation: they could not run the ideal controlled comparison.
> "We were not able to conduct this ideal study because we could not convince any faculty teaching modern physics at the University of Colorado to not teach the Bohr model."

10. The authors built simulations for model comparison (PhET).
> "we have designed two new interactive computer simulations called Rutherford Scattering (see Fig. 9) and Models of the Hydrogen Atom (see Fig. 10)."

## PubChem team. PubChem3D Release Notes (official PubChem documentation page, last updated 23 June 2026 per the page).

URL: https://pubchem.ncbi.nlm.nih.gov/docs/pubchem3d
source file: research/sources/pubchem3d_doc.txt
Read: read in full (the whole markdown page, including the history and fair-use disclaimer)

1. Current official coverage rule and numbers (this supersedes the 2011 numbers).
> "consists of only organic elements (H, C, N, O, F, Si, P, S, Cl, Br, and I), has a single covalent unit (i.e., not a salt or a mixture), and contains only atom types recognized by the MMFF94s force field \[4-5\]."

2. Size and flexibility limits are unchanged.
> "is not too large (<= 50 non-hydrogen atoms), is not too flexible (<= 15 rotatable bonds)"

3. Share of records with a 3-D record now.
> "Currently, this includes more than 101 million of the 124 million records (82%) in the PubChem Compound database."

4. Salts are shown through the parent compound only (acetic acid, not sodium acetate).
> "Given that only the parent forms of salts are included in 3-D (e.g., acetic acid not sodium acetate)"

5. PubChem itself warns the conformer is not the lowest-energy or the true form.
> "Each computed 3-D conformer is not at an energy minimum and may not represent the lowest energetic form in vacuum, solvent, or a binding pocket."

6. The 3-D shape is one of a set of plausible poses.
> "describing energetically-accessible and (potentially) biologically relevant conformations of a chemical structure."

7. Only the first ten diverse conformers are available per compound.
> "For PubChem purposes, only the first ten diverse conformers are accessible per compound."

8. PubChem offers its own embeddable 3-D widget (the app is an alternative viewer, not the first one).
> "You can embed this 3-D interactive structure into your page via the [PubChem Widgets](compound-3d-conformer-widget-example.md)."

9. Data reuse terms: NCBI places no restrictions, but depositors may claim rights.
> "NCBI itself places no restrictions on the use or distribution of the data contained therein."

## Fombona-Pascual A, Fombona J, Vicente R. Augmented Reality, a Review of a Way to Represent and Manipulate 3D Chemical Structures. Journal of Chemical Information and Modeling 62(8):1871-1880, 2022.

URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC9044447/
source file: research/sources/fombona2022_ar.txt
Read: read in full (abstract, introduction, methods, results incl. software table, outlook, conclusions; reference list not read). Descriptive review of 143 Web of Science papers from 2018 to 2020, mostly about AR; it is not a meta-analysis and has no effect sizes.

1. Scope and method: 143 papers, descriptive.
> "A descriptive analysis of a selection of 143 research publications (extracted from Web of Science between 2018 and 2020)"

2. Main finding on screens: traditional 2-D screen viewing still dominates chemistry teaching.
> "Although the traditional 2D screen visualization is still preferred when teaching chemistry, the application of AR in early education has shown potential to facilitate the understanding and visualization of chemical structures."

3. Screen-based 3-D tools are widely and effectively used at all levels; AR lacks a proven track record.
> "3D simulations and interactive atomic/molecular representation software are widely, effectively used on 2D screens of the traditional computer terminal, in chemistry classes of all levels."

4. Learning gains are not established.
> "Improvements in the educational performance with AR are still not obvious.68,69"

5. Reported effect on motivation (as reported in the reviewed studies).
> "AR is motivating for the students,58,64,72 who enjoy using AR."

6. Advanced users prefer desktop tools because they are faster and more precise; phone apps cover simple structures.
> "smartphone applications focus the content primarily on the visualization of simple molecular structures, while more advanced users prefer traditional atomic representation."

7. Field map: the review found 175 visualisation programs; 3Dmol.js, Jmol/JSmol, NGL, PubChem 3D, Avogadro and PyMOL appear in its list.
> "this search yielded 175 applications that possessed a functionality related to this type of 2D representation on a screen"

8. Researchers combine several programs, and that helps students with weaker spatial skills.
> "This combination of software is capable of narrowing the performance gap between students with different levels of spatial perception abilities."

9. Spatial skill is a barrier for students at every level.
> "Nevertheless, these resources still require considerable capacity for visual and spatial thinking.7"

10. Digital models complement and do not replace physical experience.
> "cannot replace in-person experiences but they can complement them."

## Jardim e Silva M, Cecilio MS, Pazinato MS. Biochemistry Learning in Higher Education: A Systematic Review on Methodologies and Teaching Resources. Biochemistry and Molecular Biology Education (2025), via PMC12877998. Journal and page numbers not checked.

URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC12877998/
source file: research/sources/silva2025_biochem_review.txt
Read: read in part: abstract, introduction, methods, section 3.1 (teaching resources, 3.1.1 to 3.1.5) and conclusions were read. Section 3.2 (teaching methods) and the reference list were not read. This is a PRISMA-style qualitative review of university biochemistry, not school chemistry, and it reports no pooled effect size.

1. Scope: 271 articles from two databases, 2012 to 2024.
> "A total of 271 articles selected from the ERIC and SciFinder databases were analyzed"

2. Students' hardest problem is seeing molecules in 3-D.
> "common difficulties reported by students include visualizing molecular structures, the use of technical terminology, and the sheer volume of concepts covered in classes"

3. Digital 3-D tools are the main resource: 3-D visualisation and simulation software was the most prominent.
> "The use of 3D visualization and simulation software emerged as the most prominent teaching resource in this subcategory, being found in 13 articles"

4. These tools let students explore molecules in 3-D.
> "These tools enable students to visually explore molecules in three dimensions."

5. Physical models are still used and valued for refining students' mental models.
> "Molecular models are educational tools that make it possible to refine students' mental models of molecular structures and processes."

6. Practical limit of immersive technology: cost and skills.
> "glasses suitable for implementing AR or VR activities are expensive, which may limit their use in many universities."

7. A cheap mobile route is described as promoting inclusion.
> "described an affordable solution for visualizing proteins using mobile devices, promoting inclusion and student engagement."

8. The review warns about its own limits (two databases, English focus).
> "We acknowledge, however, that this choice imposes a limitation on the scope of the review."

9. Share of resource studies using digital technology.
> "four out of the five subcategories included digital technologies, encompassing a total of 54 out of 78 studies (69%)."

## Adams WK, Reid S, LeMaster R, McKagan SB, Perkins KK, Wieman CE. A Study of Interface Design for Engagement and Learning with Educational Simulations. PhET project paper (author list and title as printed on the PDF). PhET's own research page lists 'A Study of Educational Simulations Part II - Interface Design', Adams et al., Journal of Interactive Learning Research 19(4), 551-577, October 2008; the PDF I read is probably a version of that paper but I could not confirm it is identical.

URL: https://phet.colorado.edu/publications/PhET%20Interview%20Paper%20Final.pdf
source file: research/sources/adams_phet_interface.txt
Read: read in part: abstract, introduction, underlying principles, sections I to V (exploration, controls, representations, layout, help) and the conclusion were read; the later appendix on gesture and the reference list were only skimmed. Evidence is more than 200 student interviews, mostly physics, a small N per simulation; it is a design report, not a controlled trial.

1. Method: more than 200 student interviews.
> "The development of these simulations included over 200 individual student interviews during which the students described what they were thinking as they interacted with the simulations."

2. The guidelines come from interviews, and the authors say tests with real users are essential.
> "this work demonstrates the importance of testing educational simulations carefully with the desired target users."

3. Three underlying principles.
> "Three major principles support nearly all of the desirable design features identified through our interview studies. These include Engaged Exploration, the Coherence Principle (Clark & Mayer, 2003) and Consistency."

4. Coherence: leave out extras that are not tied to the learning goal.
> "The empirically-based Coherence principle emphasizes the importance of having all elements (controls and visual cues) directly related to the learning goals of the simulation and excluding extraneous information."

5. Students first try to drag objects in the play area.
> "With all simulations we observe that the students first click on the objects in the play area and try to manipulate them, before looking to the control panel for other controls."

6. Help text can hurt: avoid needing help.
> "The most important thing we learned from these investigations was that avoiding the need for help clearly works the best."

7. Students read as little as possible, so labels must be short.
> "Interviews reveal that students read as little as possible when using simulations."

8. Students trust simulations, so errors in a simulation do real harm (especially for non-science majors).
> "We have found students to be quite trusting of the simulations, e.g. “These are really smart people. I’m sure they don’t make mistakes.”"

9. Starting complexity: a simulation that looks complicated puts novices off.
> "what looks good to an expert may be frightening and overwhelmingly complex for a novice and not result in useful learning."

10. Representations must be consistent across tools (photons example).
> "two out of four students believed them to be fundamentally different objects."

11. Main conclusion, with its limit: design pitfalls exist.
> "This work also reveals many design pitfalls that can result in simulations not achieving the desired educational effectiveness."

## Tomlinson BJ, Walker BN, Moore EB. Auditory Display in Interactive Science Simulations: Description and Sonification Support Interaction and Enhance Opportunities for Learning. CHI 2020 (CHI'20, April 25-30, 2020, Honolulu).

URL: https://par.nsf.gov/servlets/purl/10216337
source file: research/sources/tomlinson2020_phet_audio.txt
Read: read in part: abstract, introduction, related work, methods, accessibility-feature description, the recommendation section, limitations and conclusion were read; the result tables and reference list were skimmed. Study: 8 adults with visual impairment, 2 physics sims, qualitative.

1. Method and size of the study.
> "We completed semi-structured interviews and usability testing with eight adult learners with visual impairment for two audioenhanced simulations."

2. Simulations are mostly visual, which locks out learners with visual impairment.
> "However, simulations rely on visual representations as their primary modality for interaction and feedback. This makes them difficult for learners with visual impairment to use."

3. Most simulations in use remain inaccessible.
> "the majority of both existing and new interactive simulations remain inaccessible to many students with disabilities [21]."

4. Keyboard operation is the base layer: all interactive elements work with alternative input.
> "All interactive elements of the sim are accessible using alternative input."

5. PhET's description framework: state descriptions plus responsive descriptions.
> "Responsive descriptions are triggered when an interactive object has focus — when navigated to or interacted with — and provide transient information (e.g., alerts) about the object’s current state and other relevant changes occurring in the simulation."

6. Cost warning: accessibility is expensive to build.
> "Currently, integrating accessibility features into learning resources requires sophisticated implementation of multimodal technologies and context-specific design as well as significant development efforts"

7. Design recommendation: make repeating an action easy and the feedback the same each time.
> "Recommendation: Support easy repetition of an interaction pattern, and consistent feedback for the same action."

8. Limitation: small sample, simple sims, no classroom test.
> "Small sample size is a common difficulty within these studies (even more so here with the exclusion of two participants’ data)"

9. Limitation: freely movable objects and dynamic models are untested (relevant to 3-D rotation).
> "further systematic exploration could include interactives with freely movable objects (2dimensional drag-and-drop objects)"

## PhET Interactive Simulations. Accessibility: Research and Design (official project page, University of Colorado Boulder), undated.

URL: https://phet.colorado.edu/en/accessibility/research
source file: research/sources/phet_accessibility_page.txt
Read: read in full (the page text including its publication list; linked papers not opened except Tomlinson et al. 2020 above)

1. Inclusive design with partners and accessible-technology users.
> "Our design process uses an inclusive approach, and involves partners and accessible technology users from across the United States and Canada."

2. The stated research goal.
> "Our primary goal is to develop valid and generalizable approaches to increasing the accessibility of interactive STEM (science, technology, engineering, and mathematics) resources"

3. PhET partners with accessibility specialist groups.
> "Our partners include:"

4. PhET lists accessibility work on chemistry simulations (2015 poster).
> "Designing accessible interactive chemistry simulations for all students – Including students with disabilities."

5. PhET lists work on keyboard and screen reader support.
> "Keyboard and screen reader accessibility in complex interactive science simulations: Design challenges and elegant solutions."

6. PhET lists a parallel-DOM architecture for web accessibility.
> "Parallel DOM architecture for interactive simulations."

## Bilir V, Digilli Baran A, Karacam S. Atomic theories that preservice science teachers confuse and underlying reasons. Inonu University Journal of the Faculty of Education 19(1):212-220, 2018. DOI 10.17679/inuefd.331368.

URL: https://dergipark.org.tr/en/download/article-file/458910
source file: research/sources/bilir2018_atomic_theories.txt
Read: read in full (abstract, introduction, method, results, conclusion; reference list not read). Qualitative single study at one Turkish university. The abstract says 55 students and the method says 58, so the paper is not consistent about its own sample.

1. Finding: Bohr and the modern model are the most confused pair.
> "students mostly got confused between Bohr’s Atomic Theory and Modern Atomic Theory."

2. Stated reason for confusion: the drawings look the same.
> "students cannot differentiate between the concepts of layer, orbit and shell"

3. Method and size.
> "Participants of the study were comprised of 55 first and second year university students attending the Department of Science Teaching during the 2015-2016 academic year."

4. A student's own words show the picture drives the confusion.
> "S-1: Modern Atomic Theory and Bohr’s Atomic Theory because both have electrons orbiting around the nucleus."

5. Another student: model shapes look alike.
> "Similarities of these theories are easy to notice at first glance."

6. Coding check reported by the authors.
> "the results showed a consistency of 86.21% between the codes assigned by the two coders"

## Boston University Chemical Education group (Abrams research group). Beyond Bohr (project page with teaching materials; updated August 2022 per the page).

URL: https://www.bu.edu/chemed/resources/beyond-bohr/
source file: research/sources/beyondbohr_bu.txt
Read: read in full (page text). This is a project page of one research group, not a peer-reviewed paper. It states a position and cites studies without a reference list on the page. Treat as opinion plus a pointer.

1. The group's claim: novices keep wrong atom pictures even after college chemistry.
> "novice students retain substantial inaccuracies and misconceptions about the nature of atoms, even after completing college-level chemistry."

2. The most stubborn error is orbit-like paths.
> "Some of the most resilient misconceptions of atomic structure involve electron particles moving on a set path – like planets in an orbit or in orbiting shells."

3. Their causal claim: teaching Bohr first.
> "Most of these misconceptions arise from classical analogies and misleading metaphors used in instruction and textbooks, including teaching the Bohr model first and moremost."

4. Their alternative: a quantum-first course, claimed accessible at college level.
> "has been shown to be accessible for both non-majors and majors at the college level"

5. Their materials still include a Bohr lesson, with a limit stated in its title.
> "The Bohr model: an equation that works for one-electron atoms"

## Scott F. A parting in the clouds on understanding atomic theory. Royal Society of Chemistry Education (Education in Chemistry), 12 Sep 2024. Summary of: Calis S, Chemistry Education Research and Practice 2024, 25, 1105 (doi 10.1039/d4rp00083h). Secondary source: the paper itself was not read (RSC blocks automated download).

URL: https://edu.rsc.org/education-research/help-learners-understand-and-compare-the-bohr-and-electron-cloud-models/4020013.article
source file: research/sources/rsc_bohr_cloud_2024.txt
Read: read in full (the news article only, not the paper it summarises)

1. The summarised study: one school, 72 students, ages 16 and over.
> "It used a case study approach, involving a single school in Turkey and 72 students."

2. Result as reported: few students held the full scientific model.
> "The study identified about 22% of students using the electron cloud model, with only about 6% providing answers aligned with the full, rather than partial, scientific model."

3. Most held a mixed model.
> "Most students, about 75%, used the hybrid/synthesised electron cloud model"

4. Teaching tip from RSC: compare Bohr with the accepted model.
> "Ask students to compare the Bohr model to the currently accepted atomic model, highlighting inadequacies in the former."

5. Why the cloud is harder than Bohr to draw.
> "This is less easy to express and visually represent than the Bohr model."

6. Tip: use interactive simulations for electron clouds.
> "visualise electron clouds using interactive simulations"

## Visualizing and teaching crystallographic symmetry using Jmol (JmolSpace Group Symmetry Visualizer). Acta Crystallographica Section C: Structural Chemistry, 2026 (PMC13237484). Authors, volume and pages not captured from the text I read; check before citing.

URL: https://www.ebi.ac.uk/europepmc/webservices/rest/PMC13237484/fullTextXML
source file: research/sources/jmol_teaching2026.txt
Read: read in part: abstract, introduction, resources review, Jmol description, design principles, website overview and the sharing features were read; the later tutorials section and references were not read to the end. Describes one teaching site built on Jmol for crystallography teaching and research.

1. What a journal of the IUCr family publishes about Jmol: it is used as the base of a teaching resource for students, educators and researchers.
> "represents a unique resource for students and educators in crystallography and researchers using crystallographic methods."

2. Why the authors chose Jmol over other viewers: scripting and flexibility.
> "Within this set of programs, Jmol occupies a unique position due to its extensive capabilities, flexibility, and scripting language."

3. Jmol is one codebase for a desktop program and an embeddable web app, and that web app is what is commonly called JSmol.
> "Jmol is also unique in that the same codebase produces both the stand-alone Java program (Jmol.jar) and a JavaScript-based web application (sometimes referred to as JSmol, but herein referred to simply as Jmol) that can be embedded into any web page."

4. Accessibility is defined by the authors as needing only a browser.
> "Accessibility in this context refers to electronic materials that have no requirements beyond a web browser."

5. Responsive and small download size are named design goals.
> "Additionally, web pages are designed to be responsive, adapting to screen size and orientation."

6. Sharing standards: a PNG file that carries the full viewer state; links that identify the model.
> "Jmol has the capability to generate a special form of png (portable network graphic) file that is both a capture of the current display and the full Jmol state."

7. Sharing by URL.
> "The website is designed to provide identifying information for the current model or structure in the browser address bar so users can share a particular space group or structure by simply copying the current URL."

8. Reads researchers' own files (CIF) by drag and drop.
> "users can just drag and drop a CIF file onto the Jmol display of the web page and the structure will load and display the relevant information and controls."

9. The classroom problem the field names: 3-D ideas taught through 2-D pictures.
> "Teaching crystallographic symmetry requires the communication of three-dimensional concepts using primarily two-dimensional representations."

## Smith AM, Katz DS, Niemeyer KE, FORCE11 Software Citation Working Group. Software Citation Principles. PeerJ Computer Science 2:e86, 2016. DOI 10.7717/peerj-cs.86.

URL: https://www.force11.org/software-citation-principles (FORCE11 copy of the published paper)
source file: research/sources/softcite2016.txt
Read: read in part: abstract, section 1 (the six principles), section 2 motivation (skimmed), section 6 discussion (6.1 to 6.7) were read; the use-case tables, related-work review and appendices were not read.

1. Principle 1: software is a citable research product.
> "Software should be considered a legitimate and citable product of research."

2. Principle 3: a unique, machine-actionable identifier.
> "A software citation should include a method for identification that is machine actionable, globally unique, interoperable, and recognized by at least a community of the corresponding domain experts"

3. Principle 4: identifiers and metadata outlive the software.
> "Unique identifiers and metadata describing the software and its disposition should persist – even beyond the lifespan of the software they describe."

4. Principle 5: access to code, docs and metadata.
> "Software citations should facilitate access to the software itself and to its associated metadata, documentation, data, and other materials necessary for both humans and machines to make informed use of the referenced software."

5. Principle 6: cite the exact version.
> "Software citations should facilitate identification of, and access to, the specific version of software that was used."

6. The authors recommend DOIs, and say a repo URL plus commit is only a fallback.
> "For software, we recommend the use of DOIs as the unique identifier due to their common usage and acceptance"

7. Why a repo URL alone is weak: histories can be overwritten, repos removed.
> "A repository address and version number does not guarantee that the software is available at a particular (resolvable) URL, especially as it is possible for authors to remove their content from, e.g., GitHub."

8. Peer review of the software is out of scope: citing identifies, it does not certify.
> "whether or not that software has been peer-reviewed is irrelevant."

## Citation File Format (CFF) project. README and home page of the citation-file-format repository (format version 1.2.0 in the example), undated.

URL: https://github.com/citation-file-format/citation-file-format
source file: research/sources/cff_format.txt
Read: read in full (README text and home page text); the full schema guide was not opened

1. What a CITATION.cff is (from the home page).
> "CITATION.cff files are plain text files with human- and machine-readable citation information for software (and datasets)."

2. It is a single file named CITATION.cff.
> "You can specify citation metadata for your software (or dataset) in a file named `CITATION.cff`."

3. Why: software has no title page, so users guess.
> "Software and datasets have no title page, the relevant information is often less obvious."

4. GitHub shows the citation in the repo sidebar.
> "If your repository is hosted on GitHub, they will [show the citation information in the sidebar](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-citation-files)"

5. Zenodo reads it when you release, which is how a DOI is minted.
> "Zenodo will use the citation information you’ve provided to populate the publication entry!"

6. Zotero imports it.
> "People can import the correct reference to your software into the [Zotero](https://www.zotero.org) reference manager via a [browser plugin](https://www.zotero.org/download/)."

## W3C. Web Content Accessibility Guidelines (WCAG) 2.2. W3C Recommendation (standard text).

URL: https://www.w3.org/TR/WCAG22/
source file: research/sources/wcag22.txt
Read: read in part: only the Success Criteria most relevant to a 3-D molecule viewer were read in full (1.1.1, 1.4.1, 1.4.3, 1.4.4, 1.4.11, 2.1.1, 2.1.4, 2.3.3, 2.4.7, 2.5.1, 2.5.7, 2.5.8, 4.1.2) plus the conformance and 'what is new' sections. The rest of the 23,000-word document was not read.

1. 1.1.1: every non-text item needs a text alternative (a 3-D canvas has none by default).
> "All non-text content that is presented to the user has a text alternative that serves the equivalent purpose, except for the situations listed below."

2. 1.4.1: colour alone cannot carry meaning (element colours in a model).
> "Color is not used as the only visual means of conveying information, indicating an action, prompting a response, or distinguishing a visual element."

3. 1.4.3 (AA): text contrast.
> "The visual presentation of text and images of text has a contrast ratio of at least 4.5:1, except for the following:"

4. 1.4.11 (AA): controls and graphics need 3:1 contrast (applies to periodic-table cells and atom spheres if they carry meaning).
> "The visual presentation of the following have a contrast ratio of at least 3:1 against adjacent color(s):"

5. 2.1.1 (A): everything works from the keyboard.
> "All functionality of the content is operable through a keyboard interface without requiring specific timings for individual keystrokes"

6. 2.5.7 (AA, new in 2.2): dragging needs a non-drag alternative (applies to drag-to-rotate).
> "All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging, unless dragging is essential"

7. 2.5.8 (AA, new in 2.2): minimum target size.
> "The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when:"

8. 4.1.2 (A): names and roles for custom controls.
> "the name and role can be programmatically determined; states, properties, and values that can be set by the user can be programmatically set"

9. 2.3.3 (AAA only): users can turn off motion animation (auto-rotate).
> "Motion animation triggered by interaction can be disabled, unless the animation is essential to the functionality or the information being conveyed."

10. Conformance model: sites that meet 2.2 also meet 2.1 and 2.0.
> "It is intended that sites that conform to WCAG 2.2 also conform to WCAG 2.0 and WCAG 2.1, which means they meet the requirements of any policies that reference WCAG 2.0 or WCAG 2.1"

## Information Technology Industry Council (ITI). Voluntary Product Accessibility Template (VPAT) (official standards-body page; VPAT 2.5Rev, April 2025).

URL: https://www.itic.org/voluntary-product-accessibility-template-vpat/
source file: research/sources/itic_vpat.txt
Read: read in full (page text)

1. What a VPAT is for.
> "The Voluntary Product Accessibility Template, or VPAT®, is a tool developed by ITI to help companies explain how their information and communications technology products and services support accessibility standards."

2. The finished document is an Accessibility Conformance Report (ACR) that buyers read.
> "Companies use the VPAT to create an Accessibility Conformance Report, or ACR, that provides clear, consistent information about a product’s accessibility to buyers."

3. Buyers use it to compare products.
> "VPAT gives technology companies and buyers a common way to understand and compare product accessibility."

4. It may be a purchasing requirement.
> "A VPAT may also be requested or required as part of a procurement process."

5. The template is free and a WCAG edition exists.
> "VPAT is free and available to everyone, regardless of ITI membership."

6. Current edition.
> "The latest version, VPAT 2.5Rev, was released in April 2025."

## US Department of Justice, Civil Rights Division. State and Local Governments: First Steps Toward Complying with the ADA Title II Web and Mobile Application Accessibility Rule (ADA.gov guidance page; page dated 8 January 2025 and mentions an April 2026 Interim Final Rule).

URL: https://www.ada.gov/resources/web-rule-first-steps/
source file: research/sources/doj_ada_title2.txt
Read: read in part: introduction, who-it-applies-to, the action steps on procurement and third-party content, the exceptions and the public-university example were read; the examples for hospitals, parks and social media were skimmed. This is US law for public bodies (state universities count). It does not cover private universities directly and is not legal advice.

1. The legal standard is WCAG 2.1 Level AA, and it is required.
> "Although WCAG includes the word “guidelines,” complying with WCAG 2.1 Level AA is required under the rule."

2. Dates as of April 2026.
> "extending the compliance date for State and local government entities with a total population of 50,000 or more to April 26, 2027."

3. Public universities are in scope; size is by state or locality population, not student count.
> "A state university has 40,000 students but is part of a state that has a population of 6,000,000 in the 2020 decennial Census."

4. Procurement staff are named as part of compliance.
> "procurement staff play a key role in ensuring your state or local government buys or licenses accessible web content or mobile apps."

5. A university must pick accessible third-party tools it provides by contract or licence.
> "So, the university needs to make sure it picks a third-party tuition payment website that is accessible."

6. The university cannot hand off its duty to a vendor.
> "Remember: Your public entity can’t contract away its responsibilities under the ADA."

## US Department of Education, Privacy Technical Assistance Center. Protecting Student Privacy While Using Online Educational Services: Requirements and Best Practices, February 2014 (guidance PDF).

URL: https://studentprivacy.ed.gov/resources/protecting-student-privacy-while-using-online-educational-services-requirements-and-best
source file: research/sources/ed_privacy_online_services.txt
Read: read in part: purpose, the FERPA questions, best-practices list (inventory, approval policy, written agreements, click-wrap, transparency) and the COPPA mention were read; the worked examples and glossary were skimmed. Guidance from 2014, US only, about K-12 schools and districts. It is not a legal ruling.

1. FERPA coverage is case by case.
> "Is Student Information Used in Online Educational Services Protected by FERPA? It depends."

2. Schools should check COPPA before using a service with children under 13.
> "consider the requirements of the Children’s Online Privacy and Protection Act (COPPA) before using online educational services for children under age 13."

3. COPPA in one rule.
> "Absent an exception, these sites must obtain verifiable parental consent prior to collecting personal information from children."

4. Institutions are told to run a formal approval process.
> "Establish and enforce school and district-wide policies for evaluating and approving online educational services prior to implementation."

5. Even consumer click-through apps must go through that process.
> "This is true not only for formal contracts, but also for consumer-oriented “Click-Wrap” software that is acquired simply by clicking “accept” to the provider’s TOS."

6. Written agreements keep 'direct control' of student data.
> "Having a written contract or legal agreement helps schools and districts maintain the required “direct control” over the use and maintenance of student data."

7. Terms that can change without notice are a flag.
> "you should review the TOS to determine if the provider has retained the right to amend the TOS without notice."

## The 3Dmol.js learning environment: a classroom response system for 3D chemical structures. Journal of Chemical Education 2020 (author manuscript, PMC9416521). Authors and page numbers not captured from the text I read; check before citing. It is from the 3Dmol.js group at the University of Pittsburgh (hosted at 3dmol.csb.pitt.edu).

URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC9416521/
source file: research/sources/3dmol_classroom2020.txt
Read: read in full to the self-hosting section (abstract, introduction, interface, case study, implementation); the closing sections and reference list were not read. One university recitation with about 80 students: a single case study, no learning test.

1. A real university classroom use of a PubChem-driven viewer: molecules load by PubChem compound id.
> "Molecular data is loaded into the viewer by specifying a PubChem compound id (the PubChem entry must have an associated 3D structure), a Protein Data Bank identifier, or a URL to an externally hosted file."

2. Case size.
> "We effectively deployed the 3Dmol.js learning environment as part of an organic chemistry recitation attended by approximately 80 students."

3. Students needed no training on the viewer.
> "Students had no difficulty using the interface, despite receiving no explicit training on interacting with the 3D viewer."

4. Phone versus laptop: large screen and pointer help.
> "there are definite benefits to a device with a large screen and precise pointing device."

5. The key teaching idea is to click atoms to answer questions (an assessment hook).
> "We have added functionality to the 3Dmol.js API and hosted viewer to create a learning environment that can be used as a classroom response system where students answer queries by clicking on atoms of a 3D molecule."

6. Sharing a scene as a link or QR code is built into the viewer.
> "it is possible to share the URL with students (e.g. as a QR code) so they can see the identical scene and interact with it."

7. Self-hosting is offered, so a department can run it on its own server.
> "it may be desirable to host the learning environment on a local server."

8. An assessment limit raised by a student: tests are on paper in 2-D.
> "they would not have the luxury of manipulating 3D molecules when they took the test"

9. Prior evidence cited by the authors on clickers: small effect on cognitive outcomes (meta-analysis of 53 studies).
> "the use of classroom response systems was found to produce a small, but statistically significant, benefit on cognitive outcomes and a larger benefit on non-cognitive outcomes"

## PhET Interactive Simulations. Research (official project page, University of Colorado Boulder), undated.

URL: https://phet.colorado.edu/en/research
source file: research/sources/phet_research_page.txt
Read: read in full (page text including the publication list); the listed papers were not opened except Adams et al. and McKagan et al. above. It is the project's own account of itself, not independent evidence.

1. The design principles are based on research on how students learn, plus interviews.
> "The PhET simulation design principles are based on research on how students learn (Bransford et al., 2000) and from our simulation interviews"

2. Per-simulation testing: four to six think-aloud interviews.
> "Between four and six think-aloud style interviews with individual students are done with each simulation."

3. Sims beat labs for concepts but not for equipment skills.
> "Our studies have shown that PhET sims are more effective for conceptual understanding; however, there are many goals of hands-on labs that simulations do not address."

4. Self-directed play does not happen without a reason.
> "Most students do not have the necessary drive to spend time playing with a science simulation (they're fun, but not that fun) on their own time unless there is a direct motivation such as their grade."

5. Minimal text so sims fit every part of a course.
> "They are designed with minimal text so that they can easily be integrated into every aspect of a course."

6. PhET itself says the evidence for chemistry sims is young.
> "We have just begun investigating the envelope of where and how chemistry simulations can be effective learning tools."

7. Where the interface paper was published.
> "A Study of Educational Simulations Part II - Interface Design , W. K. Adams, S. Reid, R. LeMaster, S. B. McKagan, K. K. Perkins, M. Dubson and C. E. Wieman, Journal of Interactive Learning Research, 19(4), 551-577 , October 2008."
