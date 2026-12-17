#!/bin/bash
# Kopiert den gebauten Stand der Swisseroo-Seite in dieses Repository und macht einen Commit (kein Push).
set -e; cd "$(dirname "$0")"; Q=/c/Users/Admin/Documents/firma/geschaefte/websites/swisseroo/dist
cp -r "$Q"/. .; git add -A; git commit -m "Stand der Website $(date +%d.%m.%Y)" || echo "nichts geändert"
