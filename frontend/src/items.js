import { h, icon } from './dom.js'
import { autoSize, fonts, hasText } from './ordnung.js'
import { uid } from './table.js'
import { lookOf } from './text.js'

const glyph = { sign: 'signature', choice: 'select' }

/** Zeichnet Stempel und Felder als Ebene über eine Seite. `points` = Anzeigehöhe eines Punkts in CSS-Pixeln. */
export function itemElement(item, points, pageHeight) {
  const style = `left:${item.x * 100}%;top:${item.y * 100}%;width:${item.w * 100}%;height:${item.h * 100}%`
  if (item.type === 'image') return h('div', { class: 'element bild', style }, h('img', { src: item.data, alt: '', draggable: false }))
  if (item.type === 'text') return h('div', { class: `element schrift ${lookOf(item)}`, style: `${style};font-size:${item.size * points}px` }, item.text)
  const size = item.multiline ? 11 : Math.min(12, Math.max(6, item.h * pageHeight * 0.65))
  const el = h('div', { class: `element feld ${item.field}${item.required ? ' pflicht' : ''}`, style: `${style};font-size:${size * points}px` })
  if (item.field === 'check' || item.field === 'radio') { if (item.value) el.append(icon('check')) }
  else if (item.field === 'sign') el.append(icon(glyph.sign))
  else if (item.value) el.append(h('span', { class: 'wert' }, item.value))
  return el
}

/** Setzt ein Bild mit der Mitte auf (cx, cy), aber nie über den Seitenrand hinaus. */
export function placeImage(hand, f, cx, cy) {
  const w = Math.min(0.9, hand.points / f.width), h = (w * f.width) / hand.ratio / f.height
  const clamp = (v, size) => Math.max(0, Math.min(1 - size, v))
  return { id: uid(), type: 'image', kind: hand.kind, data: hand.data, w, h, x: clamp(cx - w / 2, w), y: clamp(cy - h / 2, h) }
}
