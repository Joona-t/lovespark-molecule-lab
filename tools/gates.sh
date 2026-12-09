#!/bin/sh
# Every gate, in order, then one summary line. Exit 0 only when all pass.
#   tools/gates.sh                 # PYTHON defaults to python3.13 (the version tools/requirements-check.txt was read from)
#   PYTHON=python3 tools/gates.sh
#   The layout check and the mutation gate run in parallel workers (--jobs, default half the CPU count; --jobs 1 is serial).
set -u
cd "$(dirname "$0")/.." || exit 1
PY=${PYTHON:-python3.13}
start=$(date +%s)
log=$(mktemp)
trap 'rm -f "$log"' EXIT
passed=0; failed=""
gate() {                                     # gate NAME COMMAND...: runs it, prints its last lines, records the result
  name=$1; shift
  echo "== $name"
  t0=$(date +%s)
  if "$@" > "$log" 2>&1; then passed=$((passed + 1)); r=pass; else failed="$failed $name"; r=FAIL; fi
  tail -n 4 "$log"
  echo "-- $name: $r ($(( $(date +%s) - t0 )) s)"
}
# the app's vendored three.js, and the check's vendored axe-core (tools/vendor, paths relative to that folder)
sums() { if command -v sha256sum >/dev/null 2>&1; then sha256sum -c "$@"; else shasum -a 256 -c "$@"; fi; }
sum_check() { sums vendor/SHA256SUMS && (cd tools/vendor && sums SHA256SUMS); }
# the rebuild must reproduce data/ as it is on disk, byte for byte, untracked files included. The build runs in a copy of
# the repo (without .git and research/) and that copy's data/ is compared with this one: the gate never writes to the
# working tree (CHK-6: it rebuilt data/ in place and deleted the only copy of what was there, so a second run passed).
rebuild() {
  copy=$(mktemp -d) || return 1
  tar --exclude=./.git --exclude=./research -cf - . | (cd "$copy" && tar -xf -) \
    && (cd "$copy" && "$PY" tools/build_data.py --offline) && diff -r data "$copy/data"; r=$?
  rm -r "$copy"; return $r
}
# no home folders or local paths in anything tracked or about to be. A path inside a web address (…nih.gov/home/about/…) is not a local path:
# the first group requires the slash to start a path, not continue a host name.
# The brackets match the same text but keep this line from matching itself.
paths() { ! git grep --untracked -nE '(^|[^A-Za-z0-9._-])(/User[s]/[^/]+/|/hom[e]/[^/]+/)|claude-[0-9]+|scratch-workspace[s]'; }

units() { node --test tests/*.test.mjs; }
gate "unit tests" units
gate "offline rebuild is byte-identical" rebuild
gate "vendor checksums" sum_check
gate "no local paths" paths
gate "docs match the code" "$PY" tools/check_docs.py
gate "generator (reference, fixed set, same seed, ensembles)" node tools/check_generator.mjs
gate "layout check (full)" "$PY" tools/check_layout.py
gate "smoke run in Firefox" "$PY" tools/check_layout.py --smoke --browser firefox
gate "smoke run in WebKit" "$PY" tools/check_layout.py --smoke --browser webkit
gate "injected defect 1" env MOL_INJECT_DEFECT=1 "$PY" tools/check_layout.py --quick
gate "injected defect 2" env MOL_INJECT_DEFECT=2 "$PY" tools/check_layout.py --quick
gate "mutation gate" "$PY" tools/mutants.py

total=12
if [ -z "$failed" ]; then echo "GATES OK: $passed of $total passed in $(( $(date +%s) - start )) s"; exit 0; fi
echo "GATES FAIL: $passed of $total passed, failed:$failed ($(( $(date +%s) - start )) s)"; exit 1
