import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addEntry, clearWhite, keepEntry, listOf } from '../src/library.js'

const image = (...pixels) => ({ data: new Uint8ClampedArray(pixels.flat()), width: pixels.length, height: 1 })

test('weißer Scan-Hintergrund wird durchsichtig, Tinte bleibt', () => {
  const scan = image([250, 250, 250, 255], [20, 30, 120, 255], [252, 250, 249, 255])
  assert.equal(clearWhite(scan), true)
  assert.deepEqual([scan.data[3], scan.data[7], scan.data[11]], [0, 255, 0])
})

test('Bilder mit eigener Transparenz oder farbigem Rand bleiben unverändert', () => {
  assert.equal(clearWhite(image([0, 0, 0, 0], [255, 255, 255, 255])), false)
  assert.equal(clearWhite(image([200, 30, 30, 255], [255, 255, 255, 255], [200, 30, 30, 255])), false)
})

test('Eine Unterschrift vom iPhone kommt erst mit „Dauerhaft speichern“ auf die Festplatte', async () => {
  let stored = [], broken = false
  globalThis.go = { main: { App: { SaveLibrary: async (json) => { if (broken) throw new Error('voll'); stored = JSON.parse(json) } } } }
  const { id } = await addEntry({ kind: 'sign', data: 'a', temp: true })
  assert.deepEqual([listOf('sign').length, stored.length], [1, 0])
  await addEntry({ kind: 'stamp', text: 'Kopie' }) // auch beim Sichern von etwas anderem nicht
  assert.deepEqual(stored.map((e) => e.kind), ['stamp'])
  broken = true
  await assert.rejects(keepEntry(id))
  assert.equal(listOf('sign')[0].temp, true) // der Knopf zum Speichern bleibt
  broken = false
  await keepEntry(id)
  assert.deepEqual(stored.map((e) => [e.kind, 'temp' in e]), [['stamp', false], ['sign', false]])
  delete globalThis.go
})
