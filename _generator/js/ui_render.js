/**
 * Baut den Bewertungsbogen einmalig aus Katalog + Arbeitsprozess-Daten und
 * aktualisiert danach nur noch Werte (refresh), z. B. beim Projektwechsel.
 *
 * Jede bedienbare Stelle ist ein "Stop" (Klasse `stop`) mit
 *   data-kind: text | note | ind | core | proc | obs | list
 *   data-key:  Katalog-/Daten-ID (bei text: "name" oder "members", bei list: feedback.LISTS-ID)
 * Die DOM-Reihenfolge der Stops ist die Reihenfolge für ↑/↓: erst die
 * Anzeichen, dann die Note der Kernkompetenz, dann ihr Freitext (note);
 * am Ende die beiden Listen für Seite 2 (list, mehrzeilig).
 * Die Seite-2-Überschrift (#feedback-title) gilt für alle Projekte und ist
 * deshalb kein Stop (Bild ↑/↓ „gleiche Stelle“ betrifft nur Projektfelder).
 */
(function (PB) {
  "use strict";

  const G = PB.grades;

  /** Stop-Art → Feld im Projekt (die eine Zuordnung, auch für ui_keys). */
  const BUCKET = { text: null, note: "notes", ind: "ind", core: "cores", proc: "proc", obs: "obs", list: "feedback" };
  /** Stop-Arten, die Eingabefelder sind (Tasten gehen an den Text). */
  const TEXT_KINDS = new Set(["text", "note", "list"]);
  /**
   * Freitext-Stops: Automatisches Weiterspringen nach einer Ziffer überspringt
   * sie (die nächste Ziffer soll kein Text werden), der Fokus setzt den Cursor
   * ans Ende (ergänzen statt überschreiben).
   */
  const FREE_TEXT_KINDS = new Set(["note", "list"]);
  /** Chips einer Beobachtung: − links, + rechts (passend zu ← / →); `sentence` = Feld in arbeitsprozess.json. */
  const SIGN_CHIPS = [{ value: -1, text: "−", sentence: "minus" }, { value: 1, text: "+", sentence: "plus" }];

  /** Kleiner DOM-Helfer: el("div.row.stop", {data-kind: …}, kinder…). */
  function el(spec, attrs, ...children) {
    const [tag, ...classes] = spec.split(".");
    const node = document.createElement(tag);
    if (classes.length) node.className = classes.join(" ");
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    children.flat().forEach((c) => node.append(c instanceof Node ? c : document.createTextNode(c)));
    return node;
  }

  /** Text-Läufe [{t,b}] als Knoten (fett als <b>). */
  function runsNodes(runs) {
    return runs.map((run) => (run.b ? el("b", {}, run.t) : document.createTextNode(run.t)));
  }

  /** Bedienbare Zeile: Aussage links, Chips rechts (Wert in data-value). */
  function chipRow(kind, key, label, extraClass, chips) {
    return el(`div.row.stop.${extraClass}`, { tabindex: "0", "data-kind": kind, "data-key": key },
      el("span.statement", {}, label), el("span.chips", {}, chips));
  }

  /** Stufenzeile (Anzeichen oder Arbeitsprozess-Dimension) mit Chips 1–4. */
  function levelRow(kind, key, label, extraClass) {
    return chipRow(kind, key, label, extraClass, G.LEVELS.map((lv) =>
      el("span.chip", { "data-value": lv.value, title: lv.label }, el("span.num", {}, String(lv.value)), lv.short)));
  }

  /** Beobachtungszeile mit − / +; jeder Chip zeigt als Tooltip den Satz, den er in den Text bringt. */
  function observationRow(dim, obs) {
    const chips = SIGN_CHIPS.map((c) => el("span.chip.sign", { "data-value": c.value, title: obs[c.sentence] }, c.text));
    return chipRow("obs", dim.id + "." + obs.id, obs.label, "observation", chips);
  }

  /** Freitext zu einer Kernkompetenz (erscheint im PDF unter den Stärken). */
  function noteInput(core) {
    return el("input.stop.core-note", { type: "text", "data-kind": "note", "data-key": core.id, autocomplete: "off",
      placeholder: "Freitext (optional) – steht im PDF unter den Stärken" });
  }

  /** Notenzeile mit Chips 1–6, Anzeige und Vorschlag. */
  function gradeRow(kind, key, label) {
    const chips = G.GRADE_STEPS.map((g) => el("span.chip", { "data-value": g }, String(g)));
    return el("div.row.grade.stop", { tabindex: "0", "data-kind": kind, "data-key": key },
      el("span.label.statement", {}, label), el("span.suggestion"), el("span.grade-value"), el("span.chips", {}, chips));
  }

  /** Karte mit Projektname und Beteiligten. */
  function projectCard() {
    const input = (key, placeholder) => el("input.stop", { type: "text", "data-kind": "text", "data-key": key, placeholder, autocomplete: "off" });
    return el("section.card", {}, el("h2", {}, "Projekt"),
      el("div.fields", {}, el("label", {}, "Projektname"), input("name", "z. B. Space Escape"),
        el("label", {}, "Beteiligte"), input("members", "Namen, durch Komma getrennt")));
  }

  /** Karte eines Bewertungsbereichs. */
  function areaCard(area, index) {
    const head = el("h2", {}, `${index + 1}. ${area.title}`,
      el("span.area-meta", {}, `${area.weight} %`, el("span.area-grade", { "data-area": area.id })));
    const cores = area.cores.map((core) => el("div.core", {},
      el("div.core-title", {}, core.text),
      core.indicators.map((ind) => levelRow("ind", ind.id, runsNodes(ind.runs), "indicator")),
      gradeRow("core", core.id, area.cores.length > 1 ? "Note dieser Kernkompetenz" : "Note"),
      noteInput(core)));
    return el("section.card", {}, head, area.note ? el("p.note", {}, area.note) : "", cores);
  }

  /** Arbeitsprozess-Note als Text („2,3“, ggf. vorläufig) – Browser und Seitenleiste. */
  function processGradeText(result) {
    if (result.grade === null) return "–";
    return G.formatDecimal(result.grade) + (result.complete ? "" : " (vorläufig)");
  }

  /** Karte Arbeitsprozess: Stufen, ±-Beobachtungen, Textvorschau; eigene Note (nicht in Einzel-PDFs). */
  function processCard() {
    const dims = PB.process.dimensions.map((dim) => el("div.dim", {},
      levelRow("proc", dim.id, dim.title, "dimension"),
      el("div.level-hint", { "data-hint": dim.id }),
      el("div.obs", {}, dim.observations.map((obs) => observationRow(dim, obs)))));
    const meta = el("span.area-meta", { title: "Nicht Teil der Projektnote; steht nur in der Übersichts-PDF, nicht in den PDFs für die Gruppen" },
      "eigene Note, nicht in den Gruppen-PDFs", el("span.area-grade", { id: "process-grade" }));
    return el("section.card", {}, el("h2", {}, "Arbeitsprozess", meta),
      dims, el("div.preview", { id: "process-preview" }));
  }

  /**
   * Karte Seite 2: Überschrift (eine für alle Projekte, kein Stop) und je
   * Liste aus PB.feedback.LISTS ein mehrzeiliges Feld – ein Punkt je Zeile.
   * Ohne Punkt in beiden Listen hat die PDF dieses Projekts keine Seite 2.
   */
  function feedbackCard() {
    const meta = el("span.area-meta", {}, "nur im PDF, wenn eine Liste etwas enthält");
    const titleRow = el("div.fields", {}, el("label", { for: "feedback-title" }, "Überschrift (alle)"),
      el("input", { type: "text", id: "feedback-title", autocomplete: "off",
        placeholder: PB.feedback.DEFAULT_TITLE, title: "Gilt für alle Projekte" }));
    const lists = PB.feedback.LISTS.map((list) => el("div.feedback-block", {},
      el("label.feedback-label", { for: "fb-" + list.id }, list.title),
      el("textarea.stop.feedback-list", { id: "fb-" + list.id, rows: "4", "data-kind": "list", "data-key": list.id,
        placeholder: "Ein Punkt je Zeile (Enter = neuer Punkt, ↓ in der letzten Zeile = weiter)" })));
    return el("section.card", {}, el("h2", {}, "Seite 2: Stärken und nächste Schritte", meta), titleRow, lists);
  }

  /** Baut den ganzen Bogen in <main id="form">. */
  function build() {
    const form = document.getElementById("form");
    form.replaceChildren(projectCard(), ...PB.catalog.areas.map(areaCard), processCard(), feedbackCard());
  }

  /** Alle Stops in Navigationsreihenfolge. */
  function stops() {
    return Array.from(document.querySelectorAll("#form .stop"));
  }

  /** Aktueller Wert eines Stops aus dem aktuellen Projekt. */
  function valueOf(stop) {
    const project = PB.state.current();
    const { kind, key } = stop.dataset;
    return kind === "text" ? project[key] : project[BUCKET[kind]][key];
  }

  /** Setzt die Chip-Markierung einer Zeile. */
  function markChips(stop, onValue, suggestedValue) {
    stop.querySelectorAll(".chip").forEach((chip) => {
      const v = Number(chip.dataset.value);
      chip.classList.toggle("on", v === onValue);
      chip.classList.toggle("suggested", onValue == null && v === suggestedValue);
    });
  }

  /** Text des Vorschlags für eine Notenzeile. */
  function suggestionText(result) {
    if (!result.suggestion) return "noch nichts bewertet";
    const avg = G.formatDecimal(5 - result.suggestion.raw);
    return `Vorschlag ${result.suggestion.grade} (Ø ${avg} aus ${result.suggestion.used})${result.manual ? " · ⌫ zurück" : ""}`;
  }

  /** Aktualisiert eine Notenzeile aus einem Ergebnis {grade, manual, suggestion}. */
  function refreshGrade(stop, result) {
    const value = stop.querySelector(".grade-value");
    value.textContent = G.formatGrade(result.grade);
    value.classList.toggle("is-suggestion", !result.manual);
    stop.querySelector(".suggestion").textContent = suggestionText(result);
    markChips(stop, result.manual ? result.grade : null, result.suggestion ? result.suggestion.grade : null);
  }

  /** Überträgt alle Werte des aktuellen Projekts in den Bogen. */
  function refresh() {
    const project = PB.state.current();
    const ev = PB.evaluate(project);
    for (const stop of stops()) {
      const { kind, key } = stop.dataset;
      if (TEXT_KINDS.has(kind)) {
        const value = valueOf(stop) || "";
        if (stop.value !== value) stop.value = value;
      } else if (kind === "ind" || kind === "proc" || kind === "obs") {
        markChips(stop, valueOf(stop) || null, null);
      } else if (kind === "core") {
        refreshGrade(stop, ev.cores[key]);
      }
    }
    document.querySelectorAll("[data-area]").forEach((node) => {
      node.textContent = "Note " + G.formatMean(ev.areas[node.dataset.area].grade);
    });
    PB.process.dimensions.forEach((dim) => {
      const level = project.proc[dim.id];
      document.querySelector(`[data-hint="${dim.id}"]`).textContent = level ? dim.levels[level - 1] : "";
    });
    document.getElementById("process-preview").textContent = PB.processText.fullText(project);
    document.getElementById("process-grade").textContent = "Note " + processGradeText(ev.process);
    const title = document.getElementById("feedback-title");
    if (title.value !== PB.state.state.feedbackTitle) title.value = PB.state.state.feedbackTitle;
    PB.sidebar.render(ev);
  }

  PB.ui = { BUCKET, TEXT_KINDS, FREE_TEXT_KINDS, el, build, stops, valueOf, refresh, processGradeText };
})(window.PB = window.PB || {});
