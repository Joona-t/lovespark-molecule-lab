#!/bin/sh
# Serve Molecule Lab on this computer only, then open the address it prints.
cd "$(dirname "$0")" || exit 1
echo "Molecule Lab: http://127.0.0.1:8765/"
exec python3 -m http.server 8765 --bind 127.0.0.1
