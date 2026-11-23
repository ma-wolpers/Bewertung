"""Liest einen Blattwerk-Kriterienkatalog (.abw) und baut daraus das Bewertungsmodell.

Der Katalog ist die einzige Quelle (SSOT) für Bereiche, Kernkompetenzen,
Anzeichen und Gewichtung; das Bewertungs-HTML wird nur daraus erzeugt.
Geparst wird ausschließlich mit Blattwerks eigenen Parsern
(`parse_frontmatter`, `parse_blocks`, `parse_bullet_list_lines`,
`parse_table_content_payload`), damit die .abw-Syntax nicht ein zweites
Mal nachgebaut wird.

Konventionen im Katalog:

* ``## 1. Bereichsname`` gefolgt von einem ``:::selfcheck``-Block = ein Bereich.
* Eine Aussage, die **komplett** fett ist (``**…**``), ist eine Kernkompetenz
  (wird mit einer Note bewertet). Mehrere Kernkompetenzen eines Bereichs
  zählen gleich viel.
* Nur **teilweise** fette Aussagen sind Anzeichen ("hinreichend, aber nicht
  notwendig"); sie gehören zur vorangehenden Kernkompetenz (Anzeichen vor
  der ersten Kernkompetenz gehören zur ersten).
* Ein ``:::info``-Block direkt nach dem selfcheck wird als Hinweis zum
  Bereich angezeigt.
* Eine ``:::table`` mit ``column_headers`` inkl. "Gewichtung" liefert die
  Prozentgewichte.
"""

from __future__ import annotations

import re
from pathlib import Path

from blattwerk_path import ensure_on_syspath

ensure_on_syspath()

from app.core.answer_special_shared import parse_bullet_list_lines  # noqa: E402
from app.core.answer_table_content import parse_table_content_payload  # noqa: E402
from app.core.blatt_kern_shared_parsing import parse_blocks  # noqa: E402
from app.core.frontmatter import parse_frontmatter  # noqa: E402

_HEADING = re.compile(r"^##\s+(.+?)\s*$", re.MULTILINE)
_NUMBER_PREFIX = re.compile(r"^\d+[.)]\s*")
_PERCENT = re.compile(r"(\d+(?:[.,]\d+)?)")


def rich_runs(text):
    """Zerlegt eine Aussage an ``**`` in Text-Läufe ``[{"t": str, "b": bool}]``.

    Die Läufe tragen die Fettung bis ins HTML (``<b>``) und ins PDF
    (Helvetica-Bold), ohne dass dort Markdown erneut geparst werden muss.
    Leere Läufe entfallen.

    Example:
        >>> rich_runs("Die Zielgruppe ist **klar benannt**.")
        [{'t': 'Die Zielgruppe ist ', 'b': False}, {'t': 'klar benannt', 'b': True}, {'t': '.', 'b': False}]
    """
    parts = text.split("**")
    return [{"t": part, "b": index % 2 == 1} for index, part in enumerate(parts) if part]


def is_core_statement(text):
    """True, wenn die Aussage komplett fett ist (genau ein ``**…**`` um den ganzen Text)."""
    stripped = text.strip()
    return stripped.startswith("**") and stripped.endswith("**") and stripped.count("**") == 2


def plain_text(text):
    """Aussage ohne Fett-Marker, z. B. für CSV-Spaltenköpfe und Fehlermeldungen."""
    return text.replace("**", "").strip()


