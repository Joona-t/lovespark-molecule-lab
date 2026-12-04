# READING NOTES, data sources (Molecule Lab)

Retrieved 2026-12-04. Every quotation is copied from the saved text file named under each source. Each quotation sits on one line as `> "..."`. Where a source could not be fetched the entry says so. HTML pages were converted to text by a script (tags removed), so table cells appear as ` | ` separated text. Derived files are labelled as derived on their first lines.
Who read what: every source below was read by Claude itself (no reading agents were used). The word "full" means the whole saved text was displayed and read; "part" means only the named parts were read.

## 1. Prohaska et al. 2022, Standard atomic weights of the elements 2021 (USGS publication record with the abstract)
- Citation: Prohaska T, Irrgeher J, Benefield J, et al. Standard atomic weights of the elements 2021 (IUPAC Technical Report). Pure Appl Chem 2022;94(5). doi:10.1515/pac-2019-0603. Page range: the USGS record gives Last Page 573 and 28 p.; I could not settle first and last page from the saved text.
- URL: https://pubs.usgs.gov/publication/70236140
- source file: research/sources/usgs-prohaska.txt
- Read: full (abstract and metadata page; the report itself could not be fetched, see item 2)

- Finding: The abstract lists what changed in the 2021 report. Argon and lead became intervals.
> "Ar (argon): | from 39.948 ± 0.001 | to | [39.792, 39.963]"
> "Pb (lead): | from 207.2 ± 0.1 | to | [206.14, 207.94]"
> "The standard atomic weight of argon and lead have changed to an interval to reflect that the natural variation in isotopic composition exceeds the measurement uncertainty of A r(Ar) and A r(Pb) in a specific substance."

- Finding: Fluorine, scandium, holmium, terbium, thulium and yttrium changed again in 2021 (the accepted manuscript in item 2 predates this).
> "F (fluorine), 2021: | from 18.998 403 163 ± 0.000 000 006 | to | 18.998 403 162 ± 0.000 000 005"
> "Sc (scandium), 2021: | from 44.955 908 ± 0.000 005 | to | 44.955 907 ± 0.000 004"
> "Y (yttrium), 2021: | from 88.905 84 ± 0.000 01 | to | 88.905 838 ± 0.000 002"

- Finding: The report does not list gadolinium, lutetium or zirconium. Those three changed later (item 4).

## 2. Prohaska et al., accepted manuscript of the same report (Brookhaven record BNL-221671-2021-JAAM, title says 2020)
- Citation: Prohaska T, Holden N, et al. Standard atomic weights of the elements 2020 (IUPAC Technical Report), manuscript to be published in Pure and Applied Chemistry, June 2021. This is the pre-publication text, not the final paper.
- URL: https://www.osti.gov/servlets/purl/1798495
- source file: research/sources/osti-prohaska-ms.txt
- Read: part: title page, abstract and sections 1 to 7 (to the start of Table 1) read; Table 1, the isotope sections and the references were not read

- Finding: An interval is a way of writing the standard atomic weight, and no value inside it is preferred.
> "important to note that no particular value in the interval can be regarded as more representative than"
> "to the midpoints of the intervals, and many correspond to the delta-zero reference materials."

- Finding: Elements with no standard atomic weight get no value.
> "terrestrial isotopic composition in normal materials (e.g. radon). No standard atomic weight"
> "and no value is provided in the Table of Standard Atomic Weights for these"

- Finding: Fourteen elements are intervals: the list, and the single-value column made for education.
> "weight interval in column 4 (Table 1). For these elements, a single value is provided in column 7,"
> "replacing the former conventional atomic weights for education, trade and commerce published"
> "CIAAW acknowledges that standard atomic weights might provide too many details, for example, in"

- Finding: The footnotes r, g and m, and the scope of the table.
> "Elements with documented variations in values of the atomic weight in normal materials that exceed"
> "materials nor do they apply to materials with deliberately altered isotopic composition."

## 3. CIAAW, Abridged Standard Atomic Weights 2024
- Citation: Commission on Isotopic Abundances and Atomic Weights (CIAAW), Abridged Standard Atomic Weights 2024 page.
- URL: https://ciaaw.org/abridged-atomic-weights.htm
- source file: research/sources/ciaaw-abridged.txt
- Read: full

- Finding: This is the five-figure table meant for teaching. Elements with no value show a dash.
> "Abridged standard atomic weights are quoted to five significant figures unless such precision cannot be attained due to the variability of isotopic composition in normal materials or due to the limitations of the measurement capability."
> "43 | Tc | technetium | — |"
> "86 | Rn | radon | — |"

- Finding: Rows for the interval elements and the three revised in 2024. The abridged value comes with a symmetric conservative uncertainty.
> "1 | H | hydrogen | 1.0080 ± 0.0002 | m"
> "3 | Li | lithium | 6.94 ± 0.06 | m"
> "18 | Ar | argon | 39.95 ± 0.16 |"
> "40 | Zr | zirconium | 91.222 ± 0.003 | g"
> "64 | Gd | gadolinium | 157.25 ± 0.01 | g"
> "71 | Lu | lutetium | 174.97 ± 0.01 | g"
> "82 | Pb | lead | 207.2 ± 1.1 |"

- Finding: Footnote definitions.
> "g Geological materials are known in which the element has an isotopic composition outside the limits for normal material."
> "m Modified isotopic compositions may be found in commercially available material because the material has been subjected to an undisclosed or inadvertent isotopic fractionation."

- Finding: By script count, 34 elements have a dash instead of a value in this table: Z = 43, 61, 84 to 89 and 93 to 118. The element rows for 1 to 118 all exist.
> "118 | Og | oganesson | — |"

## 4. CIAAW, Standard Atomic Weights 2024 (full table with intervals)
- Citation: Commission on Isotopic Abundances and Atomic Weights (CIAAW), Standard Atomic Weights 2024 page.
- URL: https://ciaaw.org/atomic-weights.htm
- source file: research/sources/ciaaw-aw-table.txt
- Read: part: heading, rows 1 to 20, the rows for Zr, Gd, Lu, Pb, the notes and the citation block read; the other rows only by script

- Finding: The table is the 2021 report plus the 2024 revision of three elements.
> "The most recent Standard Atomic Weights are presented in this Table and they are based on the"
> "Standard Atomic Weights of gadolinium, lutetium, and zirconium have been revised by the CIAAW in 2024 and these revisions are included in this table."

