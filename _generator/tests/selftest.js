/**
 * Selbsttest – wird nur in die Testvariante eingebaut (build.py --test).
 *
 * Bedient den Bogen mit synthetischen Tastendrücken (keine echten
 * Schülerdaten), prüft Notenlogik, Navigation, Projektwechsel,
 * CSV-Round-Trip, PDF und ZIP und schreibt das Ergebnis als JSON in
 * <pre id="selftest-result"> (von tests/run_selftest.py ausgelesen).
 */
(function (PB) {
  "use strict";

  const results = [];
  const G = PB.grades;

  /** Eine Prüfung festhalten. */
  function check(name, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    results.push({ name, ok, actual, expected });
  }

  /** Tastendruck auf das fokussierte Element. */
  function press(key, mods) {
    const target = document.activeElement || document.body;
    target.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true }, mods)));
  }

  /** Text in das fokussierte Textfeld "tippen". */
  function type(text) {
    const input = document.activeElement;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** Stop-Beschreibung des fokussierten Elements. */
  function focused() {
    const d = document.activeElement.dataset || {};
    return d.kind + ":" + d.key;
  }

  /** Objekt mit sortierten Schlüsseln (Vergleich unabhängig von der Einfügereihenfolge). */
  function sorted(obj) {
    return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
  }

  /** Bytes → Base64 (für die Übergabe an Python). */
  function b64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function run() {
    // Notenregeln
    check("Vorschlag alle 4", G.suggest([4, 4]).grade, 1);
    check("Vorschlag alle 1", G.suggest([1, 1]).grade, 4);
    check("Vorschlag ,5 zur besseren Note", G.suggest([3, 2]).grade, 2);
    check("Vorschlag: eine 1 senkt", G.suggest([4, 4, 1]).grade, 2);
    check("Tendenz 2,33", G.formatTendency(2.33), "2-");
    check("Tendenz 1,67", G.formatTendency(1.67), "2+");
    check("Tendenz 2,1", G.formatTendency(2.1), "2");
    check("Notenleiter 1 … 6", G.TENDENCY_STEPS.map((step) => step.label).join(" "),
      "1 1- 2+ 2 2- 3+ 3 3- 4+ 4 4- 5+ 5 5- 6+ 6");
    check("Gleichstand 2,15 → bessere Note", G.formatTendency(2.15), "2");
    check("knapp drüber 2,16 → 2-", G.formatTendency(2.16), "2-");
    check("Gleichstand 2,5 → bessere Note", G.formatTendency(2.5), "2-");
    check("Gleichstand 1,85 → bessere Note", G.formatTendency(1.85), "2+");
    check("Tendenz 1,0 / 6,0", [G.formatTendency(1), G.formatTendency(6)], ["1", "6"]);
    check("Bonus: eine Stufe tiefer", [G.formatTendency(2, 1), G.formatTendency(2.3, 1), G.formatTendency(1.85, 1)], ["2-", "3+", "2"]);
    check("Bonus: 6 bleibt 6", G.formatTendency(6, 1), "6");
    check("Tendenz ohne Wert", G.formatTendency(null, 1), "–");
    check("ungültige Note", G.parseGrade("7"), undefined);

    // Frischer Start mit einem leeren Projekt
    PB.state.replaceProjects([]);
    PB.keys.focusStop(0);
    check("Start im Projektnamen", focused(), "text:name");
    type("Testprojekt Äpfel & Birnen");
    press("Enter");
    type("Ana Testfall, Ben Beispiel");
    press("Enter");
    check("Enter → erstes Anzeichen", focused(), "ind:B1.K1.A1");
    press("4"); press("4"); press("3");
    check("nach 3 Anzeichen → Note", focused(), "core:B1.K1");
    let ev = PB.evaluate(PB.state.current());
    check("Vorschlag B1 (Ø 3,67 → 1)", ev.cores["B1.K1"].grade, 1);
    press(" ");
    check("Leertaste übernimmt Vorschlag", PB.state.current().cores["B1.K1"], undefined);
    press("3"); press("3"); press("2"); press("1");
    ev = PB.evaluate(PB.state.current());
    check("Vorschlag B2 (Ø 2,25 → 3)", ev.cores["B2.K1"].suggestion.grade, 3);
    press("2");
    check("manuelle Note B2", PB.state.current().cores["B2.K1"], 2);
    press("ArrowRight"); press("ArrowRight"); press("ArrowLeft");
    check("Pfeile ändern Stufe", PB.state.current().ind["B3.K1.A1"], 1);
    check("Ziffer überspringt Freitext", focused(), "ind:B3.K1.A1");
    press("Backspace");
    check("⌫ leert Stufe", PB.state.current().ind["B3.K1.A1"], undefined);
    press("ArrowUp");
    check("↑ erreicht Freitext B2", focused(), "note:B2.K1");
    type("Testsatz 1 im Freitext");
    press("3");
    check("Ziffer im Freitext ist Text", PB.state.current().cores["B2.K1"], 2);
    check("Freitext gespeichert", PB.state.current().notes["B2.K1"], "Testsatz 1 im Freitext");
    press("ArrowUp");
    check("↑ zurück zur Note B2", focused(), "core:B2.K1");
    press("ArrowRight");
    check("→ verschlechtert Note", PB.state.current().cores["B2.K1"], 3);
    press("Delete");
    check("Entf → zurück zum Vorschlag", PB.evaluate(PB.state.current()).cores["B2.K1"].manual, false);

    // Rest synthetisch füllen
    const p = PB.state.current();
    PB.catalog.areas.forEach((area) => area.cores.forEach((core) => core.indicators.forEach((ind, i) => {
      if (!p.ind[ind.id]) p.ind[ind.id] = 2 + (i % 3);
    })));
    Object.assign(p.proc, { selbst: 4, orga: 3, verhalten: 3, reflexion: 2 });
    Object.assign(p.obs, { "selbst.fragen": 1, "selbst.suchen": 1, "orga.plan": 1, "reflexion.konkret": -1 });
    p.cores["B6.K1"] = 2;
    p.notes["B1.K1"] = "Freitext-Testsatz unter den Stärken.";
    PB.state.update("name", null, p.name);
    ev = PB.evaluate(p);
    check("Projektnote vollständig", ev.total.complete, true);
    const round2 = (x) => Math.round(x * 100) / 100;
    check("AP-Note alles gut = 1", G.processGrade([{ level: 4, signs: [1, 1] }, { level: 4, signs: [] }]), 1);
    check("AP-Note alles schlecht = 5", G.processGrade([{ level: 1, signs: [-1, -1] }, { level: 1, signs: [] }]), 5);
    check("AP-Note: Beobachtung zählt ⅓ der Stufe", G.processGrade([{ level: 4, signs: [-1] }]), 2);
    check("AP-Note: Dimensionen gleich", round2(G.processGrade([{ level: 4, signs: [] }, { level: 1, signs: [] }])), 3);
    check("AP-Note ohne Angaben", G.processGrade([{ level: null, signs: [] }]), null);
    check("AP-Note im Projekt vollständig", ev.process.complete, true);
    check("Arbeitsprozess-Text", PB.processText.paragraphs(p).length, 4);
    check("− nimmt den Minus-Satz", PB.processText.paragraphs(p)[3].text.includes("oft sehr knapp"), true);

    // Beobachtungen per Taste: + / − setzen und weiterspringen, ← / → schrittweise
    const obsIndex = PB.ui.stops().findIndex((s) => s.dataset.key === "verhalten.respekt");
    const respekt = PB.process.dimensions[2].observations[1];
    check("Tooltips der ±-Chips = Sätze", Array.from(PB.ui.stops()[obsIndex].querySelectorAll(".chip")).map((c) => c.title), [respekt.minus, respekt.plus]);
    PB.keys.focusStop(obsIndex);
    press("+");
    check("+ setzt positiv", p.obs["verhalten.respekt"], 1);
    check("+ springt weiter", focused(), "obs:verhalten.feedback");
    press("-");
    check("− setzt negativ", p.obs["verhalten.feedback"], -1);
    PB.keys.focusStop(obsIndex);
    press("ArrowLeft");
    check("← von + auf leer", p.obs["verhalten.respekt"], undefined);
    press("ArrowLeft"); press("ArrowLeft");
    check("← bis − (begrenzt)", p.obs["verhalten.respekt"], -1);
    press("Delete");
    delete p.obs["verhalten.feedback"];

    // Seite 2: Listen (Enter = neuer Punkt, ↑/↓ nur an den Rändern raus) und gemeinsame Überschrift
    const listIndex = PB.ui.stops().findIndex((s) => s.dataset.kind === "list");
    const lastObsKey = PB.ui.stops()[listIndex - 1].dataset.key;
    PB.keys.focusStop(listIndex - 1);
    press("+");
    check("+ auf letzter Beobachtung springt nicht in die Liste", focused(), "obs:" + lastObsKey);
    press("Delete");
    PB.keys.focusStop(listIndex);
    check("Liste: erstes Feld", focused(), "list:staerken");
    type("- Testpunkt eins.\n\n• Testpunkt zwei mit Umlaut ä\n");
    check("Liste: Zeilen → Punkte, Striche/Leerzeilen weg", PB.feedback.items(p, "staerken"), ["Testpunkt eins.", "Testpunkt zwei mit Umlaut ä"]);
    press("Enter");
    check("Liste: Enter bleibt im Feld", focused(), "list:staerken");
    PB.keys.focusStop(listIndex);
    press("ArrowUp");
    check("Liste: ↑ unterhalb der ersten Zeile bleibt", focused(), "list:staerken");
    press("ArrowDown");
    check("Liste: ↓ in letzter Zeile → nächste Liste", focused(), "list:schritte");
    type("Testschritt fürs nächste Mal");
    press("ArrowUp");
    check("Liste: ↑ in erster Zeile → vorige Liste", focused(), "list:staerken");
    check("nur Leerzeilen: keine Seite 2", PB.feedback.hasItems({ feedback: { staerken: "\n  \n", schritte: "- " } }), false);
    const titleInput = document.getElementById("feedback-title");
    check("Überschrift leer → Standard (auch Platzhalter)", [PB.feedback.title(), titleInput.placeholder], [PB.feedback.DEFAULT_TITLE, PB.feedback.DEFAULT_TITLE]);
    titleInput.focus();
    type("Testüberschrift „Präsentation“");
    check("Überschrift gesetzt", PB.feedback.title(), "Testüberschrift „Präsentation“");

    // Altformat (Häkchen bis 2026-11-22) aus dem Zwischenspeicher
    const migrated = PB.state.normalize({ obs: { "selbst.gewartet": true, "selbst.fragen": true, "orga.gespeichert": true, "reflexion.knapp": true, "weg.alt": true } });
    check("Altformat → ±", sorted(migrated.obs), sorted({ "selbst.ausprobiert": -1, "selbst.fragen": 1, "orga.gespeichert": -1, "reflexion.konkret": -1 }));
    check("Altformat: notes ergänzt", migrated.notes, {});

    // Projektwechsel an gleicher Stelle
    PB.keys.focusStop(5);
    const stopBefore = focused();
    press("n", { altKey: true });
    check("Alt+N → neues Projekt", PB.state.state.projects.length, 2);
    check("Alt+N → Fokus Projektname", focused(), "text:name");
    type("Zweites Projekt");
    check("neues Projekt: leere Listen, Überschrift bleibt",
      [PB.feedback.hasItems(PB.state.current()), document.getElementById("fb-staerken").value, titleInput.value],
      [false, "", "Testüberschrift „Präsentation“"]);
    PB.keys.focusStop(5);
    press("PageUp");
    check("Bild↑ → Projekt 1", PB.state.state.current, 0);
    check("Bild↑ hält Stelle", focused(), stopBefore);
    check("Bild↑ zeigt Listen von Projekt 1", document.getElementById("fb-schritte").value, "Testschritt fürs nächste Mal");
    press("PageDown");
    check("Bild↓ → Projekt 2", PB.state.state.current, 1);

    // Spalte ein-/ausblenden
    PB.sidebar.toggle(true);
    press("l", { altKey: true });
    check("Alt+L blendet Spalte aus", PB.sidebar.isHidden(), true);
    check("Kopfzeile zeigt Projekt", document.getElementById("current-project").textContent, "Zweites Projekt · – · 2/2");
    press("Escape");
    check("Esc blendet Spalte ein", PB.sidebar.isHidden(), false);
    check("Esc fokussiert Projektliste", document.activeElement.id, "project-list");
    press("l", { altKey: true });

    // CSV-Round-Trip
    const csv = PB.csv.exportCsv(PB.state.state.projects);
    const imported = PB.csv.importCsv(csv);
    const snapshot = (x) => JSON.stringify([x.name, x.members, x.ind, x.cores, sorted(x.notes), x.proc, sorted(x.obs), sorted(x.feedback)]);
    check("CSV-Round-Trip identisch", imported.projects.map(snapshot), PB.state.state.projects.map(snapshot));
    check("CSV ohne unbekannte Spalten", imported.unknown, []);
    check("CSV: Überschrift Seite 2", imported.feedbackTitle, "Testüberschrift „Präsentation“");

    // CSV im alten Format (Häkchen-Spalten "x", keine Freitext-Spalten)
    const oldCsv = "﻿Projekt;Beteiligte;B1.K1 Kern;B1.K1.m B1.K1 manuell gesetzt;B1.K1.A1 Anzeichen;AP.selbst Selbstständigkeit (Stufe 1–4);" +
      "AP.selbst.fragen Selbstständigkeit: gezielte Fragen gestellt;AP.selbst.gewartet Selbstständigkeit: oft auf Hilfe gewartet;" +
      "AP.orga.gespeichert Organisation: Stände nicht gesichert;AP.reflexion.fehlte Wöchentliche Reflexion: fehlte mehrmals;AP-Text Rückmeldung\r\n" +
      "Altprojekt;Testperson A;2;x;4;3;x;x;x;x;Text\r\n";
    const old = PB.csv.importCsv(oldCsv);
    check("Alt-CSV: keine unbekannten Spalten", old.unknown, []);
    check("Alt-CSV: Häkchen → ±", sorted(old.projects[0].obs),
      sorted({ "selbst.fragen": 1, "selbst.ausprobiert": -1, "orga.gespeichert": -1, "reflexion.regelmaessig": -1 }));
    check("Alt-CSV: übrige Werte", [old.projects[0].cores["B1.K1"], old.projects[0].ind["B1.K1.A1"], old.projects[0].proc.selbst], [2, 4, 3]);
    check("Alt-CSV: ohne Listen und Überschrift", [old.projects[0].feedback, old.feedbackTitle], [{}, ""]);

    // PDF + ZIP
    PB.state.select(0);
    const pdf = PB.report.buildReport(PB.state.current());
    const fitFirst = PB.report.fit(PB.state.current());
    check("normales Projekt: beide Seiten unverkleinert", [fitFirst.scale, fitFirst.feedbackScale], [1, 1]);
    check("mit Listen: zwei Seiten", fitFirst.pages, 2);
    check("ohne Listen: eine Seite", PB.report.fit(PB.state.state.projects[1]).pages, 1);
    const zip = PB.app.buildZip();
    const overview = PB.overview.buildOverview(PB.state.state.projects);
    // Viele Projekte (synthetisch) mit Freitexten → mehrere Seiten, nichts darf über den Rand laufen
    const many = Array.from({ length: 18 }, (_, n) => {
      const q = PB.state.blankProject();
      q.name = `Synthetisches Projekt Nummer ${n + 1} mit langem Namen`;
      q.members = "Testperson A, Testperson B, Testperson C";
      PB.catalog.areas.forEach((a) => a.cores.forEach((c) => {
        c.indicators.forEach((ind, i) => (q.ind[ind.id] = 1 + ((n + i) % 4)));
        if (n % 3 === 0) q.notes[c.id] = "Ein Freitext, der in der schmalen Spalte der Übersicht über mehrere Zeilen umbrechen muss.";
      }));
      PB.process.dimensions.forEach((d, i) => {
        q.proc[d.id] = 1 + ((n + i) % 4);
        d.observations.forEach((o, j) => { if ((n + j) % 3) q.obs[d.id + "." + o.id] = (n + j) % 2 ? 1 : -1; });
      });
      return q;
    });
    const overviewMany = PB.overview.buildOverview(many);

    // Maximalfall: alles Stärke, je Beobachtung der längere Satz, lange Freitexte → muss trotzdem auf eine Seite
    const max = PB.state.blankProject();
    max.name = "Ein wirklich sehr langer Projektname für den Seitentest";
    max.members = Array.from({ length: 6 }, (_, i) => `Testperson Nummer${i + 1} Mustermann-Beispiel`).join(", ");
    PB.catalog.areas.forEach((a) => a.cores.forEach((c) => {
      c.indicators.forEach((ind) => (max.ind[ind.id] = 4));
      max.notes[c.id] = "Ein längerer Freitext zur Kernkompetenz, der im PDF unter den Stärken steht und über eine Zeile hinausgeht, damit die Einpassung ihn mitrechnen muss.";
    }));
    PB.process.dimensions.forEach((d) => {
      max.proc[d.id] = 4;
      d.observations.forEach((o) => (max.obs[d.id + "." + o.id] = o.plus.length >= o.minus.length ? 1 : -1));
    });
    // Seite 2 im Maximalfall: 2 × 12 Punkte, je über eine Zeile (siehe GRENZE in feedback.js)
    PB.feedback.LISTS.forEach((list) => (max.feedback[list.id] = Array.from({ length: 12 }, (_, i) =>
      `Testpunkt ${i + 1}: ein längerer Satz, der über eine Zeile hinausgeht, damit die Einpassung der zweiten Seite ihn mitrechnen muss.`).join("\n")));
    const maxFit = PB.report.fit(max);
    check("Maximalfall passt (Seite 1 + Seite 2)", [maxFit.fits, maxFit.pages], [true, 2]);
    const maxBonusFit = PB.report.fit(max, { bonus: true });
    check("Maximalfall mit Bonus-Fußzeile passt", maxBonusFit.fits, true);
    const pdfBonus = PB.report.buildReport(PB.state.current(), { bonus: true });
    const zipBonus = PB.app.buildZip({ bonus: true });
    const bonusLabel = G.formatTendency(PB.evaluate(PB.state.current()).total.grade, 1);
    const out = document.createElement("pre");
    out.id = "selftest-result";
    out.textContent = JSON.stringify({ results, csv, pdf: b64(pdf), zip: b64(zip), pdfMax: b64(maxFit.doc.output()), maxScale: maxFit.scale,
      maxFeedbackScale: maxFit.feedbackScale,
      pdfBonus: b64(pdfBonus), zipBonus: b64(zipBonus), bonusLabel, pdfMaxBonus: b64(maxBonusFit.doc.output()), maxBonusScale: maxBonusFit.scale,
      plainLabel: G.formatTendency(PB.evaluate(PB.state.current()).total.grade),
      overview: b64(overview), overviewMany: b64(overviewMany), apGrade: G.formatDecimal(PB.evaluate(PB.state.state.projects[0]).process.grade) });
    document.body.append(out);
  }

  try {
    run();
  } catch (error) {
    const out = document.createElement("pre");
    out.id = "selftest-result";
    out.textContent = JSON.stringify({ results, error: String(error && error.stack || error) });
    document.body.append(out);
  }
})(window.PB);
