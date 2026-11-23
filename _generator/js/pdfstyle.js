/**
 * Gemeinsames Erscheinungsbild der PDFs (Einzel-Rückmeldung report.js und
 * Gesamtübersicht overview.js): Seitenränder und Farben an einer Stelle.
 * Farben als [r, g, b] mit Werten 0…1 (Format von pdfwriter.js).
 */
(function (PB) {
  "use strict";

  const MARGIN = 18;

  PB.pdfStyle = {
    MARGIN,
    /** Unterkante des Inhalts (mm); darunter bleibt der Seitenrand frei. */
    BOTTOM: 284,
    CONTENT_W: PB.pdf.PAGE_W - 2 * MARGIN,
    ACCENT: [0.15, 0.35, 0.6],
    LIGHT: [0.84, 0.9, 0.97],
    GRAY: [0.45, 0.45, 0.45],
    GRID: [0.78, 0.78, 0.78],
    TEXT_DARK: [0.2, 0.2, 0.2],
    WHITE: [1, 1, 1],
  };
})(window.PB = window.PB || {});
