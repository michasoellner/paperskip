import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cutBefore, cutEverywhere, joinWithPrevious, movePages, removePages, shiftPages } from '../src/table.js'

const table = (...parts) => parts.map((s, i) => ({ id: `t${i}`, title: '', pages: [...s].map((id) => ({ id })) }))
const show = (parts) => parts.map((p) => p.pages.map((x) => x.id).join('')).join('|')

test('schneiden, verbinden, alles trennen', () => {
  assert.equal(show(cutBefore(table('abcd'), 'c')), 'ab|cd')
  assert.equal(show(cutBefore(table('ab', 'cd'), 'c')), 'ab|cd')
  assert.equal(show(joinWithPrevious(table('ab', 'cd'), 't1')), 'abcd')
  assert.equal(show(cutEverywhere(table('abc'))), 'a|b|c')
})

test('um einen Platz rücken, am Rand passiert nichts', () => {
  assert.equal(show(shiftPages(table('abcd'), new Set('c'), -1)), 'acbd')
  assert.equal(show(shiftPages(table('abcd'), new Set('bc'), 1)), 'adbc')
  assert.equal(show(shiftPages(table('ab', 'cd'), new Set('c'), -1)), 'acb|d')
  assert.equal(show(shiftPages(table('abc'), new Set('a'), -1)), 'abc')
  assert.equal(show(shiftPages(table('abc'), new Set('c'), 1)), 'abc')
})

test('Seiten verschieben, auch mehrere und über Teile hinweg', () => {
  assert.equal(show(movePages(table('abcd'), new Set('a'), 'c', 'after')), 'bcad')
  assert.equal(show(movePages(table('ab', 'cd'), new Set('ad'), 'c', 'before')), 'b|adc')
  assert.equal(show(movePages(table('a', 'bc'), new Set('a'), 'b', 'before')), 'abc')
  assert.equal(show(movePages(table('abc'), new Set('ab'), 'a', 'after')), 'abc')
})

test('leer gewordene Teile verschwinden', () => {
  assert.equal(show(removePages(table('ab', 'c'), new Set('c'))), 'ab')
})