- Finding: Interval rows and the revised rows (the page states the 2024 value, not the old one).
> "1 | H | hydrogen | [1.007 84, 1.008 11] | m"
> "3 | Li | lithium | [6.938, 6.997] | m"
> "18 | Ar | argon | [39.792, 39.963] |"
> "40 | Zr | zirconium | 91.222(3) | g"
> "64 | Gd | gadolinium | 157.249(2) | g"
> "71 | Lu | lutetium | 174.966 69(5) | g"
> "82 | Pb | lead | [206.14, 207.94] |"

- Finding: I could not find a copyright or reuse statement for CIAAW tables in the saved pages other than the page footer. The old values of Gd, Lu and Zr (before 2024) are not on these pages; the 2024 revision paper itself was not found.

## 5. PubChem documentation: Elements
- Citation: PubChem docs, Elements (last updated September 14, 2022 per the page).
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/elements
- source file: research/sources/pc-doc-elements.txt
- Read: full

- Finding: Where PubChem element content comes from.
> "PubChem Element page content comes from scientific articles and various authoritative data sources, such as the"
> "The elemental data can be downloaded in common file formats and imported into data analysis programs"
> "Chemistry Teacher International. 2021 Mar 1; 3(1):57-65. doi:10.1515/cti-2020-0006."

## 6. Kim et al. 2021, PubChem Periodic Table and Element pages (PMC author manuscript)
- Citation: Kim S, Gindulyte A, Zhang J, Thiessen PA, Bolton EE. PubChem Periodic Table and Element Pages: Improving Access to Information on Chemical Elements from Authoritative Sources. Chem Teach Int 2021;3(1):57-65. doi:10.1515/cti-2020-0006. PMCID PMC8276875.
- URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC8276875/
- source file: research/sources/kim2021-ptable.txt
- Read: full text of the paper read; the reference list was not read

- Finding: The paper names the sources and says PubChem does not pick between disagreeing sources, except for the table values, which are hard-coded.
> "International Union of Pure and Applied Chemistry (IUPAC) Commission"
> "Thomas Jefferson National Accelerator Facility (Jefferson Lab)"
> "Los Alamos National Laboratory (LANL) Chemistry Division (https://periodic.lanl.gov/index.shtml)."
> "In general, PubChem does not determine which one is the best"
> "data used in the Periodic Table are all hard-coded based on the values provided by"
> "CIAAW and IAEA. These mass data are included in the machine-readable element data"

- Finding: The accuracy statement.
> "PubChem, the user should always critically assess the source, accuracy, reliability,"
> "and context of the data. Allowing users to see the difference in values from"

- Finding: The periodic table data endpoint is the one the app uses, and it is documented as a download.
> "https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/CSV"
> "https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/element/1/JSON"

## 7. PubChem documentation: Atomic mass changes (2016)
- Citation: PubChem blog post of Nov 29, 2016, as kept in PubChem docs.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/atomic-mass-changes-2016
- source file: research/sources/pc-doc-atomic-mass-changes-2016.txt
- Read: full

- Finding: PubChem uses IUPAC conventional values for twelve interval elements and the most stable isotope for elements without abundance data.
> "PubChem has adopted this approach for the twelve elements (hydrogen, lithium, boron, carbon, nitrogen, oxygen, magnesium, silicon, sulfur, chlorine, bromine, and thallium) with standard atomic weights given as intervals."
> "For the thirty-four elements without any abundance information (e.g., technetium), the atomic weight of the most stable, non-theoretical isotope was used, as found in the NuBase2012 evaluation"

- Finding: This 2016 text predates the 2018 and 2021 IUPAC changes (argon and lead intervals), so it lists twelve interval elements, not fourteen.

## 8. PubChem documentation: Atomic Mass, Half Life, and Decay
- Citation: PubChem docs page, last updated September 11, 2026 per the page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/atomic-mass
- source file: research/sources/pc-doc-atomic-mass.txt
- Read: full

- Finding: The isotope data in element pages are partly from IAEA AME2020 and NUBASE2020.
> "The data in the table (e.g. for hydrogen: https://pubchem.ncbi.nlm.nih.gov/element/1#section=Atomic-Mass-Half-Life-and-Decay) are partially from the data sets of nubase2020 and mass2020 at the"

## 9. PubChem PUG-View record for element 1 (hydrogen), with per-property source names
- Citation: PubChem PUG-View JSON for element 1.
- URL: https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/element/1/JSON
- source file: research/sources/pc-element-1-pugview.txt
- Read: part: I parsed the JSON by script to list, for hydrogen only, which source supplies each property; I did not read the whole record, and I did not repeat this for the other 117 elements

- Finding: From the JSON, by script: hydrogen's van der Waals radius is attributed to Los Alamos National Laboratory (value 120 pm), melting point and density to Jefferson Lab, electron configuration to Los Alamos, atomic weight interval to CIAAW and NIST, ground level to NIST. Source names in the JSON are given as exact strings; see the raw file.

- Finding: The JSON contains these exact attribution strings.
> "Los Alamos National Laboratory, U.S. Department of Energy"
> "Jefferson Lab, U.S. Department of Energy"
> "IUPAC Commission on Isotopic Abundances and Atomic Weights (CIAAW)"
> "NIST Physical Measurement Laboratory"

## 10. PubChem periodic table JSON (the file the app uses)
- Citation: PubChem PUG REST periodictable endpoint, fetched 2026-12-04.
- URL: https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON
- source file: research/sources/pc-ptable-json.txt
- Read: part: header and rows read by script for the questions in RESEARCH-data.md; every value not checked against a source

- Finding: The column list, so the app's fields can be matched.
> "AtomicRadius"

- Finding: Observed values (not an authority statement): lithium atomic weight is the string 7.0, argon 39.9, lead 207, zirconium 91.22; carbon and lead have the text Ancient as year; oganesson configuration carries the text predicted.
> "7.0"
> "Ancient"
> "(predicted)"

## 11. NIST Atomic Spectra Database, version history and citation
- Citation: Kramida A, Ralchenko Yu, Reader J and NIST ASD Team. NIST Atomic Spectra Database (version 5.12). NIST, Gaithersburg MD. doi:10.18434/T4W30F.
- URL: https://physics.nist.gov/PhysRefData/ASD/Html/verhist.shtml
- source file: research/sources/nist-asd-cite.txt
- Read: part: the citation block and the top two version entries read

- Finding: The exact reference form NIST asks for.
> "Kramida, A., Ralchenko, Yu., Reader, J. and NIST ASD Team (2024)."
> "NIST Atomic Spectra Database (version 5.12),"
> "DOI: https://doi.org/10.18434/T4W30F"

