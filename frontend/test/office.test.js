import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { markFor, signOffice } from '../src/office.js'
import { paragraphMark, paragraphOf } from '../src/wordxml.js'

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const pack = (files) => { const zip = new JSZip(); for (const [name, text] of Object.entries(files)) zip.file(name, text); return zip.generateAsync({ type: 'uint8array' }) }
const read = async (bytes) => { const zip = await JSZip.loadAsync(bytes); return { zip, text: (name) => zip.file(name)?.async('string') } }
const types = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'
const without = (xml, start, end) => xml.slice(0, xml.indexOf(start)) + xml.slice(xml.lastIndexOf(end) + end.length)

const body = '<w:p/><w:p w:rsidR="1"><w:pPr><w:jc w:val="left"/><w:pPrChange w:id="1"><w:pPr><w:b/></w:pPr></w:pPrChange></w:pPr><w:r><w:t>Unterschrift &amp; Datum</w:t></w:r></w:p><w:proofErr/><w:p><w:r><w:t>Ende</w:t></w:r></w:p>'
const word = () => pack({
  '[Content_Types].xml': types,
  'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  'word/vbaProject.bin': 'Makro',
})
const inWord = (p, more) => ({ p, dx: 10, dy: -5, w: 150, h: 50, data: png, ...more })

test('Word: das Bild sitzt im richtigen Absatz, der Rest bleibt Zeichen für Zeichen gleich', async () => {
  const before = await word()
  const { zip, text } = await read(await signOffice('word', before, [inWord(1)]))
  const xml = await text('word/document.xml')
  assert.match(xml, /<\/w:pPrChange><\/w:pPr><w:r><w:rPr><w:noProof\/><\/w:rPr><w:drawing>.*<\/w:drawing><\/w:r><w:r><w:t>Unterschrift &amp; Datum/)
  assert.match(xml, /relativeFrom="column"><wp:posOffset>127000</)
  assert.match(xml, /relativeFrom="paragraph"><wp:posOffset>-63500</)
  assert.equal(without(xml, '<w:r><w:rPr><w:noProof/>', '</w:drawing></w:r>'), await (await read(before)).text('word/document.xml'))
  assert.match(await text('[Content_Types].xml'), /<Default Extension="png" ContentType="image\/png"\/>/)
  const id = /r:embed="(\w+)"/.exec(xml)[1]
  const target = new RegExp(`Id="${id}"[^>]*Target="([^"]+)"`).exec(await text('word/_rels/document.xml.rels'))[1]
  assert.ok(zip.file(`word/${target}`))
  assert.equal(await text('word/vbaProject.bin'), 'Makro')
})

test('Word: leere Absätze und mehrfaches Unterschreiben', async () => {
  const once = await signOffice('word', await word(), [inWord(0), inWord(2)])
  const { text } = await read(await signOffice('word', once, [inWord(0)]))
  const xml = await text('word/document.xml')
  assert.match(xml, /<w:p><w:r><w:rPr><w:noProof\/>/)
  const ids = [...xml.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1])
  assert.equal(ids.length, 3)
  assert.equal(new Set(ids).size, 3)
  const rels = [...(await text('word/_rels/document.xml.rels')).matchAll(/ Id="(\w+)"/g)].map((m) => m[1])
  assert.equal(new Set(rels).size, rels.length)
})

test('Word: die Marke eines Absatzes führt wieder zu seiner Nummer', () => {
  for (const i of [0, 7, 1234]) assert.equal(paragraphOf(paragraphMark(i)), i)
})

test('Word: findet eine Unterschrift ihren Absatz nicht, wird nichts gesichert', async () => {
  for (const p of [NaN, 99]) await assert.rejects(signOffice('word', await word(), [inWord(1), inWord(p)]), /Unterschrift/)
})

const sheet = (tail) => `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"/></sheetData><conditionalFormatting><cfRule><extLst><ext/></extLst></cfRule></conditionalFormatting><pageMargins left="1"/>${tail}</worksheet>`
const inExcel = { sheet: 'xl/worksheets/sheet1.xml', col: 2, colOff: 10, row: 30, rowOff: 4, w: 150, h: 50, data: png }

test('Excel: ein Blatt ohne Zeichnung bekommt eine, an der vom Schema verlangten Stelle', async () => {
  const before = sheet('<legacyDrawing r:id="x"/><tableParts/><extLst/>')
  const { zip, text } = await read(await signOffice('excel', await pack({ '[Content_Types].xml': types, 'xl/worksheets/sheet1.xml': before }), [inExcel, { ...inExcel, row: 40 }]))
  const xml = await text('xl/worksheets/sheet1.xml')
  assert.match(xml, /<pageMargins left="1"\/><drawing [^>]*r:id="(\w+)"\/><legacyDrawing/)
  assert.equal(xml.replace(/<drawing [^>]*\/>/, ''), before)
  const target = /Target="\.\.\/([^"]+)"/.exec(await text('xl/worksheets/_rels/sheet1.xml.rels'))[1]
  const drawing = await text(`xl/${target}`)
  assert.equal(drawing.match(/<xdr:oneCellAnchor/g).length, 2)
  assert.match(drawing, /<xdr:col>2<\/xdr:col><xdr:colOff>95250<\/xdr:colOff><xdr:row>30<\/xdr:row><xdr:rowOff>38100</)
  assert.match(drawing, /<xdr:ext cx="1428750" cy="476250"\/>/)
  assert.match(await text('[Content_Types].xml'), new RegExp(`PartName="/xl/${target}"`))
  assert.equal(zip.file(/^xl\/media\//).length, 1) // dasselbe Bild nur einmal ablegen
})

