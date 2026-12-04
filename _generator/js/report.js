/**
 * Layout der Rückmelde-PDF für ein Projekt: Seite 1 (Bewertung) ist immer
 * genau EINE A4-Seite; Seite 2 (Listen „Eure Stärken“ / „Eure nächsten
 * Schritte“, gezeichnet von feedback.js) kommt nur hinzu, wenn dort etwas steht.
 *
 * Aufbau Seite 1: Kopf (Projekt, Beteiligte, Projektnote nur als Note mit Tendenz)
 * → Spinnennetz +
 * Bereichstabelle → je Bereich die Kernkompetenzen mit Note und darunter
 * kompakt ihre Stärken (Anzeichen ab Stufe 3) und darunter der optionale
 * Freitext zur Kernkompetenz → Arbeitsprozess (nur Text) → optional die
 * Bonus-Fußzeile am Seitenende (Sammelexport-Option, Note eine Stufe tiefer).
 *
 * Ein-Seiten-Garantie je Seite: Kopf und Übersicht haben feste Größe; der
 * fließende Teil (Details + Arbeitsprozess bzw. die Listen) wird mit einem
 * Maßstab `s` gezeichnet. `fitScale()` probiert s = 1, 0,96, … und nimmt den
 * größten Maßstab, bei dem der Inhalt über der Grenze endet – es gibt keine
 * automatischen Seitenumbrüche.
 */
