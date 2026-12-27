import assert from 'node:assert/strict'
import test from 'node:test'
import { findAll, flatten } from '../src/suche.js'

const page = (...lines) => flatten(lines.map((str) => ({ str, hasEOL: true })))

test('findet ohne Rücksicht auf Großschreibung und ß', () => {
  const text = page('Die Straße ist gesperrt.', 'STRASSE frei')
  assert.deepEqual(findAll(text, 'strasse'), [[[0, 4], [0, 9]], [[1, 0], [1, 6]]])
  assert.equal(findAll(text, 'Straße').length, 2)
  assert.deepEqual(findAll(text, 'sperrt.'), [[[0, 17], [0, 23]]])
})
test('findet über Zeilenenden und Trennstriche hinweg', () => {
  const text = page('Das Vereins-', 'heim am Rosen-', 'Weg  ist', '', 'offen')
  assert.deepEqual(findAll(text, 'Vereinsheim'), [[[0, 4], [1, 3]]])
  assert.equal(findAll(text, 'Rosen- Weg ist offen').length, 1) // vor einem Großbuchstaben bleibt der Strich
})
test('Textstücke ohne Zeilenende gehören zusammen, Leeres findet nichts', () => {
  const text = flatten([{ str: 'Pacht' }, { str: 'vertrag' }, { str: ' ' }, { str: '😀 14', hasEOL: true }])
  assert.deepEqual(findAll(text, 'pachtvertrag'), [[[0, 0], [1, 6]]])
  assert.deepEqual(findAll(text, '14'), [[[3, 3], [3, 4]]])
  assert.deepEqual(findAll(text, '  '), [])
})
