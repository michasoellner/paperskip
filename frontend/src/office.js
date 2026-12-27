import JSZip from 'jszip'
import { areasIn, widen } from './grid.js'
import { t } from './sprache.js'

// Legt Unterschriften und Stempel als Bilder in eine Word- oder Excel-Datei. Geändert wird nur der Text an der
// Einfügestelle, nie das ganze XML: So bleiben Formatierung, Formeln, Makros und alles Unbekannte, wie sie waren.
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006'
const POINT = 12700, PIXEL = 9525 // in EMU, der Maßeinheit von Office

/** Rechnet die Lage auf der angezeigten Seite in eine Stelle im Dokument um. `spot` liefern word.js und excel.js je Seite. */
export function markFor(kind, spot, { x, y, w, h, data }, page) {
  const left = x * page.width, top = y * page.height, width = w * page.width, height = h * page.height // Punkt
  if (kind === 'word') { // am nächsten Absatz, damit die Unterschrift bei ihrer Zeile bleibt, wenn Word anders umbricht
    const cost = (s) => Math.abs(s.y + 7 - top - height / 2) + (s.x > left + width ? 50 : 0) + Math.abs(s.x - left) / 100
    const near = spot.reduce((best, s) => (!best || cost(s) < cost(best) ? s : best), null)
    if (!near) throw new Error(t`Auf dieser Seite beginnt kein Absatz, an dem die Unterschrift hängen könnte. Als PDF geht es.`)
    return { p: near.p, dx: left - near.x, dy: top - near.y, w: width, h: height, data }
  }
  const px = (points) => points / 0.75 / spot.scale
  const find = (sizes, rest) => {
    let i = 0
    while (i < sizes.length - 1 && rest >= sizes[i]) rest -= sizes[i++]
    return [i, rest]
  }
  const [col, colOff] = find(spot.cols, Math.max(0, px(left - spot.left))), [row, rowOff] = find(spot.rows, Math.max(0, px(top - spot.top)))
  const from = { col: spot.col + col, row: spot.row + row }, end = (size, off, sizes) => { let i = 0; for (off += size; i < sizes.length - 1 && off > sizes[i]; i++) off -= sizes[i]; return i }
  const print = spot.print && { sheet: spot.print.sheet, part: spot.print.part, from, to: { // eine Zeile, die nur unten übersteht, gäbe sonst eine leere Seite mehr
    col: Math.max(from.col, Math.min(from.col + end(px(width), colOff, spot.cols.slice(col)), spot.print.col)), row: Math.max(from.row, Math.min(from.row + end(px(height), rowOff, spot.rows.slice(row)), spot.print.row)) } }
  return { sheet: spot.sheet, ...from, colOff, rowOff, w: px(width), h: px(height), data, print }
}

