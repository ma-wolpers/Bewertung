/**
 * Berechnet für ein Projekt alle Noten aus den Eingaben.
 *
 * - Kernkompetenz: manuelle (ganze) Note, sonst Vorschlag 5 − D aus ihren
 *   Anzeichen (PB.grades.suggest).
 * - Bereich: Mittel seiner Kernkompetenzen (alle zählen gleich), ungerundet.
 * - Projekt: nach Katalog-Gewichtung gewichtetes Mittel der Bereiche;
 *   nur diese Gesamtnote wird mit Tendenz (+/−) angezeigt.
 * - Arbeitsprozess: eigene Kommanote 1,0 … 5,0 (PB.grades.processGrade),
 *   NICHT Teil der Projektnote; angezeigt nur im Browser und in der
 *   Gesamt-PDF, nicht in den Einzel-PDFs für die Gruppen.
 *
 * "complete" ist false, solange etwas fehlt; die Note ist dann vorläufig
 * (Mittel über das Vorhandene, Gewichte neu normiert).
 */
(function (PB) {
  "use strict";

  const { suggest, mean } = PB.grades;

  /** Vorschlag + effektive Note einer Kernkompetenz. */
  function evaluateCore(project, core) {
    const levels = core.indicators.map((ind) => project.ind[ind.id]).filter(Boolean);
    const suggestion = suggest(levels);
    const manual = project.cores[core.id];
    const hasManual = typeof manual === "number";
    return {
      suggestion,
      manual: hasManual,
      grade: hasManual ? manual : suggestion ? suggestion.grade : null,
      rated: levels.length,
    };
  }

  /** Bereichsnote = Mittel der vorhandenen Kernkompetenz-Noten. */
  function evaluateArea(cores) {
    const grades = cores.map((c) => c.grade).filter((g) => g !== null);
    return { grade: mean(grades), complete: grades.length === cores.length };
  }

  /** Gewichtetes Mittel über Bereiche mit Note. */
  function weightedTotal(areas) {
    let sum = 0;
    let weight = 0;
    let complete = true;
    for (const { area, result } of areas) {
      if (result.grade === null) {
        complete = false;
        continue;
      }
      complete = complete && result.complete;
      sum += result.grade * area.weight;
      weight += area.weight;
    }
    return { grade: weight ? sum / weight : null, complete: complete && weight > 0 };
  }

  /** Arbeitsprozess-Note; vollständig, wenn jede Dimension eine Stufe hat. */
  function evaluateProcess(project) {
    const dims = PB.process.dimensions.map((dim) => ({
      level: project.proc[dim.id] || null,
      signs: dim.observations.map((obs) => project.obs[dim.id + "." + obs.id]).filter((v) => v === 1 || v === -1),
    }));
    return { grade: PB.grades.processGrade(dims), complete: dims.every((d) => d.level) };
  }

  /**
   * Alle Ergebnisse eines Projekts.
   * @returns {{cores:Object, areas:Object, total:Object, process:{grade, complete}, progress:{done:number, all:number}}}
   */
  function evaluate(project) {
    const cores = {};
    const areas = {};
    const areaResults = [];
    let done = 0;
    let all = 0;
    for (const area of PB.catalog.areas) {
      const results = area.cores.map((core) => (cores[core.id] = evaluateCore(project, core)));
      areas[area.id] = evaluateArea(results);
      areaResults.push({ area, result: areas[area.id] });
      all += results.length;
      done += results.filter((r) => r.grade !== null).length;
    }
    return { cores, areas, total: weightedTotal(areaResults), process: evaluateProcess(project), progress: { done, all } };
  }

  PB.evaluate = evaluate;
})(window.PB = window.PB || {});
