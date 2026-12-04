/**
 * Zustand: eingebettete Daten (Katalog, Arbeitsprozess), Projektliste,
 * aktuelles Projekt und Zwischenspeicher im Browser (localStorage).
 *
 * Ein Projekt ist ein schlichtes Objekt:
 *   { id, name, members,
 *     ind:   { "B1.K1.A2": 3 },      // Anzeichen-Stufen 1…4 (fehlend = offen)
 *     cores: { "B1.K1": 2 },         // nur MANUELLE Noten; fehlend = Vorschlag gilt
 *     notes: { "B1.K1": "…" },       // Freitext je Kernkompetenz (PDF: unter den Stärken)
 *     proc:  { "selbst": 4 },        // Arbeitsprozess-Stufen (nur für den Text)
 *     obs:   { "selbst.fragen": 1, "orga.zeit": -1 },  // +1 positiv, −1 negativ, fehlend = nicht erwähnt
 *     feedback: { "staerken": "…\n…" } }  // Rohtext je Liste von Seite 2, ein Punkt je Zeile (feedback.js)
 *
 * Neben den Projekten steht `feedbackTitle`: die Überschrift von Seite 2,
 * EINE für alle Projekte (leer = feedback.DEFAULT_TITLE). Sie wird mit den
 * Projekten zwischengespeichert und steht in jeder CSV-Zeile (Spalte FB-Titel).
 *
 * Altformat (bis 2026-11-22): obs waren einzelne Häkchen `{ "selbst.gewartet": true }`.
 * `migrateObs` überträgt sie über die `legacy`-Angaben in arbeitsprozess.json
 * (alte ID → Paar + Vorzeichen) – für Zwischenspeicher und CSV-Import gleichermaßen.
 *
 * Komfort-Schalter (Spalte, Bonus-Variante) laufen über readPref/writePref.
 *
 * localStorage ist nur Komfort (überlebt Neuladen); die dauerhafte Sicherung
 * ist der CSV-Export. Zugriffe sind abgesichert, weil der Speicher in
 * manchen Browsermodi fehlt.
 */
