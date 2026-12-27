import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropFor, filled, fitPages, laid, pulled, sheetFor, turned, within } from '../src/geometry.js'

const a4 = { width: 600, height: 800 }
const near = (a, b) => { for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k}: ${a[k]} statt ${b[k]}`) }

test('ein gedrehtes Bild behält Größe und Mitte', () => {
  const before = { x: 0.4, y: 0.4, w: 60 / 600, h: 160 / 800 }
  const after = turned(before, a4)
  near(after, { x: 0.45 - 80 / 600, y: 0.5 - 30 / 800, w: 160 / 600, h: 60 / 800 })
  near(turned(after, a4), before)
})

test('ein gedrehtes Bild bleibt ganz auf der Seite', () => {
  const edge = turned({ x: 0.95, y: 0, w: 0.05, h: 0.3 }, a4)
  assert.ok(edge.x >= 0 && edge.x + edge.w <= 1 + 1e-9 && edge.y >= 0)
  const tall = turned({ x: 0.4, y: 0, w: 0.2, h: 1 }, a4) // 120 x 800 passt quer nicht auf 600
  near(tall, { x: 0, y: tall.y, w: 1, h: 90 / 800 })
})

const pages = (count, width = 595, height = 842) => Array.from({ length: count }, () => ({ width, height }))
const sizes = { least: 180, most: 300, gap: 32, foot: 56, frame: null }

test('wenige Seiten wachsen mit dem Fenster, aber nicht über die Schärfe hinaus', () => {
  assert.equal(fitPages([pages(4)], { width: 916, height: 670 }, sizes), 197) // vier nebeneinander füllen die Breite
  assert.equal(fitPages([pages(4)], { width: 1200, height: 900 }, sizes), 268)
  assert.equal(fitPages([pages(1)], { width: 1436, height: 900 }, sizes), 300)
})

test('passt nicht alles ins Fenster, bleiben volle Zeilen in Mindestbreite', () => {
  assert.equal(fitPages([pages(64)], { width: 916, height: 670 }, { ...sizes, least: 122 }), 151) // fünf Spalten statt fünf und Rest
  assert.equal(fitPages([pages(4)], { width: 100, height: 400 }, sizes), 180)
})

test('Folien im Querformat füllen die Zeile genauso', () => {
  const width = fitPages([pages(30, 960, 540)], { width: 1000, height: 600 }, { ...sizes, least: 100 })
  const across = Math.floor(1000 / (width * 1.6 + 32))
  assert.ok(1000 - across * (width * 1.6 + 32) < 10, `Rest bei Breite ${width}`)
})

test('mehrere Dateien liegen nebeneinander', () => {
  const frame = { side: 40, head: 80, least: 192 }
  assert.equal(fitPages([pages(1), pages(1), pages(1)], { width: 916, height: 670 }, { ...sizes, frame }), 233)
  // Beim Trennen einer langen Datei bleibt es bei vier Spalten
  assert.equal(fitPages([pages(14)], { width: 916, height: 670 }, { ...sizes, least: 172 }), 197)
  assert.equal(fitPages([pages(8), pages(6)], { width: 916, height: 670 }, { ...sizes, least: 172, frame }), 187)
})

// ---------- Scan auf A4 ----------

const letter = { width: 612, height: 792 }, scan = { x: 56 / 612, y: 33 / 792, w: 500 / 612, h: 726 / 792 } // so kommt ein Scan vom iPhone an: US-Letter mit Rand

test('ein Scan kommt auf A4, hoch oder quer wie er selbst, und liegt zuerst unverzerrt da', () => {
  const sheet = sheetFor(scan, letter), to = laid(scan, letter, sheet)
  assert.deepEqual([sheet.width, sheet.height], [595.28, 841.89])
  assert.equal(sheetFor({ x: 0, y: 0, w: 1, h: 0.5 }, letter).width, 841.89)
  assert.ok(Math.abs((to.w * sheet.width) / (to.h * sheet.height) - 500 / 726) < 1e-9)
  assert.ok(to.x > 0 && to.y > 0 && to.x + to.w < 1 && to.y + to.h < 1)
})

test('„Ganzes A4“ füllt das Blatt, ein Kassenzettel bleibt unverzerrt in der Mitte', () => {
  near(filled(scan, letter, sheetFor(scan, letter)), { x: 0, y: 0, w: 1, h: 1 })
  const slip = { x: 0.3, y: 0.05, w: 200 / 612, h: 700 / 792 }, sheet = sheetFor(slip, letter), to = filled(slip, letter, sheet)
  assert.equal(to.h, 1)
  assert.ok(Math.abs((to.w * sheet.width) / (to.h * sheet.height) - 200 / 700) < 1e-9 && Math.abs(to.x + to.w / 2 - 0.5) < 1e-9)
})

test('der Ausschnitt bringt den Scan genau dorthin, wohin er gezogen wurde', () => {
  near(cropFor(scan, { x: 0, y: 0, w: 1, h: 1 }), scan)
  for (const to of [{ x: 0.1, y: 0.2, w: 0.5, h: 0.6 }, { x: -0.05, y: 0, w: 1.1, h: 1 }]) near(within(scan, cropFor(scan, to)), to)
})

test('Kanten rasten am Blattrand ein, erst deutlich darüber hinaus wird abgeschnitten', () => {
  const r = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, fang = { x: 0.01, y: 0.01 }
  near(pulled(r, 'nw', -0.095, -0.092, fang), { x: 0, y: 0, w: 0.9, h: 0.9 }) // kurz vor dem Rand
  near(pulled(r, 'se', 0.12, 0.12, fang), { x: 0.1, y: 0.1, w: 0.9, h: 0.9 }) // etwas darüber hinaus
  near(pulled(r, 'e', 0.15, 0.5, fang), { x: 0.1, y: 0.1, w: 0.92, h: 0.8 }) // weit darüber hinaus, die andere Richtung zählt nicht
  near(pulled(pulled(r, 'e', 0.15, 0, fang), 'e', -0.15, 0, fang), r) // und wieder zurück
  near(pulled(r, 'w', -0.004, 0), { x: 0.096, y: 0.1, w: 0.804, h: 0.8 }) // mit der Tastatur ohne Fang
})

test('Verschieben ändert die Größe nicht, und ein Rest des Scans bleibt immer auf dem Blatt', () => {
  const r = { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }
  near(pulled(r, 'nesw', 0.395, 0, { x: 0.01, y: 0.01 }), { x: 0.5, y: 0.1, w: 0.5, h: 0.5 })
  const away = pulled(r, 'nesw', 9, -9)
  assert.ok(away.x <= 0.9 && away.y + away.h >= 0.1 - 1e-9 && away.w === 0.5)
  for (const sides of ['e', 'w', 'n', 's']) { const tiny = pulled(r, sides, sides === 'e' ? -9 : 9, sides === 's' ? -9 : 9); assert.ok(tiny.w >= 0.1 - 1e-9 && tiny.h >= 0.1 - 1e-9) }
})
