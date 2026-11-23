/**
 * Notenregeln – die eine Quelle für Stufen, Notenskala und Notenvorschlag.
 *
 * - LEVELS: die vier Erfüllungsstufen (Anzeichen und Arbeitsprozess).
 * - GRADE_STEPS: Einzelnoten sind immer ganze Noten 1 … 6.
 * - Vorschlag: 5 − D, D = Durchschnitt aller gesetzten Stufen
 *   (alle auf 4 → 1, alle auf 1 → 4), auf eine ganze Note gerundet;
 *   ein exaktes ,5 rundet zur besseren Note.
 * - Nur die Gesamtnote trägt eine Tendenz: Sie wird auf die nächste Stufe der
 *   Notenleiter TENDENCY_STEPS gerundet (k+ = k − 0,3, k, k− = k + 0,3);
 *   bei Gleichstand gewinnt die bessere Note.
 * - Stärke: Anzeichen ab Stufe STRENGTH_MIN (Einzel- und Gesamt-PDF).
 * - Arbeitsprozess-Note (eigene Note, 1,0 … 5,0, nur Browser + Gesamt-PDF):
 *   je Dimension gewichtetes Mittel aus Stufe (Gewicht 1, Stufe 1…4 → 0…1)
 *   und markierten Beobachtungen (je Gewicht OBS_WEIGHT, + → 1, − → 0);
 *   die Dimensionen zählen gleich; Note = 5 − 4 · Mittel.
 */
