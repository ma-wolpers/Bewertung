/**
 * Beispiel-PDF – wird nur in die Beispielvariante eingebaut (example.py).
 *
 * Erwartet das fiktive Projekt aus beispiel.json in `window.PB_EXAMPLE`,
 * erzeugt die Rückmelde-PDF mit derselben Funktion wie die ZIP
 * (PB.report.buildReport) – in der Bonus-Variante, damit das Beispiel
 * auch Notenkasten und Fußzeile mit Bonuspunkt zeigt – und schreibt sie Base64-kodiert als JSON in
 * <pre id="example-result"> (von example.py ausgelesen).
 */
(function (PB) {
  "use strict";

  /** Bytes → Base64 (für die Übergabe an Python). */
  function b64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  const out = document.createElement("pre");
  out.id = "example-result";
  try {
    const project = PB.state.normalize(window.PB_EXAMPLE);
    const pdf = PB.report.buildReport(project, { bonus: true });
    out.textContent = JSON.stringify({ pdf: b64(pdf), total: PB.evaluate(project).total });
  } catch (error) {
    out.textContent = JSON.stringify({ error: String(error && error.stack || error) });
  }
  document.body.append(out);
})(window.PB);
