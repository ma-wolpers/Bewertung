/**
 * Baut aus den angekreuzten Arbeitsprozess-Bausteinen den Rückmeldetext.
 *
 * Pro Dimension (arbeitsprozess.json): Satz der gewählten Stufe, danach die
 * mit + markierten Beobachtungen (Satz `plus`), dann die mit − markierten
 * (Satz `minus`), jeweils in Dateireihenfolge. Dimensionen ohne Stufe und ohne
 * Beobachtung entfallen. Es muss kein Wort getippt werden.
 */
(function (PB) {
  "use strict";

  /**
   * Absätze je Dimension.
   * @returns {{title:string, text:string}[]}
   */
  function paragraphs(project) {
    const result = [];
    for (const dim of PB.process.dimensions) {
      const level = project.proc[dim.id];
      const marked = (sign) => dim.observations.filter((obs) => project.obs[dim.id + "." + obs.id] === sign);
      const sentences = [
        ...(level ? [dim.levels[level - 1]] : []),
        ...marked(1).map((obs) => obs.plus),
        ...marked(-1).map((obs) => obs.minus),
      ];
      if (sentences.length) result.push({ title: dim.title, text: sentences.join(" ") });
    }
    return result;
  }

  /** Gesamter Text als ein Fließtext (für Vorschau und CSV). */
  function fullText(project) {
    return paragraphs(project).map((p) => p.text).join(" ");
  }

  PB.processText = { paragraphs, fullText };
})(window.PB = window.PB || {});
