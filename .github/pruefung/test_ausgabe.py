"""Integrationstests mit lokalem Wegwerf-Repository ohne Remote."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from ausgabe import SCHUTZ

SKRIPT = Path(__file__).with_name("ausgabe.py").resolve()
SEITE = b'<!doctype html><html><head><meta charset="utf-8"></head><body>Test</body></html>'


class AusgabeTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name) / "repo"
        self.dist = Path(temp.name) / "dist"
        self.repo.mkdir()
        self.dist.mkdir()
        self.git("init", "-q", "-b", "main")
        (self.repo / "index.html").write_bytes(SEITE)
        (self.repo / "CNAME").write_text("swisseroo.ch\n")
        (self.repo / "README.md").write_text("Projekt")
        (self.repo / ".gitignore").write_text(".env\n")
        self.git("add", "index.html", "CNAME", "README.md", ".gitignore")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-qm", "Start")
        (self.dist / "index.html").write_bytes(SEITE.replace(b"Test", b"Neu"))

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.repo, text=True).strip()

    def ausgabe(self, *args):
        return subprocess.run([sys.executable, SKRIPT, self.dist, *args], cwd=self.repo,
                              text=True, capture_output=True)

    def unveraendert(self):
        self.assertEqual(self.git("branch", "--show-current"), "main")
        self.assertEqual((self.repo / "index.html").read_bytes(), SEITE)
        self.assertEqual(self.git("diff", "--cached", "--name-only"), "")

    def test_nur_lokal_und_nur_gepruefte_dateien(self):
        (self.repo / ".env").write_text("Test")
        (self.dist / "CNAME").write_text("swisseroo.ch\n")
        self.ausgabe().check_returncode()
        self.unveraendert()
        self.ausgabe("--vorbereiten").check_returncode()
        self.assertTrue(self.git("branch", "--show-current").startswith("website/"))
        self.assertEqual(self.git("rev-parse", "HEAD"), self.git("rev-parse", "main"))
        self.assertEqual(self.git("diff", "--cached", "--name-only"), "index.html")
        self.assertEqual((self.repo / "index.html").read_bytes().count(SCHUTZ), 1)
        self.assertIn("0 geänderte", self.ausgabe().stdout)

    def test_unerwartete_dateien(self):
        for name in (".env", "intern.csv", "privat.jpg", "CNAME", ".nojekyll",
                     "README.md", ".github/workflows/test.yml"):
            with self.subTest(name=name):
                pfad = self.dist / name
                pfad.parent.mkdir(parents=True, exist_ok=True)
                pfad.write_text("Test")
                self.assertNotEqual(self.ausgabe("--vorbereiten").returncode, 0)
                self.unveraendert()
                pfad.unlink()

    def test_verknuepfung(self):
        index = self.dist / "index.html"
        index.rename(self.repo.parent / "quelle")
        try:
            index.symlink_to(self.repo.parent / "quelle")
        except OSError:
            self.skipTest("Keine Berechtigung für symbolische Links")
        self.assertNotEqual(self.ausgabe("--vorbereiten").returncode, 0)
        self.unveraendert()

    def test_bereits_vorgemerkte_aenderungen(self):
        (self.repo / "README.md").write_text("Entwurf")
        self.git("add", "README.md")
        self.assertNotEqual(self.ausgabe("--vorbereiten").returncode, 0)
        self.assertEqual(self.git("diff", "--cached", "--name-only"), "README.md")
        self.assertEqual(self.git("branch", "--show-current"), "main")

    def test_schutz_auf_allen_seiten(self):
        for pfad in subprocess.check_output(["git", "ls-files", "*.html"], text=True).splitlines():
            kopf = Path(pfad).read_bytes().split(b"</head>", 1)[0]
            self.assertEqual(kopf.count(SCHUTZ), 1, pfad)
            self.assertIn(SCHUTZ, kopf.split(b"<script", 1)[0], pfad)


if __name__ == "__main__":
    unittest.main()