## 12. NIST Atomic Spectra Database home page
- Citation: NIST Standard Reference Database 78, version 5.12.
- URL: https://physics.nist.gov/PhysRefData/ASD/index.html
- source file: research/sources/nist-asd-main.txt
- Read: part: the licence and description text read

- Finding: The database is Standard Reference Database 78 and NIST reserves rights, including charging.
> "NIST Standard Reference Database 78"
> "copyright by the U.S. Department of Commerce on behalf of the United States. All rights reserved. NIST reserves the right to charge for these data in the future."
> "This database provides access and search capability for NIST critically evaluated data on atomic energy levels, wavelengths, and transition probabilities that are reasonably up-to-date."

## 13. NIST ASD output: ground shells and ground configurations of neutral atoms
- Citation: NIST ASD ver. 5.12 ionization energies output, query spectra=H-Og. The file nist-asd-neutral-ground.txt is derived by script from nist-ie-ground.txt (neutral rows only).
- URL: https://physics.nist.gov/cgi-bin/ASD/ie.pl?spectra=H-Og&units=1
- source file: research/sources/nist-asd-neutral-ground.txt
- Read: part: all 108 neutral rows exist; I read the anomalous ones listed below; elements 109 to 118 have no neutral row

- Finding: ASD has neutral-atom ground states for Z = 1 to 108 only. Examples of the anomalous configurations.
> "24 | Cr I | 0 | Chromium | Cr | [Ar]3d54s | 3d5(6S)4s | 7S3 | 3d5 6S5/2 | 6.76651 | 0.00004 | L7185,L2832"
> "29 | Cu I | 0 | Copper | Cu | [Ar]3d104s | 3d104s | 2S1/2 | 3d10 1S0 | 7.726380 | 0.000004 | L14897"
> "41 | Nb I | 0 | Niobium | Nb | [Kr]4d45s | 4d4(5D)5s | 6D1/2 | 4d4 5D0 | 6.75885 | 0.00004 | L6829"
> "46 | Pd I | 0 | Palladium | Pd | [Kr]4d10 | 4d10 | 1S0 | 4d9 2D5/2 | 8.336839 | 0.000010 | L20363"
> "57 | La I | 0 | Lanthanum | La | [Xe]5d6s2 | 5d6s2 | 2D3/2 | 5s25p65d2 3F2 | 5.5769 | 0.0006 | L3974,L16228"
> "64 | Gd I | 0 | Gadolinium | Gd | [Xe]4f75d6s2 | 4f7(8S°)5d6s2 | 9D°2 | 4f75d6s 10D°5/2 | 6.14980 | 0.00004 | L11798"
> "78 | Pt I | 0 | Platinum | Pt | [Xe]4f145d96s | 5d96s | 3D3 | 5d9 2D5/2 | 8.95883 | 0.00010 | L9735,L11689"
> "89 | Ac I | 0 | Actinium | Ac | [Rn]6d7s2 | 6d7s2 | 2D3/2 | 6p67s2 1S0 | 5.380235 | 0.000012 | L22136,L17893"
> "91 | Pa I | 0 | Protactinium | Pa | [Rn]5f26d7s2 | 5f26d7s2 | 4K11/2 | 5f27s2 3H4 | [5.89] | 0.12 | L16359"
> "103 | Lr I | 0 | Lawrencium | Lr | [Rn]5f147s27p | 7s27p | 2P°1/2 | 7s2 1S0 | 4.96 | 0.05 | L21372"
> "108 | Hs I | 0 | Hassium | Hs | [Rn]5f146d67s2 | 6d67s2 | 4 | 6d57s2 5/2 | [7.6] | 0.5 | L13544"

## 14. NIST Elemental Data Index (hydrogen)
- Citation: NIST Physical Measurement Laboratory elemental data page, element 1.
- URL: https://physics.nist.gov/cgi-bin/Elements/elInfo.pl?element=1
- source file: research/sources/nist-elinfo.txt
- Read: full

- Finding: The page gives ground-state level and configuration. The text conversion dropped the superscript of the configuration, so it reads 1s.
> "Ground-state Configuration:"
> "Atomic Weight: | | [1.007 84, 1.008 11]"

## 15. NIST ASD help file
- Citation: NIST ASD Help page.
- URL: https://physics.nist.gov/PhysRefData/ASD/Html/help.html
- source file: research/sources/nist-asd-help.txt
- Read: part: the section on data sources read

- Finding: ASD only includes critically evaluated data, with named exceptions.
> "Our basic policy is to include in ASD only those atomic data that have been"

## 16. NIST copyright, fair use and licensing statements
- Citation: NIST page: Copyright, Fair Use, and Licensing Statements for SRD, Data, Software, and Technical Series Publications.
- URL: https://www.nist.gov/open/license
- source file: research/sources/nist-open-license.txt
- Read: part: the SRD, fair use and citation paragraphs read; software and technical series paragraphs not read

- Finding: Standard Reference Data is copyrighted by the Secretary of Commerce. Other NIST data are in the public domain in the US but carry a modification notice rule and an acknowledgment rule.
> "The Standard Reference Data Act, 15 U.S.C. § 290e, empowers the Secretary of Commerce to secure copyright on behalf of the United States in Standard Reference Data (SRD) prepared by NIST."
> "For SRD that is licensed, licensing information is available at http://www.nist.gov/srd/."
> "You may improve, modify, and create derivative works of the data or any portion of the data, and you may copy and distribute such modifications or works."
> "Permission to use this data is contingent upon your acceptance of the terms of this agreement and upon your providing appropriate acknowledgments of NIST’s creation of the data/work."

## 17. NIST SRD Public Law page
- Citation: NIST, Public Law (Standard Reference Data).
- URL: https://www.nist.gov/srd/public-law
- source file: research/sources/nist-srd-license.txt
- Read: part: the Public Law section read

- Finding: The NIST rule that SRD may not be reproduced without prior permission.
> "Standard Reference Data (SRD) are copyrighted by the U.S. Secretary of Commerce on behalf of the United States of America. All rights reserved."
> "None of our SRD may be reproduced, stored in a retrieval system or transmitted, in any form or by any means, electronic, mechanical, photocopying, recording or otherwise, without prior permission."

- Finding: Conflict I could not settle from the saved pages: ASD is SRD 78 (item 12), and this page says SRD may not be reproduced without permission, while item 16 says licensed SRD has licensing information at nist.gov/srd. I found no ASD-specific licence text that allows redistribution of ground-state tables.