(function (PB) {
  "use strict";

  /** Erfüllungsstufen; `value` ist zugleich die Zahltaste. */
  const LEVELS = [
    { value: 1, short: "nicht", label: "nicht erfüllt" },
    { value: 2, short: "teils", label: "in Teilen erfüllt" },
    { value: 3, short: "großteils", label: "großteils erfüllt" },
    { value: 4, short: "komplett", label: "komplett erfüllt" },
  ];

  /** Ganze Noten für Kernkompetenzen und Arbeitsprozess. */
  const GRADE_STEPS = [1, 2, 3, 4, 5, 6];

  /** Ganze Note als Text, null → "–". */
  function formatGrade(value) {
    return value === null || value === undefined ? "–" : String(value);
  }

  /** Dezimaldarstellung mit Komma und einer Nachkommastelle (CSV, Bereichs-/Gesamtnote). */
  function formatDecimal(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return "";
    return (Math.round(value * 10) / 10).toFixed(1).replace(".", ",");
  }

  /** Bereichsnote (Mittel ganzer Noten): ganzzahlig "2", sonst "2,5"; null → "–". */
  function formatMean(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return "–";
    return Math.abs(value - Math.round(value)) < 0.005 ? String(Math.round(value)) : formatDecimal(value);
  }

  /**
   * Notenleiter der Gesamtnote, von gut nach schlecht:
   * 1, 1-, 2+, 2, 2-, …, 5-, 6+, 6 (Werte 1,0 · 1,3 · 1,7 · 2,0 · 2,3 · …).
   * "1+" und "6-" fehlen, weil eine Gesamtnote nie außerhalb von 1 … 6 liegt.
   */
  const TENDENCY_STEPS = GRADE_STEPS.flatMap((k) => [
    { value: k - 0.3, label: k + "+" },
    { value: k, label: String(k) },
    { value: k + 0.3, label: k + "-" },
  ]).filter((step) => step.value >= 1 && step.value <= 6);

  /** Toleranz für Gleitkomma-Gleichstände (z. B. 2,15 genau zwischen 2,0 und 2,3). */
  const TIE_EPS = 1e-9;

  /**
   * Index der nächsten Stufe in TENDENCY_STEPS. Die Leiter ist aufsteigend
   * (gut → schlecht) sortiert; eine spätere Stufe gewinnt nur, wenn sie
   * echt näher liegt – so bleibt bei Gleichstand die bessere Note stehen.
   * Beispiele: 2,15 → "2", 2,16 → "2-", 2,5 → "2-", 1,85 → "2+".
   * @returns {number|null} null bei fehlendem Wert
   */
  function tendencyIndex(value) {
    if (value === null || value === undefined || Number.isNaN(value)) return null;
    let best = 0;
    TENDENCY_STEPS.forEach((step, i) => {
      if (Math.abs(value - step.value) < Math.abs(value - TENDENCY_STEPS[best].value) - TIE_EPS) best = i;
    });
    return best;
  }

  /**
   * Gesamtnote als Note mit Tendenz ("2-"), nie als Zahl.
   * @param {number|null} value ungerundete Gesamtnote
   * @param {number} [shift=0] Stufen schlechter (1 = Bonus-Variante: 2 → 2-),
   *   begrenzt auf die schlechteste Stufe "6"
   * @returns {string} Note, "–" ohne Wert
   */
  function formatTendency(value, shift = 0) {
    const index = tendencyIndex(value);
    if (index === null) return "–";
    return TENDENCY_STEPS[Math.min(TENDENCY_STEPS.length - 1, index + shift)].label;
  }

  /**
   * Liest eine getippte Einzelnote ("1" … "6").
   * @returns {number|null|undefined} Note, `null` für leer, `undefined` für ungültig.
   */
  function parseGrade(text) {
    const raw = String(text === null || text === undefined ? "" : text).trim();
    if (raw === "") return null;
    return /^[1-6]$/.test(raw) ? Number(raw) : undefined;
  }

  /** Nächste ganze Note in Richtung `dir` (+1 = schlechter, −1 = besser), begrenzt auf 1…6. */
  function stepGrade(value, dir) {
    if (value === null || value === undefined) return dir > 0 ? 1 : 6;
    return Math.min(6, Math.max(1, value + dir));
  }

  /** Arithmetisches Mittel; `null` bei leerer Liste. */
  function mean(values) {
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  }

  /**
   * Notenvorschlag 5 − D aus gesetzten Stufen.
   * @param {number[]} levels Stufen 1…4 (nicht gesetzte vorher herausfiltern)
   * @returns {{grade:number, raw:number, used:number}|null} `raw` = ungerundetes 5 − D
   */
  function suggest(levels) {
    if (!levels.length) return null;
    const raw = 5 - mean(levels);
    // ,5 zur besseren Note: ceil(raw - 0.5) statt round().
    return { grade: Math.max(1, Math.ceil(raw - 0.5)), raw, used: levels.length };
  }

  /** Ab dieser Stufe (3 = großteils erfüllt) gilt ein Anzeichen als Stärke. */
  const STRENGTH_MIN = 3;

  /** Ist diese Stufe eine Stärke? (leer → nein) */
  function isStrength(level) {
    return (level || 0) >= STRENGTH_MIN;
  }

  /** Gewicht einer markierten Beobachtung relativ zur Stufe ihrer Dimension. */
  const OBS_WEIGHT = 1 / 3;

  /**
   * Arbeitsprozess-Note aus Dimensionen [{level, signs}] (level 1…4 oder leer,
   * signs = Liste aus +1/−1). Dimensionen ohne Angaben entfallen.
   * @returns {number|null} 1,0 (alles gut) … 5,0 (alles schlecht)
   */
  function processGrade(dimensions) {
    const scores = dimensions.map(({ level, signs }) => {
      let sum = level ? (level - 1) / 3 : 0;
      let weight = level ? 1 : 0;
      signs.forEach((sign) => { sum += OBS_WEIGHT * (sign > 0 ? 1 : 0); weight += OBS_WEIGHT; });
      return weight ? sum / weight : null;
    }).filter((s) => s !== null);
    return scores.length ? 5 - 4 * mean(scores) : null;
  }

  PB.grades = {
    LEVELS, GRADE_STEPS, TENDENCY_STEPS, STRENGTH_MIN, OBS_WEIGHT, formatGrade, formatDecimal, formatMean, formatTendency,
    parseGrade, stepGrade, suggest, mean, isStrength, processGrade,
  };
})(window.PB = window.PB || {});