(function (PB) {
  "use strict";

  const G = PB.grades;
  const { MARGIN, BOTTOM, CONTENT_W, ACCENT, LIGHT, GRAY, GRID, TEXT_DARK } = PB.pdfStyle;
  const LINE_H = 4.6;
  /** Breite des Projektnoten-Kastens oben rechts (mm). */
  const BOX_W = 36;
  /** Breite der linken Randspalte mit den Bereichsnamen im Detailteil (mm). */
  const LABEL_W = 32;
  /** Schriftgröße (pt) und Zeilenabstand (mm) der Arbeitsprozess-Absätze bei s = 1. */
  const PROCESS_SIZE = 9.5;
  const PROCESS_LINE_H = 4.3;
  /** Maßstabsschritte für die Einpassung; MIN_SCALE reicht laut Selbsttest für den Maximalfall. */
  const SCALE_STEP = 0.04;
  const MIN_SCALE = 0.5;

  /** Erklärung der Bonus-Variante in der Fußzeile (nur mit options.bonus). */
  const BONUS_TEXT = "Bonuspunkt: Jede:r von euch hat einen Bonuspunkt (= eine Notenstufe besser). Ihr könnt ihn behalten "
    + "oder, wenn alle einverstanden sind, eure Punkte zusammenlegen, sodass eine Person eine deutlich bessere Note bekommt.";
  /** Schriftgröße (pt) und Zeilenabstand (mm) der Bonus-Fußzeile; fester Maßstab, sie wird nie verkleinert. */
  const FOOTER_SIZE = 9;
  const FOOTER_LINE_H = 4.2;

  /** Gilt die Bonus-Variante für dieses Blatt? (Ohne Projektnote gibt es nichts zu senken.) */
  function hasBonus(ev, options) {
    return Boolean(options.bonus) && ev.total.grade !== null;
  }

  /**
   * Bonus-Fußzeile am Seitenende: dünne Linie, darunter BONUS_TEXT, letzte
   * Zeile auf BOTTOM. Liegt innerhalb der Inhaltsgrenze (nicht im Druckrand).
   * @returns {number} Oberkante der Fußzeile (mm) = neue Grenze für den Inhalt
   */
  function drawBonusFooter(doc) {
    const lines = doc.wrapRuns([{ t: BONUS_TEXT, b: false }], CONTENT_W, FOOTER_SIZE);
    const top = BOTTOM - (lines.length - 1) * FOOTER_LINE_H - 7;
    doc.line(MARGIN, top, MARGIN + CONTENT_W, top, { stroke: GRID, width: 0.3 });
    lines.forEach((lineRuns, i) => doc.drawRunLine(MARGIN, top + 5 + i * FOOTER_LINE_H, lineRuns, FOOTER_SIZE, TEXT_DARK));
    return top;
  }

  /**
   * Kopfbereich mit Projektnote rechts. Name und Beteiligte brechen vor dem
   * Notenkasten um (TEXT_W); ein Name über zwei Zeilen wird kleiner gesetzt.
   * Die Projektnote erscheint nur als Note mit Tendenz ("2-"), nie als Zahl.
   * Mit `options.bonus` steht sie eine Stufe schlechter da und der Kasten
   * nennt "+ 1 Bonuspunkt" (Erklärung: drawBonusFooter).
   * @param {{bonus?:boolean}} options Exportoptionen aus buildReport
   */
  function drawHeader(ctx, project, ev, options) {
    const { doc } = ctx;
    const cat = PB.catalog;
    const textW = CONTENT_W - BOX_W - 4;
    doc.text(MARGIN, ctx.y + 3, `${cat.subject} · Rückmeldung nach „${cat.title}“`, { size: 9, color: GRAY });
    const nameRuns = [{ t: PB.state.displayName(project), b: true }];
    let nameSize = 18;
    let nameLines = doc.wrapRuns(nameRuns, textW, nameSize);
    if (nameLines.length > 2) {
      nameSize = 13;
      nameLines = doc.wrapRuns(nameRuns, textW, nameSize);
    }
    let y = ctx.y + 12;
    nameLines.forEach((lineRuns) => {
      doc.drawRunLine(MARGIN, y, lineRuns, nameSize);
      y += nameSize * 0.42;
    });
    y += 1.5;
    const members = doc.wrapRuns([{ t: project.members || "–", b: false }], textW - 21, 10);
    members.forEach((lineRuns, i) => {
      if (i === 0) doc.text(MARGIN, y, "Beteiligte:", { size: 10, bold: true });
      doc.drawRunLine(MARGIN + 21, y, lineRuns, 10);
      y += LINE_H;
    });
    const bonus = hasBonus(ev, options);
    const boxX = MARGIN + CONTENT_W - BOX_W;
    doc.rect(boxX, ctx.y, BOX_W, 24, { fill: LIGHT, stroke: ACCENT, width: 0.4 });
    doc.text(boxX + 18, ctx.y + 5.5, ev.total.complete ? "Projektnote" : "Projektnote (vorläufig)", { size: 8, color: ACCENT, align: "center" });
    doc.text(boxX + 18, ctx.y + 16, G.formatTendency(ev.total.grade, bonus ? 1 : 0), { size: 22, bold: true, color: ACCENT, align: "center" });
    if (bonus) doc.text(boxX + 18, ctx.y + 21.5, "+ 1 Bonuspunkt", { size: 8, color: ACCENT, align: "center" });
    ctx.y = Math.max(y, ctx.y + 26) + 4;
  }

  /** Spinnennetz links, Bereichstabelle rechts (feste Größe). */
  function drawOverview(ctx, ev) {
    const { doc } = ctx;
    const areas = PB.catalog.areas;
    const cx = MARGIN + 42;
    const cy = ctx.y + 31;
    const geo = PB.radar.geometry(areas.map((a) => ev.areas[a.id].grade), cx, cy, 25);
    geo.rings.forEach((ring) => doc.path(ring.points, { stroke: GRID, width: 0.2 }));
    geo.axes.forEach((axis) => doc.line(cx, cy, axis.x, axis.y, { stroke: GRID, width: 0.2 }));
    doc.path(geo.polygon, { fill: LIGHT, stroke: ACCENT, width: 0.6 });
    geo.polygon.forEach((p) => doc.circle(p.x, p.y, 0.8, { fill: ACCENT, stroke: null }));
    geo.rings.slice(1).forEach((ring) => doc.text(ring.points[0].x + 1, ring.points[0].y + 1, String(ring.grade), { size: 6, color: GRAY }));
    geo.axes.forEach((axis, i) => {
      const cos = Math.cos(axis.angle);
      const sin = Math.sin(axis.angle);
      const align = cos > 0.3 ? "left" : cos < -0.3 ? "right" : "center";
      const dx = align === "left" ? 2 : align === "right" ? -2 : 0;
      const dy = sin < -0.3 ? -2 : sin > 0.3 ? 4.5 : 1.2;
      doc.text(axis.x + dx, axis.y + dy, areas[i].title, { size: 8, bold: true, align });
    });
    const tx = MARGIN + 100;
    let ty = ctx.y + 12;
    doc.text(tx, ty, "Bereich", { size: 9, bold: true });
    doc.text(tx + 52, ty, "Anteil", { size: 9, bold: true, align: "right" });
    doc.text(tx + CONTENT_W - 100, ty, "Note", { size: 9, bold: true, align: "right" });
    doc.line(tx, ty + 1.5, MARGIN + CONTENT_W, ty + 1.5, { stroke: GRID, width: 0.3 });
    for (const area of areas) {
      ty += 6.5;
      doc.text(tx, ty, area.title, { size: 10 });
      doc.text(tx + 52, ty, area.weight + " %", { size: 10, color: GRAY, align: "right" });
      doc.text(tx + CONTENT_W - 100, ty, G.formatMean(ev.areas[area.id].grade), { size: 10, bold: true, align: "right" });
    }
    ctx.y = cy + 31;
  }

  /**
   * Stärken einer Kernkompetenz als Text-Läufe: "Stärken: A · B · C".
   * Stärke = Anzeichen mit G.isStrength; die Fettung der Schlüsselwörter
   * bleibt erhalten, der Schlusspunkt jedes Anzeichens entfällt.
   * @returns {Array<{t:string,b:boolean}>|null} null, wenn es keine Stärke gibt
   */
  function strengthRuns(core, project) {
    const strengths = core.indicators.filter((ind) => G.isStrength(project.ind[ind.id]));
    if (!strengths.length) return null;
    const runs = [{ t: "Stärken: ", b: true }];
    strengths.forEach((ind, i) => {
      if (i) runs.push({ t: " · ", b: false });
      const last = ind.runs.length - 1;
      // Nur einen einzelnen Schlusspunkt entfernen, Auslassungspunkte ("...") bleiben.
      ind.runs.forEach((run, j) => runs.push({ t: j === last ? run.t.replace(/(?<!\.)\.\s*$/, "") : run.t, b: run.b }));
    });
    return runs;
  }

  /**
   * Detailteil eines Bereichs (Maßstab ctx.s) – bewusst ohne eigene
   * Überschrift mit Note und Anteil (stehen schon in der Übersichtstabelle):
   * Bereichsname klein in der linken Randspalte, rechts Kernkompetenz + Note
   * und ihre Stärken. Bereiche trennt nur eine dünne Linie.
   */
  function drawArea(ctx, area, project, ev) {
    const { doc, s } = ctx;
    const x = MARGIN + LABEL_W;
    const width = CONTENT_W - LABEL_W;
    area.cores.forEach((core, coreIndex) => {
      if (coreIndex === 0) {
        doc.line(MARGIN, ctx.y - 4 * s, MARGIN + CONTENT_W, ctx.y - 4 * s, { stroke: GRID, width: 0.2 });
        doc.text(MARGIN, ctx.y, area.title, { size: 8.5 * s, bold: true, color: ACCENT });
      }
      doc.wrapRuns([{ t: core.text, b: true }], width - 16, 10 * s).forEach((lineRuns, i) => {
        doc.drawRunLine(x, ctx.y, lineRuns, 10 * s);
        if (i === 0) doc.text(MARGIN + CONTENT_W, ctx.y, "Note " + G.formatGrade(ev.cores[core.id].grade), { size: 10 * s, bold: true, align: "right" });
        ctx.y += LINE_H * s;
      });
      const strengths = strengthRuns(core, project);
      const note = (project.notes[core.id] || "").trim();
      const blocks = [strengths, note ? [{ t: note, b: false }] : null].filter(Boolean);
      blocks.forEach((runs) => doc.wrapRuns(runs, width, 9 * s).forEach((lineRuns) => {
        doc.drawRunLine(x, ctx.y, lineRuns, 9 * s, TEXT_DARK);
        ctx.y += 4.2 * s;
      }));
      ctx.y += 1.5 * s;
    });
    ctx.y += 3 * s;
  }

  /** Arbeitsprozess-Abschnitt (Maßstab ctx.s), rein beschreibend; entfällt ohne Angaben. */
  function drawProcess(ctx, project) {
    const { doc, s } = ctx;
    const paragraphs = PB.processText.paragraphs(project);
    if (!paragraphs.length) return;
    ctx.y += 2 * s;
    doc.rect(MARGIN, ctx.y - 4.5 * s, CONTENT_W, 7 * s, { fill: LIGHT, stroke: null });
    doc.text(MARGIN + 2, ctx.y, "Arbeitsprozess", { size: 11 * s, bold: true, color: ACCENT });
    // Hinweis rechts in derselben Zeile statt eigener Zeile (Platz).
    doc.text(MARGIN + CONTENT_W - 2, ctx.y, PB.process.intro, { size: 8 * s, color: GRAY, align: "right" });
    ctx.y += 6 * s;
    for (const paragraph of paragraphs) {
      const runs = [{ t: paragraph.title + ": ", b: true }, { t: paragraph.text, b: false }];
      doc.wrapRuns(runs, CONTENT_W - 4, PROCESS_SIZE * s).forEach((lineRuns) => {
        doc.drawRunLine(MARGIN + 2, ctx.y, lineRuns, PROCESS_SIZE * s);
        ctx.y += PROCESS_LINE_H * s;
      });
      ctx.y += 1 * s;
    }
  }

  /**
   * Zeichnet Seite 1 (Bewertung) mit Maßstab `s` auf die aktuelle Seite von `doc`.
   * @returns {{bottom:number, limit:number}} `bottom` = Unterkante des
   *   Inhalts, `limit` = erlaubte Unterkante (BOTTOM, mit Bonus-Fußzeile
   *   knapp über deren Linie)
   */
  function drawFirstPage(doc, project, ev, s, options) {
    const ctx = { doc, y: MARGIN, s };
    drawHeader(ctx, project, ev, options);
    drawOverview(ctx, ev);
    ctx.y += 4;
    PB.catalog.areas.forEach((area) => drawArea(ctx, area, project, ev));
    drawProcess(ctx, project);
    const limit = hasBonus(ev, options) ? drawBonusFooter(doc) - 3 : BOTTOM;
    return { bottom: ctx.y, limit };
  }

  /**
   * Größter Maßstab (1, 1 − SCALE_STEP, … MIN_SCALE), bei dem EINE Seite
   * passt. Probiert auf Wegwerf-Dokumenten, damit jede Seite unabhängig
   * eingepasst wird (lange Listen auf Seite 2 verkleinern Seite 1 nicht).
   * @param {(doc:object, s:number) => {bottom:number, limit:number}} draw
   *   zeichnet die Seite auf die aktuelle Seite von `doc`
   * @returns {{scale:number, fits:boolean}} passt nichts, der kleinste Maßstab mit fits = false
   */
  function fitScale(draw) {
    let last = 1;
    for (let s = 1; s >= MIN_SCALE - 1e-9; s -= SCALE_STEP) {
      const doc = PB.pdf.create();
      doc.addPage();
      const { bottom, limit } = draw(doc, s);
      if (bottom <= limit) return { scale: s, fits: true };
      last = s;
    }
    return { scale: last, fits: false };
  }

  /**
   * Rückmelde-PDF eines Projekts: Seite 1 immer, Seite 2 (Stärken /
   * nächste Schritte, PB.feedback) nur, wenn dort ein Punkt steht. Jede
   * Seite bekommt ihren eigenen größten passenden Maßstab.
   * @param {object} project
   * @param {{bonus?:boolean}} [options] siehe buildReport
   * @returns {{doc, scale:number, bottom:number, fits:boolean, pages:number, feedbackScale:number|null}}
   *   `scale`/`bottom` gelten für Seite 1, `fits` für alle Seiten
   */
  function fit(project, options = {}) {
    const ev = PB.evaluate(project);
    const drawFirst = (doc, s) => drawFirstPage(doc, project, ev, s, options);
    const drawSecond = (doc, s) => PB.feedback.drawPage(doc, project, s);
    const first = fitScale(drawFirst);
    const second = PB.feedback.hasItems(project) ? fitScale(drawSecond) : null;
    const doc = PB.pdf.create();
    doc.addPage();
    const { bottom } = drawFirst(doc, first.scale);
    if (second) {
      doc.addPage();
      drawSecond(doc, second.scale);
    }
    return { doc, scale: first.scale, bottom, fits: first.fits && (!second || second.fits),
      pages: second ? 2 : 1, feedbackScale: second ? second.scale : null };
  }

  /**
   * Komplette PDF eines Projekts (eine Seite, mit Listen zwei) als Uint8Array.
   * @param {object} project
   * @param {{bonus?:boolean}} [options] `bonus`: Projektnote eine Stufe
   *   schlechter plus "+ 1 Bonuspunkt" und Erklärung (Sammelexport-Option)
   */
  function buildReport(project, options = {}) {
    return fit(project, options).doc.output();
  }

  PB.report = { buildReport, fit };
})(window.PB = window.PB || {});
