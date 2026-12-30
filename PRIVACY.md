# Privacy

Molecule Lab collects nothing. It has no analytics, no cookies, no accounts and no advertising. This page says exactly what stays in your browser and what is sent, and where. It describes version 0.7.0; the code it describes is `src/app.js`, `src/store.js`, `src/boot.js`, `src/page.js` and `sw.js`.

## What is sent, and to whom

- **The site's own files** (the page, its scripts, data and fonts) come from the server that hosts Molecule Lab, on every visit: the offline copy is used only when that server cannot be reached. That server sees your IP address and may keep its own logs of requests, as web servers do; Molecule Lab adds nothing to them and cannot read them.
- **PubChem**, the open chemistry database of the US National Institutes of Health (`pubchem.ncbi.nlm.nih.gov`), is asked only when you look up something that is not built in and not already kept in your browser. Each request is one of these, and carries only what is shown in it:
  - a name you typed: `compound/name/<the name>/SDF?record_type=3d`, and, if PubChem has no 3D shape for it, `compound/name/<the name>/SDF?record_type=2d`;
  - a composition you typed, written in Hill order (C2H6O for CH3OCH3): `compound/fastformula/<formula>/property/Title,Charge,IsotopeAtomCount,CovalentUnitCount,ConnectivitySMILES/JSON?MaxRecords=60`;
  - a record's number (its CID), when you pick one of the molecules found for a composition or open a shared link: `compound/cid/<number>/SDF?record_type=3d`, and, if there is no 3D shape, `compound/cid/<number>/SDF?record_type=2d`;
  - the title, IUPAC name and InChIKey of a record just fetched: `compound/cid/<number>/property/Title,IUPACName,InChIKey/JSON`.
- Like every web request, a request to PubChem also shows PubChem your IP address, this site's address (the `Origin` header) and the usual headers your browser adds, such as its name and version. The page sends no `Referer`: PubChem is not told which page you were on. NCBI's own policies cover what PubChem does with requests: https://www.ncbi.nlm.nih.gov/home/about/policies/
- **Built-in only** (the switch under the search box) means nothing is sent to PubChem. Turning it on also stops any lookup already on its way and any retry still waiting. While it is on, the links to a PubChem record and to a crystal's record are shown as plain text, with the record's number, and the page says why. It is kept in your browser and carried in every link between the lab and these pages as `?pubchem=off`, so it holds even when your browser keeps nothing; only the switch itself turns lookups back on. Elements, crystals, the built-in compounds and your earlier lookups still open; a new name or formula cannot be looked up, and the page says so. It does not stop the site's own server from serving the page, above.
- **Links that open another site.** With Built-in only off, a molecule from PubChem links to its PubChem record and a crystal to its record in the Crystallography Open Database (`www.crystallography.net`). Hydrogen and fluorine link to the page of NIST's CCCBDB (`cccbdb.nist.gov`) their bond length was read from, whether Built-in only is on or off, since that link sends nothing to PubChem. **Report a problem** opens the project's issue page on GitHub. Each opens in a new tab only when you choose it, and opening it is a visit to that site: it sees your IP address, and its own cookies and terms apply. Nothing is written to GitHub until you submit an issue there.

- **Shapes generated in your browser** (0.5.0): a SMILES you type, and **Generate here** on a PubChem shape, are worked out entirely in your browser, in a background thread (a Web Worker) that runs this site's own copy of OpenChemLib. Nothing about them is sent anywhere: the thread fetches only OpenChemLib's own resource file from this site. A generated shape is not kept in your browser's storage; the address carries its SMILES and seed, so it is in the browser's history like every other view.
- **Files you open and save** (0.6.0): a structure file you open (MOL, SDF, XYZ or PDB, by the Open button or by dropping it on the picture) is read by this page in your browser and never uploaded; it is not kept in your browser's storage, and the address does not carry it. Conformers, **Minimise with MMFF94s** and every file you save (structure files, quantum-chemistry inputs, PNG pictures) are made in your browser too; a saved file goes to your own downloads and nowhere else. Each saved file carries a comment saying where the structure came from, which Molecule Lab made it and the date; nothing about you.
- **Drawings** (0.7.0): a structure you draw in **Draw a structure** stays in this page. It is read by OpenChemLib in a worker in your browser (its SMILES, its 2D layout); point groups and partial charges are computed in your browser too. Nothing is sent, and the drawing is not kept in your browser's storage; a shape made from it with **Make 3D** has a link that carries its SMILES, as any generated shape's does.

