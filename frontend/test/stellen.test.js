import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFilled, isMain, nextOpen, openSpots, signBox } from '../src/stellen.js'

const ort = { id: 'a', field: 'text', name: 'Ort, Datum', x: 0.1, y: 0.69, w: 0.28, h: 0.017 }
const sign = { id: 'b', field: 'sign', name: 'Unterschrift', x: 0.54, y: 0.67, w: 0.28, h: 0.033 }
const page = (...items) => ({ items })

test('eine Stelle ist offen, bis etwas darauf liegt', () => {
  const text = { type: 'text', x: 0.105, y: 0.691, w: 0.15, h: 0.016 }
  assert.deepEqual(openSpots(page(), [ort, sign]).map((s) => s.id), ['a', 'b'])
  assert.deepEqual(openSpots(page(text), [ort, sign]).map((s) => s.id), ['b'])
  assert.deepEqual(openSpots(page({ ...text, y: 0.3 }), [ort]).map((s) => s.id), ['a'])
  assert.deepEqual(openSpots(page(), undefined), [])
})

test('ein Unterschriftsfeld aus der Datei bleibt offen, ein selbst angelegtes erledigt die Stelle', () => {
  assert.equal(openSpots(page({ ...sign, type: 'field', ref: '12R' }), [sign]).length, 1)
  assert.equal(openSpots(page({ ...sign, type: 'field' }), [sign]).length, 0)
  assert.equal(isFilled(page({ ...sign, type: 'field' }), [sign]), false)
  assert.equal(isFilled(page({ ...sign, type: 'image' }), [sign]), true)
})

test('nächste offene Stelle: weiter hinter der letzten, dann von vorn', () => {
  const list = ['a', 'b', 'c'].map((id, i) => ({ spot: { id }, open: i !== 1 }))
  assert.equal(nextOpen(list, null).spot.id, 'a')
  assert.equal(nextOpen(list, 'a').spot.id, 'c')
  assert.equal(nextOpen(list, 'c').spot.id, 'a')
  assert.equal(nextOpen(list.map((x) => ({ ...x, open: false })), 'a'), undefined)
})

test('nur Unterschrift, Ort und Datum tragen ihren Namen offen', () => {
  assert.deepEqual([ort, sign, { name: 'Vorname' }, { name: 'Geburtsort' }].map(isMain), [true, true, false, false])
})

test('die Unterschrift sitzt auf der Linie, passt hinein und bleibt auf der Seite', () => {
  const f = { width: 595, height: 842 }, box = signBox(sign, { ratio: 3, points: 150 }, f)
  const line = sign.y + sign.h
  assert.ok(box.x >= sign.x && box.x + box.w <= sign.x + sign.w + 1e-9)
  assert.ok(box.y < line && box.y + box.h > line && box.y + box.h < line + 12 / 842)
  assert.ok(signBox(sign, { ratio: 0.5, points: 150 }, f).h * 842 <= 56.01) // hochkant: Höhe begrenzt
  const bottom = signBox({ ...sign, y: 0.97, h: 0.03 }, { ratio: 3, points: 150 }, f)
  assert.ok(bottom.y + bottom.h <= 1)
})
