"""Führt den Browser-Selbsttest headless in Edge aus und prüft PDF/ZIP/CSV.

Aufruf (mit Blattwerks venv-Python, wegen yaml/markdown/fitz):

    python tests/run_selftest.py <ausgabeordner> [--screenshot]

Ablauf: Testvariante bauen → Edge headless (unsichtbar, eigenes frisches
Profil) mit ``--dump-dom`` → JSON aus ``<pre id="selftest-result">`` lesen
→ alle Prüfungen müssen ``ok`` sein → PDF mit PyMuPDF öffnen (Seiten,
Textinhalt) und Seite 1 als PNG rendern → ZIP mit ``zipfile`` prüfen (CRC).
Optional ein Screenshot der Oberfläche. Nur synthetische Testdaten.
"""

from __future__ import annotations

import base64
import io
import json
import re
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import edge  # noqa: E402  (liegt im Generator-Ordner, erst nach dem Pfadeintrag importierbar)


def main(argv):
    """Baut, testet und meldet; Exit-Code 1 bei Fehlschlag."""
    out_dir = Path(argv[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    import build  # noqa: PLC0415

    page = out_dir / "selftest.html"
    build.main(["--test", str(page)])
    data, dom = edge.run_page(page, "selftest-result", out_dir / "console.log")
    (out_dir / "dom.html").write_text(dom, encoding="utf-8")
    if "--screenshot" in argv:
        with tempfile.TemporaryDirectory() as profile:
            for name, width in (("ui.png", 1500), ("ui_narrow.png", 960)):
                edge.run([f"--window-size={width},1050", f"--screenshot={out_dir / name}", edge.TIME_BUDGET, page.as_uri()], profile)
    if data is None:
        print("Kein Selbsttest-Ergebnis im DOM gefunden.")
        return 1
    failed = [r for r in data["results"] if not r["ok"]]
    for r in data["results"]:
        print(("OK   " if r["ok"] else "FAIL ") + r["name"] + ("" if r["ok"] else f"  ist={r['actual']!r} soll={r['expected']!r}"))
    if data.get("error"):
        print("FEHLER:", data["error"])
        return 1
    return 1 if failed else _check_files(data, out_dir)


def _check_feedback_page(doc):
    """Prüft Seite 2 (Listen) der Test-PDF: Seite 1 unverändert, Seite 2 mit Überschrift und bereinigten Punkten."""
    first = doc[0].get_text()
    second = doc[1].get_text() if doc.page_count > 1 else ""
    return {
        "PDF: Seite 2 nur für die Listen": doc.page_count == 2 and "Eure Stärken" not in first,
        "Seite 2: eigene Überschrift, Projekt, beide Listen": all(
            part in second for part in ("Testüberschrift „Präsentation“", "Testprojekt Äpfel & Birnen", "Eure Stärken", "Eure nächsten Schritte")
        ),
        "Seite 2: Punkte ohne eingetippte Striche": "Testpunkt eins." in second and "Testpunkt zwei mit Umlaut ä" in second
        and "- Testpunkt" not in second and "Testschritt fürs nächste Mal" in second,
    }


def _check_bonus(data, out_dir, fitz):
    """Prüft die Bonus-Variante des Sammelexports (Note eine Stufe tiefer, Fußzeile, Seite 1 + Listen-Seite).

    Legt ``projekt1_bonus.png`` und ``maximal_bonus.png`` zur Sichtkontrolle ab.
    """
    doc = fitz.open(stream=base64.b64decode(data["pdfBonus"]), filetype="pdf")
    text = "".join(page.get_text() for page in doc)
    doc[0].get_pixmap(dpi=80).save(out_dir / "projekt1_bonus.png")
    max_doc = fitz.open(stream=base64.b64decode(data["pdfMaxBonus"]), filetype="pdf")
    max_doc[0].get_pixmap(dpi=80).save(out_dir / "maximal_bonus.png")
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(data["zipBonus"]))) as archive:
        zip_ok = archive.testzip() is None and len(archive.namelist()) == 2
    return {
        "Bonus-PDF: Seite 1 + Listen-Seite": doc.page_count == 2,
        f"Bonus-PDF: Note {data['bonusLabel']} statt {data['plainLabel']}": data["bonusLabel"] in text,
        "Bonus-PDF: Kasten + Fußzeile auf Seite 1": "+ 1 Bonuspunkt" in doc[0].get_text() and "zusammenlegen" in doc[0].get_text(),
        f"Bonus-Maximalfall zwei Seiten (Maßstab {data['maxBonusScale']:.2f})": max_doc.page_count == 2,
        "Bonus-ZIP mit 2 PDFs": zip_ok,
    }


