#!/usr/bin/env bash
# Prüft die Ausgabe lokal. Nur --vorbereiten schreibt Änderungen in einen Arbeitszweig.
set -euo pipefail
cd "$(dirname "$0")"
if command -v python3 >/dev/null && python3 -V >/dev/null 2>&1; then
  exec python3 .github/pruefung/ausgabe.py "$@"
fi
exec python .github/pruefung/ausgabe.py "$@"
