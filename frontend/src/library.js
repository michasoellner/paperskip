import { loadLibrary, saveLibrary } from './backend.js'
import { uid } from './table.js'

// Einträge: {id, kind:'sign'|'stamp', data} (Bild) oder {id, kind:'stamp', text, color, date} (Textstempel).
// `temp`: nur bis zum Beenden da und nie auf der Festplatte, etwa die Unterschrift von jemand anderem.
export const colors = { Rot: '#C4372B', Blau: '#2456C8', Grün: '#1F7A4D', Schwarz: '#1C2333' }
export const inks = { Blau: '#1B3A8A', Schwarz: '#1C2333' }
const starter = () => [
  { id: uid(), kind: 'stamp', text: 'Bezahlt', color: colors.Rot },
  { id: uid(), kind: 'stamp', text: 'Eingegangen', color: colors.Blau, date: true },
  { id: uid(), kind: 'stamp', text: 'Kopie', color: colors.Schwarz },
]

let entries = []
export async function initLibrary() {
  await document.fonts.load('600 96px "Barlow Semi Condensed"').catch(console.error) // Textstempel werden damit gezeichnet
  entries = (await loadLibrary()) ?? starter()
}
/** Neuer Wert nach jeder Änderung, damit die Anzeige merkt, wann sie dran ist. */
export const libraryState = () => entries
export const listOf = (kind) => entries.filter((e) => e.kind === kind)

const persist = () => saveLibrary(entries.filter((e) => !e.temp))
export async function addEntry(entry) {
  const added = { id: uid(), ...entry }
  entries = [added, ...entries]
  if (!entry.temp) await persist()
  return added
}
/** Hinterlegt, was bisher nur bis zum Beenden da war. Klappt das nicht, bleibt es dabei. */
export async function keepEntry(id) {
  const before = entries
  entries = entries.map((e) => (e.id === id ? { ...e, temp: undefined } : e))
  try { await persist() } catch (error) { entries = before; throw error }
}
export async function removeEntry(id) {
  const before = entries
  entries = entries.filter((e) => e.id !== id)
  await persist()
  return async () => { entries = before; await persist() }
}

/** Bilddaten eines Eintrags; Textstempel werden erst hier gezeichnet, damit das Datum stimmt. */
export function imageOf(entry) {
  if (entry.data) return entry.data
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const big = '600 96px "Barlow Semi Condensed", sans-serif', small = '600 44px "Barlow Semi Condensed", sans-serif'
  const date = entry.date && new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  ctx.font = big
  let width = ctx.measureText(entry.text).width
  if (date) { ctx.font = small; width = Math.max(width, ctx.measureText(date).width) }
  canvas.width = Math.ceil(width + 96)
  canvas.height = date ? 214 : 160
  ctx.strokeStyle = ctx.fillStyle = entry.color
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 22)
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = big
  ctx.fillText(entry.text, canvas.width / 2, 110)
  if (date) { ctx.font = small; ctx.fillText(date, canvas.width / 2, 170) }
  return canvas.toDataURL('image/png')
}

export const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('Dieses Bild lässt sich nicht lesen.'))
  img.src = src
})

/** Zeichnet eine Bilddatei aufrecht auf eine Fläche, deren lange Seite höchstens `longest` Pixel hat. */
async function drawFile(file, longest, ground) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
    const scale = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    if (ground) { ctx.fillStyle = ground; ctx.fillRect(0, 0, canvas.width, canvas.height) }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return [canvas, ctx]
  } finally {
    URL.revokeObjectURL(url)
  }
}
/** Foto für eine Seite. PDFs kennen weder HEIC noch gedrehte Fotos, deshalb wird alles ein aufrechtes JPEG, so fein wie A4 bei 300 dpi. */
export async function photoToJpeg(bytes) {
  const [canvas] = await drawFile(new Blob([bytes]), 3508, 'white')
  const jpeg = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92))
  return jpeg.arrayBuffer()
}

/** Bilddatei als PNG übernehmen. Deckend weißer Hintergrund (Scan, Foto) wird durchsichtig. */
export async function importImage(file) {
  const [canvas, ctx] = await drawFile(file, 1600)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  if (clearWhite(image)) ctx.putImageData(image, 0, 0)
  return trim(canvas).toDataURL('image/png')
}

/** Vierteldrehung nach links. */
export async function turnLeft(data) {
  const img = await loadImage(data)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalHeight
  canvas.height = img.naturalWidth
  const ctx = canvas.getContext('2d')
  ctx.translate(0, canvas.height)
  ctx.rotate(-Math.PI / 2)
  ctx.drawImage(img, 0, 0)
  return canvas.toDataURL('image/png')
}

export function clearWhite({ data, width, height }) {
  const darkest = (i) => Math.min(data[i], data[i + 1], data[i + 2])
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((p) => p * 4)
  if (!corners.every((i) => data[i + 3] === 255 && darkest(i) > 225)) return false
  for (let i = 0; i < data.length; i += 4) {
    const m = darkest(i)
    data[i + 3] = m >= 225 ? 0 : m > 170 ? Math.round(((225 - m) / 55) * 255) : 255
  }
  return true
}

/** Durchsichtigen Rand abschneiden. */
export function trim(canvas) {
  const { width, height } = canvas
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] < 8) continue
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  if (x1 < 0) return canvas
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1
  out.height = y1 - y0 + 1
  out.getContext('2d').drawImage(canvas, -x0, -y0)
  return out
}