The page's security policy allows connections only to its own site and to PubChem; any other request the page tried to make would be blocked by the browser. A link you open is a new visit in its own tab, not a request from the page.

## What stays in your browser

Nothing below leaves your device. All of it is kept by your browser for the site's origin (its scheme, host and port), and is removed when you clear that site's data.

- **Your choices** (in `localStorage`): theme (`ml-theme`), font (`ml-font`), motion (`ml-motion`) and Built-in only (`ml-pubchem`).
- **Your lookups** (in IndexedDB, the database `molecule-lab`): each compound looked up on PubChem (the name you typed, or for a shared link the record's number and PubChem's own title for it, never the name in the link, and the structure PubChem sent, with its identifiers and the day it was fetched) and each composition searched (the list of matches). They make a lookup open offline next time. **Forget all** removes them.
- **An offline copy of the lab** (in the browser's Cache Storage, named `molecule-lab-<version>`): the page, its scripts, data and fonts, kept by a service worker (`sw.js`) once the page has loaded, so the lab opens without a connection. Answers from PubChem are never put there. A new version replaces the old copy.
- **A copied link or citation** goes to your clipboard only when you press Copy link or Copy citation. **Save picture** draws the picture in your browser and saves it as a file on your device.
- **Your browser's history.** The address shows what is on screen (for example `#c=caffeine&cid=2519`), so each lookup is in the browser's history like any page you visit, and a browser that syncs history carries it to your other devices. **Forget all** does not remove it; clear the history for this site to do that.

**A shared host.** What is kept in `localStorage` and IndexedDB belongs to the origin, not to this page. If Molecule Lab is hosted on an origin it shares with other pages (a GitHub Pages project page shares `<account>.github.io` with every other project page of that account), any page on that origin can read and change it, including Your lookups and the Built-in only choice, and clearing the site's data clears it for all of them. Only a host of its own (its own domain) keeps it to Molecule Lab.

## Researching your own compounds (offline and self-hosted)

If you want to explore your own compounds without sending queries or structure names to PubChem, you can run completely locally in two ways:

- **In your browser right now (zero setup):** turn on **Built-in only** (or open `?pubchem=off`), then type a **SMILES** string, sketch in **Draw a structure** and click **Make 3D**, or open/drop a `.mol`, `.sdf`, `.xyz` or `.pdb` file. OpenChemLib and MMFF94s run locally inside a Web Worker in your browser, so nothing is uploaded or sent to PubChem.
- **Run and host your own private copy with your own compound data:** Molecule Lab is plain static files (MIT licensed) with no backend.
  - Clone `https://github.com/Joona-t/lovespark-molecule-lab`, run `./start.sh`, and open `http://127.0.0.1:8765/?pubchem=off` to run 100% locally.
  - The built-in compounds live in `data/library.json`, generated by `tools/build_data.py`. To pre-bundle public compounds once on a build machine (so end-users never query PubChem live), add `(name, pubchem_name, formula)` tuples to `LIBRARY` in `tools/build_data.py` and run `python3 tools/build_data.py` (which caches the SDFs in `tools/cache/` with SHA-256 checksums); rebuild offline any time with `python3 tools/build_data.py --offline`.
  - For proprietary compounds that must never touch PubChem, add your own entries directly to `data/library.json` (using the same `name`, `formula`, `atoms`, `bonds` and `origin` fields), or load `.mol` / `.sdf` / `.xyz` / `.pdb` files directly in your local copy.
  - Host the static folder on your own intranet, local server or private domain. For a hard browser-enforced guarantee, remove PubChem from the `connect-src` directive in `index.html` so the browser blocks any outbound PubChem connection.

## Children and schools

Molecule Lab asks for no personal information, has no sign-in and no messaging, and stores nothing on any server, so there is nothing about a learner to collect or to delete. A teacher can turn on Built-in only, or share a link with `?pubchem=off`, so that nothing is sent to PubChem; a learner can still turn the switch off again. The site's own server still serves the page, as above.

## Questions

Use **Report a problem**, or the issue page at https://github.com/Joona-t/lovespark-molecule-lab/issues
