// Macht aus PaperSkip.svg das Programmsymbol: node icon.mjs → build/appicon.png (macOS) und build/windows/icon.ico
// Für macOS genügt das große Bild. Eigene Fassungen in 16 und 32 px steckt macOS 27 in einen grauen Kasten.
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const root = path.join(import.meta.dirname, '..')
const full = fs.readFileSync(path.join(root, 'PaperSkip.svg'), 'utf8')
const small = full.replace(/<g id="Lines"[\s\S]*?<\/g>/, '') // die Textzeilen verschwimmen bis 24 px zu Flecken
if (small === full) throw new Error('PaperSkip.svg hat keine Gruppe „Lines“ mehr')

/** `margin`: Rand als Anteil der Kante. */
async function draw(size, margin) {
  const canvas = createCanvas(size, size), inset = Math.round(size * margin), edge = size - 2 * inset
  const svg = (size <= 24 ? small : full).replace(/width="\d+" height="\d+"/, `width="${edge}" height="${edge}"`) // gleich in Zielgröße zeichnen, sonst wird es unscharf
  canvas.getContext('2d').drawImage(await loadImage(Buffer.from(svg)), inset, inset)
  return canvas.toBuffer('image/png')
}

fs.writeFileSync(path.join(root, 'build/appicon.png'), await draw(1024, 100 / 1024)) // Apples Raster: 824 von 1024 px

const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256], images = await Promise.all(sizes.map((s) => draw(s, 0)))
const head = Buffer.alloc(6 + 16 * sizes.length)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(sizes.length, 4)
let offset = head.length
images.forEach((png, i) => {
  const at = 6 + 16 * i
  head[at] = head[at + 1] = sizes[i] % 256
  head.writeUInt16LE(1, at + 4)
  head.writeUInt16LE(32, at + 6)
  head.writeUInt32LE(png.length, at + 8)
  head.writeUInt32LE(offset, at + 12)
  offset += png.length
})
fs.writeFileSync(path.join(root, 'build/windows/icon.ico'), Buffer.concat([head, ...images]))
