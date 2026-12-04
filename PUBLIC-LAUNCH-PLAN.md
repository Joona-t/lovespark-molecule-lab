# Public launch plan

Read on launch day. Last updated 2026-12-04. Everything here is a proposal for Joona to decide on.

## Before you start

- Every box in `PRE-PUBLIC-CHECKLIST.md` is ticked.
- The hosted address opens and a lookup reaches PubChem from it.

## Order of the day

1. Make the repo public and turn on hosting.
2. Open the hosted page on a phone and a laptop. Type `C2H6O` and check both isomers appear.
3. Add a line to the Shipped list in `~/NOW.md`.
4. Post where Joona chooses (below). One post per place, written for that place.
5. Watch the repo's issues for the first day.

## Where to share (Joona's call)

- The LoveSpark site, next to the other suite apps.
- A short on a LoveSpark or Made Simple channel: type a formula, watch the isomers appear.
- Communities for students and teachers of chemistry, and for neurodivergent learners.

## Copy to start from

Short:

> Molecule Lab: type a formula like C2H6O and see every molecule made of those atoms, in 3D. Free, no ads, no tracking. Works with OpenDyslexic and Atkinson Hyperlegible.

Longer:

> I made a free chemistry page with Claude. Type a composition (C2H6O, Ca(OH)2, CuSO4·5H2O) and it compiles it to atom counts, then shows every molecule with exactly those atoms in 3D. Click any element for its atom and for how it is found in nature. No accounts, nothing collected; a lookup only sends what you typed to PubChem.

## What to watch

The app collects nothing, so there are no analytics. Signals are only what people choose to send:

- GitHub stars, issues and forks.
- Replies to the posts.
- Bug reports: each one goes into `BUGS_AND_ITERATIONS.md` with a root cause.

## If something breaks

- PubChem down or slow: the page already says so and built-ins still work. Nothing to do.
- A layout bug on a device: reproduce it, add the state to `tools/check_layout.py`, fix it at the source, re-run the full check.
