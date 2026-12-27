# swisseroo.ch

GitHub Pages veröffentlicht die statische Website aus `main`. Alles, was in
diesem öffentlichen Repository landet, ist auch in Arbeitszweigen und in der
Git-Historie lesbar. Quelldaten, Kundendokumente, Zugangsdaten und Sicherungen
gehören ausserhalb des Repositorys.

## Website aktualisieren

Der lokale Export liegt im Ordner `dist`. Für andere Speicherorte den Pfad
als Argument übergeben oder `SWISSEROO_DIST` lokal setzen. Die Befehle im
Repository-Stamm mit Git, Bash und Python 3 ausführen.

1. Auf dem aktuellen `main` mit sauberem Arbeitsverzeichnis beginnen.
2. Mit `bash aktualisieren.sh /pfad/zum/dist` prüfen, was sich ändern würde.
3. Mit `bash aktualisieren.sh --vorbereiten /pfad/zum/dist` die Änderungen auf
   einem neuen lokalen Zweig vormerken. Das Skript macht weder Commit noch Push.
4. Vor dem ersten Push `git diff --cached --stat` und `git diff --cached`
   prüfen, auch Bilder und Videos sichten. Die Dateiprüfung erkennt keine
   vertraulichen Inhalte innerhalb zulässiger Dateien.
5. Mit `python3 .github/pruefung/test_ausgabe.py` testen. Nach Freigabe die
   geprüften Änderungen committen, den Arbeitszweig pushen und einen Pull
   Request auf `main` eröffnen. Das Zusammenführen veröffentlicht die Änderungen.

Der Import aktualisiert bekannte Website-Dateien. Neue Dateien zuerst separat
sichten und gezielt in einem Arbeitszweig aufnehmen. Fehlende Dateien werden
nicht automatisch gelöscht. Domain, GitHub-Konfiguration und Skripte werden
nicht aus `dist` übernommen.

Die HTML-Seiten verwenden eine Content Security Policy. Kontaktformulare
öffnen das Mailprogramm, Musterformulare zeigen eine lokale Bestätigung.
Direkte Formularübermittlungen sind gesperrt. Bei künftigen Änderungen am
Formularablauf auch das Verhalten ohne JavaScript prüfen.