def _check_files(data, out_dir):
    """Prüft PDF (PyMuPDF) und ZIP (zipfile) und legt sie zur Ansicht ab."""
    import fitz  # noqa: PLC0415

    pdf_bytes = base64.b64decode(data["pdf"])
    (out_dir / "projekt1.pdf").write_bytes(pdf_bytes)
    (out_dir / "export.csv").write_text(data["csv"], encoding="utf-8")
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    text = "".join(page.get_text() for page in doc)
    checks = {
        "PDF hat Seiten": doc.page_count >= 1,
        "PDF enthält Projektnamen mit Umlaut": "Testprojekt Äpfel & Birnen" in text,
        "PDF enthält Bereich": "Idee & Planung" in text,
        "PDF enthält Arbeitsprozess": "Arbeitsprozess" in text and "gezielte Fragen" in text,
        "PDF listet Stärken (Stufe ≥ 3)": "Stärken:" in text and "klar benannt" in text,
        # B2.K1.A4 steht im Test auf Stufe 1 → darf nicht als Stärke erscheinen.
        "PDF ohne schwache Anzeichen": "möglichst behoben" not in text,
        "PDF behält Auslassungspunkte": "Nachrichten, ..." in text,
        "PDF ohne Arbeitsprozess-Note": "Arbeitsprozess\nNote" not in text and "eigene Note" not in text,
        "PDF nennt Tutorials und KI-Chats": "KI-Chats" in text,
        # Freitext von B1.K1 steht unter deren Stärken und vor der nächsten Kernkompetenz.
        "PDF Freitext unter den Stärken": 0 <= text.find("Stärken:") < text.find("Freitext-Testsatz") < text.find("kann gestartet"),
    }
    for index, page in enumerate(doc):
        page.get_pixmap(dpi=80).save(out_dir / f"projekt1_s{index + 1}.png")
    checks.update(_check_feedback_page(doc))
    max_doc = fitz.open(stream=base64.b64decode(data["pdfMax"]), filetype="pdf")
    for index, page in enumerate(max_doc):
        page.get_pixmap(dpi=80).save(out_dir / f"maximal_s{index + 1}.png")
    checks[f"Maximalfall zwei Seiten (Maßstab {data['maxScale']:.2f} / {data['maxFeedbackScale']:.2f})"] = max_doc.page_count == 2
    checks["Rückmelde-PDFs: nichts über den Rand"] = _spans_inside(doc) and _spans_inside(max_doc)
    zip_bytes = base64.b64decode(data["zip"])
    (out_dir / "rueckmeldungen.zip").write_bytes(zip_bytes)
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as archive:
        checks["ZIP CRC korrekt"] = archive.testzip() is None
        checks["ZIP enthält 2 PDFs"] = sorted(archive.namelist()) == ["Testprojekt Äpfel & Birnen.pdf", "Zweites Projekt.pdf"]
    checks["PDF zeigt Projektnote nur als Note, ohne Zahl"] = (
        data["plainLabel"] in text and not re.search(r"\(\d,\d\)", text) and "Bonuspunkt" not in text
    )
    checks.update(_check_bonus(data, out_dir, fitz))
    checks.update(_check_overview(data, out_dir, fitz))
    checks.update(_check_example(out_dir, fitz))
    for name, ok in checks.items():
        print(("OK   " if ok else "FAIL ") + name)
    print(f"PDF-Seiten: {doc.page_count}, Dateien in {out_dir}")
    return 0 if all(checks.values()) else 1


