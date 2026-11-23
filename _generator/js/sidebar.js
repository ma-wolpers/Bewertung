/**
 * Seitenleiste: Projektliste (Listbox) und Übersicht des aktuellen Projekts
 * (Spinnennetz als SVG mit derselben Geometrie wie im PDF, Bereichsnoten,
 * Gesamtnote mit Tendenz). Die Spalte lässt sich ausblenden (☰ / Alt+L);
 * dann zeigt die Kopfzeile das aktuelle Projekt kompakt an.
 */
(function (PB) {
  "use strict";

  const G = PB.grades;
  const SVG_NS = "http://www.w3.org/2000/svg";

  /** SVG-Element mit Attributen. */
  function svg(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
  }

  /** Punktliste → SVG-points-Attribut. */
  function pts(points) {
    return points.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
  }

  /** Spinnennetz der Bereichsnoten als SVG. */
  function radarSvg(ev) {
    const areas = PB.catalog.areas;
    // Radius klein genug, dass lange Achsenbeschriftungen (Programmierung) in 260 px passen.
    const geo = PB.radar.geometry(areas.map((a) => ev.areas[a.id].grade), 130, 92, 52);
    const root = svg("svg", { width: 260, height: 190, viewBox: "0 0 260 190", role: "img", "aria-label": "Spinnennetz" });
    geo.rings.forEach((ring) => root.append(svg("polygon", { points: pts(ring.points), fill: "none", stroke: "#d0d6df" })));
    geo.axes.forEach((a) => root.append(svg("line", { x1: 130, y1: 92, x2: a.x, y2: a.y, stroke: "#d0d6df" })));
    root.append(svg("polygon", { points: pts(geo.polygon), fill: "rgba(38,89,154,.22)", stroke: "#26599a", "stroke-width": 2 }));
    geo.axes.forEach((a, i) => {
      const cos = Math.cos(a.angle);
      const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
      const label = svg("text", {
        x: a.x + (anchor === "start" ? 4 : anchor === "end" ? -4 : 0),
        y: a.y + (Math.sin(a.angle) < -0.3 ? -4 : Math.sin(a.angle) > 0.3 ? 12 : 4),
        "text-anchor": anchor, "font-size": 10, fill: "#1d2430",
      });
      label.textContent = areas[i].title;
      root.append(label);
    });
    return root;
  }

  /** Übersichtskasten des aktuellen Projekts. */
  function renderSummary(ev) {
    const el = PB.ui.el;
    const rows = PB.catalog.areas.map((area) =>
      el("tr", {}, el("td", {}, `${area.title} (${area.weight} %)`), el("td", {}, G.formatMean(ev.areas[area.id].grade))));
    const total = ev.total.grade === null ? "–" : `${G.formatTendency(ev.total.grade)} (${G.formatDecimal(ev.total.grade)})`;
    rows.push(el("tr.total", {}, el("td", {}, ev.total.complete ? "Projektnote" : "Projektnote (vorläufig)"), el("td", {}, total)));
    rows.push(el("tr.process", { title: "Eigene Note, nicht Teil der Projektnote" },
      el("td", {}, "Arbeitsprozess (eigene Note)"), el("td", {}, PB.ui.processGradeText(ev.process))));
    document.getElementById("summary").replaceChildren(radarSvg(ev), el("table", {}, el("tbody", {}, rows)));
  }

  /** Projektliste neu zeichnen (aktuelles Projekt markiert). */
  function renderList() {
    const el = PB.ui.el;
    const { projects, current } = PB.state.state;
    const items = projects.map((project, index) => {
      const ev = PB.evaluate(project);
      const grade = ev.total.grade === null ? "–" : G.formatTendency(ev.total.grade);
      const li = el(index === current ? "li.active" : "li", { role: "option", "aria-selected": String(index === current), "data-index": index },
        el("span", {}, el("div.p-name", {}, PB.state.displayName(project)), el("div.p-members", {}, project.members || "")),
        el("span.p-grade", {}, grade, el("span.p-progress", {}, `${ev.progress.done}/${ev.progress.all}`)));
      li.addEventListener("click", () => PB.state.select(index));
      return li;
    });
    const list = document.getElementById("project-list");
    list.replaceChildren(...items);
    const active = list.querySelector("li.active");
    if (active) active.scrollIntoView({ block: "nearest" });
  }

  /** Kurzanzeige oben (nur bei ausgeblendeter Spalte sichtbar): Name · Note · Position. */
  function renderCurrent(ev) {
    const { projects, current } = PB.state.state;
    const name = PB.state.displayName(projects[current]);
    const grade = ev.total.grade === null ? "–" : G.formatTendency(ev.total.grade);
    document.getElementById("current-project").textContent = `${name} · ${grade} · ${current + 1}/${projects.length}`;
  }

  /** Seitenleiste komplett aktualisieren. */
  function render(ev) {
    renderList();
    renderSummary(ev);
    renderCurrent(ev);
  }

  const HIDDEN_KEY = "projektbewertung:sidebar-hidden";
  /** Fensterbreite, unter der die Spalte beim allerersten Öffnen eingeklappt startet. */
  const NARROW_PX = 1100;

  /** Ist die Spalte gerade ausgeblendet? */
  function isHidden() {
    return document.body.classList.contains("sidebar-hidden");
  }

  /**
   * Spalte ein-/ausblenden und die Wahl merken (nur Komfort, daher abgesichert).
   * @param {boolean} [show] true = zeigen, false = verbergen, leer = umschalten
   */
  function toggle(show) {
    const hide = show === undefined ? !isHidden() : !show;
    document.body.classList.toggle("sidebar-hidden", hide);
    document.getElementById("btn-sidebar").setAttribute("aria-expanded", String(!hide));
    PB.state.writePref(HIDDEN_KEY, hide ? "1" : "0");
  }

  /** Startzustand: gespeicherte Wahl, sonst eingeklappt bei schmalem Fenster. */
  function initToggle() {
    const saved = PB.state.readPref(HIDDEN_KEY, null);
    const hide = saved === null ? window.innerWidth < NARROW_PX : saved === "1";
    document.body.classList.toggle("sidebar-hidden", hide);
    document.getElementById("btn-sidebar").setAttribute("aria-expanded", String(!hide));
    document.getElementById("btn-sidebar").addEventListener("click", () => toggle());
  }

  PB.sidebar = { render, toggle, initToggle, isHidden };
})(window.PB = window.PB || {});