test('Excel: vorhandene Zeichnungen bleiben und werden ergänzt', async () => {
  const old = '<xdr:oneCellAnchor><xdr:pic><xdr:cNvPr id="7" name="Logo"/></xdr:pic></xdr:oneCellAnchor>'
  const files = {
    '[Content_Types].xml': types,
    'xl/worksheets/sheet1.xml': sheet('<drawing r:id="rId5"/>'),
    'xl/worksheets/_rels/sheet1.xml.rels': '<Relationships xmlns="r"><Relationship Target="/xl/drawings/drawing4.xml" Type="t/drawing" Id="rId5"/></Relationships>',
    'xl/drawings/drawing4.xml': `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing">${old}</xdr:wsDr>`,
  }
  const { text } = await read(await signOffice('excel', await pack(files), [inExcel]))
  assert.equal(await text('xl/worksheets/sheet1.xml'), files['xl/worksheets/sheet1.xml'])
  const drawing = await text('xl/drawings/drawing4.xml')
  assert.ok(drawing.includes(old))
  assert.match(drawing, /<xdr:cNvPr id="8"/)
  assert.match(await text('xl/drawings/_rels/drawing4.xml.rels'), /Target="\.\.\/media\//)
})

test('Excel: eine Unterschrift neben dem Druckbereich nimmt ihn mit, andere Bereiche bleiben', async () => {
  const book = (first) => `<workbook><sheets/><definedNames><definedName name="_xlnm.Print_Area" localSheetId="1">B!$A$1:$B$2</definedName><definedName localSheetId="0" name="_xlnm.Print_Area">${first}</definedName><definedName name="Summe">A!$A$1</definedName></definedNames></workbook>`
  const files = { '[Content_Types].xml': types, 'xl/workbook.xml': book("'A &amp; B, C'!$A$1:$E$18,'A &amp; B, C'!$G$1:$H$4"), 'xl/worksheets/sheet1.xml': sheet('') }
  const sign = async (print) => (await read(await signOffice('excel', await pack(files), [{ ...inExcel, print }]))).text('xl/workbook.xml')
  assert.equal(await sign({ sheet: 0, part: 0, from: { col: 2, row: 25 }, to: { col: 3, row: 28 } }), book("'A &amp; B, C'!$A$1:$E$29,'A &amp; B, C'!$G$1:$H$4"))
  assert.equal(await sign({ sheet: 0, part: 0, from: { col: 2, row: 5 }, to: { col: 3, row: 8 } }), files['xl/workbook.xml'])
  assert.equal(await sign(undefined), files['xl/workbook.xml'])
})

test('die Lage auf der Seite wird zu Absatz und Zelle', () => {
  const page = { width: 600, height: 800 }, item = { x: 0.5, y: 0.5, w: 0.25, h: 0.05, data: png }
  const spots = [{ p: 3, x: 70, y: 100 }, { p: 8, x: 70, y: 410 }, { p: 9, x: 320, y: 410 }, { p: 10, x: 70, y: 600 }]
  assert.deepEqual(markFor('word', spots, item, page), { p: 9, dx: -20, dy: -10, w: 150, h: 40, data: png }) // die Tabellenspalte, in der sie liegt
  assert.throws(() => markFor('word', [], item, page), /PDF/)
  const spot = { sheet: 's', scale: 0.5, left: 30, top: 30, col: 0, row: 10, cols: [200, 0, 200, 800], rows: [20, 20, 1000] }
  // 270 pt vom Blattrand = 360 px, bei halber Größe 720 px: 320 px in Spalte 3; (400-30) pt = 986,67 px: 946,67 px in Zeile 12
  const mark = markFor('excel', spot, item, page)
  assert.deepEqual([mark.col, Math.round(mark.colOff), mark.row, Math.round(mark.rowOff), mark.w, Math.round(mark.h)], [3, 320, 12, 947, 400, 107])
  assert.equal(mark.print, undefined)
  // Der Druckbereich soll das Bild fassen, aber keine Zeile mitnehmen, die erst auf die nächste Seite passt.
  const small = { ...spot, cols: [200, 200, 200, 800], rows: Array(40).fill(40), print: { sheet: 2, part: 1, col: 9, row: 36 } }
  assert.deepEqual(markFor('excel', small, item, page).print, { sheet: 2, part: 1, from: { col: 3, row: 34 }, to: { col: 3, row: 36 } })
})

test('ein echtes Word-Dokument bleibt lesbar', async () => {
  const bytes = readFileSync(new URL('./fixtures/antrag.docx', import.meta.url))
  const before = await read(bytes), after = await read(await signOffice('word', bytes, [inWord(4)]))
  const changed = Object.keys(after.zip.files).filter((n) => !/^\[Content|document\.xml|media/.test(n))
  for (const name of changed) assert.equal(await after.text(name), await before.text(name), name)
})
