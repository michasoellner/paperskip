import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib'
import { findFields, isBlank, scanIn } from '../src/detect.js'
import { readTexts } from '../src/fields.js'
import { open, pdfjs, render, scanned } from './helpers.js'

/** Zeichnet mit y von oben, wie man es sieht. */
async function detect(draw, { withText = true, signature } = {}) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([595, 842])
  await doc.embedFont(StandardFonts.Helvetica)
  draw({
    text: (s, x, y, size = 11) => page.drawText(s, { x, y: 842 - y, size }),
    line: (x0, x1, y, thickness = 0.5) => page.drawLine({ start: { x: x0, y: 842 - y }, end: { x: x1, y: 842 - y }, thickness }),
    rect: (x, y, w, h, gray = 0) => page.drawRectangle({ x, y: 842 - y - h, width: w, height: h, borderWidth: 0.75, borderColor: rgb(gray, gray, gray) }),
  })
  const p = await (await open(await doc.save())).getPage(1)
  const texts = withText ? readTexts(await p.getTextContent(), p.getViewport({ scale: 1 })) : []
  if (signature) for (const one of texts) if (one.str === 'Unterschrift') one.str = signature // die Schrift der Testseite kennt nur lateinische Buchstaben
  return findFields(await render(p, 2), 2, texts)
}
const brief = (list) => list.map((f) => `${f.field}:${f.name}`)

test('Schreiblinien, Unterstriche und Punkte werden Textfelder mit passendem Namen', async () => {
  const found = await detect(({ text, line }) => {
    text('Name:', 60, 100); line(100, 300, 102)
    text('Vorname: ____________________  Ort: ____________', 60, 140)
    text('Telefon: ..............................................', 60, 180)
  })
  assert.deepEqual(brief(found), ['text:Name', 'text:Vorname', 'text:Ort', 'text:Telefon'])
  assert.ok(Math.abs(found[0].x * 595 - 100) < 2 && Math.abs(found[0].w * 595 - 200) < 3)
})

test('nur beschriftete Linien gelten als offene Stelle, und bekannt ist, ob links etwas steht', async () => {
  const found = await detect(({ text, line, rect }) => {
    text('Name:', 60, 100); line(100, 300, 102)
    line(60, 220, 700); text('Ort, Datum', 60, 712, 8)
    rect(60, 300, 150, 24); text('Betrag', 66, 316); rect(210, 300, 250, 24)
  })
  assert.deepEqual(found.map((f) => [f.name, !!f.line, !!f.beside]), [['Name', true, true], ['Betrag', false, false], ['Ort, Datum', true, false]])
})

test('Unterschriftszeile wird Unterschriftsfeld, auch mit Beschriftung darunter', async () => {
  const found = await detect(({ text, line }) => {
    line(60, 220, 700); text('Ort, Datum', 60, 712, 8)
    line(320, 520, 700); text('Unterschrift', 320, 712, 8)
  })
  assert.deepEqual(brief(found), ['text:Ort, Datum', 'sign:Unterschrift'])
})

test('Unterschriftszeile wird in jeder Sprache der App erkannt', async () => {
  for (const signature of ['Signed', 'İmza', 'Podpis', 'Подпись', 'Підпис', 'Semnătura', 'Nënshkrimi', 'Îmze', 'التوقيع']) {
    const found = await detect(({ text, line }) => { line(320, 520, 700); text('Unterschrift', 320, 712, 8) }, { signature })
    assert.deepEqual(brief(found), [`sign:${signature}`])
  }
})

test('Beschriftung und Unterstriche in einem Textstück, auch mit vielen schmalen Buchstaben', async () => {
  const found = await detect(({ text }) => {
    text('Unterschrift: ____________________________', 60, 100)
    text('Eintrittsort: ____________________________', 60, 140)
  })
  assert.deepEqual(brief(found), ['sign:Unterschrift', 'text:Eintrittsort'])
})

test('Kästchen werden Häkchen und heißen wie der Text daneben', async () => {
  const found = await detect(({ text, rect }) => {
    rect(60, 90, 10, 10); text('Ja', 76, 99)
    rect(120, 90, 10, 10, 0.6); text('Nein, danke', 136, 99)
  })
  assert.deepEqual(brief(found), ['check:Ja', 'check:Nein, danke'])
})

