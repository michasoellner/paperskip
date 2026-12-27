import assert from 'node:assert/strict'
import test from 'node:test'
import { sentence } from '../src/satz.js'

const calm = { open: 0, count: 4, blank: [], left: 0 }
const say = (now) => sentence({ ...calm, ...now })
const spot = { page: 4, name: 'Ort, Datum' }

test('was gerade läuft, geht allem anderen vor', () => {
  assert.deepEqual(say({ busy: 'Sichert …', writes: true, spot }), ['Sichert …'])
  assert.deepEqual(say({ hand: 'sign', tool: 'sign', spot, left: 2 }), ['Klick auf die Linie, an der du unterschreibst.'])
  assert.deepEqual(say({ tool: 'sign', hint: 'Sucht …', signs: 2 }), ['Sucht …'])
  assert.match(say({ tool: 'sign', waiting: true, signs: 0 })[0], /landet gleich/)
  assert.match(say({ locked: true, blank: [3], tool: 'sign' })[0], /Nur zum Lesen/)
})
test('jedes Werkzeug und alles in der Hand hat einen Satz', () => {
  for (const tool of ['sign', 'stamp', 'cut', 'form', 'lock']) assert.ok(say({ tool })[0])
  for (const hand of ['field', 'sign', 'stamp']) assert.ok(say({ hand })[0])
})
test('leere Seiten zuerst, dann die offenen Stellen', () => {
  assert.deepEqual(say({ blank: [3], spot, left: 2 }), ['Seite 3 ist leer. Brauchst du sie?', 'drop', 'keep'])
  assert.deepEqual(say({ blank: [3, 5], count: 6 }), ['2 Seiten sind leer. Brauchst du sie?', 'drop', 'keep'])
  assert.deepEqual(say({ blank: [3, 5], count: 6, open: 5 }), ['Seite 5 ist leer. Brauchst du sie?', 'drop', 'keep'])
  assert.deepEqual(say({ blank: [1, 2, 3, 4] }), ['Klick auf eine Seite, um sie groß zu öffnen.']) // nichts bliebe übrig
  assert.deepEqual(say({ blank: [3], open: 4, spot, left: 2 }), ['Hier fehlt noch: Ort, Datum.', 'fill', 'skip'])
  assert.deepEqual(say({ open: 4, spot: { ...spot, name: 'Unterschrift', sign: true }, left: 1 }), ['Hier fehlt noch: Unterschrift.', 'sign', 'skip'])
  assert.deepEqual(say({ open: 1, spot, left: 1 }), ['Auf Seite 4 ist noch eine Stelle offen.', 'show'])
  assert.deepEqual(say({ spot, left: 2 }), ['Noch 2 Stellen sind offen, weiter auf Seite 4.', 'show'])
})
test('„Das war schon alles“ nur, wenn nichts mehr fehlt', () => {
  assert.match(say({ saved: true, blank: [3] })[0], /^Gesichert/)
  assert.match(say({ saved: true, spot, left: 1 })[0], /noch eine Stelle/)
  assert.match(say({ filled: true, open: 4 })[0], /^Alles ausgefüllt/)
})
