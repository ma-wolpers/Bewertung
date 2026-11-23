"""Einzige Quelle für den Ort des Blattwerk-Repos (Parser + .venv).

Bewusst ohne weitere Importe: ``build.py`` braucht den Pfad schon, bevor
feststeht, ob Blattwerks Pakete im aktuellen Interpreter vorhanden sind.
Per Umgebungsvariable ``BLATTWERK_ROOT`` überschreibbar.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BLATTWERK_ROOT = Path(os.environ.get("BLATTWERK_ROOT", r"C:\Users\7thpl\Desktop\Code\blattwerk"))
BLATTWERK_VENV_PYTHON = BLATTWERK_ROOT / ".venv" / "Scripts" / "python.exe"


def ensure_on_syspath():
    """Macht ``app.core.*`` aus Blattwerk importierbar (idempotent)."""
    if str(BLATTWERK_ROOT) not in sys.path:
        sys.path.insert(0, str(BLATTWERK_ROOT))
