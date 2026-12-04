"""Erzeugt das Bewertungs-HTML aus dem Kriterienkatalog (.abw).

Aufruf (aus diesem Ordner oder per Doppelklick):

    python build.py                      # Standard: ../../08-ab3-kriterienkatalog-ohne-sound.abw
    python build.py --abw anderer.abw --out ../Bewertung.html
    python build.py --json               # nur das Modell als JSON ausgeben (Kontrolle)
    python build.py --test out.html      # Testvariante mit eingebautem Selbsttest
    python build.py --no-example         # ohne Neuerzeugung der Beispiel-PDF

Ein normaler Build erneuert auch ``../Beispiel-Rückmeldung.pdf`` (fiktives
Projekt aus ``beispiel.json``, siehe ``example.py``; braucht Edge).

Das Ergebnis ist **eine** HTML-Datei ohne externe Abhängigkeiten (offline,
keine CDN): Template + CSS + alle JS-Module (in der Reihenfolge von
``JS_MODULES``) + Katalog-JSON + Arbeitsprozess-JSON.

Fehlen die Blattwerk-Abhängigkeiten (``yaml``, ``markdown``) im aktuellen
Interpreter, startet sich das Skript einmal mit Blattwerks ``.venv`` neu.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_ABW = HERE.parent.parent / "08-ab3-kriterienkatalog-ohne-sound.abw"
DEFAULT_OUT = HERE.parent / "Projektbewertung.html"
PROCESS_DATA = HERE / "arbeitsprozess.json"

JS_MODULES = [
    "grades.js", "state.js", "evaluate.js", "processtext.js", "csv.js", "radar.js",
    "pdfwriter.js", "pdfstyle.js", "feedback.js", "report.js", "overview.js", "zip.js", "ui_render.js", "sidebar.js", "ui_keys.js", "app.js",
]
"""Ladereihenfolge der JS-Module (jedes hängt sich an den Namensraum ``window.PB``)."""

TEST_MODULE = HERE / "tests" / "selftest.js"


def _ensure_blattwerk_env():
    """Startet das Skript mit Blattwerks venv neu, falls dessen Pakete hier fehlen.

    Der Neustart passiert höchstens einmal (Umgebungsvariable als Sperre),
    damit ein kaputtes venv nicht zur Endlosschleife wird.
    """
    try:
        import markdown  # noqa: F401
        import yaml  # noqa: F401
        return
    except ImportError:
        pass
    from blattwerk_path import BLATTWERK_VENV_PYTHON as venv_python  # noqa: PLC0415

    if os.environ.get("PB_REEXEC") or not venv_python.exists():
        sys.exit("Blattwerk-Pakete fehlen (yaml/markdown) und kein Blattwerk-.venv gefunden.")
    env = dict(os.environ, PB_REEXEC="1")
    sys.exit(subprocess.call([str(venv_python), str(Path(__file__).resolve()), *sys.argv[1:]], env=env))


def _script_json(data):
    """JSON für ein ``<script type="application/json">``: ``</`` wird maskiert."""
    return json.dumps(data, ensure_ascii=False).replace("</", "<\\/")


def render_html(catalog, process, extra_js=()):
    """Setzt Template, CSS, JS und Daten zu einer HTML-Zeichenkette zusammen.

    Args:
        catalog: Modell aus ``catalog.build_catalog``.
        process: Inhalt von ``arbeitsprozess.json``.
        extra_js: JS-Quelltexte, die nach den Modulen laufen – nur für
            Sondervarianten (Selbsttest, Beispiel-PDF), nie im echten Tool.
    """
    template = (HERE / "template.html").read_text(encoding="utf-8")
    css = (HERE / "style.css").read_text(encoding="utf-8")
    sources = [(HERE / "js" / name).read_text(encoding="utf-8") for name in JS_MODULES]
    sources.extend(extra_js)
    script = "\n;\n".join(sources).replace("</script", "<\\/script")
    replacements = {
        "{{TITLE}}": f"Projektbewertung · {catalog['title']}",
        "{{CSS}}": css,
        "{{CATALOG_JSON}}": _script_json(catalog),
        "{{PROCESS_JSON}}": _script_json(process),
        "{{SCRIPT}}": script,
    }
    for key, value in replacements.items():
        template = template.replace(key, value)
    return template


def main(argv=None):
    """Kommandozeile: Katalog lesen, HTML (oder JSON) schreiben."""
    _ensure_blattwerk_env()
    from catalog import build_catalog  # noqa: PLC0415  (erst nach venv-Prüfung importierbar)

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--abw", type=Path, default=DEFAULT_ABW, help="Kriterienkatalog (.abw)")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="Ziel-HTML")
    parser.add_argument("--json", action="store_true", help="nur Modell als JSON ausgeben")
    parser.add_argument("--test", type=Path, help="Testvariante mit Selbsttest hierhin schreiben")
    parser.add_argument("--no-example", action="store_true", help="Beispiel-PDF nicht neu erzeugen")
    args = parser.parse_args(argv)

    catalog = build_catalog(args.abw)
    if args.json:
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(catalog, ensure_ascii=False, indent=2))
        return 0
    process = json.loads(PROCESS_DATA.read_text(encoding="utf-8"))
    if args.test:
        args.test.write_text(render_html(catalog, process, [TEST_MODULE.read_text(encoding="utf-8")]), encoding="utf-8")
        print(f"geschrieben: {args.test}")
        return 0
    args.out.write_text(render_html(catalog, process), encoding="utf-8")
    print(f"geschrieben: {args.out}")
    if not args.no_example:
        _build_example(catalog, process)
    return 0


def _build_example(catalog, process):
    """Erneuert die Beispiel-PDF; ein Fehler dort ist nur eine Warnung (die HTML steht schon)."""
    from example import EXAMPLE_PDF, make_example  # noqa: PLC0415  (example importiert build)

    try:
        grade = make_example(catalog, process)
    except (OSError, RuntimeError) as error:
        print(f"Warnung: Beispiel-PDF nicht erneuert – {error}")
        return
    print(f"geschrieben: {EXAMPLE_PDF} (Projektnote {grade:.2f})")


if __name__ == "__main__":
    sys.exit(main())
