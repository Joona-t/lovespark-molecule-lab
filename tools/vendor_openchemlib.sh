#!/bin/sh
# How vendor/openchemlib/ was made, and a check that it still is what it says. This script never downloads anything.
#
# vendor/openchemlib/ holds three files of the npm package openchemlib@9.26.0 (BSD-3-Clause):
#   vendor/openchemlib/openchemlib.js   = package/dist/openchemlib.js with the patches of tools/patch_openchemlib.py
#                                         (three text replacements, OCL-1, OCL-2a, OCL-2b; why and how in vendor/openchemlib/PATCHES.md).
#                                         The unpatched file's sha256 is 2d7fb693bc4ee83dbc8d3a2fd3cd7edcc0195ac2af3b5daac948b4f99cede4b3
#   vendor/openchemlib/resources.json   = package/dist/resources.json   (torsion statistics and MMFF94 tables), unchanged
#   vendor/openchemlib/LICENSE          = package/LICENSE, unchanged
# vendor/SHA256SUMS lists their sha256 sums. The tarball's sha512 matched the registry's integrity field
# (sha512-pbB641c9ykhZC8eRjqQzaaYhMOWiyp2RTsZo/fvgw7fie6fvMkgzsSvK+6/ERSOTZzyZ4X8ukhJG/MxI7aGFMA==) on 2026-12-09.
# openchemlib.js contains no eval(, new Function, WebAssembly, importScripts or new Worker (grep, 2026-12-09), so the
# page's policy needs no 'unsafe-eval' or 'wasm-unsafe-eval'. It runs only inside the generator's worker.
#
#   tools/vendor_openchemlib.sh               # check the three files against vendor/SHA256SUMS and grep for eval
#   tools/vendor_openchemlib.sh PACKAGE_DIR   # also rebuild them from an unpacked openchemlib@9.26.0 and compare byte for byte
#
# To get PACKAGE_DIR, a person runs (with network, outside this script):
#   npm pack openchemlib@9.26.0 && mkdir ocl-pkg && tar -xzf openchemlib-9.26.0.tgz -C ocl-pkg   # PACKAGE_DIR is ocl-pkg/package
set -eu
cd "$(dirname "$0")/.."
sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }
grep 'vendor/openchemlib/' vendor/SHA256SUMS | sum -c -
for p in 'eval(' 'new Function' 'WebAssembly' 'importScripts' 'new Worker'; do
  if grep -q -F "$p" vendor/openchemlib/openchemlib.js; then echo "vendor_openchemlib: openchemlib.js contains $p" >&2; exit 1; fi
done
[ $# -eq 0 ] && exit 0
pkg=$1
grep -q '"version": "9.26.0"' "$pkg/package.json" || { echo "vendor_openchemlib: $pkg is not openchemlib@9.26.0" >&2; exit 1; }
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
python3 tools/patch_openchemlib.py "$pkg/dist/openchemlib.js" "$tmp" >/dev/null
cmp "$tmp" vendor/openchemlib/openchemlib.js
cmp "$pkg/dist/resources.json" vendor/openchemlib/resources.json
cmp "$pkg/LICENSE" vendor/openchemlib/LICENSE
echo "vendor_openchemlib: vendor/openchemlib/ is openchemlib@9.26.0 with the patches of tools/patch_openchemlib.py"