export async function signOffice(kind, bytes, marks) {
  if (!marks.length) return bytes
  const zip = await JSZip.loadAsync(bytes)
  if ((await read(zip, kind === 'word' ? 'word/document.xml' : 'xl/workbook.xml'))?.includes('purl.oclc.org/ooxml')) throw new Error(t`Die Datei hat das seltene Format „Strict Open XML“. Als PDF geht es.`)
  if (kind === 'word') await signWord(zip, marks)
  else {
    for (const sheet of new Set(marks.map((m) => m.sheet))) await signSheet(zip, sheet, marks.filter((m) => m.sheet === sheet))
    await widenPrintAreas(zip, marks)
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

// ---------- Dateipaket ----------

const read = (zip, name) => zip.file(name)?.async('string')
const write = (zip, name, content, options) => zip.file(name, content, { createFolders: false, ...options })
const relsOf = (part) => part.replace(/([^/]+)$/, '_rels/$1.rels')
const highest = (xml, pattern) => Math.max(0, ...[...xml.matchAll(pattern)].map((m) => +m[1]))
/** Fügt gleich nach dem öffnenden bzw. vor dem schließenden Wurzelelement ein. */
const prepend = (xml, root, make) => xml.replace(new RegExp(`<(\\w+:)?${root}\\b[^>]*>`), (tag, prefix = '') => tag + make(prefix))
const append = (xml, root, make) => xml.replace(new RegExp(`</(\\w+:)?${root}>\\s*$`), (tag, prefix = '') => make(prefix) + tag)

async function addType(zip, element, key, make) {
  const name = '[Content_Types].xml', xml = await read(zip, name)
  if (new RegExp(`${element}="${key.replaceAll('.', '\\.')}"`, 'i').test(xml)) return
  write(zip, name, element === 'Extension' ? prepend(xml, 'Types', make) : append(xml, 'Types', make))
}

/** Verknüpft `target` mit dem Dokumentteil und liefert die Kennung. */
async function relate(zip, part, type, target) {
  const name = relsOf(part)
  const xml = await read(zip, name) ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
  const id = `paperskip${highest(xml, /\bId="paperskip(\d+)"/g) + 1}`
  const open = xml.replace(/<((?:\w+:)?Relationships\b[^>]*)\/>\s*$/, (_, tag) => `<${tag}></${tag.split(/\s/)[0]}>`)
  write(zip, name, append(open, 'Relationships', (p) => `<${p}Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`))
  return id
}

/** Legt jedes Bild einmal ab. Liefert eine Funktion Bild -> Kennung im Dokumentteil. */
async function addImages(zip, part, folder, target, marks) {
  await addType(zip, 'Extension', 'png', (p) => `<${p}Default Extension="png" ContentType="image/png"/>`)
  const ids = new Map()
  for (const { data } of marks) {
    if (ids.has(data)) continue
    let n = 1
    while (zip.file(`${folder}/paperskip${n}.png`)) n++
    write(zip, `${folder}/paperskip${n}.png`, data.slice(data.indexOf(',') + 1), { base64: true })
    ids.set(data, await relate(zip, part, 'image', `${target}/paperskip${n}.png`))
  }
  return (data) => ids.get(data)
}

const picture = (p, id, image, cx, cy) => `<${p}:pic xmlns:${p}="${DRAWING}/${p === 'pic' ? 'picture' : 'spreadsheetDrawing'}" xmlns:a="${DRAWING}/main">`
  + `<${p}:nvPicPr><${p}:cNvPr id="${id}" name="${t`Unterschrift ${id}`}"/><${p}:cNvPicPr><a:picLocks noChangeAspect="1"/></${p}:cNvPicPr></${p}:nvPicPr>`
  + `<${p}:blipFill><a:blip xmlns:r="${OFFICE}" r:embed="${image}"/><a:stretch><a:fillRect/></a:stretch></${p}:blipFill>`
  + `<${p}:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></${p}:spPr></${p}:pic>`

// ---------- Word ----------

async function signWord(zip, marks) {
  const part = 'word/document.xml', xml = await read(zip, part)
  const imageOf = await addImages(zip, part, 'word/media', 'media', marks)
  let id = highest(xml, /docPr\b[^>]*?\sid="(\d+)"/g)
  const w = /<(\w+:)?document\b/.exec(xml)[1] ?? ''
  const runs = new Map()
  for (const m of marks) {
    id++
    const cx = Math.round(m.w * POINT), cy = Math.round(m.h * POINT)
    runs.set(m.p, `${runs.get(m.p) ?? ''}<${w}r><${w}rPr><${w}noProof/></${w}rPr><${w}drawing>`
      + `<wp:anchor xmlns:wp="${DRAWING}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251658240 + id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">`
      + `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>${Math.round(m.dx * POINT)}</wp:posOffset></wp:positionH>`
      + `<wp:positionV relativeFrom="paragraph"><wp:posOffset>${Math.round(m.dy * POINT)}</wp:posOffset></wp:positionV>`
      + `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${t`Unterschrift ${id}`}"/><wp:cNvGraphicFramePr/>`
      + `<a:graphic xmlns:a="${DRAWING}/main"><a:graphicData uri="${DRAWING}/picture">${picture('pic', id, imageOf(m.data), cx, cy)}</a:graphicData></a:graphic>`
      + `</wp:anchor></${w}drawing></${w}r>`)
  }
  write(zip, part, intoParagraphs(xml, w, runs))
}

/** Setzt Text an den Anfang der Absätze, gleich hinter ihre Eigenschaften. Gezählt wird wie in word.js: jedes `w:p` in Dateireihenfolge. */
function intoParagraphs(xml, w, runs) {
  let out = '', done = 0, n = -1
  for (const m of xml.matchAll(new RegExp(`<${w}p(?=[\\s/>])[^>]*>`, 'g'))) {
    const run = runs.get(++n)
    if (!run) continue
    let at = m.index + m[0].length
    if (m[0].endsWith('/>')) {
      out += `${xml.slice(done, at - 2)}>${run}</${w}p>`
    } else {
      at += propertiesLength(xml, at, w)
      out += xml.slice(done, at) + run
    }
    done = at
    runs.delete(n)
  }
  if (runs.size) throw new Error(t`Die Unterschrift findet in der Word-Datei keinen Platz. Als PDF geht es.`) // nie still weglassen
  return out + xml.slice(done)
}

/** Bei nachverfolgten Änderungen steckt in den Absatzeigenschaften noch einmal dasselbe Element. */
function propertiesLength(xml, start, w) {
  const tag = new RegExp(`<(/?)${w}pPr(?=[\\s/>])[^>]*>`, 'y')
  tag.lastIndex = start + /^\s*/.exec(xml.slice(start, start + 200))[0].length
  if (!tag.test(xml)) return 0
  const each = new RegExp(tag.source, 'g')
  each.lastIndex = start
  let depth = 0
  for (let m; (m = each.exec(xml));) {
    if (!m[0].endsWith('/>')) depth += m[1] ? -1 : 1
    if (!depth) return each.lastIndex - start
  }
  return 0
}

// ---------- Excel ----------

async function signSheet(zip, sheet, marks) {
  const xml = await read(zip, sheet)
  const link = /<(?:\w+:)?drawing\b[^>]*\w+:id="([^"]+)"/.exec(xml)?.[1]
  let part
  if (link) {
    const rel = (await read(zip, relsOf(sheet))).match(/<[^>]*Relationship\b[^>]*>/g).find((r) => r.includes(`Id="${link}"`))
    const target = /Target="([^"]+)"/.exec(rel)[1]
    part = target.startsWith('/') ? target.slice(1) : new URL(target, `http://x/${sheet}`).pathname.slice(1)
  } else {
    let n = 1
    while (zip.file(`xl/drawings/drawing${n}.xml`)) n++
    part = `xl/drawings/drawing${n}.xml`
    write(zip, part, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="${DRAWING}/spreadsheetDrawing" xmlns:a="${DRAWING}/main"></xdr:wsDr>`)
    await addType(zip, 'PartName', `/${part}`, (p) => `<${p}Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`)
    const id = await relate(zip, sheet, 'drawing', `../drawings/drawing${n}.xml`)
    const at = drawingPlace(xml)
    const prefix = /<(\w+:)?worksheet\b/.exec(xml)[1] ?? ''
    write(zip, sheet, `${xml.slice(0, at)}<${prefix}drawing xmlns:r="${OFFICE}" r:id="${id}"/>${xml.slice(at)}`)
  }
  const imageOf = await addImages(zip, part, 'xl/media', '../media', marks)
  const drawing = await read(zip, part)
  let id = highest(drawing, /cNvPr\b[^>]*?\sid="(\d+)"/g)
  const emu = (px) => Math.round(px * PIXEL)
  write(zip, part, append(drawing.replace(/<((?:\w+:)?wsDr\b[^>]*)\/>\s*$/, (_, tag) => `<${tag}></${tag.split(/\s/)[0]}>`), 'wsDr', () => marks.map((m) =>
    `<xdr:oneCellAnchor xmlns:xdr="${DRAWING}/spreadsheetDrawing"><xdr:from><xdr:col>${m.col}</xdr:col><xdr:colOff>${emu(m.colOff)}</xdr:colOff><xdr:row>${m.row}</xdr:row><xdr:rowOff>${emu(m.rowOff)}</xdr:rowOff></xdr:from>`
    + `<xdr:ext cx="${emu(m.w)}" cy="${emu(m.h)}"/>${picture('xdr', ++id, imageOf(m.data), emu(m.w), emu(m.h))}<xdr:clientData/></xdr:oneCellAnchor>`).join('')))
}

/** Excel druckt und PaperSkip zeigt nur den Druckbereich. Was darunter oder daneben unterschrieben ist, soll mit hinein. */
async function widenPrintAreas(zip, marks) {
  const xml = await read(zip, 'xl/workbook.xml')
  const wider = xml?.replace(/(<(?:\w+:)?definedName\b([^>]*)>)([^<]*)/g, (all, tag, head, text) => {
    const mine = /\bname="_xlnm\.Print_Area"/.test(head) ? marks.filter((m) => m.print && new RegExp(`\\blocalSheetId="${m.print.sheet}"`).test(head)) : []
    if (!mine.length) return all
    return tag + areasIn(text).map((area, i) => mine.filter((m) => m.print.part === i).reduce((now, m) => widen(widen(now, m.print.from), m.print.to), area)).join()
  })
  if (wider !== xml) write(zip, 'xl/workbook.xml', wider)
}

/** Das Schema schreibt die Reihenfolge vor: `drawing` steht vor diesen Elementen, die aber auch verschachtelt vorkommen. */
function drawingPlace(xml) {
  const after = /^(legacyDrawing|legacyDrawingHF|drawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst|AlternateContent)$/
  let depth = 0
  for (const m of xml.matchAll(/<(\/?)(?:\w+:)?(\w+)\b[^>]*?(\/?)>/g)) {
    if (m[1]) { if (!--depth) return m.index; continue }
    if (depth === 1 && after.test(m[2])) return m.index
    if (!m[3]) depth++
  }
  throw new Error(t`Diese Excel-Datei ist unvollständig.`)
}