# Rechter Rand und Unterkante der Übersicht in Punkt (A4 = 595 × 842 pt; Rand 18 mm, Fußzeile bei 291 mm).
_RIGHT_EDGE_PT = 595.3 - 18 * 72 / 25.4 + 1
_BOTTOM_EDGE_PT = 293 * 72 / 25.4


def _spans_inside(doc):
    """True, wenn kein Textstück über den rechten Rand oder die Fußzeile hinausragt."""
    for page in doc:
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                for span in line["spans"]:
                    x1, y1 = span["bbox"][2], span["bbox"][3]
                    if span["text"].strip() and (x1 > _RIGHT_EDGE_PT or y1 > _BOTTOM_EDGE_PT):
                        return False
    return True


def _check_overview(data, out_dir, fitz):
    """Prüft die Übersichts-PDF (2 Projekte) und den Umbruch bei 18 Projekten."""
    small = fitz.open(stream=base64.b64decode(data["overview"]), filetype="pdf")
    many = fitz.open(stream=base64.b64decode(data["overviewMany"]), filetype="pdf")
    (out_dir / "uebersicht.pdf").write_bytes(base64.b64decode(data["overview"]))
    (out_dir / "uebersicht_viele.pdf").write_bytes(base64.b64decode(data["overviewMany"]))
    for index, page in enumerate(many):
        page.get_pixmap(dpi=70).save(out_dir / f"uebersicht_viele_s{index + 1}.png")
    small[0].get_pixmap(dpi=90).save(out_dir / "uebersicht_s1.png")
    text = "".join(page.get_text() for page in small)
    return {
        "Übersicht: Titel und beide Projekte": "Gesamtübersicht" in text and "Testprojekt Äpfel & Birnen" in text and "Zweites Projekt" in text,
        "Übersicht: jede Kernkompetenz": "kann gestartet" in text and "verständlich formuliert" in text,
        "Übersicht: Freitext": "Freitext-Testsatz" in text,
        f"Übersicht: Arbeitsprozess-Note {data['apGrade']}": "eigene Note" in text and data["apGrade"] in text,
        f"Übersicht 18 Projekte: {many.page_count} Seiten": many.page_count >= 2,
        "Übersicht: nichts über den Rand": _spans_inside(small) and _spans_inside(many),
    }


def _check_example(out_dir, fitz):
    """Baut die Beispiel-PDF in den Testordner (nicht neben die HTML) und prüft sie."""
    import build  # noqa: PLC0415
    from catalog import build_catalog  # noqa: PLC0415
    from example import make_example  # noqa: PLC0415

    target = out_dir / "beispiel.pdf"
    process = json.loads(build.PROCESS_DATA.read_text(encoding="utf-8"))
    make_example(build_catalog(build.DEFAULT_ABW), process, target)
    doc = fitz.open(target)
    for index, page in enumerate(doc):
        page.get_pixmap(dpi=80).save(out_dir / f"beispiel_s{index + 1}.png")
    text = doc[0].get_text()
    second = doc[1].get_text() if doc.page_count > 1 else ""
    return {
        "Beispiel-PDF: Seite 1 + Listen-Seite": doc.page_count == 2,
        "Beispiel-PDF: Seite 2 mit Standardüberschrift": "Rückmeldung zur Präsentation" in second and "Live-Vorführung" in second,
        "Beispiel-PDF: Projekt und Freitext": "Robo-Hühner" in text and "Schwierigkeitsgrad" in text,
        "Beispiel-PDF: Bonus-Variante": "+ 1 Bonuspunkt" in text and "zusammenlegen" in text,
        "Beispiel-PDF: nichts über den Rand": _spans_inside(doc),
    }


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
