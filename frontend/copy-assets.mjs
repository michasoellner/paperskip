// pdf.js lädt Zeichentabellen, Ersatzschriften und Bilddecoder zur Laufzeit nach, sie müssen offline beiliegen.
import { cpSync } from 'node:fs'
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, { recursive: true })
}
