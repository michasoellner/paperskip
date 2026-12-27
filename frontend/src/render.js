import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { findFields, isBlank, scanIn } from './detect.js'
import { fromAnnotation, readTexts } from './fields.js'
import { askPassword } from './dom.js'
import { t } from './sprache.js'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
const assets = new URL('pdfjs/', document.baseURI).href
const PRINT = 4, MODIFY = 8, COPY = 16 // Rechte in schreibgeschützten PDFs

export const load = (bytes, password) => pdfjs.getDocument({
  data: bytes.slice(), password, verbosity: 0, cMapUrl: `${assets}cmaps/`, cMapPacked: true,
  standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/`,
}).promise

/** Öffnet ein PDF und fragt bei Bedarf nach dem Passwort. null = vom Benutzer abgebrochen.
 *  `toRead`: Ein schreibgeschütztes darf ohne Besitzer-Passwort aufgehen, dann aber nur zum Lesen. */
export async function openPdf(name, bytes, toRead) {
  let password, wrong = false, restricted = false
  for (;;) {
    try {
      const doc = await load(bytes, password)
      const permissions = await doc.getPermissions(), may = (right) => !permissions || [...permissions].includes(right)
      if (password || may(MODIFY)) return { doc, password: password ?? '', restricted }
      if (toRead) return { doc, password: '', locked: true, noPrint: !may(PRINT), noCopy: !may(COPY) }
      restricted = true
      doc.loadingTask.destroy()
    } catch (error) {
      if (error?.name !== 'PasswordException') throw error
      wrong = password != null
    }
    password = await askPassword(name, restricted
      ? t`Dieses PDF ist gegen Änderungen geschützt. Mit dem Besitzer-Passwort lässt es sich bearbeiten.`
      : '', wrong ? password : null)
    if (password === null) return null
  }
}

/** Maße und vorhandene Formularfelder, noch ohne Bild. */
export async function readPage(doc, index) {
  const page = await doc.getPage(index + 1)
  const { width, height } = page.getViewport({ scale: 1 })
  const widgets = (await page.getAnnotations()).map((a) => fromAnnotation(a, page.view, page.rotate)).filter(Boolean)
  return { width, height, widgets, page }
}

const shared = document.createElement('canvas')
async function draw(page, scale, canvas, annotationMode = pdfjs.AnnotationMode.ENABLE_FORMS) {
  const viewport = page.getViewport({ scale })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const task = page.render({ canvas, viewport, annotationMode })
  await task.promise
}

// Ein Bild nach dem anderen: Vorschau, Leerseiten- und Feldsuche teilen sich eine Zeichenfläche.
let queue = Promise.resolve()
const oneByOne = (job) => (queue = queue.then(job, job))

/** Vorschaubild und Leerseiten-Prüfung aus demselben Durchlauf. */
export const preview = (facts) => oneByOne(async () => {
  const { page, width, height } = facts
  const scale = Math.min(1, 1100 / Math.max(width, height))
  await draw(page, scale, shared)
  const image = shared.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, shared.width, shared.height)
  const hasText = (await page.getTextContent()).items.some((t) => t.str?.trim())
  facts.blank = !facts.widgets.length && isBlank(image, scale, hasText)
  const blob = await new Promise((done) => shared.toBlob(done, 'image/jpeg', 0.85))
  facts.thumb = URL.createObjectURL(blob)
  page.cleanup()
})

async function look(facts, taken) {
  const { page, width, height } = facts
  const scale = Math.min(2, 3000 / Math.max(width, height))
  await draw(page, scale, shared)
  const image = shared.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, shared.width, shared.height)
  return findFields(image, scale, readTexts(await page.getTextContent(), page.getViewport({ scale: 1 })), taken)
}
export const detect = (facts, taken) => oneByOne(() => look(facts, taken))

/** Was auf der Seite gedruckt ist, in Punkten: `spots` Linien und Kästen zum Ausfüllen, `texts` Beschriftungen. Bleibt als `facts.paper` liegen. */
export const printed = (facts) => (facts.seen ??= oneByOne(() => look(facts, [])).then(async (spots) => {
  const { page, width, height } = facts
  facts.paper = { spots: spots.map((s) => ({ ...s, x: s.x * width, y: s.y * height, w: s.w * width, h: s.h * height })), texts: readTexts(await page.getTextContent(), page.getViewport({ scale: 1 })) }
}))

/** Rahmen des Scans oder Fotos, aus dem die Seite besteht, sonst null. */
export async function pictured({ page }) {
  const viewport = page.getViewport({ scale: 1 })
  return scanIn(await page.getOperatorList(), pdfjs.OPS, viewport, readTexts(await page.getTextContent(), viewport))
}

/** Legt den Text der Seite unsichtbar in `container`, damit man ihn markieren kann. Liefert die Elemente zu den Textstücken. */
export async function layText(page, content, container, scale) {
  const layer = new pdfjs.TextLayer({ textContentSource: content, container, viewport: page.getViewport({ scale }) })
  await layer.render()
  return layer.textDivs
}
export const drawLarge = (facts, scale, canvas) => draw(facts.page, scale, canvas)
