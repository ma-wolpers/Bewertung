# Projektbewertung Scratch-Projekt

`Projektbewertung.html` im Browser öffnen (Doppelklick, offline). Es bewertet beliebig viele
Projekte parallel nach dem Kriterienkatalog `../08-ab3-kriterienkatalog-ohne-sound.abw`
(Fassung ohne Sound-Kriterien; die ursprüngliche `08-ab3-kriterienkatalog.abw` bleibt unverändert).

## Bedienung

| Taste | Wirkung |
| --- | --- |
| ↑ / ↓, Enter | vorheriges / nächstes Feld (auch aus Textfeldern) |
| ← / → | Wert ändern (Stufe 1–4, Note 1–6, Beobachtung − / leer / +) |
| 1–4 bzw. 1–6 | Wert setzen und weiterspringen |
| + / − | Beobachtung im Arbeitsprozess positiv / negativ und weiterspringen |
| ⌫ / Entf / 0 | leeren – bei Noten: zurück zum Vorschlag |
| Leertaste | bei Noten: Vorschlag übernehmen + weiter |
| Bild ↑ / Bild ↓ | Projekt wechseln, **gleiche Stelle im Bogen** (z. B. „Programmierung“ bei allen nacheinander) |
| Alt+N | neues Projekt |
| Alt+L oder ☰ | linke Spalte aus-/einblenden (für die Arbeit mit zwei Fenstern; oben steht dann Projekt · Note · Position) |
| Esc | Projektliste – blendet die Spalte bei Bedarf ein (dort ↑/↓ wählen, Enter in den Bogen, Entf löschen) |
| Strg+S / Strg+O / Strg+P | CSV speichern / CSV laden / alle PDFs als ZIP |
| Alt+U | Übersicht-PDF (alle Projekte im Vergleich, nur für dich) |

Klicks auf die Skalen-Chips gehen genauso; ein Klick auf den aktiven Chip leert.

**Schalter „Bonuspunkt“** (neben „PDFs als ZIP“, wird gemerkt): Die ZIP-PDFs zeigen die Projektnote
eine Stufe schlechter (2 → 2-, 2- → 3+, 6 bleibt 6), im Notenkasten „+ 1 Bonuspunkt“ und unten als
Fußzeile die Erklärung: Jede:r behält den Bonuspunkt (= eine Notenstufe) oder die Gruppe legt die
Punkte – nur wenn alle einverstanden sind – bei einer Person zusammen.

Unter jeder Note liegt ein **Freitextfeld** (optional); sein Text steht im PDF direkt unter den
Stärken dieser Kernkompetenz. Erreichbar mit ↓/Enter – das automatische Weiterspringen nach einer
Ziffer überspringt es, damit die nächste Ziffer nicht als Text landet.

**Seite 2: Stärken und nächste Schritte** (letzte Karte im Bogen): je Projekt zwei Listen
„Eure Stärken“ und „Eure nächsten Schritte“, **ein Punkt je Zeile** (Enter = neuer Punkt; ↓ in der
letzten bzw. ↑ in der ersten Zeile verlässt das Feld). Ein mitkopierter Strich („- “, „• “) am
Zeilenanfang wird weggelassen, Leerzeilen zählen nicht. Darüber steht die **Überschrift für alle
Projekte** (leer = „Rückmeldung zur Präsentation“). Nur Projekte mit mindestens einem Punkt bekommen
im ZIP eine zweite Seite; die Übersicht-PDF zeigt die Listen nicht.

## Notenlogik

- **Ganz fett** gedruckte Aussagen im Katalog = Kernkompetenzen (bekommen je eine ganze Note 1–6);
  mehrere in einem Bereich zählen gleich. **Teilweise fett** = Anzeichen, gehören zur
  vorangehenden Kernkompetenz.
- Anzeichen werden mit 1 nicht / 2 in Teilen / 3 großteils / 4 komplett erfüllt bewertet.
- **Vorschlag = 5 − D** (D = Durchschnitt der bewerteten Anzeichen; alle 4 → 1, alle 1 → 4),
  auf eine ganze Note gerundet, ,5 zur besseren Note. Der Vorschlag ist grau; jede eigene Note
  überschreibt ihn.
- Bereichsnote = Mittel der Kernkompetenzen; Projektnote = gewichtetes Mittel laut Katalog-Tabelle
  „Gewichtung“, als einzige Note mit Tendenz: gerundet auf die nächste Stufe der Leiter
  1 · 1- · 2+ · 2 · 2- · … · 6+ · 6 (k+ = k − 0,3, k- = k + 0,3), **bei Gleichstand die bessere
  Note** (2,15 → 2, 2,5 → 2-). Die Rückmelde-PDF zeigt nur die Note, keine Zahl; Seitenleiste und
  Übersicht-PDF zeigen zusätzlich den ungerundeten Wert.
