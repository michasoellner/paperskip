import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { PDFDocument, PDFName, StandardFonts, degrees } from '@cantoo/pdf-lib'
import { buildPdf, photoToPdf } from '../src/build.js'
import { BASE, isPlain, RULE } from '../src/text.js'
import { bounds, fields, open, render, text } from './helpers.js'

const near = (a, b, tolerance = 0.006) => {
  for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(a[k] - b[k]) < tolerance, `${k}: ${a[k]} statt ${b[k]}`)
}

async function sample(names, edit) {
  const doc = await PDFDocument.create()
  for (const name of names) doc.addPage([300, 400]).drawText(name, { x: 40, y: 350, size: 18 })
  await edit?.(doc)
  return { bytes: await doc.save() }
}

const form = (names) => sample(names, (doc) => {
  doc.getPages().forEach((page, i) => {
    const field = doc.getForm().createTextField(`Person.Name${i}`)
    field.setText(`Wert ${names[i]}`)
    field.addToPage(page, { x: 50, y: 200, width: 120, height: 20 })
  })
})

const red = () => {
  const canvas = createCanvas(40, 20)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f00'
  ctx.fillRect(0, 0, 40, 20)
  ctx.fillStyle = '#00f'
  ctx.fillRect(0, 0, 10, 10) // blaue Ecke oben links verrät falsche Drehung
  return canvas.toDataURL('image/png')
}

test('fügt Seiten mehrerer Dateien in der Reihenfolge des Tisches zusammen', async () => {
  const sources = { a: await sample(['A1', 'A2']), b: await sample(['B1', 'B2']) }
  const pages = [['b', 1], ['a', 0], ['b', 0]].map(([src, index]) => ({ src, index }))
  assert.deepEqual(await text(await open(await buildPdf({ sources, pages }))), ['B2', 'A1', 'B1'])
})

test('entfernte Seiten stecken nicht mehr in der Datei', async () => {
  const secret = await form(['Offen', 'Geheim', 'Auch offen'])
  const other = await form(['X', 'Verborgen'])
  const out = await buildPdf({
    sources: { a: secret, b: other },
    pages: [{ src: 'a', index: 2 }, { src: 'a', index: 0 }, { src: 'b', index: 0 }],
  })
  const doc = await PDFDocument.load(out)
  const leaves = doc.context.enumerateIndirectObjects().filter(([, o]) => o.get?.(PDFName.of('Type')) === PDFName.of('Page'))
  assert.equal(leaves.length, 3)
  const values = doc.getForm().getFields().map((f) => f.getText())
  assert.deepEqual(values.sort(), ['Wert Auch offen', 'Wert Offen', 'Wert X'])
})

for (const angle of [0, 90, 180, 270]) {
  test(`Bild und Feld sitzen richtig bei ${angle}° Drehung und verschobener CropBox`, async () => {
    const source = await sample(['Seite'], (doc) => {
      const page = doc.getPage(0)
      page.setCropBox(30, 20, 240, 340)
      page.setRotation(degrees(angle))
    })
    const spot = { x: 0.2, y: 0.55, w: 0.4, h: 0.12 }
    const items = [
      { type: 'image', data: red(), ...spot },
      { type: 'field', field: 'text', name: 'Ort', x: 0.1, y: 0.8, w: 0.5, h: 0.06 },
      { type: 'field', field: 'sign', name: 'Unterschrift', x: 0.1, y: 0.9, w: 0.5, h: 0.06 },
    ]
    const doc = await open(await buildPdf({ sources: { a: source }, pages: [{ src: 'a', index: 0, items }] }))
    const image = await render(await doc.getPage(1), 2)
    near(bounds(image, (r, g, b) => (r > 200 && g < 60 && b < 60) || (b > 200 && r < 60 && g < 60)), spot)
    near(bounds(image, (r, g, b) => b > 200 && r < 60 && g < 60), { ...spot, w: 0.1, h: 0.06 })
    const [ort, sign] = await fields(doc)
    assert.equal(ort.name, 'Ort')
    near(ort, items[1])
    assert.equal(sign.field, 'sign')
    near(sign, items[2])
  })
}