## 18. NCBI Website and Data Usage Policies and Disclaimers
- Citation: NCBI Policies and Disclaimers page.
- URL: https://www.ncbi.nlm.nih.gov/home/about/policies/
- source file: research/sources/ncbi-policies.txt
- Read: full (navigation menu text skipped)

- Finding: Public domain for NLM-created pages. Contributed material may be copyrighted. PubChem is named.
> "Information that is created by or for the US government on this site is within the public domain."
> "NOTE: This site contains resources which incorporate material contributed or licensed by individuals, companies, or organizations that may be protected by U.S. and foreign copyright laws."
> "All persons reproducing, redistributing, or making commercial use of this information are expected to adhere to the terms and conditions asserted by the copyright holder."

- Finding: Molecular data statement: NCBI places no restriction, but submitters may claim rights, and NCBI cannot grant permission for them.
> "NCBI itself places no restrictions on the use or distribution of the data contained therein."
> "NCBI is not in a position to assess the validity of such claims and since there is no transfer of rights from submitters to NCBI, NCBI has no rights to transfer to a third party."
> "Therefore, NCBI cannot provide comment or unrestricted permission concerning the use, copying, or distribution of the information contained in the molecular databases."

- Finding: Scripting rules (written for E-utilities; the PubChem pages point here).
> "Run retrieval scripts on weekends or between 9 pm and 5 am Eastern Time weekdays for any series of more than 100 requests."
> "Make no more than 3 requests every 1 second."
> "NCBI's Disclaimer and Copyright notice must be evident to users of your service."
> "Liability: For documents and software available from this server, the U.S. Government does not warrant or assume any legal liability or responsibility for the accuracy, completeness, or usefulness of any information, apparatus, product, or process disclosed."

## 19. PubChem docs: Programmatic Access
- Citation: PubChem docs, last updated May 19, 2025 per the page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/programmatic-access
- source file: research/sources/pc-doc-programmatic-access.txt
- Read: full

- Finding: The usage limit, the 503 rule and the 30 second limit.
> "We ask that any user, application, or organization not make more than 5 requests per second, in order to avoid overloading these servers."
> "We cannot offer API keys or whitelists to exceed these limits."
> "Also note that PubChem has a standard time limit of 30 seconds per web service request."
> "**503 HTTP STATUS CODE**:  Please note that this status code may be returned when the server is temporarily unable to service your request due to maintenance downtime or capacity problems."

## 20. PubChem docs: Dynamic Request Throttling
- Citation: PubChem docs, last updated August 19, 2026 per the page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/dynamic-request-throttling
- source file: research/sources/pc-doc-dynamic-request-throttling.txt
- Read: full

- Finding: The throttling header, its states and the block rule.
> "X-Throttling-Control: Request Count status: Green (0%), Request Time status: Green (0%), Service status: Green (20%)"
> "Requests exceeding limits are rejected (HTTP 503 error)."
> "1.  Green - less than 50% of the permitted request limit has been used"
> "2.  Yellow - between 50% and 75% of the request limit has been used"
> "3.  Red - more than 75% of the request limit has been reached"
> "4.  Black - the limit has been exceeded and requests are being blocked"
> "Importantly, during periods of excessive demand, these policies may be dynamically changed to maintain accessibility to all users."
> "When providing many requests, one should moderate the speed requests are sent to according to the worst-case usage feedback received."

- Finding: The page states one numeric limit (5 requests per second, in item 19). It states no per-minute or running-time limit. Older PubChem text that I remember (also 400 requests per minute and 300 seconds of running time per minute) is not in the pages I retrieved, so I do not report it as current.

## 21. PubChem docs: PUG REST and PUG REST tutorial
- Citation: PubChem docs pages.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest
- source file: research/sources/pc-doc-pug-rest.txt
- Read: part: usage policy and the record_type option read; the rest of the long reference not read

- Finding: The same limit is repeated, and the 3D option is documented.
> "We ask that any user, application, or organization not make more than 5 requests per second, in order to avoid overloading these"
> "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/2244/SDF?record_type=3d"

## 21b. PubChem docs: PUG REST tutorial
- Citation: PubChem docs page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest-tutorial
- source file: research/sources/pc-doc-pug-rest-tutorial.txt
- Read: part: the usage policy box read; the rest not read

- Finding: The tutorial wording of the limit.
> "We ask that any script or application not make more than 5 requests per second, in order to avoid overloading the PubChem servers."

## 22. PubChem docs: Citation Guidelines
- Citation: PubChem docs, last updated July 7, 2026 per the page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines
- source file: research/sources/pc-doc-citation-guidelines.txt
- Read: full

- Finding: The primary citation and how to cite a record or a section.
> "Kim S, Chen J, Cheng T, et al. PubChem 2025 update. _Nucleic Acids Res._ 2025;53(D1):D1516-D1525. [doi:10.1093/nar/gkae1059](https://doi.org/10.1093/nar/gkae1059)"
> "the record URL provides a regular format including the data type"
> "Note: Do not use section numbers within a record as they differ between records and over time."
> "* Cite publication linked to record, if present"
> "* Refer to attribution on the PubChem record"

- Finding: Images of 2D and 3D structures may be reused without special permission.
> "without any special permission from PubChem."

## 23. PubChem docs: Downloading PubChem Data
- Citation: PubChem docs, last updated March 26, 2026 per the page.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/downloads
- source file: research/sources/pc-doc-downloads.txt
- Read: part: first 40 lines (licence text) read, the rest not read

- Finding: Licence is set per data source.
> "Exceptions may exist in cases where licensing agreements prevent our data contributors from"
> "information.  One should check with the PubChem data source for the most current data"
> "and should be consulted when using the provided content."

## 24. PubChem Data Submission Policy
- Citation: NLM PubChem Data Submission Policy, page last updated September 15, 2022.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/data-submission-policy
- source file: research/sources/pc-doc-data-submission-policy.txt
- Read: full

- Finding: Contributed data, copyright and the user's responsibility.
> "PubChem-generated information and the participant-provided information will be made available without cost and without restriction to the public."
> "NLM provides notice in its system documentation and online help files that users should be aware that some contributed information in the PubChem archive may be copyrighted."
> "Compliance with any copyright restrictions is the responsibility of PubChem users, who are referred to publication data appearing in bibliographic citations, as well as to the copyright notices appearing in the original publications, all of which are incorporated by reference."

