#!/bin/sh
# How vendor/ was made, and a check that it still is what it says. This script never downloads anything.
#
# vendor/ holds three files of the npm package three@0.187.0 and its licence:
#   vendor/three.module.js   = package/build/three.module.js                 (unchanged)
#   vendor/three.core.js     = package/build/three.core.js                   (unchanged)
#   vendor/OrbitControls.js  = package/examples/jsm/controls/OrbitControls.js, with one line changed:
#                              line 12, "} from 'three';" becomes "} from './three.module.js';" (no bundler here)
#   vendor/THREE-LICENSE     = package/LICENSE                               (unchanged)
# vendor/SHA256SUMS lists their sha256 sums.
#
#   tools/vendor_three.sh               # check vendor/ against vendor/SHA256SUMS
#   tools/vendor_three.sh PACKAGE_DIR   # also rebuild the four files from an unpacked three@0.187.0 package and
#                                       # compare them with vendor/ byte for byte
#
# To get PACKAGE_DIR, a person runs (with network, outside this script):
#   npm pack three@0.187.0 && mkdir three-pkg && tar -xzf three-0.187.0.tgz -C three-pkg   # PACKAGE_DIR is three-pkg/package
set -eu
cd "$(dirname "$0")/.."
sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

sum -c vendor/SHA256SUMS
[ $# -eq 0 ] && exit 0

pkg=$1
grep -q '"version": "0.187.0"' "$pkg/package.json" || { echo "vendor_three: $pkg is not three@0.187.0" >&2; exit 1; }
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cp "$pkg/build/three.module.js" "$pkg/build/three.core.js" "$out/"
cp "$pkg/LICENSE" "$out/THREE-LICENSE"
sed "s#^} from 'three';\$#} from './three.module.js';#" "$pkg/examples/jsm/controls/OrbitControls.js" > "$out/OrbitControls.js"
[ "$(diff "$pkg/examples/jsm/controls/OrbitControls.js" "$out/OrbitControls.js" | grep -c '^[<>]')" -eq 2 ] || { echo "vendor_three: OrbitControls.js import line not found as expected" >&2; exit 1; }
for f in three.module.js three.core.js OrbitControls.js THREE-LICENSE; do
  cmp "$out/$f" "vendor/$f" || { echo "vendor_three: vendor/$f differs from the package" >&2; exit 1; }
done
echo "vendor_three: vendor/ matches three@0.187.0 (OrbitControls.js differs only on its import line)"