(function (PB) {
  "use strict";

  PB.catalog = JSON.parse(document.getElementById("catalog-data").textContent);
  PB.process = JSON.parse(document.getElementById("process-data").textContent);

  const STORAGE_KEY = "projektbewertung:" + PB.catalog.source;
  const listeners = [];
  const state = { projects: [], current: -1, feedbackTitle: "" };

  /** Alle Kernkompetenzen in Katalogreihenfolge, je mit ihrem Bereich. */
  function allCores() {
    return PB.catalog.areas.flatMap((area) => area.cores.map((core) => ({ area, core })));
  }

  /** Leeres Projekt mit eindeutiger ID. */
  function blankProject() {
    return {
      id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: "", members: "", ind: {}, cores: {}, notes: {}, proc: {}, obs: {}, feedback: {},
    };
  }

  /** Alte Häkchen-Schlüssel → {key, sign} des neuen Paars (aus arbeitsprozess.json). */
  const LEGACY_OBS = new Map(PB.process.dimensions.flatMap((dim) => dim.observations.flatMap((obs) =>
    Object.entries(obs.legacy || {}).map(([oldId, sign]) => [`${dim.id}.${oldId}`, { key: `${dim.id}.${obs.id}`, sign }]))));

  /**
   * Überträgt Altformat-Häkchen (Wert `true`) auf ±1-Paare; neue Werte bleiben.
   * Unbekannte Altschlüssel entfallen. Ein ausdrücklicher neuer Wert hat Vorrang.
   */
  function migrateObs(obs) {
    const result = {};
    const legacy = [];
    for (const [key, value] of Object.entries(obs || {})) {
      if (value === 1 || value === -1) result[key] = value;
      else if (value === true && LEGACY_OBS.has(key)) legacy.push(LEGACY_OBS.get(key));
    }
    legacy.forEach(({ key, sign }) => { if (!(key in result)) result[key] = sign; });
    return result;
  }

  /** Projekt aus Speicher/Import vervollständigen und ins aktuelle Format bringen. */
  function normalize(project) {
    const result = Object.assign(blankProject(), project);
    result.obs = migrateObs(result.obs);
    return result;
  }

  /** Anzeigename eines Projekts (Ersatztext, solange kein Name eingetragen ist). */
  function displayName(project) {
    return project.name || "Projekt ohne Namen";
  }

  /** Meldet allen Beobachtern eine Änderung und speichert zwischen. */
  function changed(kind) {
    persist();
    listeners.forEach((fn) => fn(kind || "value"));
  }

  /** Schreibt den Zustand in den Browser-Zwischenspeicher (Fehler werden ignoriert). */
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      /* privater Modus o. Ä.: CSV bleibt die Sicherung */
    }
  }

  /**
   * Liest eine Komfort-Einstellung (z. B. Spalte ausgeblendet, Bonus-Variante)
   * aus dem Browser. Eine Quelle für alle solchen Schalter, abgesichert wie
   * persist(): ohne Speicher gilt `fallback`.
   * @param {string} key vollständiger Schlüssel, z. B. "projektbewertung:zip-bonus"
   * @param {string|null} fallback Wert, wenn nichts gespeichert oder kein Speicher da ist
   * @returns {string|null}
   */
  function readPref(key, fallback) {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? fallback : saved;
    } catch (error) {
      return fallback;
    }
  }

  /** Speichert eine Komfort-Einstellung; ohne Speicher gilt sie nur bis zum Neuladen. */
  function writePref(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      /* privater Modus o. Ä. */
    }
  }

  /**
   * Lädt den Zwischenspeicher; ohne gültige Daten startet ein leeres Projekt.
   * Die Seite-2-Überschrift wird auch übernommen, wenn keine Projekte gespeichert sind.
   */
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved.feedbackTitle === "string") state.feedbackTitle = saved.feedbackTitle;
      if (saved && Array.isArray(saved.projects) && saved.projects.length) {
        state.projects = saved.projects.map(normalize);
        state.current = Math.min(Math.max(0, saved.current | 0), state.projects.length - 1);
        return;
      }
    } catch (error) {
      /* defekter Speicher: neu anfangen */
    }
    state.projects = [blankProject()];
    state.current = 0;
  }

  /** Aktuelles Projekt (nie undefined, solange restore() lief). */
  function current() {
    return state.projects[state.current];
  }

  /** Wechselt zum Projekt mit Index `index` (wird begrenzt). */
  function select(index) {
    const next = Math.min(Math.max(0, index), state.projects.length - 1);
    if (next === state.current) return;
    state.current = next;
    changed("select");
  }

  /** Legt ein neues Projekt an und wählt es aus. */
  function addProject() {
    state.projects.push(blankProject());
    state.current = state.projects.length - 1;
    changed("list");
  }

  /** Entfernt ein Projekt; die Liste bleibt nie leer. */
  function removeProject(index) {
    state.projects.splice(index, 1);
    if (!state.projects.length) state.projects.push(blankProject());
    state.current = Math.min(state.current, state.projects.length - 1);
    changed("list");
  }

  /**
   * Ersetzt alle Projekte (CSV-Import).
   * @param {object[]} projects neue Projekte (leer = ein leeres Projekt)
   * @param {string} [feedbackTitle] Seite-2-Überschrift aus der CSV; leer
   *   oder fehlend (alte CSV ohne Spalte) = bisherige Überschrift behalten
   */
  function replaceProjects(projects, feedbackTitle) {
    if (feedbackTitle) state.feedbackTitle = feedbackTitle;
    state.projects = projects.length ? projects.map(normalize) : [blankProject()];
    state.current = 0;
    changed("list");
  }

  /**
   * Ändert ein Feld des aktuellen Projekts.
   * @param {string} bucket "name" | "members" | "ind" | "cores" | "notes" | "proc" | "obs" | "feedback"
   * @param {string|null} key Schlüssel innerhalb des Buckets (bei Textfeldern null)
   * @param {*} value null/undefined/false/0/"" löscht den Eintrag
   */
  function update(bucket, key, value) {
    const project = current();
    if (key === null) {
      project[bucket] = value;
    } else if (value === null || value === undefined || value === false || value === 0 || value === "") {
      delete project[bucket][key];
    } else {
      project[bucket][key] = value;
    }
    changed("value");
  }

  /**
   * Setzt die Überschrift von Seite 2 – gilt für alle Projekte, daher kein
   * Projektfeld und kein `update()`. Wird wie jede Änderung zwischengespeichert.
   * @param {string} text eingegebener Text (ungekürzt; leer = Standardüberschrift)
   */
  function setFeedbackTitle(text) {
    state.feedbackTitle = text;
    changed("value");
  }

  /** Registriert einen Beobachter `fn(kind)` mit kind ∈ value | select | list. */
  function onChange(fn) {
    listeners.push(fn);
  }

  PB.state = {
    state, allCores, blankProject, restore, current, select, addProject, removeProject,
    replaceProjects, update, setFeedbackTitle, onChange, normalize, displayName, readPref, writePref,
    legacyObsKeys: () => Array.from(LEGACY_OBS.keys()),
  };
})(window.PB = window.PB || {});
