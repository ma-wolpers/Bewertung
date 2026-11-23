/**
 * Minimaler PDF-Schreiber (ohne Fremdbibliothek, offline).
 *
 * - A4 hoch, Koordinaten in mm, Ursprung oben links, y nach unten
 *   (Umrechnung in PDF-Punkte passiert hier zentral).
 * - Schriften: Standard-14 Helvetica / Helvetica-Bold mit WinAnsiEncoding.
 *   Damit gehen deutsche Umlaute, ß, €, Gedankenstriche, „…“; andere
 *   Zeichen werden über Unicode-Zerlegung entakzentuiert (ş → s), sonst "?".
 * - Textbreiten misst ein Canvas mit Arial (metrisch identisch zu Helvetica).
 */
(function (PB) {
  "use strict";

  const PAGE_W = 210;
  const PAGE_H = 297;
  const PT = 72 / 25.4;
  const WIN_ANSI_EXTRA = {
    "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94,
    "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99,
    // Rechenminus (U+2212) fehlt in WinAnsi → als Halbgeviertstrich, statt "?".
    "−": 0x96,
  };

  let measureCtx = null;

  /** Breite eines Textes in mm (Canvas-Messung, Fallback ½ em je Zeichen). */
  function textWidth(text, size, bold) {
    if (!measureCtx) {
      const canvas = document.createElement("canvas");
      measureCtx = canvas.getContext && canvas.getContext("2d");
    }
    const sizeMm = size / PT;
    if (!measureCtx) return text.length * 0.5 * sizeMm;
    measureCtx.font = (bold ? "bold " : "") + "100px Arial, Helvetica, sans-serif";
    return (measureCtx.measureText(text).width / 100) * sizeMm;
  }

  /** Zeichen → WinAnsi-Byte (als Zeichen 0…255), mit Entakzentuierung als Rückfall. */
  function winAnsiChar(ch) {
    const code = ch.charCodeAt(0);
    if ((code >= 32 && code < 127) || (code >= 160 && code <= 255)) return ch;
    if (WIN_ANSI_EXTRA[ch]) return String.fromCharCode(WIN_ANSI_EXTRA[ch]);
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    return base && base !== ch && base.charCodeAt(0) < 127 ? base : "?";
  }

  /** Text als PDF-Stringliteral (WinAnsi, \ ( ) maskiert). */
  function pdfString(text) {
    let out = "";
    for (const ch of String(text)) out += winAnsiChar(ch);
    return "(" + out.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)") + ")";
  }

  /** Zahl kompakt für den Inhaltsstrom. */
  function num(value) {
    return (Math.round(value * 100) / 100).toString();
  }

  /** Farbe [r,g,b] (0…1) als Operanden. */
  function rgb(color) {
    return color.map(num).join(" ");
  }

  /** Erzeugt ein neues Dokument; siehe Methoden im zurückgegebenen Objekt. */
  function create() {
    const pages = [];
    let ops = null;

    /** Fügt eine Seite an; alle Zeichenbefehle gehen auf die letzte Seite. */
    function addPage() {
      ops = [];
      pages.push(ops);
    }

    /** mm (y nach unten) → PDF-Punkte (y nach oben). */
    function X(x) { return num(x * PT); }
    function Y(y) { return num((PAGE_H - y) * PT); }

    /**
     * Text an Grundlinie y. opts: size (pt, Std. 10), bold, color, align (left|center|right).
     */
    function text(x, y, str, opts) {
      const o = Object.assign({ size: 10, bold: false, color: [0, 0, 0], align: "left" }, opts);
      let left = x;
      if (o.align !== "left") {
        const w = textWidth(str, o.size, o.bold);
        left = o.align === "center" ? x - w / 2 : x - w;
      }
      ops.push(`BT /${o.bold ? "F2" : "F1"} ${num(o.size)} Tf ${rgb(o.color)} rg ${X(left)} ${Y(y)} Td ${pdfString(str)} Tj ET`);
    }

    /** Pfad aus Punkten; opts: fill, stroke (Farben), width (mm), close. */
    function path(points, opts) {
      const o = Object.assign({ fill: null, stroke: [0, 0, 0], width: 0.3, close: true }, opts);
      const parts = points.map((p, i) => `${X(p.x)} ${Y(p.y)} ${i ? "l" : "m"}`);
      if (o.close) parts.push("h");
      const style = [];
      if (o.fill) style.push(`${rgb(o.fill)} rg`);
      if (o.stroke) style.push(`${rgb(o.stroke)} RG ${num(o.width * PT)} w`);
      const paint = o.fill && o.stroke ? "B" : o.fill ? "f" : "S";
      ops.push(`q ${style.join(" ")} ${parts.join(" ")} ${paint} Q`);
    }

    /** Linie von (x1,y1) nach (x2,y2). */
    function line(x1, y1, x2, y2, opts) {
      path([{ x: x1, y: y1 }, { x: x2, y: y2 }], Object.assign({ close: false }, opts));
    }

    /** Rechteck (oben links, Breite, Höhe). */
    function rect(x, y, w, h, opts) {
      path([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], opts);
    }

    /** Kreis als 24-Eck (für Stufenpunkte völlig ausreichend). */
    function circle(cx, cy, r, opts) {
      const points = [];
      for (let i = 0; i < 24; i += 1) {
        const a = (2 * Math.PI * i) / 24;
        points.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
      path(points, opts);
    }

    /**
     * Bricht Text-Läufe [{t, b}] auf `maxWidth` mm um. Getrennt wird nur an
     * normalen Leerräumen: ein geschütztes Leerzeichen (U+00A0) hält zusammen,
     * und ein Wort bleibt auch über Laufgrenzen ganz (fettes Wort + Punkt).
     * @returns {Array<Array<{t:string,b:boolean}>>} Zeilen aus Läufen
     */
    function wrapRuns(runs, maxWidth, size) {
      const words = [];
      for (const run of runs) {
        run.t.split(/([ \t\r\n]+)/).forEach((piece) => {
          if (!piece) return;
          const space = /^[ \t\r\n]+$/.test(piece);
          const last = words[words.length - 1];
          if (!space && last && !last.space) last.parts.push({ t: piece, b: run.b });
          else words.push({ space, parts: [{ t: piece, b: run.b }] });
        });
      }
      const lines = [[]];
      let width = 0;
      for (const word of words) {
        const w = word.parts.reduce((sum, part) => sum + textWidth(part.t, size, part.b), 0);
        if (!word.space && width + w > maxWidth && lines[lines.length - 1].length) {
          lines.push([]);
          width = 0;
        }
        if (word.space && !lines[lines.length - 1].length) continue;
        lines[lines.length - 1].push(...word.parts);
        width += w;
      }
      return lines;
    }

    /** Zeichnet eine umgebrochene Zeile aus Läufen ab x an Grundlinie y (Standardfarbe Schwarz). */
    function drawRunLine(x, y, lineRuns, size, color = [0, 0, 0]) {
      let cursor = x;
      for (const run of lineRuns) {
        text(cursor, y, run.t, { size, bold: run.b, color });
        cursor += textWidth(run.t, size, run.b);
      }
    }

    /** Fertiges PDF als Uint8Array. */
    function output() {
      const objects = [];
      const pageIds = [];
      objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
      objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
      objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
      pages.forEach((pageOps) => {
        const content = pageOps.join("\n");
        const contentId = objects.length;
        objects[contentId] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
        const pageId = objects.length;
        objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_W * PT)} ${num(PAGE_H * PT)}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
        pageIds.push(pageId);
      });
      objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => id + " 0 R").join(" ")}] /Count ${pageIds.length} >>`;
      let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
      const offsets = [];
      for (let id = 1; id < objects.length; id += 1) {
        offsets[id] = out.length;
        out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
      }
      const xref = out.length;
      out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
      for (let id = 1; id < objects.length; id += 1) out += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
      out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xff;
      return bytes;
    }

    return { addPage, text, path, line, rect, circle, wrapRuns, drawRunLine, output, width: textWidth };
  }

  PB.pdf = { create, PAGE_W, PAGE_H };
})(window.PB = window.PB || {});