- **Arbeitsprozess** (Selbstständigkeit, Organisation, Arbeitsverhalten, wöchentliche Reflexion):
  Stufe + Beobachtungen ergeben den Rückmeldetext. Jede Beobachtung gibt es positiv und negativ:
  **+** oder **−** wählen, oder leer lassen, wenn sie nicht deutlich genug war. Im Text stehen erst
  die +, dann die −.
- **Arbeitsprozess-Note** (eigene Kommanote 1,0–5,0, **nicht** Teil der Projektnote; steht nur im
  Browser, in der CSV und in der Übersicht-PDF, **nicht** in den PDFs für die Gruppen): je Dimension
  zählt die Stufe einfach (4 → gut, 1 → schlecht), jede markierte Beobachtung ⅓ davon (+ gut,
  − schlecht); die vier Dimensionen zählen gleich. Alles gut = 1,0, alles schlecht = 5,0.

## Speichern

- Der Browser merkt sich alles automatisch (nur auf diesem Rechner/Browser).
- **Dauerhaft sichern: CSV speichern.** Die CSV (Semikolon, Excel-tauglich) enthält alle Eingaben
  und lässt sich wieder laden. Spaltenköpfe beginnen mit einem Code (`B3.K2.A1 …`), nur der zählt
  beim Laden. Beobachtungen stehen als `1` (+) bzw. `-1` (−) darin. Die Listen von Seite 2 stehen
  in `FB.staerken` / `FB.schritte` (mehrzeilige Zellen), die gemeinsame Überschrift in jeder Zeile
  in `FB-Titel` (beim Laden gilt der erste nicht leere Wert; ältere CSVs ohne die Spalte lassen die
  bisherige Überschrift stehen).
- **Ältere CSVs** (vor dem +/−-Umbau, mit „x“-Häkchen) lassen sich weiter laden und werden
  automatisch übertragen, z. B. „oft auf Hilfe gewartet“ → „Eigene Ideen ausprobieren: −“. Die
  Zuordnung steht je Beobachtung als `legacy` in `_generator\arbeitsprozess.json`; dasselbe gilt
  für den Zwischenspeicher des Browsers.
- Die ZIP enthält je Projekt eine PDF, deren Bewertungsseite immer **genau eine Seite** ist, mit Spinnennetz, Bereichsnoten, Note je
  Kernkompetenz, darunter kompakt ihre **Stärken** (Anzeichen ab „großteils erfüllt“) und ggf. der
  Freitext, am Ende der Arbeitsprozess-Text. Wird es zu viel, verkleinert sich nur der Detailteil
  automatisch, bis alles auf die Seite passt (selbst im Maximalfall – alles Stärken, alle
  Beobachtungen, lange Freitexte überall – reichen ~64 %). Namen mit Zeichen außerhalb von
  Westeuropäisch (z. B. ş, ć) erscheinen im PDF ohne Akzent. Mit Listen kommt **Seite 2** dazu:
  Projekt und Beteiligte klein, die Überschrift, dann je Liste ein Band mit ihren Punkten; auch sie
  verkleinert sich bei Bedarf allein (rund 60 Punkte passen noch, eine dritte Seite gibt es nicht).
- Die **Übersicht-PDF** (Alt+U) ist für dich intern: oben alle Projekte mit Bereichsnoten,
  Projektnote und Arbeitsprozess-Note; dann je Kernkompetenz eine Tabelle aller Projekte mit
  Notenbalken, Stufe je Anzeichen (Stärken ab „großteils“ farbig gefüllt, Legende A1, A2 … darüber)
  und Freitext; am Ende der Arbeitsprozess (Note, Stufe je Dimension, markierte + / −). Mehrseitig;
  grau = noch nicht vollständig bewertet.
- **`Beispiel-Rückmeldung.pdf`** zeigt, wie eine Gruppen-PDF in der Bonus-Variante aussieht – für ein ausgedachtes
  Projekt („Insel der Robo-Hühner“, fiktive Namen). Sie wird bei jedem Build neu erzeugt (s. u.).

## Pflege (Katalog geändert?)

Die Kriterien stehen nur in der .abw (keine Kopie im Tool). Nach Änderungen neu erzeugen:

```powershell
python _generator\build.py
```

Das Skript nutzt Blattwerks Parser (`C:\Users\7thpl\Desktop\Code\blattwerk`, änderbar über die
Umgebungsvariable `BLATTWERK_ROOT`) und startet sich bei Bedarf mit dessen `.venv` neu.
Dabei entsteht auch `Beispiel-Rückmeldung.pdf` neu (Daten: `_generator\beispiel.json`, gleiches
Format wie ein gespeichertes Projekt; Edge läuft dafür unsichtbar). Fehlt Edge, gibt es nur eine
Warnung; `--no-example` überspringt den Schritt.
Textbausteine für den Arbeitsprozess: `_generator\arbeitsprozess.json` (je Beobachtung neutrales
Kurzlabel, Satz für `plus` und `minus`, `legacy` = alte Häkchen-IDs mit Vorzeichen; beim
Umbenennen einer ID die alte dort eintragen, damit gespeicherte CSVs passen). Test (Edge unsichtbar, synthetische Daten):
`<blattwerk>\.venv\Scripts\python.exe _generator\tests\run_selftest.py <ausgabeordner>`.

