import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaOf, cellAt, chunks, columnPixels, widen } from '../src/grid.js'

test('Zellbezüge und Druckbereiche', () => {
  assert.deepEqual(cellAt('A1'), { col: 0, row: 0 })
  assert.deepEqual(cellAt('$AB$12'), { col: 27, row: 11 })
  const used = { left: 1, top: 2, right: 5, bottom: 90 }
  assert.deepEqual(areaOf("'Blatt 1'!$B$3:$D$9", used), { left: 1, top: 2, right: 3, bottom: 8 })
  assert.deepEqual(areaOf('Tabelle1!$C$4', used), { left: 2, top: 3, right: 2, bottom: 3 })
  assert.deepEqual(areaOf('Tabelle1!$A:$D', used), { left: 0, top: 0, right: 3, bottom: 90 })
  assert.deepEqual(areaOf('Tabelle1!$1:$40', used), { left: 0, top: 0, right: 5, bottom: 39 })
  assert.equal(areaOf('#REF!', used), null)
})

test('Ein Druckbereich wächst nur so weit, wie es die Unterschrift braucht', () => {
  assert.equal(widen("'A, B'!$A$1:$E$18", { col: 2, row: 25 }), "'A, B'!$A$1:$E$26")
  assert.equal(widen('T!$B$3:$D$9', { col: 27, row: 1 }), 'T!$B$2:$AB$9')
  assert.equal(widen('T!$B$3:$D$9', { col: 0, row: 4 }), 'T!$A$3:$D$9')
  assert.equal(widen('T!$C$4', { col: 2, row: 3 }), 'T!$C$4')
  assert.equal(widen('T!$C$4', { col: 3, row: 3 }), 'T!$C$4:$D$4')
  assert.equal(widen('T!$A:$D', { col: 5, row: 99 }), 'T!$A:$F')
  assert.equal(widen('T!$1:$40', { col: 5, row: 44 }), 'T!$1:$45')
})

test('Seitenumbruch: volle Seiten, feste Umbrüche, übergroße Zeilen', () => {
  const sizes = [40, 40, 40, 300, 40, 40]
  assert.deepEqual(chunks((i) => sizes[i], 0, 5, 100), [[0, 1], [2, 2], [3, 3], [4, 5]])
  assert.deepEqual(chunks(() => 10, 0, 5, 100, new Set([2])), [[0, 1], [2, 5]])
  assert.deepEqual(chunks(() => 0, 3, 3, 100), [[3, 3]])
})

test('Spaltenbreiten wie in Excel', () => {
  assert.equal(columnPixels(9.140625, 7), 64)
  assert.equal(columnPixels(10.7109375, 7), 75)
})
