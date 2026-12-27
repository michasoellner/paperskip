import { test } from 'node:test'
import assert from 'node:assert/strict'
import { align, byColumn, byRow, commonStyle, fitSize, insertInOrder, limitWidth, snap, tidy } from '../src/ordnung.js'

const F = (name, x, y, w = 200, h = 18, more) => ({ name, field: 'text', x, y, w, h, ...more })
const names = (list) => list.map((i) => i.name).join(' ')
const shape = (r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 10) / 10)

test('zeilenweise: von links nach rechts, dann die nächste Zeile, auch bei leicht schiefen Feldern', () => {
  const list = [F('Ort', 300, 103), F('Mail', 60, 140), F('Name', 60, 60), F('PLZ', 60, 100, 60), F('Tel', 300, 137)]
  assert.equal(names(byRow(list)), 'Name PLZ Ort Mail Tel')
})

test('spaltenweise: erst der linke Block ganz, dann der rechte, volle Breite dazwischen trennt', () => {
  const list = [
    F('Titel', 60, 40, 480), F('A1', 60, 80, 200), F('B1', 340, 80, 200), F('A2', 60, 110, 60), F('A2b', 140, 110, 120),
    F('B2', 340, 110, 200), F('Schluss', 60, 150, 480),
  ]
  assert.equal(names(byColumn(list)), 'Titel A1 A2 A2b B1 B2 Schluss')
  assert.equal(names(byRow(list)), 'Titel A1 B1 A2 A2b B2 Schluss')
})

test('sortieren verliert kein Feld, auch wenn Felder übereinander liegen', () => {
  const list = Array.from({ length: 60 }, (_, i) => F(`f${i}`, (i * 97) % 400, (i * 53) % 700, 30 + ((i * 31) % 200), 12 + (i % 5) * 9))
  for (const sort of [byRow, byColumn]) assert.deepEqual(new Set(sort(list)), new Set(list))
})

test('ein neues Feld reiht sich an seiner Stelle ein, der Rest behält seine Reihenfolge', () => {
  const list = [F('C', 60, 200), F('A', 60, 60), F('D', 60, 260)]
  assert.equal(names(insertInOrder(list, F('B', 60, 230))), 'C B A D')
  assert.equal(names(insertInOrder([F('A', 60, 60), F('B', 60, 100)], F('neu', 60, 20))), 'neu A B')
  assert.equal(names(insertInOrder([F('A', 60, 60)], F('neu', 60, 90))), 'A neu')
})

test('aufräumen: fast Gleiches wird gleich, ein kurzes Feld bleibt kurz', () => {
  const list = [
    F('Name', 130, 66, 250, 26), F('Vorname', 138, 113, 228, 20), F('Straße', 126, 151, 262, 32), F('PLZ', 133, 203, 58, 22),
    F('Ort', 240, 197, 150, 28), F('Telefon', 141, 243, 190, 19), F('Mail', 128, 283, 255, 30), F('Geburtstag', 136, 334, 120, 21),
  ]
  const by = Object.fromEntries(tidy(list).map((r, i) => [list[i].name, r]))
  assert.equal(new Set(Object.values(by).map((r) => r.h)).size, 1)
  const left = ['Name', 'Vorname', 'Straße', 'PLZ', 'Telefon', 'Mail', 'Geburtstag'].map((n) => by[n].x)
  assert.equal(new Set(left).size, 1)
  assert.equal(new Set(['Name', 'Vorname', 'Straße', 'Ort', 'Mail'].map((n) => Math.round(by[n].x + by[n].w))).size, 1)
  assert.equal(by.PLZ.y, by.Ort.y)
  assert.ok(by.PLZ.w < 70 && by.Telefon.w < 220 && by.Geburtstag.w < 140)
  const tops = ['Name', 'Vorname', 'Straße', 'PLZ', 'Telefon', 'Mail', 'Geburtstag'].map((n) => by[n].y), gaps = tops.slice(1).map((y, i) => Math.round((y - tops[i]) * 10))
  assert.equal(new Set(gaps).size, 1)
})

test('aufräumen: Felder kommen auf ihre gedruckte Linie und genau in ihren Kasten', () => {
  const line = { field: 'text', x: 170, y: 109, w: 330, h: 14, line: true }, box = { field: 'text', x: 171, y: 201, w: 128, h: 19 }, tick = { field: 'check', x: 56, y: 300, w: 10, h: 10 }
  const list = [F('auf der Linie', 176, 104, 310, 22), F('PLZ, kurz', 172, 112, 60, 18, { multiline: false }), F('im Kasten', 165, 205, 120, 24), { ...F('Haken', 53, 297, 14, 14), field: 'check' }]
  const [a] = tidy([list[0]], { spots: [line, box, tick] })
  assert.deepEqual(shape(a), [170, 109, 330, 14])
  const [, , c, d] = tidy(list, { spots: [line, box, tick] })
  assert.deepEqual(shape(c), [171, 201, 128, 19])
  assert.deepEqual(shape(d), [56, 300, 10, 10])
  const [short] = tidy([list[1]], { spots: [line] })
  assert.deepEqual(shape(short), [172, 109, 60, 14])
})

