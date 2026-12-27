import { uid } from './table.js'

// Getippter Text auf der Seite: {type: 'text', text, size, x, y, w, h}, size in Punkt.
// Arial am Bildschirm und Helvetica im PDF laufen gleich breit, deshalb passt die Vorschau ohne eigene Schrift.
export const LINE = 1.2 // Zeilenhöhe und
export const BASE = 0.947 // Grundlinie ab Zeilenoberkante, je Schriftgröße
export const INK = '#1c2333'
const FONT = 'Arial, Helvetica, sans-serif'

/** Kann die Standardschrift im PDF alle Zeichen? Sonst kommt der Text als Bild hinein. */
export const isPlain = (text) => /^[\n -~\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/.test(text)

const context = () => document.createElement('canvas').getContext('2d')
const prepare = (ctx, size) => Object.assign(ctx, { font: `${size}px ${FONT}`, fontKerning: 'none', fillStyle: INK })

/** Lage und Größe für einen Text, dessen linke obere Ecke bei (x, y) liegt. Am Seitenrand rückt er nach innen. */
export function boxOf({ text, size, x, y }, f) {
  const ctx = prepare(context(), size), lines = text.split('\n')
  const w = Math.max(size / 4, ...lines.map((line) => ctx.measureText(line).width)) / f.width, h = (lines.length * LINE * size) / f.height
  const clamp = (v, length) => Math.max(0, Math.min(1 - length, v))
  return { x: clamp(x, w), y: clamp(y, h), w, h }
}

/** Neuer Text, der knapp über der angeklickten Stelle steht: So sitzt er auf der Linie, wenn man die Linie trifft. */
export const newText = (cx, cy, size, f) => ({ id: uid(), type: 'text', text: '', size, x: cx, y: cy - (BASE * size + 1.5) / f.height, w: 0, h: 0 })

/** Der Text als Bild, für Word und Excel und für Zeichen, die der Standardschrift fehlen. */
export function pictureOf(item, f) {
  const zoom = 4, ctx = context()
  ctx.canvas.width = Math.ceil(item.w * f.width * zoom)
  ctx.canvas.height = Math.ceil(item.h * f.height * zoom)
  prepare(ctx, item.size * zoom)
  item.text.split('\n').forEach((line, i) => ctx.fillText(line, 0, (BASE + i * LINE) * item.size * zoom))
  return { ...item, type: 'image', data: ctx.canvas.toDataURL('image/png') }
}
