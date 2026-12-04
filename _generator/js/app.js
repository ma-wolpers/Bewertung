/**
 * Start der Anwendung und Dateiaktionen (CSV speichern/laden, PDF-ZIP mit
 * optionaler Bonus-Variante, Übersichts-PDF).
 *
 * Dateien werden über einen Download-Link gespeichert (der Browser fragt
 * ggf. nach dem Ort) und über ein verstecktes <input type="file"> geladen.
 */
(function (PB) {
  "use strict";

  /** Kurze Meldung unten in der Mitte. */
  function toast(message) {
    const node = document.getElementById("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 2600);
  }

  /** Heutiges Datum als JJJJ-MM-TT für Dateinamen. */
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /** Bietet Daten als Datei zum Speichern an. */
  function download(filename, data, mime) {
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /** Alle Projekte als CSV speichern. */
  function saveCsv() {
    download(`Projektbewertung_${today()}.csv`, PB.csv.exportCsv(PB.state.state.projects), "text/csv;charset=utf-8");
    toast("CSV gespeichert");
  }

  /** Dateiauswahl für den CSV-Import öffnen. */
  function openCsv() {
    document.getElementById("csv-file").click();
  }

  /** Liest die gewählte CSV und ersetzt (nach Rückfrage) die Projekte. */
  function onCsvChosen(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    file.text().then((text) => {
      const { projects, unknown, feedbackTitle } = PB.csv.importCsv(text);
      if (!projects.length) return toast("Keine Projekte in der CSV gefunden");
      const hasData = PB.state.state.projects.some((p) => p.name || Object.keys(p.ind).length);
      if (hasData && !window.confirm(`${projects.length} Projekte laden und die aktuellen Bewertungen ersetzen?`)) return;
      PB.state.replaceProjects(projects, feedbackTitle);
      toast(`${projects.length} Projekte geladen` + (unknown.length ? ` · ${unknown.length} unbekannte Spalten ignoriert` : ""));
    });
  }

  /**
   * Erzeugt alle PDFs (eine je Projekt) als ZIP-Bytes.
   * @param {{bonus?:boolean}} [options] an PB.report.buildReport weitergereicht
   */
  function buildZip(options = {}) {
    const used = new Set();
    const files = PB.state.state.projects.map((project) => ({
      name: PB.zip.safeName(project.name, used) + ".pdf",
      data: PB.report.buildReport(project, options),
    }));
    return PB.zip.makeZip(files);
  }

  /** Merker für den Schalter "Bonuspunkt" neben dem ZIP-Knopf. */
  const BONUS_KEY = "projektbewertung:zip-bonus";

  /** Ist die Bonus-Variante für den Sammelexport gewählt? */
  function bonusChosen() {
    return document.getElementById("opt-bonus").checked;
  }

  /** ZIP mit allen Rückmelde-PDFs speichern (mit der gewählten Bonus-Variante). */
  function saveZip() {
    const bonus = bonusChosen();
    download(`Rueckmeldungen_${today()}.zip`, buildZip({ bonus }), "application/zip");
    toast(`${PB.state.state.projects.length} PDFs als ZIP gespeichert` + (bonus ? " · mit Bonuspunkt" : ""));
  }

  /** Schalter "Bonuspunkt": gespeicherte Wahl setzen und Änderungen merken. */
  function initBonusOption() {
    const box = document.getElementById("opt-bonus");
    box.checked = PB.state.readPref(BONUS_KEY, "0") === "1";
    box.addEventListener("change", () => PB.state.writePref(BONUS_KEY, box.checked ? "1" : "0"));
  }

  /** Eine Übersichts-PDF über alle Projekte speichern (mit Arbeitsprozess-Note). */
  function saveOverview() {
    download(`Uebersicht_${today()}.pdf`, PB.overview.buildOverview(PB.state.state.projects), "application/pdf");
    toast("Übersicht-PDF gespeichert");
  }

  /** Initialisierung: Zustand laden, Bogen bauen, Handler setzen. */
  function start() {
    PB.state.restore();
    PB.ui.build();
    PB.sidebar.initToggle();
    PB.keys.install();
    PB.state.onChange(() => PB.ui.refresh());
    document.getElementById("btn-csv-save").addEventListener("click", saveCsv);
    document.getElementById("btn-csv-load").addEventListener("click", openCsv);
    document.getElementById("btn-zip").addEventListener("click", saveZip);
    document.getElementById("btn-overview").addEventListener("click", saveOverview);
    document.getElementById("csv-file").addEventListener("change", onCsvChosen);
    initBonusOption();
    PB.ui.refresh();
    PB.keys.focusStop(0);
  }

  PB.app = { start, saveCsv, openCsv, saveZip, saveOverview, buildZip, toast };
  start();
})(window.PB = window.PB || {});