test('Formulare überleben das Zusammenfügen, gleiche Namen bleiben getrennt', async () => {
  const sources = { a: await form(['A']), b: await form(['B']) }
  const out = await buildPdf({ sources, pages: [{ src: 'a', index: 0 }, { src: 'b', index: 0 }] })
  const doc = await open(out)
  const [one] = await fields(doc, 1), [two] = await fields(doc, 2)
  assert.equal(one.value, 'Wert A')
  assert.equal(two.value, 'Wert B')
  assert.notEqual(one.name, two.name)
  assert.equal((await PDFDocument.load(out)).getForm().getFields().length, 2)
})

test('vorhandene Felder lassen sich ändern, umbenennen und löschen', async () => {
  const source = await sample(['Antrag'], (doc) => {
    const page = doc.getPage(0), f = doc.getForm()
    const add = (field, y, h = 20) => field.addToPage(page, { x: 50, y, width: 120, height: h })
    add(f.createTextField('Person.Vorname'), 300)
    add(f.createTextField('Person.Weg'), 270)
    add(f.createCheckBox('Ja'), 240)
    const list = f.createDropdown('Land'); list.addOptions(['DE', 'AT']); add(list, 200)
    const radio = f.createRadioGroup('Wahl')
    radio.addOptionToPage('eins', page, { x: 50, y: 150, width: 15, height: 15 })
    radio.addOptionToPage('zwei', page, { x: 90, y: 150, width: 15, height: 15 })
  })
  const widgets = await fields(await open(source.bytes))
  assert.deepEqual(widgets.map((w) => w.field), ['text', 'text', 'check', 'choice', 'radio', 'radio'])

  const items = widgets.filter((w) => w.name !== 'Person.Weg').map((w) => ({ ...w }))
  Object.assign(items[0], { name: 'Vorname', value: 'Jörg', required: true, x: 0.3, w: 0.5 })
  items[1].value = true
  Object.assign(items[2], { options: ['DE', 'AT', 'CH'], value: 'CH' })
  items[4].value = true
  items.push({ type: 'field', field: 'text', name: 'Vorname', x: 0.1, y: 0.02, w: 0.3, h: 0.05, frame: true })

  const doc = await open(await buildPdf({ sources: { a: source }, pages: [{ src: 'a', index: 0, items, widgets }] }))
  const after = await fields(doc)
  assert.deepEqual(after.map((f) => f.name), ['Vorname 2', 'Vorname', 'Ja', 'Land', 'Wahl', 'Wahl'])
  assert.equal(after[1].value, 'Jörg')
  assert.equal(after[1].required, true)
  near(after[1], items[0])
  assert.equal(after[2].value, true)
  assert.deepEqual([after[3].value, after[3].options], ['CH', ['DE', 'AT', 'CH']])
  assert.deepEqual(after.slice(4).map((r) => r.value), [false, true])
})

test('unveränderte Felder bleiben unangetastet', async () => {
  const source = await form(['A'])
  const widgets = await fields(await open(source.bytes))
  const pages = [{ src: 'a', index: 0, widgets, items: widgets.map((w) => ({ ...w })) }]
  const [after] = await fields(await open(await buildPdf({ sources: { a: source }, pages })))
  assert.deepEqual({ ...after, ref: 0 }, { ...widgets[0], ref: 0 })
})

test('Zeichen außerhalb der Standardschrift brechen das Sichern nicht ab', async () => {
  const items = [{ type: 'field', field: 'text', name: 'Name', value: 'Łukasz Çelik 李', x: 0.1, y: 0.5, w: 0.5, h: 0.06 }]
  const out = await buildPdf({ sources: { a: await sample(['A']) }, pages: [{ src: 'a', index: 0, items }] })
  assert.equal((await fields(await open(out)))[0].value, 'Łukasz Çelik 李')
})