def _group_statements(area_id, statements):
    """Ordnet die Aussagen eines Bereichs den Kernkompetenzen zu.

    Returns:
        Liste von Kernkompetenzen ``{"id", "runs", "text", "indicators": [...]}``.

    Raises:
        ValueError: wenn der Bereich keine einzige komplett fette Aussage hat –
            dann gäbe es nichts, was eine Note bekommt.
    """
    cores, pending = [], []
    for statement in statements:
        if is_core_statement(statement):
            core_id = f"{area_id}.K{len(cores) + 1}"
            cores.append({"id": core_id, "runs": rich_runs(statement.strip()[2:-2]),
                          "text": plain_text(statement), "indicators": []})
            # Anzeichen vor der ersten Kernkompetenz gehören zur ersten.
            for early in pending:
                _append_indicator(cores[-1], early)
            pending = []
        elif cores:
            _append_indicator(cores[-1], statement)
        else:
            pending.append(statement)
    if not cores:
        raise ValueError(f"Bereich {area_id}: keine komplett fette Aussage (Kernkompetenz) gefunden.")
    return cores


def _append_indicator(core, statement):
    """Hängt ein Anzeichen mit fortlaufender ID (``B1.K1.A2``) an eine Kernkompetenz."""
    indicator_id = f"{core['id']}.A{len(core['indicators']) + 1}"
    core["indicators"].append({"id": indicator_id, "runs": rich_runs(statement), "text": plain_text(statement)})


def _weights_from_table(options, content):
    """Liest ``{Bereichsname: Prozent}`` aus einer Tabelle mit Spalte "Gewichtung", sonst ``None``."""
    headers = [part.strip() for part in str(options.get("column_headers", "")).split("|")]
    if "Gewichtung" not in headers:
        return None
    name_col, weight_col = 0, headers.index("Gewichtung")
    cells, _ = parse_table_content_payload(content)
    weights = {}
    for row in cells:
        if len(row) <= weight_col:
            continue
        match = _PERCENT.search(row[weight_col]["text"])
        if match:
            weights[row[name_col]["text"].strip()] = float(match.group(1).replace(",", "."))
    return weights


def build_catalog(abw_path):
    """Baut das Bewertungsmodell aus einer .abw-Datei.

    Args:
        abw_path: Pfad zum Kriterienkatalog.

    Returns:
        ``{"title", "subject", "source", "areas": [{"id", "title", "weight",
        "note", "cores": [...]}]}`` – genau die Struktur, die das HTML als
        JSON eingebettet bekommt.

    Raises:
        ValueError: bei fehlender Gewichtung, fehlender Kernkompetenz oder
            wenn die Gewichte nicht 100 % ergeben.
    """
    source = Path(abw_path).read_text(encoding="utf-8")
    meta, body = parse_frontmatter(source)
    areas, weights, heading = [], None, None
    for block_type, options, content in parse_blocks(body):
        if block_type == "raw":
            headings = _HEADING.findall(content)
            if headings:
                heading = _NUMBER_PREFIX.sub("", headings[-1]).strip()
        elif block_type == "selfcheck" and heading:
            area_id = f"B{len(areas) + 1}"
            statements = parse_bullet_list_lines(content)
            areas.append({"id": area_id, "title": heading, "weight": None, "note": None,
                          "cores": _group_statements(area_id, statements)})
            heading = None
        elif block_type == "info" and areas and areas[-1]["note"] is None and heading is None:
            areas[-1]["note"] = plain_text(" ".join(content.split()))
        elif block_type == "table":
            weights = _weights_from_table(options, content) or weights
    _apply_weights(areas, weights)
    return {"title": str(meta.get("Titel") or Path(abw_path).stem), "subject": str(meta.get("Fach") or ""),
            "source": Path(abw_path).name, "areas": areas}


def _apply_weights(areas, weights):
    """Trägt die Gewichte ein und prüft Vollständigkeit und Summe (100 %)."""
    if not weights:
        raise ValueError("Keine Tabelle mit Spalte 'Gewichtung' gefunden.")
    for area in areas:
        if area["title"] not in weights:
            raise ValueError(f"Keine Gewichtung für Bereich '{area['title']}'.")
        area["weight"] = weights[area["title"]]
    total = sum(area["weight"] for area in areas)
    if abs(total - 100) > 0.01:
        raise ValueError(f"Gewichte ergeben {total} % statt 100 %.")