test('Kästen und Tabellen: leere Zellen und freier Platz neben der Beschriftung', async () => {
  const found = await detect(({ text, rect }) => {
    rect(60, 100, 150, 24); text('Geburtsdatum', 66, 116); rect(210, 100, 250, 24)
    rect(60, 160, 400, 36); text('Anschrift', 63, 169, 7)
    rect(60, 220, 400, 90); text('Bemerkungen', 63, 216, 9)
  })
  assert.deepEqual(brief(found), ['text:Geburtsdatum', 'text:Anschrift', 'text:Bemerkungen'])
  assert.equal(found[0].x * 595 > 209, true)
  assert.equal(found[1].y * 842 > 168, true)
  assert.deepEqual(found.map((f) => f.multiline), [false, false, true])
})

test('Fließtext, unterstrichene Überschriften und Trennlinien sind keine Felder', async () => {
  const found = await detect(({ text, line }) => {
    text('Antrag auf Mitgliedschaft', 60, 80, 20); line(60, 290, 84, 1)
    line(40, 555, 110)
    for (let i = 0; i < 20; i++) text('OBDA Doppelt genaues Quellwerk und große Dinge 0800 98 60', 60, 140 + i * 15)
  })
  assert.deepEqual(brief(found), [])
})

test('ohne Textebene (Scan) werden Felder trotzdem gefunden', async () => {
  const found = await detect(({ text, line, rect }) => {
    text('Name:', 60, 100); line(100, 300, 102); rect(60, 130, 11, 11)
  }, { withText: false })
  assert.deepEqual(brief(found), ['text:Feld', 'check:Häkchen'])
})

test('vorhandene Felder werden nicht doppelt angelegt', async () => {
  const image = createCanvas(200, 200)
  const ctx = image.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 200, 200)
  ctx.strokeRect(20.5, 20.5, 100, 30)
  const data = ctx.getImageData(0, 0, 200, 200)
  assert.equal(findFields(data, 1).length, 1)
  assert.equal(findFields(data, 1, [], [{ x: 0.1, y: 0.1, w: 0.5, h: 0.15 }]).length, 0)
})

function scan(draw) {
  const canvas = createCanvas(595, 842)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, 595, 842)
  ctx.fillStyle = '#222'
  draw(ctx)
  return ctx.getImageData(0, 0, 595, 842)
}

test('Leerseiten: Staub und Scanrand gelten als leer, eine Seitenzahl nicht', () => {
  assert.equal(isBlank(scan(() => {}), 1, false), true)
  assert.equal(isBlank(scan((c) => {
    for (let i = 0; i < 60; i++) c.fillRect((i * 97) % 590, (i * 211) % 840, 2, 2)
    c.fillRect(0, 0, 12, 842)
  }), 1, false), true)
  assert.equal(isBlank(scan((c) => { c.font = '11px Helvetica'; c.fillText('3', 300, 800) }), 1, false), false)
  assert.equal(isBlank(scan(() => {}), 1, true), false)
})

// ---------- Scans ----------

async function scanOn({ bytes }) {
  const page = await (await open(bytes)).getPage(1), viewport = page.getViewport({ scale: 1 })
  return scanIn(await page.getOperatorList(), pdfjs.OPS, viewport, readTexts(await page.getTextContent(), viewport))
}
const close = (a, b) => { for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(a[k] - b[k]) < 0.002, `${k}: ${a[k]} statt ${b[k]}`) }

test('ein Scan wird an seinem Bild erkannt, auch auf gedrehten Seiten und mit erkanntem Text darin', async () => {
  const frame = { x: 56 / 612, y: 33 / 792, w: 500 / 612, h: 726 / 792 }
  close(await scanOn(await scanned()), frame)
  close(await scanOn(await scanned(undefined, (doc, page) => page.drawText('Rechnung', { x: 100, y: 600 }))), frame)
  const { degrees } = await import('@cantoo/pdf-lib')
  close(await scanOn(await scanned({ x: 50, y: 100, width: 400, height: 600 }, (doc, page) => page.setRotation(degrees(90)))), { x: 100 / 792, y: 50 / 612, w: 600 / 792, h: 400 / 612 })
  const beyond = await scanOn(await scanned({ x: -50, y: -50, width: 800, height: 900 }))
  close(beyond, { x: 0, y: 0, w: 1, h: 1 }) // was über die Seite ragt, zählt nicht
})

test('Seiten mit Text neben dem Bild, kleinen Bildern oder ohne Bild sind keine Scans', async () => {
  assert.equal(await scanOn(await scanned({ x: 56, y: 300, width: 500, height: 450 }, (doc, page) => page.drawText('Bildunterschrift', { x: 60, y: 200 }))), null)
  assert.equal(await scanOn(await scanned({ x: 56, y: 600, width: 100, height: 100 })), null)
  const doc = await PDFDocument.create()
  doc.addPage([595, 842]).drawText('Nur Text')
  assert.equal(await scanOn({ bytes: await doc.save() }), null)
})
