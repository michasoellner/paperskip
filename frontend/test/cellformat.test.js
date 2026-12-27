import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatCell, formatCode } from '../src/cellformat.js'

const show = (value, code) => formatCell(value, code).text

test('Zahlen erscheinen wie in einem deutschen Excel', () => {
  assert.equal(show(1234.5, 'General'), '1234,5')
  assert.equal(show(0.1 + 0.2, 'General'), '0,3')
  assert.equal(show(1234567.891, '#,##0.00'), '1.234.567,89')
  assert.equal(show(1.005, '0.00'), '1,01')
  assert.equal(show(-3, '0'), '-3')
  assert.equal(show(-0.001, '0.00'), '0,00')
  assert.equal(show(0.195, '0.0%'), '19,5%')
  assert.equal(show(7, '000'), '007')
  assert.equal(show(2.5, '0.0##'), '2,5')
  assert.equal(show(1500000, '#,##0,"k"'), '1.500k')
  assert.equal(show(12345, '0.00E+00'), '1,23E+04')
})

test('Währung, Abschnitte und Farben', () => {
  assert.equal(show(1234.5, '#,##0.00\\ "€"'), '1.234,50 €')
  assert.equal(show(1234.5, '#,##0.00 [$€-407]'), '1.234,50 €')
  assert.equal(show(1234.5, '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-').trim(), '1.234,50 €')
  assert.equal(show(0, '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-').replace(/\s+/g, ' ').trim(), '- €')
  assert.deepEqual(formatCell(-5, '0.00;[Red]-0.00'), { text: '-5,00', color: '#FF0000' })
  assert.equal(show(5, ';;;'), '')
  assert.equal(show('Text', '0.00'), 'Text')
  assert.equal(show('Text', '0;0;0;"Hr. "@'), 'Hr. Text')
})

test('Datum und Uhrzeit', () => {
  const day = 46382.75 // 26.12.2026, 18:00
  assert.equal(show(day, formatCode(14)), '26.12.2026')
  assert.equal(show(day, 'dd/mm/yy\\ hh:mm'), '26/12/26 18:00')
  assert.equal(show(day, '[$-407]dddd, d. mmmm yyyy'), 'Samstag, 26. Dezember 2026')
  assert.equal(show(day, 'h:mm AM/PM'), '6:00 PM')
  assert.equal(show(0.5 + 1 / 1440, 'hh:mm:ss'), '12:01:00')
  assert.equal(show(1.25, '[h]:mm'), '30:00')
  assert.equal(formatCell(44920.75, 'dd.mm.yyyy', true).text, '26.12.2026') // Zählung ab 1904
})
