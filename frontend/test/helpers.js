import { createCanvas } from '@napi-rs/canvas'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { fromAnnotation } from '../src/fields.js'

const root = new URL('../node_modules/pdfjs-dist/', import.meta.url).pathname
export const open = (bytes, password) => pdfjs.getDocument({
  data: bytes.slice(), password, verbosity: 0, standardFontDataUrl: decodeURIComponent(root) + 'standard_fonts/',
}).promise

export async function render(page, scale = 1) {
  const viewport = page.getViewport({ scale })
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({ canvas, viewport }).promise
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
}

/** Umrandung aller Pixel, die `match(r, g, b)` erfüllen, als Anteil der angezeigten Seite. */
export function bounds(image, match) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const i = (y * image.width + x) * 4
    if (!match(image.data[i], image.data[i + 1], image.data[i + 2])) continue
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1)
  }
  return { x: x0 / image.width, y: y0 / image.height, w: (x1 - x0) / image.width, h: (y1 - y0) / image.height }
}

export const text = async (doc) => {
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    pages.push((await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str).join(''))
  }
  return pages
}

export async function fields(doc, n = 1) {
  const page = await doc.getPage(n)
  return (await page.getAnnotations()).map((a) => fromAnnotation(a, page.view, page.rotate)).filter(Boolean)
}
