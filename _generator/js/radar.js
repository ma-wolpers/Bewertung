/**
 * Geometrie des Spinnennetzes – geteilt von der SVG-Vorschau (UI) und dem
 * PDF (report.js), damit beide exakt gleich aussehen.
 *
 * Achse i zeigt Bereich i; Note 1 liegt außen, Note 6 im Mittelpunkt
 * (Anteil = (6 − Note) / 5). Erste Achse zeigt nach oben, im Uhrzeigersinn.
 * Koordinaten in einem System mit y nach unten (SVG und PDF-Layout in mm).
 */
(function (PB) {
  "use strict";

  /** Notenwert → Anteil des Radius (0 = Mitte, 1 = außen); null → 0. */
  function share(grade) {
    return grade === null || grade === undefined ? 0 : Math.max(0, Math.min(1, (6 - grade) / 5));
  }

  /** Punkt auf Achse `i` von `n` im Abstand `r` um (cx, cy). */
  function point(i, n, r, cx, cy) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), angle };
  }

  /**
   * Komplette Geometrie.
   * @param {(number|null)[]} grades Note je Achse
   * @returns {{axes, rings, polygon}} axes = Außenpunkte mit Winkel,
   *   rings = Polygone für die Noten 1…5 (je {grade, points}), polygon = Werte
   */
  function geometry(grades, cx, cy, radius) {
    const n = grades.length;
    const axes = grades.map((_, i) => point(i, n, radius, cx, cy));
    const rings = [1, 2, 3, 4, 5].map((grade) => ({
      grade,
      points: grades.map((_, i) => point(i, n, radius * share(grade), cx, cy)),
    }));
    const polygon = grades.map((g, i) => point(i, n, radius * share(g), cx, cy));
    return { axes, rings, polygon };
  }

  PB.radar = { geometry, share };
})(window.PB = window.PB || {});
