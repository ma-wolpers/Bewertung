/**
 * Minimaler ZIP-Schreiber ("stored", keine Kompression) für die PDF-Sammlung.
 *
 * Dateinamen werden als UTF-8 gespeichert (Flag Bit 11), damit Umlaute in
 * Projektnamen im Windows-Explorer korrekt erscheinen.
 */
(function (PB) {
  "use strict";

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  /** CRC-32 eines Byte-Arrays. */
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  /** Aktuelle Zeit im DOS-Format {time, date}. */
  function dosDateTime(now) {
    return {
      time: (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2),
      date: ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(),
    };
  }

  /** Kleiner Little-Endian-Schreiber auf einem wachsenden Array. */
  function writer() {
    const parts = [];
    let length = 0;
    return {
      u16(v) { parts.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff])); length += 2; },
      u32(v) { parts.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff])); length += 4; },
      bytes(b) { parts.push(b); length += b.length; },
      get length() { return length; },
      parts,
    };
  }

  /**
   * Baut ein ZIP.
   * @param {{name:string, data:Uint8Array}[]} files
   * @returns {Uint8Array}
   */
  function makeZip(files) {
    const out = writer();
    const central = writer();
    const { time, date } = dosDateTime(new Date());
    const encoder = new TextEncoder();
    for (const file of files) {
      const name = encoder.encode(file.name);
      const crc = crc32(file.data);
      const offset = out.length;
      out.u32(0x04034b50); out.u16(20); out.u16(0x0800); out.u16(0); out.u16(time); out.u16(date);
      out.u32(crc); out.u32(file.data.length); out.u32(file.data.length); out.u16(name.length); out.u16(0);
      out.bytes(name); out.bytes(file.data);
      central.u32(0x02014b50); central.u16(20); central.u16(20); central.u16(0x0800); central.u16(0);
      central.u16(time); central.u16(date); central.u32(crc); central.u32(file.data.length); central.u32(file.data.length);
      central.u16(name.length); central.u16(0); central.u16(0); central.u16(0); central.u16(0); central.u32(0);
      central.u32(offset); central.bytes(name);
    }
    const centralOffset = out.length;
    central.parts.forEach((part) => out.bytes(part));
    out.u32(0x06054b50); out.u16(0); out.u16(0); out.u16(files.length); out.u16(files.length);
    out.u32(central.length); out.u32(centralOffset); out.u16(0);
    const result = new Uint8Array(out.length);
    let pos = 0;
    out.parts.forEach((part) => { result.set(part, pos); pos += part.length; });
    return result;
  }

  /** Sicherer, eindeutiger Dateiname aus einem Projektnamen. */
  function safeName(name, used) {
    const base = (String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "Projekt").slice(0, 80);
    let candidate = base;
    for (let i = 2; used.has(candidate.toLowerCase()); i += 1) candidate = `${base} (${i})`;
    used.add(candidate.toLowerCase());
    return candidate;
  }

  PB.zip = { makeZip, crc32, safeName };
})(window.PB = window.PB || {});
