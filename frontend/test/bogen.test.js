import test from 'node:test'
import assert from 'node:assert/strict'
import { chase, fan, part, pile, rest, scatter, step, wheel, track } from '../src/bogen.js'

const sizes = [{ w: 1200, h: 820, card: 208 }, { w: 1440, h: 900, card: 250 }, { w: 760, h: 560, card: 132 }, { w: 2200, h: 1300, card: 380 }]
const apart = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by)

test('auf dem Bogen bleibt zwischen zwei Blättern immer ein kleiner Spalt', () => {
  for (const size of sizes) for (let i = 0; i < 5; i++) assert.ok(Math.abs(apart(fan(i, 6, size), fan(i + 1, 6, size)) - 1.05 * size.card) < 0.01)
  assert.ok(step(100, 500) <= Math.PI) // breites Blatt, enger Bogen: rechnet trotzdem
})
test('der Fächer steht gerade in der Mitte und neigt sich nach außen', () => {
  const size = sizes[0], [left, right] = [fan(0, 6, size), fan(5, 6, size)]
  assert.ok(Math.abs(left[2] + right[2]) < 1e-9 && right[2] > 0)
  assert.ok(Math.abs(left[0] + right[0] - size.w) < 1e-6)
  assert.ok(left[1] > fan(2, 6, size)[1]) // außen tiefer
})
test('das Rad dreht jede Karte einmal durch die Mitte', () => {
  for (const size of sizes) for (let i = 0; i < 12; i++) {
    const [x, , turn, , seen] = wheel(i, i, 12, size)
    assert.ok(Math.abs(x - size.w / 2) < 1e-6 && Math.abs(turn) < 1e-9 && seen === 1)
  }
  const hidden = wheel(6, 0, 12, sizes[0])
  assert.equal(hidden[4], 0) // gegenüber ist sie nicht zu sehen
})
test('gestreute Karten lassen Kopfzeile und Mitte frei', () => {
  for (const size of sizes) for (let i = 0; i < 6; i++) {
    const [x, y, turn] = scatter(i, size), a = Math.abs(turn) * Math.PI / 180, wide = size.card * (Math.cos(a) + 1.32 * Math.sin(a)) / 2, tall = size.card * (1.32 * Math.cos(a) + Math.sin(a)) / 2
    assert.ok(y - tall > 56, `Karte ${i} unter der Kopfzeile bei ${size.w}`)
    const text = { left: size.w * 0.28, right: size.w * 0.72, top: size.h * 0.16, bottom: size.h * 0.56 }
    assert.ok(x + wide < text.left || x - wide > text.right || y - tall > text.bottom, `Karte ${i} neben dem Text bei ${size.w}`)
  }
})
test('im Stapel liegen alle Karten fast übereinander, keine genau gerade', () => {
  const size = sizes[0]
  for (let i = 0; i < 12; i++) {
    assert.ok(apart(pile(i, size), [size.w / 2, size.h * 0.62]) < size.card * 0.2)
    assert.ok(Math.abs(pile(i, size)[2]) >= 3)
  }
})
test('Nachgleiten hängt nicht an der Bildrate', () => {
  const run = (frames, dt) => { let v = 0; for (let i = 0; i < frames; i++) v += (1 - v) * chase(0.06, dt); return v }
  assert.ok(Math.abs(run(60, 1000 / 60) - run(120, 1000 / 120)) < 1e-6)
})
test('Abschnitte beginnen bei 0 und enden bei 1', () => {
  assert.deepEqual([part(0.1, 0.2, 0.4), part(0.3, 0.2, 0.4), part(0.9, 0.2, 0.4)].map((v) => +v.toFixed(6)), [0, 0.5, 1])
})
test('nach dem Drehen rastet das Rad ein: ein kleiner Schubs blättert schon, Zittern nicht', () => {
  assert.deepEqual([rest(3, 3.05), rest(3, 3.2), rest(3, 2.8), rest(3, 5.4), rest(3, 0.6)], [3, 4, 2, 5, 1])
})
test('ein Weg führt von Halt zu Halt, davor und danach steht alles still', () => {
  const stops = [[1, [0, 5]], [2, [10, 5]], [3, [10, 9]]]
  assert.deepEqual([0, 1, 1.5, 2, 3, 9].map((u) => track(stops, u)), [[0, 5], [0, 5], [5, 5], [10, 5], [10, 9], [10, 9]])
})