- Finding: Conflict: the submission policy says PubChem-generated and contributed information is available without restriction, while the NCBI policy (item 18) and the downloads page (item 23) say contributed data may carry copyright and per-source licences.

## 25. PubChem3D release notes
- Citation: PubChem docs, PubChem3D Release Notes.
- URL: https://pubchem.ncbi.nlm.nih.gov/docs/pubchem3d
- source file: research/sources/pc-doc-pubchem3d.txt
- Read: part: the first half and the fair-use disclaimer read

- Finding: 3D conformers are computed (not measured), not energy minima, and exist only for a defined set of compounds.
> "PubChem generates (with OpenEye's OMEGA) a computed 3-D description of each compound in the PubChem Compound database that is not too large (<= 50 non-hydrogen atoms)"
> "consists of only organic elements (H, C, N, O, F, Si, P, S, Cl, Br, and I)"
> "Each computed 3-D conformer is not at an energy minimum and may not represent the lowest energetic form in vacuum, solvent, or a binding pocket."
> "For PubChem purposes, only the first ten diverse conformers are accessible per compound."

## 26. ASE licence file
- Citation: ASE (Atomic Simulation Environment) LICENSE file, master branch.
- URL: https://gitlab.com/ase/ase/-/raw/master/LICENSE
- source file: research/sources/ase-license.txt
- Read: full

- Finding: ASE code is LGPL, version 2.1 or later.
> "the Free Software Foundation, either version 2.1 of the License, or"
> "ASE is free software: you can redistribute it and/or modify"

- Finding: The file says nothing special about data tables. I did not find a data licence statement for ase/data.

## 27. ASE source: ase/data/__init__.py
- Citation: ASE master branch file ase/data/__init__.py.
- URL: https://gitlab.com/ase/ase/-/raw/master/ase/data/__init__.py
- source file: research/sources/ase-data-init.txt
- Read: part: the header, the atomic mass comment block and the reference_states block start read; the 89 reference_states entries were not each read

- Finding: The only source note for crystal structures is one comment line. The values for magnetic moments are said to be from nowhere in particular.
> "# This data is from Ashcroft and Mermin."
> "# Most constants are listed in periodic table, inside front cover."
> "# (Values for magnetic moments are not from A&M and indeed are not taken"

- Finding: Entries as shipped (the app copied these).
> "{'symmetry': 'diatom', 'd': 0.74},  # H"
> "{'symmetry': 'diatom', 'd': 1.42},  # F"
> "{'symmetry': 'bcc', 'a': 3.49},  # Li"
> "{'symmetry': 'fcc', 'a': 4.43},  # Ne"

- Finding: The comment gives no edition, table number or temperature. The book (Ashcroft and Mermin, Solid State Physics) could not be read by me.

- Finding: ASE's own atomic masses are from the 2013 IUPAC report, so they are older than the 2021 table.
> "#   Meija, J., Coplen, T., Berglund, M., et al. (2016). Atomic weights of"

## 28. Crystallography Open Database home page (Granada mirror)
- Citation: COD home page as served by the mirror at qiserver.ugr.es. The main server www.crystallography.net timed out from here, and wiki.crystallography.net did too.
- URL: https://qiserver.ugr.es/cod/
- source file: research/sources/cod-mirror-home.txt
- Read: full

- Finding: COD says its data are public domain under CC0 and asks users to acknowledge the original authors.
> "All data in the COD and the database itself are dedicated to the"
> "public domain and licensed under the"
> "Users of the data should acknowledge the original authors of the"
> "All data on this site have been placed in the"

## 29. COD 2012 paper (Nucleic Acids Research)
- Citation: Grazulis S, et al. Crystallography Open Database (COD): an open-access collection of crystal structures and platform for world-wide collaboration. Nucleic Acids Res 2012. PMC3245043.
- URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC3245043/
- source file: research/sources/cod-nar2012.txt
- Read: part: introduction, the Growth section and the references skimmed; not read end to end

- Finding: COD's first big data set is the American Mineralogist database (AMCSD), the source of the Wyckoff records used below.
> "Right after the COD creation, the first large set of data came from the American Mineralogist Database (16) which is the main source for our structures of minerals."
> "6.Rajan H, Uchida H, Bryan D, Swaminathan R, Downs R, Hall-Wallace M. Building the american mineralogist crystal structure database"

- Finding: The saved article carries its own licence (CC BY-NC), which covers the paper text, not the COD data.
> "This is an Open Access article distributed under the terms of the Creative Commons Attribution Non-Commercial License"

## 30. COD entry 9008678, NaCl
- Citation: COD CIF 9008678 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008678.cif
- source file: research/sources/cod-9008678.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 5.64). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   5.64056"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011356"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"
> " Second edition. Interscience Publishers, New York, New York"

## 31. COD entry 9008651, KCl
- Citation: COD CIF 9008651 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008651.cif
- source file: research/sources/cod-9008651.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 6.29). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   6.29294"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011329"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"

## 32. COD entry 9008667, LiF
- Citation: COD CIF 9008667 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008667.cif
- source file: research/sources/cod-9008667.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 4.03). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   4.0173"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011345"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"

## 33. COD entry 1010990, LiF (second record)
- Citation: COD CIF 1010990 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/1010990.cif
- source file: research/sources/cod-1010990.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 4.03). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   4.028(2)"
> "_journal_name_full"
> "_journal_year                    1926"
> "# All data on this site have been placed in the public domain by the"
> "'Ott, H.'"
> "Die Strukturen von MnO, MnS, AgF, NiS, SnJ4, SrCl2, BaF2;"
> "_journal_paper_doi               10.1524/zkri.1926.63.1.222"

## 34. COD entry 9008679, NaF
- Citation: COD CIF 9008679 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008679.cif
- source file: research/sources/cod-9008679.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 4.63). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   4.620"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011357"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"

## 35. COD entry 9008650, KBr
- Citation: COD CIF 9008650 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008650.cif
- source file: research/sources/cod-9008650.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 6.60). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   6.6000"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011328"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"

## 36. COD entry 9000490, MgO
- Citation: COD CIF 9000490 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9000490.cif
- source file: research/sources/cod-9000490.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 4.212). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   4.211"
> "_journal_name_full               'American Mineralogist'"
> "_journal_year                    1976"
> "_database_code_amcsd             0000501"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"
> "_diffrn_ambient_temperature      297.15"
> "_diffrn_ambient_pressure         100"
> "temperature factors of periclase T = 24 C, P = 1 atm, standard mount"
> "'Hazen, R. M.'"