test('aufräumen: ohne Linie richtet sich das Feld nach seiner Beschriftung', () => {
  const texts = [{ str: 'Name', x: 60, y: 104, w: 30, h: 10 }, { str: 'Ort', x: 60, y: 139, w: 20, h: 10 }, { str: 'Land', x: 60, y: 160, w: 20, h: 10 }]
  const rows = tidy([F('Name', 120, 95), F('Ort', 124, 126), F('Land', 119, 150)], { texts })
  assert.deepEqual(rows.map((r) => Math.round((r.y + r.h / 2) * 10) / 10), [100.5, 135.5, 156.5])
})

test('aufräumen: mehrzeilige Felder behalten ihre Höhe, Nachbarn schieben sich nie übereinander', () => {
  const [big] = tidy([F('Bemerkung', 60, 60, 300, 90, { multiline: true }), F('a', 60, 200), F('b', 62, 240)])
  assert.equal(big.h, 90)
  const cells = tidy([F('T', 60, 60, 12, 16), F('T2', 73, 60, 12, 16), F('M', 90, 61, 12, 16)])
  for (const [i, r] of cells.entries()) for (const o of cells.slice(i + 1)) assert.ok(r.x + r.w <= o.x + 0.01)
})

test('ausrichten: untereinander an der linken Kante, nebeneinander auf einer Höhe, immer am zuletzt angeklickten Feld', () => {
  const stack = [F('a', 60, 60), F('b', 90, 100), F('c', 75, 150)]
  assert.deepEqual(align(stack, 1).map((r) => r.x), [90, 90, 90])
  assert.deepEqual(align(stack, 1).map((r) => r.y), [60, 100, 150])
  const row = [F('a', 60, 60, 80, 20), F('b', 160, 66, 80, 16), F('c', 260, 55, 80, 20)]
  assert.deepEqual(align(row, 2).map((r) => r.y + r.h / 2), [65, 65, 65])
  assert.deepEqual(align(row, 2).map((r) => r.x), [60, 160, 260])
})

test('gleich breit endet vor dem Nachbarn und vor gedrucktem Text', () => {
  const plz = F('PLZ', 60, 60, 40), ort = F('Ort', 160, 60, 200)
  assert.equal(limitWidth(plz, 200, [plz, ort], [], 595), 96)
  assert.equal(limitWidth(plz, 200, [plz, ort], [{ x: 130, y: 72, w: 20, h: 10 }], 595), 66)
  assert.equal(limitWidth(ort, 600, [plz, ort], [], 595), 435)
})

test('eine Schriftgröße für alle, die auch ins niedrigste Feld passt', () => {
  assert.equal(fitSize(11, [F('a', 0, 0, 10, 14), F('b', 0, 0, 10, 19)]), 11)
  assert.equal(fitSize(12, [F('a', 0, 0, 10, 13), F('b', 0, 0, 10, 60, { multiline: true })]), 11)
  assert.equal(fitSize(11, [F('a', 0, 0, 10, 10)]), 8)
  assert.equal(fitSize(11, [F('a', 0, 0, 10, 6)]), 8)
  assert.deepEqual(commonStyle([{ ...F('a', 0, 0), size: 12 }, { ...F('b', 0, 0), size: 9, font: 'maschine' }, { ...F('c', 0, 0), size: 9, font: 'maschine' }]), { size: 9, font: 'maschine' })
  assert.deepEqual(commonStyle([{ ...F('a', 0, 0), size: 0 }]), { size: 11, font: 'klar' })
})

test('einrasten: an Kante und Zeile der Nachbarn, aber nur in der Nähe', () => {
  const others = [F('a', 100, 100), F('b', 100, 140)], near = { x: 5, y: 5 }
  const got = snap(F('neu', 103, 183), others, near)
  assert.deepEqual([got.x, got.y, got.guides], [100, 183, [{ x: 100 }]])
  const row = snap(F('neu', 330, 143), others, near)
  assert.deepEqual([row.x, row.y, row.guides], [330, 140, [{ y: 149 }]])
  assert.deepEqual(snap(F('neu', 120, 200), others, near).guides, [])
  const wider = snap(F('neu', 150, 183, 153), others, near, 'se')
  assert.deepEqual([wider.x, wider.w], [150, 150])
})

test('zweimal aufräumen ändert nichts mehr', () => {
  const list = [F('a', 130, 66, 250, 26), F('b', 138, 113, 228, 20), F('c', 126, 151, 262, 32), F('d', 133, 203, 58, 22), F('e', 240, 197, 150, 28)], spots = [{ field: 'text', x: 128, y: 70, w: 240, h: 14, line: true }]
  const once = tidy(list, { spots, size: 14 }), twice = tidy(list.map((i, n) => ({ ...i, ...once[n] })), { spots, size: 14 })
  assert.deepEqual(twice.map(shape), once.map(shape))
})
