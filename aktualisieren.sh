#!/bin/bash
# Kopiert den gebauten Stand der Swisseroo-Seite nach main, macht einen Commit und pusht. Nur nach Freigabe ausführen.
set -e; cd "$(dirname "$0")"; git checkout -q main; Q=/c/Users/Admin/Documents/firma/geschaefte/websites/swisseroo/dist
cp -r "$Q"/. .; printf 'swisseroo.ch\n' > CNAME; touch .nojekyll
git add -A; git commit -qm "Stand der Website $(date +%d.%m.%Y)" && git push -q origin main || echo "nichts geändert"