## 37. COD entry 9008789, CsCl
- Citation: COD CIF 9008789 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008789.cif
- source file: research/sources/cod-9008789.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 4.123). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   4.123"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011467"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"

## 38. COD entry 9000107, ZnS (sphalerite)
- Citation: COD CIF 9000107 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9000107.cif
- source file: research/sources/cod-9000107.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 5.420). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   5.4093"
> "_journal_name_full               'American Mineralogist'"
> "_journal_year                    1961"
> "_database_code_amcsd             0000110"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"
> "Unit-cell edges of natural and synthetic sphalerites"
> "'Skinner, B. J.'"

## 39. COD entry 1100043, ZnS (sphalerite, second record)
- Citation: COD CIF 1100043 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/1100043.cif
- source file: research/sources/cod-1100043.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 5.420). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   5.4145(90)"
> "_journal_name_full"
> "_journal_year                    1955"
> "# All data on this site have been placed in the public domain by the"
> "'Jumpertz, E. A.'"
> "Electron-density distribution in zinc blende"

## 40. COD entry 9008564, diamond
- Citation: COD CIF 9008564 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/9008564.cif
- source file: research/sources/cod-9008564.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 3.567). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   3.56679"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_database_code_amcsd             0011242"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"
> "_journal_page_first              7"

