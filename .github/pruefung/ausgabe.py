"""Lokale Freigabe für den statischen Export von swisseroo.ch, ohne Netzwerkzugriff."""
import argparse
from datetime import datetime
import filecmp
import os
from pathlib import Path
import shutil
import subprocess

FORMATE = {".html", ".js", ".mjs", ".css", ".woff2", ".wasm", ".onnx",
           ".ico", ".webp", ".png", ".jpg", ".mp4"}
TEXTE = {"robots.txt", "llms.txt", "llms-full.txt", "sitemap.xml",
         "schrift/OFL.txt", "bbc-immo/schrift/OFL.txt", "vorschau/LIZENZEN.txt"}
MARKER = {".nojekyll", "muster/.mit-tiefe", "muster/auto/.mit-auto",
          "muster/inserat/.abgenommen"}
ZEICHENSATZ = b'<meta charset="utf-8">'
SCHUTZ = b"""<meta http-equiv="Content-Security-Policy" content="base-uri 'none'; object-src 'none'; form-action 'none'">"""


def git(*args):
    return subprocess.check_output(["git", *args])


def html_mit_schutz(datei):
    # Der externe Generator darf die Richtlinie beim nächsten Export nicht entfernen.
    html = datei.read_bytes()
    if html.count(ZEICHENSATZ) != 1:
        raise SystemExit(f"HTML-Kopf prüfen: {datei.name}")
    anfang, rest = html.split(ZEICHENSATZ, 1)
    if not rest.lstrip().startswith(SCHUTZ):
        rest = b"\n" + SCHUTZ + (b"" if rest.startswith(b"\n") else b"\n") + rest
    return anfang + ZEICHENSATZ + rest


def dateien(ordner):
    for pfad in ordner.iterdir():
        if pfad.is_symlink() or getattr(pfad, "is_junction", lambda: False)():
            raise SystemExit("Verknüpfungen im Export sind nicht zugelassen.")
        if pfad.is_dir() and not pfad.name.startswith("."):
            yield from dateien(pfad)
        elif pfad.is_file():
            yield pfad
        else:
            raise SystemExit("Verstecktes Verzeichnis oder Sonderdatei im Export.")


def pruefen(quelle):
    if not (quelle / "index.html").is_file():
        raise SystemExit("Bitte den fertigen Export mit index.html angeben.")
    bekannt = set(git("ls-tree", "-r", "--name-only", "-z", "HEAD").split(b"\0"))
    aenderungen = []
    for datei in dateien(quelle):
        name = datei.relative_to(quelle).as_posix()
        ziel = Path(name)
        if name == "CNAME":
            if datei.read_bytes().strip() != b"swisseroo.ch":
                raise SystemExit("Domain im Export prüfen.")
            continue
        if name in MARKER:
            if datei.stat().st_size:
                raise SystemExit("Markierungsdateien müssen leer sein.")
            continue
        if (name.encode() not in bekannt or ziel.name.startswith(".") or
                (ziel.suffix not in FORMATE and name not in TEXTE)):
            raise SystemExit(f"Datei nicht für die automatische Übernahme freigegeben: {name!r}")
        if not ziel.is_file() or ziel.resolve() != Path.cwd() / ziel:
            raise SystemExit(f"Reguläre Zieldatei fehlt: {name!r}")
        if ziel.suffix == ".html":
            anders = html_mit_schutz(datei) != ziel.read_bytes()
        else:
            anders = not filecmp.cmp(datei, ziel, shallow=False)
        if anders:
            aenderungen.append(name)
    return sorted(aenderungen)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", type=Path, nargs="?", default=os.environ.get("SWISSEROO_DIST", "dist"))
    parser.add_argument("--vorbereiten", action="store_true", help="Lokal kopieren und für Git vormerken")
    args = parser.parse_args()
    if args.vorbereiten and git("status", "--porcelain", "--untracked-files=all"):
        raise SystemExit("Zuerst lokale Änderungen und neue Dateien prüfen.")
    namen = pruefen(args.dist)
    print(f"{len(namen)} geänderte Website-Datei(en).")
    if not namen or not args.vorbereiten:
        for name in namen:
            print(name)
        return
    # Erst nach Prüfung des gesamten Exports schreiben. Kein Commit und kein Push.
    zweig = "website/" + datetime.now().strftime("%Y%m%d-%H%M%S")
    git("switch", "-c", zweig)
    for name in namen:
        quelle = args.dist / name
        if name.endswith(".html"):
            Path(name).write_bytes(html_mit_schutz(quelle))
        else:
            shutil.copyfile(quelle, name)
    subprocess.run(["git", "--literal-pathspecs", "add", "--pathspec-from-file=-",
                    "--pathspec-file-nul"], input=b"\0".join(n.encode() for n in namen), check=True)
    print(f"Lokal vorbereitet auf {zweig}. Vor der Freigabe git diff --cached prüfen.")


if __name__ == "__main__":
    main()
