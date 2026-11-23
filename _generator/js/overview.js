/**
 * Gesamtübersicht aller Projekte als EINE PDF – für die Lehrkraft, nicht für
 * die Gruppen (nur hier steht auch die Arbeitsprozess-Note).
 *
 * Aufbau (Projekte überall in derselben Reihenfolge wie in der Liste):
 *  1. Gesamtbewertung: je Projekt die Bereichsnoten (Feld umso kräftiger
 *     hinterlegt, je besser), Projektnote als Balken mit Tendenz,
 *     Arbeitsprozess-Note.
 *  2. Je Kernkompetenz eine Vergleichsmatrix: Notenbalken (Länge wie im
 *     Spinnennetz, PB.radar.share: Note 1 voll, 6 leer), Stufe je Anzeichen
 *     (Stärken farbig gefüllt, G.isStrength) und Freitext. Die Anzeichen
 *     stehen als Legende A1, A2, … darüber.
 *  3. Matrix Arbeitsprozess: Note, Stufe je Dimension, markierte + / −.
 * Ein Block beginnt auf einer neuen Seite, wenn er nicht mehr passt; ist er
 * länger als eine Seite, wird zeilenweise umbrochen (Kopfzeile wiederholt).
 * Grau = vorläufig (noch nicht vollständig bewertet).
 */
