"""Edge headless starten und ein Ergebnis-JSON aus der Seite lesen.

Gemeinsam genutzt von ``tests/run_selftest.py`` (Selbsttest) und
``example.py`` (Beispiel-PDF): Beide bauen eine HTML-Variante, die ihr
Ergebnis als JSON in ein ``<pre id="…">`` am Body-Ende schreibt.
Edge läuft unsichtbar mit einem frischen, temporären Profil – es berührt
also weder den Browserspeicher des echten Tools noch andere Fenster.
"""

from __future__ import annotations

import html
import json
import subprocess
import tempfile
from pathlib import Path

EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
"""Pfad zu Microsoft Edge (auf Schul-/Dienstrechnern mit Windows vorhanden)."""

TIME_BUDGET = "--virtual-time-budget=8000"
"""Virtuelle Zeit, die Edge der Seite zum Rechnen lässt, bevor das DOM ausgegeben wird."""


def run(args, profile, log_path=None):
    """Startet Edge headless mit dem Profilordner `profile` und gibt stdout zurück.

    Args:
        args: zusätzliche Edge-Argumente (z. B. ``--dump-dom`` und die URL).
        profile: Ordner für ein frisches Browserprofil.
        log_path: optional – Browser-Konsolenmeldungen (JS-Fehler) landen dort.

    Raises:
        FileNotFoundError: Edge ist nicht installiert.
    """
    if not EDGE.exists():
        raise FileNotFoundError(f"Edge nicht gefunden: {EDGE}")
    cmd = [str(EDGE), "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={profile}",
           "--enable-logging=stderr", "--v=0", *args]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
    if log_path:
        Path(log_path).write_text(proc.stderr, encoding="utf-8")
    return proc.stdout


def read_result(dom, element_id):
    """Liest das JSON aus ``<pre id="element_id">`` im ausgegebenen DOM (None, falls es fehlt).

    Gesucht wird von hinten: Das echte Element steht am Body-Ende, der
    Skriptquelltext davor kann den Tag als Text ebenfalls enthalten.
    """
    start_tag = f'<pre id="{element_id}">'
    start = dom.rfind(start_tag)
    end = dom.find("</pre>", start)
    if start < 0 or end < 0:
        return None
    return json.loads(html.unescape(dom[start + len(start_tag):end]))


def run_page(page, element_id, log_path=None):
    """Lädt die HTML-Datei `page` headless und gibt ``(ergebnis_json, dom)`` zurück."""
    with tempfile.TemporaryDirectory() as profile:
        dom = run([TIME_BUDGET, "--dump-dom", Path(page).as_uri()], profile, log_path)
    return read_result(dom, element_id), dom
