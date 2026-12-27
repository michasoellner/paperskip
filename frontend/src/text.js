import { uid } from './table.js'

// Getippter Text auf der Seite: {type: 'text', text, size, bold, italic, underline, x, y, w, h}, size in Punkt.
// Arial am Bildschirm und Helvetica im PDF laufen gleich breit, auch fett und kursiv, deshalb passt die Vorschau ohne eigene Schrift.
export const LINE = 1.2 // Zeilenhöhe und
export const BASE = 0.947 // Grundlinie ab Zeilenoberkante, je Schriftgröße
export const RULE = { down: 0.13, thick: 0.06 } // Unterstrich: Mitte unter der Grundlinie und Stärke, je Schriftgröße, wie in style.css
export const INK = '#1c2333'
const FONT = 'Arial, Helvetica, sans-serif'

/** Kann die Standardschrift im PDF alle Zeichen? Sonst kommt der Text als Bild hinein. */
export const isPlain = (text) => /^[\n -~\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/.test(text)

const context = () => document.createElement('canvas').getContext('2d')
const prepare = (ctx, size, { bold, italic }) => Object.assign(ctx, { font: `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${FONT}`, fontKerning: 'none', fillStyle: INK })

/** Lage und Größe für einen Text, dessen linke obere Ecke bei (x, y) liegt. Am Seitenrand rückt er nach innen. */
export function boxOf(item, f) {
  const { text, size, x, y } = item, ctx = prepare(context(), size, item), lines = text.split('\n')
  const w = Math.max(size / 4, ...lines.map((line) => ctx.measureText(line).width)) / f.width, h = (lines.length * LINE * size) / f.height
  const clamp = (v, length) => Math.max(0, Math.min(1 - length, v))
  return { x: clamp(x, w), y: clamp(y, h), w, h }
}

/** Neuer Text, der knapp über der angeklickten Stelle steht: So sitzt er auf der Linie, wenn man die Linie trifft. `look`: Größe und Auszeichnung */
export const newText = (cx, cy, look, f) => ({ id: uid(), type: 'text', text: '', ...look, x: cx, y: cy - (BASE * look.size + 1.5) / f.height, w: 0, h: 0 })

/** Derselbe Text in anderer Größe oder Auszeichnung. Die erste Zeile bleibt auf ihrer Grundlinie. */
export function restyle(item, look, f) {
  const next = { ...item, ...look }
  return { ...next, ...boxOf({ ...next, y: item.y + (BASE * (item.size - next.size)) / f.height }, f) }
}
/** CSS-Klassen für fett, kursiv und unterstrichen */
export const lookOf = ({ bold, italic, underline }) => [bold && 'fett', italic && 'kursiv', underline && 'unterstrichen'].filter(Boolean).join(' ')

/** Der Text als Bild, für Word und Excel und für Zeichen, die der Standardschrift fehlen. */
export function pictureOf(item, f) {
  const zoom = 4, ctx = context(), size = item.size * zoom
  const w = item.w + (item.italic ? (0.2 * item.size) / f.width : 0) // schräge Buchstaben ragen rechts über ihre Breite
  ctx.canvas.width = Math.ceil(w * f.width * zoom)
  ctx.canvas.height = Math.ceil(item.h * f.height * zoom)
  prepare(ctx, size, item)
  item.text.split('\n').forEach((line, i) => {
    const y = (BASE + i * LINE) * size, left = !/^\P{L}*[\p{sc=Arab}\p{sc=Hebr}]/u.test(line), x = left ? 0 : item.w * f.width * zoom, wide = ctx.measureText(line).width
    Object.assign(ctx, left ? { direction: 'ltr', textAlign: 'left' } : { direction: 'rtl', textAlign: 'right' })
    ctx.fillText(line, x, y)
    if (item.underline) ctx.fillRect(left ? 0 : x - wide, y + (RULE.down - RULE.thick / 2) * size, wide, RULE.thick * size)
  })
  return { ...item, w, type: 'image', data: ctx.canvas.toDataURL('image/png') }
}
