# Contributing

Thank you for helping. Molecule Lab is free, MIT licensed, collects nothing and runs no code from elsewhere; contributions keep it that way.

## Reporting a problem

Use the issue page (https://github.com/Joona-t/lovespark-molecule-lab/issues/new/choose) and pick the kind:

- **Bug**: something does not work.
- **Wrong chemistry**: a value, shape, name or statement that is wrong. Please name a source for the right value.
- **Accessibility problem**: something you cannot use, with your browser and assistive technology.

## Changing the code

- No build step: the page is `index.html`, `styles.css` and the ES modules in `src/`. Run `./start.sh` to serve it locally.
- No new runtime dependency, no analytics, no request to any host but PubChem, no inline script or style (the Content Security Policy forbids them).
- Every value shown comes from a source the build fetched and recorded (`tools/build_data.py`, `tools/fetch_reference.py`, `tools/geometry_check.py --fetch`); never from memory.
- The statement pages (`credits.html`, `privacy.html`, `accessibility.html`) are made from their Markdown by `python3 tools/build_pages.py`; edit the Markdown.
- Before a pull request, run the gates: `tools/gates.sh` (unit tests, the offline data rebuild, checksums, the docs check, the layout check in every theme, font and size, the injected defects and the mutation gate). The layout check needs Python 3.13 and `pip install -r tools/requirements-check.txt`, then `python3.13 -m playwright install chromium firefox webkit`.
- Log what you fixed in `BUGS_AND_ITERATIONS.md`, with its root cause.

## Conduct

Be kind and assume good faith. Many people who use and build this project are neurodivergent: be patient, be literal, and do not mock how anyone writes or asks. Harassment of any kind is not accepted, and the maintainer may remove comments or block accounts that harass. Report conduct problems privately to the maintainer through GitHub.