test('Passwort setzen und wieder entfernen, auch mit Umlauten', async () => {
  const pages = [{ src: 'a', index: 0 }]
  const locked = await buildPdf({ sources: { a: await sample(['Geheim']) }, pages, password: 'Süß€ 1' })
  await assert.rejects(open(locked), { name: 'PasswordException' })
  await assert.rejects(open(locked, 'falsch'), { name: 'PasswordException' })
  assert.deepEqual(await text(await open(locked, 'Süß€ 1')), ['Geheim'])
  assert.ok([...await (await open(locked, 'Süß€ 1')).getPermissions()].includes(4), 'Drucken muss erlaubt bleiben')
  assert.ok(Buffer.from(locked).toString('latin1').includes('AESV3'))

  const free = await buildPdf({ sources: { a: { bytes: locked, password: 'Süß€ 1' } }, pages })
  assert.deepEqual(await text(await open(free)), ['Geheim'])
  assert.ok(!Buffer.from(free).toString('latin1').includes('/Encrypt'))
})

test('nur gegen Änderungen geschützte Dateien (leeres Öffnen-Passwort) lassen sich verarbeiten', async () => {
  const doc = await PDFDocument.create()
  doc.addPage([300, 400]).drawText('Nur lesen')
  doc.encrypt({ userPassword: '', ownerPassword: 'chef', permissions: { printing: 'highResolution' } })
  const bytes = await doc.save()
  assert.ok(![...await (await open(bytes)).getPermissions()].includes(8))
  for (const password of ['', 'chef']) {
    const out = await buildPdf({ sources: { a: { bytes, password } }, pages: [{ src: 'a', index: 0 }] })
    assert.deepEqual(await text(await open(out)), ['Nur lesen'])
  }
})

test('Ein Stempel auf vielen Seiten steckt nur einmal in der Datei', async () => {
  const data = red(), sources = { a: await sample(['A', 'B', 'C', 'D']) }
  const imagesFor = async (stamped) => {
    const pages = [0, 1, 2, 3].map((index) => ({
      src: 'a', index, items: index < stamped ? [{ type: 'image', data, x: 0.1, y: 0.1, w: 0.2, h: 0.1 }] : [],
    }))
    const doc = await PDFDocument.load(await buildPdf({ sources, pages }))
    return doc.context.enumerateIndirectObjects().filter(([, o]) => o.dict?.get(PDFName.of('Subtype')) === PDFName.of('Image')).length
  }
  const one = await imagesFor(1)
  assert.ok(one > 0)
  assert.equal(await imagesFor(4), one)
})

for (const angle of [0, 90, 180, 270]) {
  test(`Getippter Text steht bei ${angle}° Drehung an seinem Platz und bleibt Text`, async () => {
    const source = await sample([''], (doc) => {
      const page = doc.getPage(0)
      page.setCropBox(20, 30, 250, 330)
      page.setRotation(degrees(angle))
    })
    const [width, height] = angle % 180 ? [330, 250] : [250, 330]
    const item = { type: 'text', text: 'HHHH\nÄrger für 5 €', size: 20, x: 0.2, y: 0.3, w: 0.5, h: 48 / height }
    const doc = await open(await buildPdf({ sources: { a: source }, pages: [{ src: 'a', index: 0, items: [item] }] }))
    assert.deepEqual(await text(doc), ['HHHHÄrger für 5 €'])
    const image = await render(await doc.getPage(1), 2)
    const top = { data: image.data, width: image.width, height: Math.floor((item.y + 24 / height) * image.height) } // nur die erste Zeile, „H“ steht genau auf der Grundlinie
    const box = bounds(top, (r, g, b) => r + g + b < 380)
    const bottom = (box.y + box.h) * top.height / image.height
    assert.ok(Math.abs(box.x - item.x) * width < 3, `links: ${box.x}`)
    assert.ok(Math.abs((bottom - item.y) * height - BASE * 20) < 1, `Grundlinie: ${bottom}`)
  })
}

