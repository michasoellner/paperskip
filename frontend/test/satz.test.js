import assert from 'node:assert/strict'
import test from 'node:test'
import { sentence } from '../src/satz.js'

test('ohne Anlass bleibt die Leiste still', () => {
  assert.equal(sentence({}), '')
  assert.equal(sentence({ stock: 3 }), '')
})
test('was gerade läuft, geht allem anderen vor', () => {
  assert.equal(sentence({ busy: 'Sichert …', writes: true }), 'Sichert …')
  assert.equal(sentence({ hand: 'sign', tool: 'sign' }), 'Klick auf die Linie, an der du unterschreibst.')
  assert.equal(sentence({ tool: 'sign', hint: 'Sucht …', stock: 2 }), 'Sucht …')
  assert.match(sentence({ tool: 'stamp', hint: 'Sucht …', stock: 2 }), /^Welcher Stempel/) // der Rat zum iPhone gehört nur zur Unterschrift
  assert.match(sentence({ locked: true, tool: 'sign' }), /Nur zum Lesen/)
  assert.match(sentence({ order: true, tool: 'form' }), /der Reihe nach/)
})
test('jedes Werkzeug und alles in der Hand hat einen Satz', () => {
  for (const stock of [0, 1]) for (const tool of ['sign', 'stamp', 'cut', 'form', 'lock', 'fit']) assert.ok(sentence({ tool, stock }))
  for (const hand of ['field', 'sign', 'stamp']) assert.ok(sentence({ hand }))
})