## 41. COD entry 2101499, diamond (second record)
- Citation: COD CIF 2101499 (record text fetched from the Granada COD mirror; the header says svn://www.crystallography.net/cod/cif)
- URL: https://qiserver.ugr.es/cod/2101499.cif
- source file: research/sources/cod-2101499.txt
- Read: part: the header, bibliographic block, cell lines and atom list read; the long symmetry-operator loop not read

- Finding: The record gives the cell edge below (shipped value in the app: 3.567). The CIF does not state a measurement temperature unless a quote below shows one.
> "_cell_length_a                   3.56658(7)"
> "_journal_name_full               'Acta Crystallographica Section B'"
> "_journal_year                    1996"
> "# The file may be used within the scientific community so long as"
> "# proper attribution is given to the journal article from which the"
> "'Yamanaka, T.'"
> "_journal_paper_doi               10.1107/S0108768195010810"
> "Isotope effect on anharmonic thermal atomic vibration and \k"

## 42. COD entry 9011001, sodium (bcc) at 5 K
- Citation: COD CIF 9011001 (Granada COD mirror)
- URL: https://qiserver.ugr.es/cod/9011001.cif
- source file: research/sources/cod-9011001.txt
- Read: part: header, bibliographic block and cell lines read

- Finding: Used to test the temperature of the elemental data. The ASE value for sodium is 4.23 (item 27).
> "_cell_length_a                   4.225"
> "_journal_name_full               'Acta Crystallographica'"
> "_journal_year                    1956"
> "_chemical_formula_sum            Na"
> "_diffrn_ambient_temperature      5"
> "'Barrett, C. S.'"
> "X-ray study of the alkali metals at low temperatures"
> "_database_code_amcsd 0009183"

## 43. COD entry 9011002, sodium (bcc) at 78 K
- Citation: COD CIF 9011002 (Granada COD mirror)
- URL: https://qiserver.ugr.es/cod/9011002.cif
- source file: research/sources/cod-9011002.txt
- Read: part: header, bibliographic block and cell lines read

- Finding: Used to test the temperature of the elemental data. The ASE value for sodium is 4.23 (item 27).
> "_cell_length_a                   4.235"
> "_journal_name_full               'Acta Crystallographica'"
> "_journal_year                    1956"
> "_chemical_formula_sum            Na"
> "_diffrn_ambient_temperature      78"
> "'Barrett, C. S.'"
> "X-ray study of the alkali metals at low temperatures"
> "_database_code_amcsd             0009184"

## 44. COD entry 9008545, sodium (bcc), Wyckoff 1963 record
- Citation: COD CIF 9008545 (Granada COD mirror)
- URL: https://qiserver.ugr.es/cod/9008545.cif
- source file: research/sources/cod-9008545.txt
- Read: part: header, bibliographic block and cell lines read

- Finding: Used to test the temperature of the elemental data. The ASE value for sodium is 4.23 (item 27).
> "_cell_length_a                   4.2906"
> "_journal_name_full               'Crystal Structures'"
> "_journal_year                    1963"
> "_chemical_formula_sum            Na"
> "_diffrn_ambient_temperature      293"
> "_database_code_amcsd             0011223"

## 45. Materials Project documentation (FAQ, calculation details, API, AWS, versions)
- Citation: Materials Project docs (docs.materialsproject.org), several pages saved: mp-faq, mp-calcdetails, mp-api-largedl, mp-lakehouse-access, aws-registry-mp, mp-changes-dbversions. The terms page https://next-gen.materialsproject.org/about/terms and the cite page returned a Cloudflare bot challenge (HTTP 403 and Just a moment), so I did not obtain them and did not try to get past the challenge.
- URL: https://docs.materialsproject.org/
- source file: research/sources/mp-calcdetails.txt
- Read: part: the pages named were read in part

- Finding: MP structures are computed, at 0 K and 0 atm, from DFT; input structures come from the ICSD among others.
> "All calculations are performed at 0 K and 0 atm."
> "Input structures are sourced from many different places, including the Inorganic Crystal Structure Database (ICSD)."

## 45b. Materials Project docs: FAQ
- Citation: Materials Project documentation, Frequently Asked Questions.
- URL: https://docs.materialsproject.org/frequently-asked-questions.md
- source file: research/sources/mp-faq.txt
- Read: part: the citation and data-origin entries read

- Finding: Core data are calculated by MP, so errors against experiment must be read in the benchmark papers.
> "The Materials Project core data is all calculated in-house by the Materials Project team using a variety of simulation methods."
> "Citations are appropriate wherever Materials Project data, methods or output are used."
> "If performing scientific research with Materials Project data, make sure to cite the database version from which the data was retrieved."

## 45c. Materials Project docs: access-controlled data, database versions, AWS registry
- Citation: Materials Project documentation pages and the AWS Open Data registry entry.
- URL: https://docs.materialsproject.org/materials-project-data-lakehouse/access-controlled-data.md
- source file: research/sources/mp-lakehouse-access.txt
- Read: part

- Finding: Terms differ by product (quote from the access page).
> "Not all data products provided by the Materials Project are subject to the same terms of use"

## 45d. Materials Project docs: database versions
- Citation: Materials Project documentation, Database Versions.
- URL: https://docs.materialsproject.org/changes/database-versions.md
- source file: research/sources/mp-changes-dbversions.txt
- Read: part: the GNoME note read

- Finding: One subset is non-commercial.
> "We remind our users that the GNoME structures are licensed BY-NC (non-commerical purposes)."

## 45e. AWS Open Data registry entry for Materials Project
- Citation: Registry of Open Data on AWS.
- URL: https://registry.opendata.aws/materials-project/
- source file: research/sources/aws-registry-mp.txt
- Read: part

- Finding: The registry names the licence only as the Materials Project Terms of Use.
> "Materials Project Terms of Use"

## 45f. Materials Project docs: tips for large downloads
- Citation: Materials Project documentation.
- URL: https://docs.materialsproject.org/downloading-data/using-the-api/tips-for-large-downloads.md
- source file: research/sources/mp-api-largedl.txt
- Read: part

- Finding: API rate limit.
> "The Materials Project API imposes rate limits on requests starting at 25/second."

## 45g. Materials Project: open points
- Citation: none
- URL: n/a
- source file: research/sources/mp-faq.txt
- Read: n/a

- Finding: Open point: I could not confirm a CC BY 4.0 statement for the core data from any retrieved page; the terms page was blocked. It stays unverified.

## 46. WebElements (Mark Winter, University of Sheffield)
- Citation: WebElements about page (the footer carries the copyright line).
- URL: https://winter.group.shef.ac.uk/webelements/nexus/about.html
- source file: research/sources/webelements-about.txt
- Read: full (about page); the home page was read in part. The copyright page that the home page links to could not be found (404 at two URLs).

- Finding: WebElements is all rights reserved; only linking is declared free; a reference form is given.
> "You do not need permission to make links to WebElements."
> "Copyright 1993-2026 Prof Mark J. Winter (Department of Chemistry, The University of Sheffield). All rights reserved."
> "WebElements, https://www.webelements.com (last accessed December 2026)"

- Finding: I found no licence that permits copying WebElements data. The page /terms_and_conditions.html does not exist (404).

## 47. Wikipedia article Lattice constant (the app's source for the nine cell edges)
- Citation: English Wikipedia, Lattice constant, revision 1379982180 per the page.
- URL: https://en.wikipedia.org/wiki/Lattice_constant
- source file: research/sources/wp-lattice-constant.txt
- Read: part: the table of lattice constants and the reference list read in full; the introduction not read in detail

- Finding: The table is headed 300 K. The values for diamond, ZnS and MgO have references; the alkali halides and CsCl have none.
> "Lattice constants for various materials at 300 K"
> "C (diamond) | 3.567 | Diamond (FCC) | [7]"
> "ZnS | 5.420 | Zinc blende (FCC) | [7]"
> "MgO | 4.212 | Halite (FCC) | [10]"
> "LiF | 4.03 | Halite |"
> "NaF | 4.63 | Halite |"
> "NaCl | 5.64 | Halite |"
> "KCl | 6.29 | Halite |"
> "KBr | 6.60 | Halite |"
> "CsCl | 4.123 | Caesium chloride |"

- Finding: What references [7] and [10] are (by position in the reference list): [7] is a web page of Argonne's Advanced Photon Source, [10] is a supplier web page.
> "Argon National Labs (Advanced Photon Source). Retrieved 19 October 2014."
> "Spi Supplies. Retrieved 17 May 2017."

## 48. Wikimedia Foundation Terms of Use
- Citation: Wikimedia Foundation, Terms of Use.
- URL: https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use
- source file: research/sources/wmf-terms.txt
- Read: part: sections on licensing, attribution, importing and reuse read; the rest not read

- Finding: Text is under CC BY-SA 4.0, and the Foundation says facts may be reused without attribution.
> "Please note that these licenses do allow commercial uses of your contributions, as long as such uses are compliant with the terms of the respective licenses."
> "As an example, this means facts you contribute to the projects may be reused freely without attribution."
> "Modifications or additions to material that you reuse: When modifying or making additions to text that you have obtained from a Project Website, you agree to license the modified or added content under CC BY-SA 4.0 or later"

- Finding: Attribution forms for reuse of text.
> "Through hyperlink (where possible) or URL to the page or pages that you are reusing (since each page has a history page that lists all contributors, authors and editors);"
> "With both text content and non-text media, you agree to clearly indicate that the original work has been modified."

## 49. Creative Commons Attribution-ShareAlike 4.0 legal code
- Citation: Creative Commons, CC BY-SA 4.0 International Public License.
- URL: https://creativecommons.org/licenses/by-sa/4.0/legalcode.en
- source file: research/sources/ccbysa4-legal.txt
- Read: part: Sections 3 (conditions) and 4 (database rights) read

- Finding: What attribution requires.
> "identification of the creator(s) of the Licensed"
> "a URI or hyperlink to the Licensed Material to the"
> "indicate if You modified the Licensed Material and retain"
> "hyperlink to, this Public License."
> "The Adapter’s License You apply must be a Creative Commons"

## 50. Wikipedia:Copyrights
- Citation: English Wikipedia, Wikipedia:Copyrights.
- URL: https://en.wikipedia.org/wiki/Wikipedia:Copyrights
- source file: research/sources/wp-copyrights.txt
- Read: part: the sentence on facts and ideas read

- Finding: Copyright covers expression, not facts.
> "Note that copyright law governs the creative expression of ideas, not the ideas or information themselves."

## 51. Jmol documentation: colors
- Citation: Jmol documentation, Colors page.
- URL: https://jmol.sourceforge.net/jscolors/
- source file: research/sources/jmol-colors.txt
- Read: part: the intro and the atoms section heading read; the colour tables were not read cell by cell

- Finding: Jmol names the element colour scheme CPK and gives the commands for it.
> "Atoms ('CPK' colors, default element colors)"
> "Related commands:"
> "color [object] cpk , set defaultColors Jmol , set defaultColors Rasmol"

- Finding: The Jmol page does not state a licence for the colour table and does not cite Corey and Pauling or Koltun in the text I read.

## 52. Wikipedia: CPK coloring (secondary source, used because the 1953 and 1965 originals were behind bot walls)
- Citation: English Wikipedia, CPK coloring.
- URL: https://en.wikipedia.org/wiki/CPK_coloring
- source file: research/sources/wp-cpk.txt
- Read: part: history section read

- Finding: History claims, to be checked against the originals (Corey and Pauling, Rev. Sci. Instrum. 1953; Koltun patent 1965), which I could not fetch.
> "In 1965 Koltun patented an improved version of the Corey and Pauling modeling technique."
> "Column J is the color scheme used by the molecular visualizer Jmol."

## 53. Mantina et al. 2009, Consistent van der Waals Radii for the Whole Main Group
- Citation: Mantina M, Chamberlin AC, Valero R, Cramer CJ, Truhlar DG. J Phys Chem A 2009;113(19):5806-5812. PMC3658832.
- URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC3658832/
- source file: research/sources/mantina2009.txt
- Read: part: abstract, introduction and methods overview read; the tables were not read in detail

- Finding: What the paper says about Bondi and about the new radii.
> "Atomic radii are not precisely defined but are nevertheless widely used parameters in modeling and understanding molecular structure and interactions."
> "Section 3 then presents the calculations that lead to the final correlations along with the 16 newly determined radii."

## 54. Alvarez 2013, A cartography of the van der Waals territories
- Citation: Alvarez S. Dalton Trans 2013;42:8617. doi:10.1039/c3dt50599e. Open access copy from the University of Barcelona repository (CC BY-NC 3.0 per the copy).
- URL: https://diposit.ub.edu/bitstreams/35dddff6-d683-4e8a-a7f3-4504a732d023/download
- source file: research/sources/alvarez2013.txt
- Read: part: abstract and introduction read; the tables were not read

- Finding: What the paper says.
> "This article is licensed under a Creative Commons Attribution-NonCommercial 3.0 Unported Licence."
> "the proposal of a consistent set of van der Waals radii for most naturally occurring elements"

- Finding: Bondi 1964 (J Phys Chem 68:441) could not be fetched (bot challenge). The Mantina paper is a PMC record, so it is available.

## 54b. Los Alamos National Laboratory periodic table, hydrogen page
- Citation: LANL Periodic Table of Elements, hydrogen.
- URL: https://www.lanl.gov/science-engineering/periodic-table/element/hydrogen
- source file: research/sources/lanl-hydrogen.txt
- Read: part: the properties table read; the narrative sections not read

- Finding: Which set PubChem uses is not stated in any page I retrieved. LANL lists a van der Waals value (120 for hydrogen) with no citation on the page text. JLab's page for the same data returned HTTP 429 and was not read.
> "Van Der Waals Radius | 120 | Atomic Radius (empirical) | --"

## 55. IUPAC Red Book 2005 (Nomenclature of Inorganic Chemistry), chapter IR-4 formulae
- Citation: Connelly NG, Damhus T, Hartshorn RM, Hutton AT, eds. Nomenclature of Inorganic Chemistry, IUPAC Recommendations 2005. RSC Publishing.
- URL: https://iupac.org/wp-content/uploads/2016/07/Red_Book_2005.pdf
- source file: research/sources/redbook.txt
- Read: part: IR-4.2 and IR-4.4 read in full; the other chapters not read

- Finding: Empirical formulae: alphabetical order, with C then H first for carbon compounds. This is Hill order.
> "absence of any other ordering criterion (for example, if little structural information is"
> "available), the alphabetical order of atomic symbols should be used in an empirical formula,"
> "except that in carbon-containing compounds, C and H are usually cited"
> "1. This is the so-called Hill order. See E.A. Hill, J. Am. Chem. Soc., 22, 478–494 (1900)."

- Finding: Binary species: electronegativity order, least electronegative first. So NaCl, not ClNa.
> "atomic symbols are cited according to relative electronegativities, the least electronegative"
> "is most often used in binary species.2"
> "9. RbBr"
> "3. OF2"

- Finding: Generalized salts: electropositive before electronegative, alphabetical inside each group.
> "(i)      all electropositive constituents precede all electronegative constituents;"
> "(ii)     within each of the two groups of constituents, alphabetical order is used."
> "1. KMgF3"

- Finding: Chain compounds and acids keep their traditional orders.
> "4. HNCO (isocyanic acid)"
> "22. HNO3 (traditional) or [NO2(OH)] (coordination)"

## 56. Stanford Swain Library: Hill System Order (teaching page of the ACS CINF workshop, June 1997)
- Citation: Baysinger G, Stanford University Libraries, Teaching Chemical Information (June 1997), Hill System Order.
- URL: https://web.stanford.edu/group/swain/cinf/workshop97jun/hill.html
- source file: research/sources/stanford-hill.txt
- Read: full

- Finding: Definition of the Hill system as used by Chemical Abstracts. The Chemical Abstracts page itself returned no usable text, so this is the best retrieved description. Hill's 1900 paper was not fetched.
> "Carbon first, Hydrogen second, and all remaining elements, including Deuterium and"
> "If no Carbon is present, put all elements in alphabetical order."
> "The molecular formulas in nearly all print and online files are arranged in Hill"

## 57. SIL Open Font License 1.1, official text
- Citation: SIL Open Font License, Version 1.1, 26 February 2007.
- URL: https://openfontlicense.org/open-font-license-official-text/
- source file: research/sources/ofl-text.txt
- Read: full

- Finding: Conditions on redistribution and Reserved Font Names.
> "Neither the Font Software nor any of its individual components,"
> "Original or Modified Versions of the Font Software may be bundled,"
> "redistributed and/or sold with any software, provided that each copy"
> "contains the above copyright notice and this license. These can be"
> "No Modified Version of the Font Software may use the Reserved Font"
> "Name(s) unless explicit written permission is granted by the corresponding"
> "The Font Software, modified or unmodified, in part or in whole,"
> "must be distributed entirely under this license, and must not be"
> "“Modified Version” refers to any derivative made by adding to, deleting,"
> "This license becomes null and void if any of the above conditions are"

## 58. OFL FAQ
- Citation: SIL OFL FAQ.
- URL: https://openfontlicense.org/ofl-faq/
- source file: research/sources/openfont-faq.txt
- Read: part: sections 1.6 to 1.14 and 2.1 to 2.11 read; the rest not read

- Finding: Subsetting counts as modification; embedding differs from distribution.
> "2.6 Is subsetting a webfont considered modification? "
> "Yes. Removing any parts of the font when delivering a webfont to a browser, including unused glyphs and smart font code, is considered modification."
> "2.2 Can I make and use WOFF (Web Open Font Format) versions of OFL fonts? "
> "Any other means of delivering a font to another person is considered ‘distribution’, and needs to be accompani"
> "1.10 Does the full OFL license text always need to accompany the font? "
