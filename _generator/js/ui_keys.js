/**
 * Bedienung: Aktionen auf Stops (setzen, schrittweise ändern, leeren) und
 * die Tastatur-/Mauszuordnung. Klick und Taste rufen dieselben Aktionen.
 *
 * Ein Navigationsmodell für den ganzen Bogen:
 *   ↑ / ↓ / Enter   vorheriger / nächster Stop (auch aus Textfeldern)
 *   ← / →           Wert ändern (Stufe, ganze Note; Beobachtung − / leer / +)
 *   1–4 bzw. 1–6    Wert setzen und weiterspringen
 *   + / −           Beobachtung positiv / negativ und weiterspringen
 *   ⌫ / Entf / 0    Wert leeren (Note: zurück zum Vorschlag)
 *   Leertaste       bei Noten: Vorschlag übernehmen + weiter
 * Automatisches Weiterspringen überspringt Freitextfelder (note, list), damit
 * die nächste Ziffer nicht als Text landet; ↑ / ↓ / Enter erreichen sie.
 * In den mehrzeiligen Listen (list) ist Enter ein neuer Punkt; ↑ / ↓
 * verlassen das Feld erst in der ersten bzw. letzten Zeile.
 *   Bild ↑ / ↓      Projekt wechseln, Fokus bleibt an derselben Stelle
 *   Alt+N neu · Alt+L Spalte aus/ein · Alt+U Übersichts-PDF · Esc Projektliste (blendet sie ggf. ein)
 *   Strg+S/O/P speichern/laden/ZIP
 */