for (const angle of [0, 90, 180, 270]) {
  test(`Fett, kursiv und unterstrichen kommen bei ${angle}° Drehung ins PDF`, async () => {
    const source = await sample(['', ''], (doc) => doc.getPages().forEach((page) => page.setRotation(degrees(angle))))
    const look = { type: 'text', size: 40, x: 0.2, y: 0.3 }
    const items = [{ ...look, text: 'iiii', bold: true, underline: true }, { ...look, y: 0.6, text: 'Schräg', italic: true }, { ...look, y: 0.8, text: 'beides', bold: true, italic: true }]
    const bytes = await buildPdf({ sources: { a: source }, pages: [0, 1].map((index) => ({ src: 'a', index, items })) })
    const doc = await open(bytes), page = await doc.getPage(1), { width, height } = page.getViewport({ scale: 1 })
    assert.deepEqual(await text(doc), ['iiiiSchrägbeides', 'iiiiSchrägbeides'])
    const image = await render(page, 2)
    const box = bounds({ ...image, data: image.data, width: image.width, height: Math.floor(image.height * 0.5) }, (r, g, b) => r + g + b < 380)
    assert.ok(Math.abs(box.w * width - 4 * 0.278 * 40) < 2, `Strich so lang wie „iiii“ in fett: ${box.w * width}`)
    assert.ok(Math.abs((box.y + box.h) * 0.5 * height - (0.3 * height + (BASE + RULE.down + RULE.thick / 2) * 40)) < 1, `Unterkante des Strichs: ${(box.y + box.h) * 0.5 * height}`)
    const fonts = (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().map(([, o]) => o.get?.(PDFName.of('BaseFont'))?.asString()).filter((name) => name?.startsWith('/Helvetica-'))
    assert.deepEqual(fonts.sort(), ['/Helvetica-Bold', '/Helvetica-BoldOblique', '/Helvetica-Oblique']) // je Schnitt einmal, auch über zwei Seiten
  })
}

test('isPlain lässt genau das durch, was die Standardschrift im PDF kann', async () => {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
  for (let code = 32; code < 0x2200; code++) {
    const char = String.fromCharCode(code)
    let able = true
    try { font.encodeText(char) } catch { able = false }
    if (isPlain(char)) assert.ok(able, `„${char}“ U+${code.toString(16)}`)
  }
  assert.ok(isPlain('Erfurt, 26.12.2026 – „Grüße“ für 5 €\nß'))
  assert.ok(!isPlain('Łódź') && !isPlain('✓') && !isPlain('😀'))
})

test('Ein Foto wird eine A4-Seite, hoch oder quer wie das Bild, und bleibt unverzerrt', async () => {
  for (const [w, h, page] of [[400, 300, [842, 595]], [300, 400, [595, 842]], [100, 900, [595, 842]]]) {
    const canvas = createCanvas(w, h), ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f00'
    ctx.fillRect(0, 0, w, h)
    const image = await render(await (await open(await photoToPdf(canvas.toBuffer('image/jpeg')))).getPage(1))
    assert.ok(Math.abs(image.width - page[0]) < 2 && Math.abs(image.height - page[1]) < 2, `${image.width}×${image.height}`)
    const box = bounds(image, (r, g) => r > 200 && g < 60)
    assert.ok(Math.abs((box.w * image.width) / (box.h * image.height) - w / h) < 0.02, 'verzerrt')
    assert.ok(Math.abs(box.x + box.w / 2 - 0.5) < 0.005 && Math.abs(box.y + box.h / 2 - 0.5) < 0.005 && box.x * image.width > 20 && box.y * image.height > 20, 'nicht mittig oder ohne Rand')
  }
})
