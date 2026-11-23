"""Erzeugt die Beispiel-PDF eines fiktiven Projekts (``beispiel.json``).

Wird von ``build.py`` bei jedem normalen Build aufgerufen, damit die
Beispiel-PDF immer zum aktuellen Katalog und Layout passt. Ablauf: Tool-HTML
mit ``window.PB_EXAMPLE`` (= beispiel.json) und ``example.js`` bauen → Edge
headless → PDF aus ``<pre id="example-result">`` lesen → neben die HTML legen.
Die PDF entsteht mit derselben Funktion wie die echten Gruppen-PDFs.
"""

from __future__ import annotations

import base64
import json
import tempfile
from pathlib import Path

import edge
from build import HERE, render_html

EXAMPLE_DATA = HERE / "beispiel.json"
"""Fiktives Beispielprojekt (Format wie ein gespeichertes Projekt; nur ausgedachte Namen)."""

EXAMPLE_JS = HERE / "example.js"
EXAMPLE_PDF = HERE.parent / "Beispiel-Rückmeldung.pdf"
"""Zielpfad der Beispiel-PDF (fester Name, damit beim Umbenennen des Projekts keine Altdatei bleibt)."""


def make_example(catalog, process, target=EXAMPLE_PDF):
    """Baut die Beispiel-PDF nach `target` und gibt die Projektnote (Zahl) zurück.

    Args:
        catalog: Modell aus ``catalog.build_catalog``.
        process: Inhalt von ``arbeitsprozess.json``.
        target: Zielpfad der PDF.

    Raises:
        FileNotFoundError: Edge fehlt.
        RuntimeError: Die Seite lieferte kein Ergebnis oder einen JS-Fehler.
    """
    project = json.loads(EXAMPLE_DATA.read_text(encoding="utf-8"))
    extra = [f"window.PB_EXAMPLE = {json.dumps(project, ensure_ascii=False)};", EXAMPLE_JS.read_text(encoding="utf-8")]
    with tempfile.TemporaryDirectory() as work:
        page = Path(work) / "beispiel.html"
        page.write_text(render_html(catalog, process, extra_js=extra), encoding="utf-8")
        data, _dom = edge.run_page(page, "example-result")
    if not data or "error" in data:
        raise RuntimeError("Beispiel-PDF fehlgeschlagen: " + str(data and data.get("error")))
    Path(target).write_bytes(base64.b64decode(data["pdf"]))
    return data["total"]["grade"]
