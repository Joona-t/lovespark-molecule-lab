# Security

Molecule Lab is a static page: no server code, no accounts, no data collected. Its strict Content Security Policy allows scripts, styles and fonts only from its own site, and connections only to its own site and to PubChem. From 0.5.0 it also allows a Web Worker only from its own site (`worker-src 'self'`): the generator's thread, `src/generate-worker.js`, which runs the vendored OpenChemLib (no `eval`, no `new Function`, no WebAssembly; `tools/vendor_openchemlib.sh` checks) and makes no request except for OpenChemLib's resource file from the site itself.

## Reporting a problem

If you find a security problem (a way to run code in the page, to make it send data somewhere else, or to break its security policy), please report it privately through GitHub's private vulnerability reporting on the repository's **Security** tab, rather than in a public issue: https://github.com/Joona-t/lovespark-molecule-lab/security

Say what you found, how to reproduce it, and what browser you used. This is a small volunteer project, so there is no fixed response time.

## Supported versions

Only the latest version on the `main` branch is supported.
