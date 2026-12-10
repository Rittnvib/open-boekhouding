// Reads the text of a PDF, on this computer.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
let L;
export async function pdfText(buf) {
  if (buf.subarray(0, 1024).indexOf('%PDF') < 0) return '';
  try {
    if (!L) { const w = console.warn, g = console.log; console.warn = console.log = () => {}; try { L = await import('../public/pdf.min.mjs'); } finally { console.warn = w; console.log = g; } L.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(import.meta.dirname, '..', 'public', 'pdf.worker.min.mjs')).href; }
    const d = await L.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0, useSystemFonts: false, disableFontFace: true }).promise; let out = '';
    for (let p = 1; p <= Math.min(3, d.numPages); p++) { const t = await (await d.getPage(p)).getTextContent(); let y = null; for (const it of t.items) { if (y !== null && Math.abs(it.transform[5] - y) > 3) out += '\n'; else if (out) out += ' '; out += it.str; y = it.transform[5]; } out += '\n'; }
    await d.destroy(); return out;
  } catch { return ''; }
}
