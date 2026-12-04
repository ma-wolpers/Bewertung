/**
 * Seite 2 der Rückmelde-PDF: zwei unnummerierte Listen je Projekt
 * („Eure Stärken“, „Eure nächsten Schritte“) unter einer Überschrift, die
 * für ALLE Projekte gilt (`PB.state.state.feedbackTitle`).
 *
 * Eingabe: je Liste ein mehrzeiliges Textfeld, ein Punkt je Zeile;
 * `project.feedback[id]` hält den Rohtext (so geht beim Tippen und in der
 * CSV nichts verloren). `items()` ist die eine Stelle, die daraus Punkte
 * macht. Enthält keine Liste einen Punkt, gibt es keine zweite Seite.
 *
 * Seitenaufbau: Projektname · Beteiligte klein oben (ein loses Blatt bleibt
 * zuzuordnen) → Überschrift → je nicht leerer Liste ein Band mit ihrem Titel
 * und darunter die Punkte mit hängendem Einzug. Kopf und Überschrift haben
 * feste Größe, die Listen werden mit dem Maßstab `s` gezeichnet; welcher
 * Maßstab passt, entscheidet `PB.report.fit`.
 *
 * GRENZE: Es gibt keine dritte Seite. Bis zum kleinsten Maßstab (0,5) passen
 * rund 60 Punkte normaler Länge (Selbsttest: 2 × 12 lange Punkte → Maßstab
 * 0,76); bei noch mehr liefe der Rest über den Seitenrand (`fit().fits` = false).
 */
(function (PB) {
  "use strict";

  const { MARGIN, BOTTOM, CONTENT_W, ACCENT, LIGHT, GRAY, TEXT_DARK } = PB.pdfStyle;

  /**
   * Die beiden Listen in Seitenreihenfolge. `id` = Schlüssel in
   * project.feedback und CSV-Code "FB.<id>" (stabil halten, sonst passen
   * gespeicherte CSVs nicht mehr), `title` = Überschrift im Bogen und im PDF.
   */
  const LISTS = [
    { id: "staerken", title: "Eure Stärken" },
    { id: "schritte", title: "Eure nächsten Schritte" },
  ];
  /** Überschrift von Seite 2, solange keine eigene eingetragen ist (zugleich Platzhalter im Bogen). */
  const DEFAULT_TITLE = "Rückmeldung zur Präsentation";
  /** Schriftgröße (pt) und Zeilenabstand (mm) der Listenpunkte bei s = 1. */
  const ITEM_SIZE = 11;
  const ITEM_LINE_H = 5;
  /** Abstand des Punkttextes vom Aufzählungszeichen (mm, hängender Einzug). */
  const BULLET_INDENT = 5;
  /** Schriftgröße (pt) und Zeilenabstand (mm) der Überschrift (fest, wird nie verkleinert). */
  const TITLE_SIZE = 18;
  const TITLE_LINE_H = 7.6;

  /**
   * Listenpunkte einer Liste: eine Zeile = ein Punkt. Leerzeilen entfallen,
   * ein mitkopiertes Aufzählungszeichen am Zeilenanfang („- “, „– “, „• “,
   * „* “ – jeweils mit Leerzeichen danach) wird entfernt, damit es im PDF
   * nicht doppelt erscheint. "-3 Leben" bleibt dagegen unverändert.
   * @param {object} project Projekt mit `feedback` (fehlend = leer)
   * @param {string} id eine der LISTS-IDs
   * @returns {string[]} bereinigte Punkte in Eingabereihenfolge
   */
  function items(project, id) {
    return String((project.feedback || {})[id] || "").split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-–•*]\s+/, "").trim())
      .filter(Boolean);
  }

  /**
   * Bekommt dieses Projekt eine zweite Seite? Genau dann, wenn mindestens
   * eine Liste einen Punkt enthält (Leerzeilen allein zählen nicht).
   */
  function hasItems(project) {
    return LISTS.some((list) => items(project, list.id).length > 0);
  }

  /** Gültige Überschrift von Seite 2: die eingetragene oder DEFAULT_TITLE. */
  function title() {
    return (PB.state.state.feedbackTitle || "").trim() || DEFAULT_TITLE;
  }

  /**
   * Eine Liste (Maßstab s): helles Band mit dem Listentitel, darunter die
   * Punkte mit „•“ und hängendem Einzug (Folgezeilen bündig zum Text).
   * @returns {number} y unter der Liste (mm)
   */
  function drawList(doc, heading, points, y, s) {
    const size = ITEM_SIZE * s;
    const textX = MARGIN + 2 + BULLET_INDENT;
    y += 2 * s;
    doc.rect(MARGIN, y - 5.2 * s, CONTENT_W, 7.6 * s, { fill: LIGHT, stroke: null });
    doc.text(MARGIN + 2, y, heading, { size: 12 * s, bold: true, color: ACCENT });
    y += 8 * s;
    for (const point of points) {
      doc.wrapRuns([{ t: point, b: false }], CONTENT_W - 2 - BULLET_INDENT, size).forEach((lineRuns, i) => {
        if (i === 0) doc.text(MARGIN + 2, y, "•", { size, bold: true, color: ACCENT });
        doc.drawRunLine(textX, y, lineRuns, size, TEXT_DARK);
        y += ITEM_LINE_H * s;
      });
      y += 1.6 * s;
    }
    return y + 5 * s;
  }

  /**
   * Zeichnet Seite 2 auf die aktuelle Seite von `doc` (die Seite legt der
   * Aufrufer an). Leere Listen entfallen samt Band.
   * @param {object} doc Dokument aus PB.pdf.create()
   * @param {object} project das Projekt
   * @param {number} s Maßstab der Listen (1 … report.MIN_SCALE)
   * @returns {{bottom:number, limit:number}} Unterkante des Inhalts und
   *   erlaubte Unterkante (für report.fitScale)
   */
  function drawPage(doc, project, s) {
    let y = MARGIN + 3;
    const who = [PB.state.displayName(project), project.members].filter(Boolean).join(" · ");
    doc.wrapRuns([{ t: who, b: false }], CONTENT_W, 9).forEach((lineRuns) => {
      doc.drawRunLine(MARGIN, y, lineRuns, 9, GRAY);
      y += 4;
    });
    y += 7;
    doc.wrapRuns([{ t: title(), b: true }], CONTENT_W, TITLE_SIZE).forEach((lineRuns) => {
      doc.drawRunLine(MARGIN, y, lineRuns, TITLE_SIZE, ACCENT);
      y += TITLE_LINE_H;
    });
    y += 4;
    for (const list of LISTS) {
      const points = items(project, list.id);
      if (points.length) y = drawList(doc, list.title, points, y, s);
    }
    return { bottom: y, limit: BOTTOM };
  }

  PB.feedback = { LISTS, DEFAULT_TITLE, items, hasItems, title, drawPage };
})(window.PB = window.PB || {});