(function (PB) {
  "use strict";

  const G = PB.grades;
  const { displayName } = PB.state;
  const { MARGIN, BOTTOM, CONTENT_W, ACCENT, GRAY, GRID, TEXT_DARK, WHITE } = PB.pdfStyle;
  const NAME_W = 44;
  const BAR_COL_W = 26;
  const BAR_LEN = 14;
  const CELL_W = 8.5;
  const AREA_COL_W = 13;
  const ROW_H = 4.9;
  /** Kleine Schrift (pt) für Legenden, Kopfzeilen, Freitext; Zeilenabstand in mm. */
  const SMALL = 7.5;
  const SMALL_LINE = 3.0;
  const TRACK = [0.92, 0.92, 0.92];
  const ZEBRA = [0.965, 0.972, 0.985];
  /** Hinterlegung der Bereichsnoten: von Weiß (Note 6) bis zu dieser Farbe (Note 1). */
  const HEAT = [0.55, 0.7, 0.88];

  /** Lineare Mischung zweier Farben. */
  function mix(a, b, t) {
    return a.map((v, i) => v + (b[i] - v) * t);
  }

  /** Text auf `width` mm kürzen (mit …). */
  function clip(doc, text, width, size, bold) {
    if (doc.width(text, size, bold) <= width) return text;
    let s = text;
    while (s.length > 1 && doc.width(s + "…", size, bold) > width) s = s.slice(0, -1);
    return s + "…";
  }

  /** Neue Seite mit Fußzeile (Titel links, Seitenzahl rechts). */
  function newPage(ctx) {
    ctx.doc.addPage();
    ctx.page += 1;
    ctx.doc.text(MARGIN, 291, ctx.footer, { size: 7, color: GRAY });
    ctx.doc.text(MARGIN + CONTENT_W, 291, `Seite ${ctx.page}`, { size: 7, color: GRAY, align: "right" });
    ctx.y = MARGIN;
  }

  /** Neue Seite, wenn `height` mm nicht mehr passen. */
  function ensure(ctx, height) {
    if (ctx.y + height > BOTTOM) newPage(ctx);
  }

  /** Notenbalken mit Beschriftung an Grundlinie `base`; null → „–“. */
  function gradeBar(doc, x, base, grade, label, muted) {
    if (grade === null || grade === undefined) return doc.text(x, base, "–", { size: 9, color: GRAY });
    doc.rect(x, base - 2.7, BAR_LEN, 3, { fill: TRACK, stroke: null });
    const length = BAR_LEN * PB.radar.share(grade);
    if (length > 0.05) doc.rect(x, base - 2.7, length, 3, { fill: muted ? GRID : ACCENT, stroke: null });
    doc.text(x + BAR_LEN + 1.8, base, label, { size: 8.5, bold: true, color: muted ? GRAY : [0, 0, 0] });
  }

  /** Stufenzelle: Stärke gefüllt (weiße Ziffer), sonst nur Rahmen; leer → „·“. */
  function levelCell(doc, cx, base, level) {
    if (!level) return doc.text(cx, base, "·", { size: 9, color: GRAY, align: "center" });
    const strong = G.isStrength(level);
    doc.rect(cx - 2.4, base - 2.8, 4.8, 3.6, strong ? { fill: ACCENT, stroke: null } : { fill: null, stroke: GRID, width: 0.25 });
    doc.text(cx, base, String(level), { size: 7.5, bold: strong, color: strong ? WHITE : GRAY, align: "center" });
  }

  /** Geschütztes Leerzeichen: hält Kürzel und erstes Wort bzw. Zahl und % zusammen. */
  const NBSP = " ";

  /** Legende „A1 Text   A2 Text …“ als Text-Läufe (Kürzel fett, nie allein am Zeilenende). */
  function legendRuns(items) {
    return items.flatMap((item, i) => [...(i ? [{ t: "    ", b: false }] : []), { t: item.code + NBSP, b: true }, { t: item.text, b: false }]);
  }

  /** Kopfzeile einer Tabelle (kleine graue Spaltentitel + Linie). */
  function headRow(ctx, cells) {
    ctx.y += 3;
    cells.forEach(([x, label, align]) => ctx.doc.text(x, ctx.y, label, { size: SMALL, color: GRAY, align: align || "left" }));
    ctx.doc.line(MARGIN, ctx.y + 1.2, MARGIN + CONTENT_W, ctx.y + 1.2, { stroke: GRID, width: 0.25 });
    ctx.y += 1.4;
  }

  /** Zeilen zeichnen; `draw(row, top, base)` füllt eine Zeile, `head()` wiederholt die Kopfzeile nach Umbruch. */
  function drawRows(ctx, rows, head, draw) {
    rows.forEach((row, i) => {
      if (ctx.y + row.height > BOTTOM) { newPage(ctx); head(); }
      const top = ctx.y;
      if (i % 2) ctx.doc.rect(MARGIN, top, CONTENT_W, row.height, { fill: ZEBRA, stroke: null });
      draw(row, top, top + 3.6);
      ctx.y = top + row.height;
    });
  }

  /**
   * Vergleichsmatrix.
   * @param {{title, legend, cols:string[], textHead:string,
   *   rows:{name, grade, label, muted, cells:(number|null)[], text:string}[]}} spec
   */
  function drawMatrix(ctx, spec) {
    const { doc } = ctx;
    const cellsX = MARGIN + NAME_W + BAR_COL_W;
    const textX = cellsX + spec.cols.length * CELL_W + 2;
    // 1 mm Reserve: Canvas-Messung (Arial) und PDF-Helvetica weichen minimal ab.
    const textW = MARGIN + CONTENT_W - textX - 1;
    const titleLines = doc.wrapRuns(spec.title, CONTENT_W, 10);
    const legendLines = doc.wrapRuns(spec.legend, CONTENT_W, SMALL);
    const rows = spec.rows.map((row) => {
      const lines = row.text ? doc.wrapRuns([{ t: row.text, b: false }], textW, SMALL) : [];
      return Object.assign({ lines, height: Math.max(ROW_H, lines.length * SMALL_LINE + 1.9) }, row);
    });
    const height = 8 + titleLines.length * 4.6 + legendLines.length * SMALL_LINE + rows.reduce((s, r) => s + r.height, 0);
    ensure(ctx, Math.min(height, BOTTOM - MARGIN));
    ctx.y += 4;
    titleLines.forEach((line) => { doc.drawRunLine(MARGIN, ctx.y, line, 10); ctx.y += 4.6; });
    legendLines.forEach((line) => { doc.drawRunLine(MARGIN, ctx.y - 0.8, line, SMALL, TEXT_DARK); ctx.y += SMALL_LINE; });
    const head = () => headRow(ctx, [[MARGIN + 1, "Projekt"], [MARGIN + NAME_W, "Note"],
      ...spec.cols.map((c, i) => [cellsX + i * CELL_W + CELL_W / 2, c, "center"]), [textX, spec.textHead]]);
    head();
    drawRows(ctx, rows, head, (row, top, base) => {
      doc.text(MARGIN + 1, base, clip(doc, row.name, NAME_W - 3, 8.5, false), { size: 8.5 });
      gradeBar(doc, MARGIN + NAME_W, base, row.grade, row.label, row.muted);
      row.cells.forEach((level, j) => levelCell(doc, cellsX + j * CELL_W + CELL_W / 2, base, level));
      row.lines.forEach((line, k) => doc.drawRunLine(textX, base - 0.3 + k * SMALL_LINE, line, SMALL, TEXT_DARK));
    });
    ctx.y += 3;
  }

  /** Tabelle Gesamtbewertung (Bereiche, Projektnote, Arbeitsprozess-Note). */
  function drawTotals(ctx, projects, evs) {
    const { doc } = ctx;
    const areas = PB.catalog.areas;
    const areaX = MARGIN + NAME_W;
    const totalX = areaX + areas.length * AREA_COL_W + 3;
    const apX = MARGIN + CONTENT_W - 1;
    const legend = doc.wrapRuns(legendRuns(areas.map((a, i) => ({ code: "B" + (i + 1), text: `${a.title} (${a.weight}${NBSP}%)` }))), CONTENT_W, SMALL);
    legend.forEach((line) => { doc.drawRunLine(MARGIN, ctx.y, line, SMALL, TEXT_DARK); ctx.y += SMALL_LINE; });
    const head = () => headRow(ctx, [[MARGIN + 1, "Projekt / Beteiligte"],
      ...areas.map((a, i) => [areaX + i * AREA_COL_W + AREA_COL_W / 2, "B" + (i + 1), "center"]),
      [totalX, "Projektnote"], [apX, "Arbeitsprozess", "right"]]);
    head();
    const rows = projects.map((p, i) => ({ p, ev: evs[i], height: 8 }));
    drawRows(ctx, rows, head, ({ p, ev }, top, base) => {
      doc.text(MARGIN + 1, base, clip(doc, displayName(p), NAME_W - 3, 8.5, true), { size: 8.5, bold: true });
      doc.text(MARGIN + 1, base + 3.2, clip(doc, p.members || "", NAME_W - 3, 6.5, false), { size: 6.5, color: GRAY });
      areas.forEach((area, j) => {
        const grade = ev.areas[area.id].grade;
        const x = areaX + j * AREA_COL_W;
        if (grade !== null) doc.rect(x + 0.6, top + 0.8, AREA_COL_W - 1.2, 6.8, { fill: mix(WHITE, HEAT, PB.radar.share(grade)), stroke: null });
        doc.text(x + AREA_COL_W / 2, base + 1.4, G.formatMean(grade), { size: 8.5, bold: true, align: "center" });
      });
      const total = ev.total.grade;
      gradeBar(doc, totalX, base + 1.4, total, total === null ? "–" : `${G.formatTendency(total)} (${G.formatDecimal(total)})`, !ev.total.complete);
      const ap = ev.process.grade;
      doc.text(apX, base + 1.4, ap === null ? "–" : G.formatDecimal(ap), { size: 8.5, bold: true, color: ev.process.complete ? [0, 0, 0] : GRAY, align: "right" });
    });
    ctx.y += 3;
    const note = "Grau = vorläufig (noch nicht alles bewertet) · Balken: Note 1 voll, Note 6 leer · " +
      "gefüllte Stufe = Stärke (ab „großteils erfüllt“) · Arbeitsprozess = eigene Note, nicht Teil der Projektnote";
    doc.wrapRuns([{ t: note, b: false }], CONTENT_W, 6.5).forEach((line) => {
      doc.drawRunLine(MARGIN, ctx.y, line, 6.5, GRAY);
      ctx.y += 2.8;
    });
    ctx.y += 1;
  }

  /** Matrix-Daten einer Kernkompetenz. */
  function coreSpec(area, core, projects, evs) {
    return {
      title: [{ t: area.title + " · ", b: false }, { t: core.text, b: true }],
      legend: legendRuns(core.indicators.map((ind, i) => ({ code: "A" + (i + 1), text: ind.text }))),
      cols: core.indicators.map((_, i) => "A" + (i + 1)),
      textHead: "Freitext",
      rows: projects.map((p, i) => {
        const grade = evs[i].cores[core.id].grade;
        return { name: displayName(p), grade, label: G.formatGrade(grade), muted: false,
          cells: core.indicators.map((ind) => p.ind[ind.id] || null), text: (p.notes[core.id] || "").trim() };
      }),
    };
  }

  /** Matrix-Daten des Arbeitsprozesses (Stufen je Dimension, markierte + / −). */
  function processSpec(projects, evs) {
    const dims = PB.process.dimensions;
    return {
      title: [{ t: "Arbeitsprozess · ", b: false }, { t: "eigene Note, nicht Teil der Projektnote", b: true }],
      legend: legendRuns(dims.map((d, i) => ({ code: "D" + (i + 1), text: d.title }))),
      cols: dims.map((_, i) => "D" + (i + 1)),
      textHead: "Beobachtungen",
      rows: projects.map((p, i) => {
        const { grade, complete } = evs[i].process;
        const marks = dims.flatMap((d) => d.observations.map((o) => [p.obs[d.id + "." + o.id], o.label]))
          .filter(([sign]) => sign).sort((a, b) => b[0] - a[0]).map(([sign, label]) => (sign > 0 ? "+ " : "− ") + label);
        return { name: displayName(p), grade, label: grade === null ? "–" : G.formatDecimal(grade), muted: !complete,
          cells: dims.map((d) => p.proc[d.id] || null), text: marks.join(", ") };
      }),
    };
  }

  /** Komplette Übersichts-PDF aller Projekte als Uint8Array. */
  function buildOverview(projects) {
    const doc = PB.pdf.create();
    const evs = projects.map((p) => PB.evaluate(p));
    const cat = PB.catalog;
    const ctx = { doc, y: MARGIN, page: 0, footer: `${cat.subject} · Gesamtübersicht „${cat.title}“` };
    newPage(ctx);
    doc.text(MARGIN, ctx.y + 3, `${cat.subject} · ${projects.length} Projekte · nur für die Lehrkraft`, { size: 9, color: GRAY });
    doc.text(MARGIN, ctx.y + 11, `Gesamtübersicht „${cat.title}“`, { size: 16, bold: true });
    ctx.y += 17;
    drawTotals(ctx, projects, evs);
    cat.areas.forEach((area) => area.cores.forEach((core) => drawMatrix(ctx, coreSpec(area, core, projects, evs))));
    drawMatrix(ctx, processSpec(projects, evs));
    return doc.output();
  }

  PB.overview = { buildOverview };
})(window.PB = window.PB || {});
