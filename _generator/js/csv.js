/**
 * CSV-Export und -Import (Excel-tauglich: Semikolon, UTF-8 mit BOM, CRLF).
 *
 * Eine Spaltenliste (`columns()`) definiert Export UND Import – keine zweite
 * Zuordnung. Jeder Spaltenkopf beginnt mit einem stabilen Code
 * ("B3.K2.A1 Jeder Codeblock …"); beim Laden zählt nur dieser Code, sodass
 * Tippfehlerkorrekturen im Katalogtext alte CSVs nicht unbrauchbar machen.
 * Spalten ohne `set` (Noten, Text) sind reine Ergebnisspalten, Spalten ohne
 * `get` reine Lesespalten für alte CSVs (Häkchen-Format bis 2026-11-22).
 */
(function (PB) {
  "use strict";

  const G = PB.grades;
  const SEP = ";";

  /** Liste aller Spalten: {code, header, get(project, ev), set?(project, text)}. */
  function columns() {
    const cols = [
      { code: "Projekt", header: "Projekt", get: (p) => p.name, set: (p, v) => (p.name = v) },
      { code: "Beteiligte", header: "Beteiligte", get: (p) => p.members, set: (p, v) => (p.members = v) },
      { code: "Gesamtnote", header: "Gesamtnote", get: (p, ev) => G.formatDecimal(ev.total.grade) },
      { code: "Tendenz", header: "Tendenz Gesamtnote", get: (p, ev) => (ev.total.grade ? G.formatTendency(ev.total.grade) : "") },
    ];
    for (const area of PB.catalog.areas) {
      cols.push({ code: area.id, header: `${area.id} ${area.title} (Bereich, ${area.weight} %)`,
        get: (p, ev) => G.formatDecimal(ev.areas[area.id].grade) });
      for (const core of area.cores) {
        cols.push({ code: core.id, header: `${core.id} ${core.text}`,
          get: (p, ev) => gradeText(ev.cores[core.id].grade), set: (p, v) => setKey(p.cores, core.id, G.parseGrade(v)) });
        cols.push(manualColumn(core.id, core.id, (p) => typeof p.cores[core.id] === "number"));
        cols.push({ code: core.id + ".t", header: `${core.id}.t Freitext (im PDF unter den Stärken)`,
          get: (p) => p.notes[core.id] || "", set: (p, v) => setKey(p.notes, core.id, v.trim() ? v : null) });
        for (const ind of core.indicators) {
          cols.push({ code: ind.id, header: `${ind.id} ${ind.text}`,
            get: (p) => levelText(p.ind[ind.id]), set: (p, v) => setKey(p.ind, ind.id, parseLevel(v)) });
        }
      }
    }
    cols.push({ code: "AP-Note", header: "AP-Note Arbeitsprozess (eigene Note 1,0–5,0, nicht Teil der Projektnote)",
      get: (p, ev) => G.formatDecimal(ev.process.grade) });
    for (const dim of PB.process.dimensions) {
      cols.push({ code: "AP." + dim.id, header: `AP.${dim.id} ${dim.title} (Stufe 1–4)`,
        get: (p) => levelText(p.proc[dim.id]), set: (p, v) => setKey(p.proc, dim.id, parseLevel(v)) });
      for (const obs of dim.observations) {
        const key = dim.id + "." + obs.id;
        cols.push({ code: "AP." + key, header: `AP.${key} ${dim.title}: ${obs.label} (1 = +, -1 = −)`,
          get: (p) => (p.obs[key] ? String(p.obs[key]) : ""), set: (p, v) => setKey(p.obs, key, parseSign(v)) });
      }
    }
    cols.push({ code: "AP-Text", header: "AP-Text Rückmeldung Arbeitsprozess", get: (p) => PB.processText.fullText(p) });
    // Seite 2: Überschrift gilt für alle Projekte, steht aber in jeder Zeile (übersteht Sortieren in Excel).
    cols.push({ code: "FB-Titel", header: "FB-Titel Überschrift Seite 2 (gilt für alle Projekte)",
      get: () => PB.state.state.feedbackTitle, set: (p, v) => (p._feedbackTitle = v.trim()) });
    for (const list of PB.feedback.LISTS) {
      cols.push({ code: "FB." + list.id, header: `FB.${list.id} ${list.title} (Seite 2, ein Punkt je Zeile)`,
        get: (p) => p.feedback[list.id] || "", set: (p, v) => setKey(p.feedback, list.id, v.trim() ? v : null) });
    }
    const codes = new Set(cols.map((c) => c.code));
    for (const key of PB.state.legacyObsKeys()) {
      if (!codes.has("AP." + key)) cols.push({ code: "AP." + key, set: (p, v) => setKey(p.obs, key, v.trim() !== "" || null) });
    }
    return cols;
  }

  /**
   * Beobachtung aus Text: 1/+/plus → 1, -1/−/minus → −1, leer → null.
   * Anderer Inhalt (Altformat "x") → true; `PB.state.normalize` überträgt es
   * dann über die `legacy`-Angabe auf das richtige Vorzeichen.
   */
  function parseSign(text) {
    const s = String(text).trim().toLowerCase().replace("−", "-");
    if (s === "") return null;
    if (s === "1" || s === "+1" || s === "+" || s === "plus") return 1;
    if (s === "-1" || s === "-" || s === "minus") return -1;
    return true;
  }

  /**
   * Spalte "<code>.m": "x", wenn die Note von Hand gesetzt wurde. Ohne sie
   * ließe sich eine bewusst auf den Vorschlag gesetzte Note beim Laden nicht
   * von einer Vorschlagsnote unterscheiden.
   */
  function manualColumn(code, label, isManual) {
    return { code: code + ".m", header: `${code}.m ${label} manuell gesetzt`,
      get: (p) => (isManual(p) ? "x" : ""), set: (p, v) => v.trim() && p._manual.add(code) };
  }

  /** Ganze Note als Text, leer bei null. */
  function gradeText(value) {
    return value === null || value === undefined ? "" : String(value);
  }

  /** Stufe als Text, leer wenn offen. */
  function levelText(value) {
    return value ? String(value) : "";
  }

  /** Stufe 1…4 aus Text, sonst null. */
  function parseLevel(text) {
    const n = Number(String(text).trim());
    return n >= 1 && n <= 4 && Number.isInteger(n) ? n : null;
  }

  /** Setzt oder löscht (bei null/undefined) einen Schlüssel. */
  function setKey(bucket, key, value) {
    if (value === null || value === undefined) delete bucket[key];
    else bucket[key] = value;
  }

  /** Feld für CSV maskieren. */
  function quote(text) {
    const s = String(text === null || text === undefined ? "" : text);
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /** Alle Projekte als CSV-Text (mit BOM). */
  function exportCsv(projects) {
    const cols = columns().filter((c) => c.get);
    const lines = [cols.map((c) => quote(c.header)).join(SEP)];
    for (const project of projects) {
      const ev = PB.evaluate(project);
      lines.push(cols.map((c) => quote(c.get(project, ev))).join(SEP));
    }
    return "﻿" + lines.join("\r\n") + "\r\n";
  }

  /** Zerlegt CSV-Text in Zeilen/Felder (Anführungszeichen, eingebettete Umbrüche). */
  function parseRows(text) {
    const src = text.replace(/^﻿/, "");
    const firstLine = src.split(/\r?\n/, 1)[0];
    const sep = firstLine.includes(";") ? ";" : ",";
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"' && src[i + 1] === '"') { field += '"'; i += 1; }
        else if (ch === '"') inQuotes = false;
        else field += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === sep) { row.push(field); field = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && src[i + 1] === "\n") i += 1;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += ch;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  }

  /**
   * Projekte aus CSV-Text. Eine Note gilt als manuell, wenn ihre
   * ".m"-Spalte angekreuzt ist oder sie vom Vorschlag abweicht (z. B. in
   * Excel geändert); sonst wird sie wieder zur Vorschlagsnote, damit
   * Änderungen an den Anzeichen weiter wirken.
   * Die Seite-2-Überschrift steht in jeder Zeile; es gilt der erste nicht
   * leere Wert (leer = CSV ohne Überschrift, die bisherige bleibt).
   * @returns {{projects:Object[], unknown:string[], feedbackTitle:string}}
   *   `unknown` = unbekannte Spaltencodes zur Info
   */
  function importCsv(text) {
    const rows = parseRows(text);
    if (!rows.length) return { projects: [], unknown: [], feedbackTitle: "" };
    const byCode = new Map(columns().map((c) => [c.code, c]));
    const header = rows[0].map((h) => h.trim().split(" ")[0]);
    const unknown = header.filter((code) => code && !byCode.has(code));
    let feedbackTitle = "";
    const projects = rows.slice(1).map((cells) => {
      const project = Object.assign(PB.state.blankProject(), { _manual: new Set(), _feedbackTitle: "" });
      header.forEach((code, i) => {
        const col = byCode.get(code);
        if (col && col.set) col.set(project, cells[i] === undefined ? "" : cells[i]);
      });
      feedbackTitle = feedbackTitle || project._feedbackTitle;
      delete project._feedbackTitle;
      dropManualEqualToSuggestion(project);
      return PB.state.normalize(project);
    });
    return { projects, unknown, feedbackTitle };
  }

  /** Entfernt geladene Noten, die nur den Vorschlag wiederholen und nicht als manuell markiert sind. */
  function dropManualEqualToSuggestion(project) {
    const flagged = project._manual;
    delete project._manual;
    const loadedCores = Object.assign({}, project.cores);
    project.cores = {};
    const ev = PB.evaluate(project);
    for (const [id, grade] of Object.entries(loadedCores)) {
      const suggestion = ev.cores[id] && ev.cores[id].suggestion;
      if (ev.cores[id] && (flagged.has(id) || !suggestion || suggestion.grade !== grade)) project.cores[id] = grade;
    }
  }

  PB.csv = { columns, exportCsv, importCsv, parseRows };
})(window.PB = window.PB || {});