(function (PB) {
  "use strict";

  const G = PB.grades;
  const LEVEL_MAX = G.LEVELS.length;
  const GRADE_KINDS = new Set(["core"]);
  const LEVEL_KINDS = new Set(["ind", "proc"]);
  /** Tasten für Beobachtungen (Haupt- und Ziffernblock liefern dieselben Zeichen). */
  const SIGN_KEYS = { "+": 1, "-": -1, "−": -1 };

  /** Schreibt einen Wert für einen Stop ins aktuelle Projekt (null = leeren). */
  function setValue(stop, value) {
    PB.state.update(PB.ui.BUCKET[stop.dataset.kind], stop.dataset.key, value);
  }

  /** Effektive Note einer Notenzeile (manuell oder Vorschlag). */
  function effectiveGrade(stop) {
    return PB.evaluate(PB.state.current()).cores[stop.dataset.key].grade;
  }

  /** Wert schrittweise ändern; `dir` = +1 (→) oder −1 (←). */
  function change(stop, dir) {
    const kind = stop.dataset.kind;
    if (LEVEL_KINDS.has(kind)) {
      const next = Math.min(LEVEL_MAX, (PB.ui.valueOf(stop) || 0) + dir);
      setValue(stop, next >= 1 ? next : null);
    } else if (GRADE_KINDS.has(kind)) {
      setValue(stop, G.stepGrade(effectiveGrade(stop), dir));
    } else if (kind === "obs") {
      const next = Math.max(-1, Math.min(1, (PB.ui.valueOf(stop) || 0) + dir));
      setValue(stop, next || null);
    }
  }

  /** Fokus auf Stop Nummer `index` (begrenzt), sanft ins Bild scrollen. */
  function focusStop(index) {
    const all = PB.ui.stops();
    const target = all[Math.max(0, Math.min(all.length - 1, index))];
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest" });
    // Name/Beteiligte: markieren (Überschreiben); Freitext/Listen: Cursor ans Ende (Ergänzen).
    if (PB.ui.FREE_TEXT_KINDS.has(target.dataset.kind)) target.setSelectionRange(target.value.length, target.value.length);
    else if (target.select) target.select();
  }

  /** Relativ zum aktuellen Stop springen. */
  function move(stop, delta) {
    focusStop(PB.ui.stops().indexOf(stop) + delta);
  }

  /**
   * Nach dem Setzen eines Werts weiter – zum nächsten Stop, der kein
   * Freitextfeld ist. Folgen nur noch Freitextfelder (nach der letzten
   * Beobachtung stehen die Listen von Seite 2), bleibt der Fokus stehen,
   * damit die nächste Taste nicht als Text in einer Liste landet.
   */
  function advance(stop) {
    const all = PB.ui.stops();
    const start = all.indexOf(stop);
    const next = all.findIndex((s, i) => i > start && !PB.ui.FREE_TEXT_KINDS.has(s.dataset.kind));
    focusStop(next >= 0 ? next : start);
  }

  /** Projekt wechseln und den Fokus an derselben Bogenstelle halten. */
  function switchProject(delta) {
    const index = PB.ui.stops().indexOf(document.activeElement);
    PB.state.select(PB.state.state.current + delta);
    if (index >= 0) focusStop(index);
  }

  /** Neues Projekt anlegen und ins Namensfeld springen. */
  function addProject() {
    PB.state.addProject();
    focusStop(0);
  }

  /**
   * Verlässt diese Taste ein mehrzeiliges Listenfeld? ↓ nur, wenn nach dem
   * Cursor kein Zeilenumbruch mehr kommt (letzte Zeile), ↑ nur in der ersten
   * Zeile; Enter nie (neuer Punkt). Gezählt werden echte Zeilen, nicht
   * Umbrüche durch die Feldbreite.
   * @param {KeyboardEvent} event
   * @param {HTMLTextAreaElement} area das Listenfeld
   * @returns {boolean} true = Navigation wie bei anderen Stops
   */
  function leavesList(event, area) {
    if (event.key === "ArrowDown") return !area.value.slice(area.selectionEnd).includes("\n");
    if (event.key === "ArrowUp") return !area.value.slice(0, area.selectionStart).includes("\n");
    return false;
  }

  /** Tasten auf einem Stop. @returns {boolean} true = behandelt */
  function handleStopKey(event, stop) {
    const kind = stop.dataset.kind;
    const key = event.key;
    if (kind === "list" && !leavesList(event, stop)) return false;
    if (key === "ArrowDown" || (key === "Enter" && !event.shiftKey)) return move(stop, 1), true;
    if (key === "ArrowUp" || (key === "Enter" && event.shiftKey)) return move(stop, -1), true;
    if (PB.ui.TEXT_KINDS.has(kind)) return false;
    if (key === "ArrowRight" || key === "ArrowLeft") return change(stop, key === "ArrowRight" ? 1 : -1), true;
    if (key === "Backspace" || key === "Delete" || key === "0") return setValue(stop, null), true;
    if (key === " ") {
      if (GRADE_KINDS.has(kind)) { setValue(stop, null); advance(stop); }
      return true;
    }
    if (kind === "obs" && key in SIGN_KEYS) return setValue(stop, SIGN_KEYS[key]), advance(stop), true;
    const digit = /^[1-9]$/.test(key) ? Number(key) : 0;
    const max = LEVEL_KINDS.has(kind) ? LEVEL_MAX : GRADE_KINDS.has(kind) ? 6 : 0;
    if (digit && digit <= max) {
      setValue(stop, digit);
      advance(stop);
      return true;
    }
    return false;
  }

  /** Tasten in der Projektliste. @returns {boolean} true = behandelt */
  function handleListKey(event) {
    const { current, projects } = PB.state.state;
    if (event.key === "ArrowDown") PB.state.select(current + 1);
    else if (event.key === "ArrowUp") PB.state.select(current - 1);
    else if (event.key === "Home") PB.state.select(0);
    else if (event.key === "End") PB.state.select(projects.length - 1);
    else if (event.key === "Enter" || event.key === "ArrowRight") focusStop(0);
    else if (event.key === "Delete") {
      const name = PB.state.displayName(projects[current]);
      if (window.confirm(`„${name}“ wirklich löschen?`)) PB.state.removeProject(current);
    } else return false;
    return true;
  }

  /** Globale Tastenkürzel. @returns {boolean} true = behandelt */
  function handleGlobalKey(event) {
    const k = event.key.toLowerCase();
    if (event.ctrlKey && !event.altKey && k === "s") return PB.app.saveCsv(), true;
    if (event.ctrlKey && !event.altKey && k === "o") return PB.app.openCsv(), true;
    if (event.ctrlKey && !event.altKey && k === "p") return PB.app.saveZip(), true;
    if (event.altKey && !event.ctrlKey && k === "n") return addProject(), true;
    if (event.altKey && !event.ctrlKey && k === "l") return PB.sidebar.toggle(), true;
    if (event.altKey && !event.ctrlKey && k === "u") return PB.app.saveOverview(), true;
    if (event.key === "PageDown" || event.key === "PageUp") return switchProject(event.key === "PageDown" ? 1 : -1), true;
    if (event.key === "Escape") {
      PB.sidebar.toggle(true);
      document.getElementById("project-list").focus();
      return true;
    }
    return false;
  }

  /** Zentraler keydown-Handler. */
  function onKeyDown(event) {
    let handled = handleGlobalKey(event);
    const stop = !handled && event.target.closest && event.target.closest("#form .stop");
    if (stop && !event.ctrlKey && !event.altKey) handled = handleStopKey(event, stop);
    else if (!handled && event.target.id === "project-list") handled = handleListKey(event);
    if (handled) event.preventDefault();
  }

  /** Klicks auf Chips (Stufe, Note, − / +). Klick auf den aktiven Chip leert. */
  function onClick(event) {
    const stop = event.target.closest("#form .stop");
    if (!stop || PB.ui.TEXT_KINDS.has(stop.dataset.kind)) return;
    stop.focus({ preventScroll: true });
    const chip = event.target.closest(".chip");
    if (chip) setValue(stop, chip.classList.contains("on") ? null : Number(chip.dataset.value));
  }

  /**
   * Texteingaben direkt übernehmen: Projektname/Beteiligte (text), Freitext
   * je Kernkompetenz und Listen für Seite 2 (FREE_TEXT_KINDS, Rohtext) sowie
   * die Seite-2-Überschrift, die für alle Projekte gilt.
   */
  function onInput(event) {
    const stop = event.target;
    const kind = stop.dataset && stop.dataset.kind;
    if (stop.id === "feedback-title") PB.state.setFeedbackTitle(stop.value);
    else if (kind === "text") PB.state.update(stop.dataset.key, null, stop.value);
    else if (PB.ui.FREE_TEXT_KINDS.has(kind)) setValue(stop, stop.value);
  }

  /** Handler registrieren. */
  function install() {
    document.addEventListener("keydown", onKeyDown);
    document.getElementById("form").addEventListener("click", onClick);
    document.getElementById("form").addEventListener("input", onInput);
    document.getElementById("btn-add").addEventListener("click", addProject);
  }

  PB.keys = { install, focusStop, switchProject, addProject };
})(window.PB = window.PB || {});