Aufbau: `catalog.py` (.abw → Modell), `build.py` (setzt `template.html`, `style.css`, `js/*.js`
und die Daten zu einer HTML-Datei zusammen), JS-Module: `grades` (Notenregeln), `state`,
`evaluate`, `processtext`, `csv`, `radar` (gemeinsame Netzgeometrie für SVG und PDF),
`pdfwriter`/`pdfstyle` (gemeinsame PDF-Farben/Ränder)/`feedback` (Listen von Seite 2: Titel,
Zeilen → Punkte, Seitenlayout)/`report` (Gruppen-PDF, Einpassung je Seite über `fitScale`)/`overview`
(Übersicht-PDF), `zip`, `ui_render`, `sidebar`, `ui_keys`, `app`. Dazu `edge.py` (Edge headless
starten, Ergebnis-JSON lesen – gemeinsam für Selbsttest und Beispiel) und `example.py`/`example.js`
(Beispiel-PDF mit derselben Berichtsfunktion wie die ZIP).

## Änderungen

- 2026-11-22: erste Version (parallele Projekte, Tastaturbedienung, Vorschlag 5 − D, CSV-Export/-Import
  mit Merker „manuell gesetzt“, PDF-ZIP mit Spinnennetz und Stärken je Kernkompetenz,
  beschreibender Arbeitsprozess ohne Note). Quelle: neue Katalogfassung ohne Sound
  (Gestaltung = nur noch Grafik mit drei Anzeichen).
- 2026-11-22: Rückmelde-PDF garantiert einseitig (automatische Einpassung, Kopf bricht lange Namen
  vor dem Notenkasten um); in beiden Katalogfassungen Gewichtungstabelle korrigiert
  (`column_headers`, `rows=6` – die Kopfzeile wird jetzt auch gedruckt) und „im Spiel“.
- 2026-11-22: linke Spalte ausblendbar (☰ / Alt+L, Wahl wird gemerkt, im schmalen Fenster beim
  ersten Öffnen eingeklappt); kompaktere Darstellung unter 1000 px Fensterbreite.
- 2026-11-22: Arbeitsprozess-Beobachtungen als +/−-Paare (16 Paare, ausgewogen; Tasten + / −);
  alte CSVs und Browserstände werden automatisch übertragen. Freitextfeld je Kernkompetenz, im PDF
  unter den Stärken. Unterstützung nennt jetzt „Tutorials und KI-Chats“.
- 2026-11-22: Übersicht-PDF aller Projekte (Alt+U) mit Vergleich je Kernkompetenz; eigene
  Arbeitsprozess-Note 1,0–5,0 (Browser, CSV-Spalte `AP-Note`, Übersicht – nicht in den
  Gruppen-PDFs). PDF: „−“ erscheint nicht mehr als „?“; Zeilenumbruch trennt kein Wort mehr an
  einem Fettwechsel (z. B. Punkt nach fettem Wort).
- 2026-11-23: `Beispiel-Rückmeldung.pdf` (fiktives Projekt) neben der HTML, wird bei jedem Build
  erneuert.
- 2026-11-23: Projektnote rundet auf die Notenleiter k+/k/k- (`grades.TENDENCY_STEPS`,
  `formatTendency(value, shift)`), Gleichstand → bessere Note (vorher Drittel-Rundung, Gleichstand →
  schlechtere); Rückmelde-PDF ohne die Zahl „(2,3)“. Neuer ZIP-Schalter „Bonuspunkt“
  (`buildReport(project, { bonus })`, Fußzeile in `report.drawBonusFooter`, Einpassung rechnet mit
  ihr). Komfort-Schalter laufen gemeinsam über `state.readPref/writePref` (auch die Spaltenwahl).
  `Beispiel-Rückmeldung.pdf` entsteht jetzt in der Bonus-Variante.
- 2026-12-04: Seite 2 der Gruppen-PDF mit den Listen „Eure Stärken“ / „Eure nächsten Schritte“ je
  Projekt (Rohtext in `project.feedback`, Punkte über `feedback.items`) unter einer Überschrift für
  alle Projekte (`state.feedbackTitle`, CSV-Spalte `FB-Titel`). `report.fit` passt jede Seite
  einzeln ein und meldet `pages`/`feedbackScale`. Automatisches Weiterspringen bleibt nach der
  letzten Beobachtung stehen, statt in eine Liste zu springen. `Beispiel-Rückmeldung.pdf` zeigt
  jetzt auch Seite 2.
