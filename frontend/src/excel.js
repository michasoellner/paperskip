import JSZip from 'jszip'
import { formatCell, formatCode, general } from './cellformat.js'
import { areaOf, areasIn, cellAt, chunks, columnPixels } from './grid.js'
import { t, told } from './sprache.js'
import { fontStack, typeset, unreadable } from './word.js'

// Zeigt eine Excel-Mappe als Druckseiten an, damit man sieht, wo unterschrieben wird. Die Mappe selbst bleibt unberührt.
// shortcut: Bedingte Formate, Tabellenformate, Diagramme, gedrehter Text, Kopf- und Fußzeilen und Wiederholungszeilen
// fehlen in der Ansicht (nicht in der Datei); bei Bedarf hier ergänzen.
const PAPER = { 1: [8.5, 11], 5: [8.5, 14], 8: [11.69, 16.54], 9: [8.27, 11.69], 11: [5.83, 8.27] } // Zoll
const MAX_PAGES = 200
const EMU = 9525 // je Pixel
const indexed = '000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF800000008000000080808000800080008080C0C0C08080809999FF993366FFFFCCCCFFFF660066FF80800066CCCCCCFF000080FF00FFFFFF0000FFFF8000808000000080800000FF00CCFFCCFFFFCCFFCCFFFF9999CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF6600666699969696003366339966003300333300993300993366333399333333'

const all = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : [])
const one = (el, ...path) => path.reduce((e, name) => all(e, name)[0], el)
const attr = (el, name) => (el ? [...el.attributes].find((a) => a.localName === name)?.value : undefined)
const on = (el) => !!el && !['0', 'false', 'none'].includes(attr(el, 'val'))
const flag = (el, name) => ['1', 'true'].includes(attr(el, name))

/** @returns {{pdf: Uint8Array, fields: Object[][], spots: Object[]}} spots: je Seite Blatt, Maßstab und Zellraster für office.js */
export async function xlsxToPdf(bytes) {
  let zip
  try { zip = await JSZip.loadAsync(bytes) } catch { throw told(unreadable(bytes, 'Excel')) }
  const xml = async (name) => { const text = await zip.file(name)?.async('string'); return text ? new DOMParser().parseFromString(text, 'text/xml').documentElement : null }
  const rels = async (part) => new Map(all(await xml(part.replace(/([^/]+)$/, '_rels/$1.rels')), 'Relationship').map((r) => {
    const target = attr(r, 'Target')
    return [attr(r, 'Id'), attr(r, 'TargetMode') === 'External' ? '' : decodeURIComponent(new URL(target, `http://x/${part}`).pathname.slice(1))]
  }))
  const book = await xml('xl/workbook.xml')
  if (!book) throw told(t`Diese Datei ist keine Excel-Mappe im Format .xlsx.`)

  const bookRels = await rels('xl/workbook.xml')
  const theme = await xml([...bookRels.values()].find((t) => /theme\d*\.xml$/.test(t)) ?? 'xl/theme/theme1.xml')
  const looks = readStyles(await xml('xl/styles.xml'), themeColors(theme))
  const strings = all(await xml('xl/sharedStrings.xml'), 'si').map((si) => readText(si, looks))
  const from1904 = flag(one(book, 'workbookPr'), 'date1904')
  const names = all(one(book, 'definedNames'), 'definedName')
  const sheets = all(one(book, 'sheets'), 'sheet').map((el, i) => ({
    index: i,     path: bookRels.get(attr(el, 'id')), hidden: /hidden/i.test(attr(el, 'state') ?? ''),
    area: names.find((n) => attr(n, 'name') === '_xlnm.Print_Area' && +attr(n, 'localSheetId') === i)?.textContent,
  })).filter((s) => !s.hidden && /worksheets\//.test(s.path))

  const spots = [], urls = []
  const picture = async (path) => {
    const type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml' }[path?.split('.').pop().toLowerCase()]
    if (!type || !zip.file(path)) return null
    urls.push(URL.createObjectURL(new Blob([await zip.file(path).async('uint8array')], { type })))
    return urls.at(-1)
  }
  try {
    const { pdf } = await typeset(async (host) => {
      const digit = Math.max(1, Math.round(widthOf('0', looks.fonts[0])))
      const read = []
      for (const { path, area, index } of sheets) read.push(await readSheet(await xml(path), { path, area, index, looks, strings, from1904, digit, rels: await rels(path), xml, relsOf: rels, picture }))
      const filled = read.filter((s) => s.used)
      for (const sheet of filled.length ? filled : read.slice(0, 1)) for (const page of layOut(sheet)) {
        if (spots.push(page.spot) > MAX_PAGES) throw told(t`Diese Excel-Mappe hat über ${MAX_PAGES} Druckseiten. Bitte in Excel einen Druckbereich festlegen.`)
        host.append(page.section)
      }
      await Promise.all([...host.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
    })
    return { pdf, fields: [], spots }
  } finally {
    urls.forEach(URL.revokeObjectURL)
  }
}

// ---------- Formatvorlagen ----------

function themeColors(theme) {
  const scheme = one(theme, 'themeElements', 'clrScheme')
  const [dark, light, dark2, light2, ...rest] = [...(scheme?.children ?? [])].map((c) => attr(c.firstElementChild, 'lastClr') ?? attr(c.firstElementChild, 'val'))
  return [light ?? 'FFFFFF', dark ?? '000000', light2 ?? 'E7E6E6', dark2 ?? '44546A', ...(rest.length ? rest : ['156082', 'E97132', '196B24', '0F9ED5', 'A02B93', '4EA72E'])]
}

function readStyles(styles, theme) {
  const color = (el) => {
    if (!el || flag(el, 'auto')) return null
    const index = +attr(el, 'indexed')
    const hex = attr(el, 'rgb')?.slice(-6) ?? theme[attr(el, 'theme')] ?? (index < 64 ? indexed.substr(index * 6, 6) : null)
    if (!hex) return null
    const tint = +(attr(el, 'tint') ?? 0)
    const shade = (at) => { const v = parseInt(hex.substr(at, 2), 16); return Math.round(tint < 0 ? v * (1 + tint) : v + (255 - v) * tint) }
    return `rgb(${shade(0)} ${shade(2)} ${shade(4)})`
  }
  const font = (el) => {
    const line = one(el, 'u')
    return {
      name: attr(one(el, 'name') ?? one(el, 'rFont'), 'val') ?? 'Calibri', size: (+(attr(one(el, 'sz'), 'val') ?? 11) * 4) / 3, color: color(one(el, 'color')) ?? 'rgb(0 0 0)',
      bold: on(one(el, 'b')), italic: on(one(el, 'i')), under: on(line), strike: on(one(el, 'strike')),
    }
  }
  const fonts = all(one(styles, 'fonts'), 'font').map(font)
  const fills = all(one(styles, 'fills'), 'fill').map((el) => {
    const pattern = one(el, 'patternFill'), kind = attr(pattern, 'patternType')
    if (kind === 'solid') return color(one(pattern, 'fgColor'))
    if (kind && kind !== 'none') return color(one(pattern, 'bgColor')) ?? 'rgb(225 225 225)' // Muster erscheinen als ruhige Fläche
    return color(one(el, 'gradientFill', 'stop', 'color'))
  })
  const widths = { hair: '1px dotted', dotted: '1px dotted', dashed: '1px dashed', dashDot: '1px dashed', dashDotDot: '1px dashed', medium: '2px solid', mediumDashed: '2px dashed', mediumDashDot: '2px dashed', mediumDashDotDot: '2px dashed', slantDashDot: '2px dashed', thick: '3px solid', double: '2px solid' }
  const borders = all(one(styles, 'borders'), 'border').map((el) => Object.fromEntries(['left', 'right', 'top', 'bottom'].flatMap((side) => {
    const line = one(el, side), kind = attr(line, 'style')
    return kind && kind !== 'none' ? [[side, { line: widths[kind] ?? '1px solid', color: color(one(line, 'color')) ?? 'rgb(0 0 0)' }]] : []
  })))
  const codes = new Map(all(one(styles, 'numFmts'), 'numFmt').map((el) => [+attr(el, 'numFmtId'), attr(el, 'formatCode')]))
  const formats = all(one(styles, 'cellXfs'), 'xf').map((el) => {
    const place = one(el, 'alignment'), id = +(attr(el, 'numFmtId') ?? 0)
    return {
      font: fonts[attr(el, 'fontId') ?? 0], fill: fills[attr(el, 'fillId') ?? 0], border: borders[attr(el, 'borderId') ?? 0] ?? {}, code: formatCode(id, codes.get(id)),
      across: attr(place, 'horizontal') ?? 'general', down: attr(place, 'vertical') ?? 'bottom', wrap: flag(place, 'wrapText'), indent: +(attr(place, 'indent') ?? 0),
    }
  })
  const plain = font(null)
  if (!fonts.length) fonts.push(plain)
  const standard = { font: fonts[0], fill: null, border: {}, code: 'General', across: 'general', down: 'bottom', wrap: false, indent: 0 }
  return { fonts, font, of: (id) => formats[id] ?? standard }
}

/** Textstücke [{text, font?}], ohne Lautschrift. */
function readText(si, looks) {
  const runs = all(si, 'r')
  if (!runs.length) return [{ text: one(si, 't')?.textContent ?? '' }]
  return runs.map((r) => ({ text: one(r, 't')?.textContent ?? '', font: one(r, 'rPr') && looks.font(one(r, 'rPr')) }))
}

// ---------- Blatt lesen ----------

async function readSheet(root, { path, area, index, looks, strings, from1904, digit, rels, xml, relsOf, picture }) {
  const format = one(root, 'sheetFormatPr')
  const normal = columnPixels(+(attr(format, 'defaultColWidth') ?? 0), digit) || Math.ceil((+(attr(format, 'baseColWidth') ?? 8) * digit + 5) / 8) * 8
  const cols = all(one(root, 'cols'), 'col').map((el) => ({ from: attr(el, 'min') - 1, to: attr(el, 'max') - 1, width: flag(el, 'hidden') ? 0 : columnPixels(+(attr(el, 'width') ?? 0), digit) || normal }))
  const colWidth = (i) => cols.find((c) => i >= c.from && i <= c.to)?.width ?? normal

  const merges = new Map(all(one(root, 'mergeCells'), 'mergeCell').map((el) => {
    const m = areaOf(attr(el, 'ref'), {})
    return [`${m.left},${m.top}`, m]
  }))
  const cells = new Map(), rows = new Map()
  const used = { left: Infinity, top: Infinity, right: -1, bottom: -1 }
  const use = (l, t, r = l, b = t) => { used.left = Math.min(used.left, l); used.top = Math.min(used.top, t); used.right = Math.max(used.right, r); used.bottom = Math.max(used.bottom, b) }
  const standard = (+(attr(format, 'defaultRowHeight') ?? 15) * 4) / 3
  let y = -1
  for (const row of all(one(root, 'sheetData'), 'row')) {
    y = attr(row, 'r') ? attr(row, 'r') - 1 : y + 1
    let x = -1, tallest = standard
    for (const c of all(row, 'c')) {
      x = attr(c, 'r') ? cellAt(attr(c, 'r')).col : x + 1
      const look = looks.of(attr(c, 's')), merge = merges.get(`${x},${y}`)
      const cell = { x, y, look, merge, ...readValue(c, look, { strings, from1904, looks }) }
      cells.set(`${x},${y}`, cell)
      if (cell.runs || look.fill || Object.keys(look.border).length) use(x, y, merge?.right, merge?.bottom)
      if (cell.runs && !(merge?.bottom > y)) {
        const lines = look.wrap ? countLines(cell.runs.map((r) => r.text).join(''), look.font, span(colWidth, x, merge?.right ?? x) - 6) : 1
        tallest = Math.max(tallest, Math.ceil(lines * look.font.size * 1.25))
      }
    }
    rows.set(y, flag(row, 'hidden') ? 0 : attr(row, 'ht') ? (+attr(row, 'ht') * 4) / 3 : tallest)
  }
  const rowHeight = (i) => rows.get(i) ?? (flag(format, 'zeroHeight') ? 0 : standard)

  const pictures = await readDrawing(rels.get(attr(one(root, 'drawing'), 'id')), { xml, relsOf, picture, colWidth, rowHeight })
  for (const p of pictures) use(p.col, p.row, reach(colWidth, p.col, p.x + p.w), reach(rowHeight, p.row, p.y + p.h))
  return { root, path, index, cells, merges, colWidth, rowHeight, pictures, used: used.right < 0 ? null : used, areas: areasIn(area ?? '').map((a, part) => { const found = areaOf(a, used); return found && { ...found, part } }).filter(Boolean) }
}

const span = (size, from, to) => { let sum = 0; for (let i = from; i <= to; i++) sum += size(i); return sum }
/** Letzte Spalte oder Zeile, die ein Stück der Länge `length` ab `from` berührt. */
const reach = (size, from, length) => { let i = from; while (length > size(i) && i < from + 5000) length -= size(i++); return i }

function readValue(c, look, { strings, from1904, looks }) {
  const kind = attr(c, 't') ?? 'n', raw = one(c, 'v')?.textContent
  if (kind === 'inlineStr') return { runs: readText(one(c, 'is'), looks), side: 'left' }
  if (raw === undefined || raw === '') return {}
  if (kind === 's') return { runs: strings[raw]?.some((r) => r.text) ? strings[raw] : undefined, side: 'left' }
  if (kind === 'b') return { runs: [{ text: raw === '1' ? t`WAHR` : t`FALSCH` }], side: 'center' }
  if (kind === 'e') return { runs: [{ text: raw }], side: 'center' }
  if (kind === 'n' && Number.isFinite(+raw)) {
    const { text, color } = formatCell(+raw, look.code, from1904)
    return { runs: [{ text, font: color && { ...look.font, color } }], side: 'right', number: /^general$/i.test(look.code) ? +raw : undefined }
  }
  return { runs: [{ text: formatCell(raw, look.code).text }], side: 'left' }
}

async function readDrawing(part, { xml, relsOf, picture, colWidth, rowHeight }) {
  if (!part) return []
  const rels = await relsOf(part), found = []
  const pos = (el, name) => +(one(el, name)?.textContent ?? 0)
  for (const anchor of (await xml(part))?.children ?? []) {
    const from = one(anchor, 'from'), to = one(anchor, 'to'), ext = one(anchor, 'ext'), at = one(anchor, 'pos')
    const col = pos(from, 'col'), row = pos(from, 'row')
    const x = (at ? +attr(at, 'x') : Math.min(pos(from, 'colOff'), colWidth(col) * EMU)) / EMU, y = (at ? +attr(at, 'y') : Math.min(pos(from, 'rowOff'), rowHeight(row) * EMU)) / EMU
    const w = ext ? attr(ext, 'cx') / EMU : span(colWidth, col, pos(to, 'col') - 1) + pos(to, 'colOff') / EMU - x
    const h = ext ? attr(ext, 'cy') / EMU : span(rowHeight, row, pos(to, 'row') - 1) + pos(to, 'rowOff') / EMU - y
    const pic = one(anchor, 'pic')
    if (pic && flag(one(pic, 'nvPicPr', 'cNvPr'), 'hidden')) continue
    const url = pic && await picture(rels.get(attr(one(pic, 'blipFill', 'blip'), 'embed')))
    const text = one(anchor, 'graphicFrame') ? t`Diagramm (hier nicht dargestellt)` : all(one(anchor, 'sp', 'txBody'), 'p').map((p) => p.textContent).join('\n')
    if ((url || text) && w > 0 && h > 0) found.push({ col, row, x, y, w, h, url, text, framed: !!one(anchor, 'graphicFrame') })
  }
  return found
}

// ---------- Textbreiten ----------

let pen
function widthOf(text, font) {
  pen ??= document.createElement('canvas').getContext('2d')
  pen.fontKerning = 'none'
  pen.font = `${font.italic ? 'italic ' : ''}${font.bold ? 'bold ' : ''}${font.size}px ${fontStack(font.name)}`
  return pen.measureText(text).width
}

function countLines(text, font, width) {
  let lines = 0
  for (const paragraph of text.split('\n')) {
    let line = 0
    lines++
    for (const word of paragraph.match(/\S+\s*|\s+/g) ?? []) {
      const w = widthOf(word.trimEnd(), font)
      if (line && line + w > width) { lines++; line = 0 }
      if (w > width) lines += Math.ceil(w / width) - 1
      line += widthOf(word, font)
    }
  }
  return lines
}

/** Kürzt auf die verfügbare Breite, so wie Excel an der nächsten gefüllten Zelle abschneidet. */
function cut(runs, font, width) {
  const kept = []
  for (const run of runs) {
    let text = run.text, w = widthOf(text, run.font ?? font)
    while (text && w > width) { text = text.slice(0, Math.min(text.length - 1, Math.ceil((text.length * width) / w))); w = widthOf(text, run.font ?? font) }
    if (text) kept.push({ ...run, text })
    if (text !== run.text) break
    width -= w
  }
  return kept
}

// ---------- Seiten setzen ----------

function* layOut(sheet) {
  const { root, path, cells, merges, colWidth, rowHeight, pictures } = sheet
  const setup = one(root, 'pageSetup'), margins = one(root, 'pageMargins'), options = one(root, 'printOptions')
  const inch = (name, fallback) => (+(attr(margins, name) ?? fallback)) * 96
  let [width, height] = (PAPER[attr(setup, 'paperSize')] ?? PAPER[9]).map((v) => v * 96)
  if (attr(setup, 'orientation') === 'landscape') [width, height] = [height, width]
  const left = inch('left', 0.7), top = inch('top', 0.75), wide = width - left - inch('right', 0.7), high = height - top - inch('bottom', 0.75)
  const breaks = (name) => new Set(all(one(root, name), 'brk').map((el) => +attr(el, 'id')))
  const fit = flag(one(root, 'sheetPr', 'pageSetUpPr'), 'fitToPage')

  for (const area of sheet.areas.length ? sheet.areas : [sheet.used ? { ...sheet.used, left: 0, top: 0 } : { left: 0, top: 0, right: 0, bottom: 0 }]) {
    const total = span(colWidth, area.left, area.right), tall = span(rowHeight, area.top, area.bottom)
    let scale = +(attr(setup, 'scale') ?? 100) / 100
    if (fit) {
      const across = +(attr(setup, 'fitToWidth') ?? 1), down = +(attr(setup, 'fitToHeight') ?? 1)
      scale = Math.max(0.1, Math.min(1, across ? (across * wide) / total : 1, down ? (down * high) / tall : 1))
    } else if (total * scale > wide && !breaks('colBreaks').size) { // Excel würde Spalten abtrennen, zum Unterschreiben ist ein ganzes Blatt besser
      const whole = wide / total
      if (whole >= 0.5) scale = whole
    }
    const slack = 1.001 // Rundung beim Einpassen
    for (const [y0, y1] of chunks(rowHeight, area.top, area.bottom, (high / scale) * slack, breaks('rowBreaks'))) {
      for (const [x0, x1] of chunks(colWidth, area.left, area.right, (wide / scale) * slack, breaks('colBreaks'))) {
        const start = left + (flag(options, 'horizontalCentered') ? Math.max(0, (wide - span(colWidth, x0, x1) * scale) / 2) : 0)
        const section = document.createElement('section')
        section.dataset.fest = 1
        section.style.cssText = `position:relative;width:${width}px;height:${height}px;min-height:${height}px;padding:0`
        fillPage(section, { cells, merges, colWidth, rowHeight, pictures, grid: flag(options, 'gridLines') }, { x0, x1, y0, y1, left: start, top, scale })
        // Das Raster geht über den Seitenrand hinaus, denn auch neben oder unter der Tabelle darf unterschrieben werden.
        const sizes = (size, from, length) => { const list = []; let sum = 0; for (let i = from; sum <= length && list.length < 5000; i++) { list.push(size(i)); sum += size(i) } return list }
        const last = (size, from, length) => chunks(size, from, from + 5000, length)[0][1]
        const print = area.part === undefined ? undefined : { sheet: sheet.index, part: area.part, col: last(colWidth, x0, (wide / scale) * slack), row: last(rowHeight, y0, (high / scale) * slack) }
        yield { section, spot: { print, sheet: path, scale, left: start * 0.75, top: top * 0.75, col: x0, row: y0, cols: sizes(colWidth, x0, width / scale), rows: sizes(rowHeight, y0, height / scale) } }
      }
    }
  }
}

function fillPage(section, { cells, merges, colWidth, rowHeight, pictures, grid }, { x0, x1, y0, y1, left, top, scale }) {
  const edge = (size, from, to, start) => { const list = [start]; for (let i = from; i <= to; i++) list.push(list.at(-1) + size(i) * scale); return list }
  const xs = edge(colWidth, x0, x1, left), ys = edge(rowHeight, y0, y1, top)
  const covered = new Set()
  for (const m of merges.values()) for (let y = Math.max(m.top, y0); y <= Math.min(m.bottom, y1); y++) for (let x = Math.max(m.left, x0); x <= Math.min(m.right, x1); x++) if (x !== m.left || y !== m.top) covered.add(`${x},${y}`)
  const box = (l, t, w, h, css) => {
    const el = document.createElement('div')
    el.style.cssText = `position:absolute;box-sizing:border-box;border-collapse:collapse;left:${l}px;top:${t}px;width:${w}px;height:${h}px;${css}`
    section.append(el)
    return el
  }
  const texts = []
  for (let y = y0; y <= y1; y++) {
    if (!rowHeight(y)) continue
    for (let x = x0; x <= x1; x++) {
      const cell = cells.get(`${x},${y}`)
      if (!colWidth(x) || covered.has(`${x},${y}`)) continue
      const right = Math.min(cell?.merge?.right ?? x, x1), bottom = Math.min(cell?.merge?.bottom ?? y, y1)
      const l = xs[x - x0], t = ys[y - y0], w = xs[right - x0 + 1] - l, h = ys[bottom - y0 + 1] - t
      const borderAt = (side, cx, cy) => (cells.get(`${cx},${cy}`)?.look.border[side])
      const css = Object.entries({ left: borderAt('left', x, y), top: borderAt('top', x, y), right: borderAt('right', right, y), bottom: borderAt('bottom', x, bottom) })
        .map(([side, b]) => { const line = b ?? (grid && { line: '1px dotted', color: 'rgb(150 150 150)' }); return line ? `border-${side}:${line.line.replace(/\d+/, (n) => Math.max(0.5, n * scale))} ${line.color};` : '' }).join('')
      if (css || cell?.look.fill) box(l, t, w, h, css + (cell?.look.fill ? `background:${cell.look.fill}` : ''))
      if (cell?.runs) texts.push({ cell, l, t, w, h, right })
    }
  }
  for (const { cell, l, t, w, h, right } of texts) {
    const { look, side, merge } = cell, pad = 2 * scale
    const across = { general: side, centerContinuous: 'center', distributed: 'center', fill: 'left' }[look.across] ?? look.across
    const wraps = look.wrap || across === 'justify', indent = look.indent * 9 * scale
    // Text ohne Umbruch läuft über leere Nachbarzellen hinweg
    const free = (x) => x >= x0 && x <= x1 && !cells.get(`${x},${cell.y}`)?.runs && !covered.has(`${x},${cell.y}`)
    let start = l, end = l + w
    if (!wraps && side !== 'right' && !merge) {
      if (across !== 'right') for (let x = right + 1; free(x); x++) end = xs[x - x0 + 1]
      if (across !== 'left') for (let x = cell.x - 1; free(x); x--) start = xs[x - x0]
    }
    let runs = cell.runs
    if (cell.number !== undefined) { // Excel rundet Zahlen im Standardformat auf die Spaltenbreite
      for (let n = 9; n > 0 && widthOf(runs[0].text, look.font) > w / scale - 2; n--) runs = [{ text: general(+cell.number.toPrecision(n)) }]
    } else if (!wraps && side !== 'right') runs = cut(runs, look.font, (across === 'center' ? 2 * Math.min(l + w / 2 - start, end - l - w / 2) : end - start - indent) / scale - 2)
    const need = wraps ? w : Math.max(w, runs.reduce((sum, r) => sum + widthOf(r.text, r.font ?? look.font), 0) * scale + 2 * pad + indent + 1)
    const from = across === 'right' ? l + w - need : across === 'center' ? l + (w - need) / 2 : l
    const el = box(from, t, need, h, `display:flex;flex-direction:column;justify-content:${{ top: 'flex-start', center: 'center', bottom: 'flex-end' }[look.down] ?? 'flex-start'};`
      + `padding:0 ${pad + (across === 'right' ? indent : 0)}px 0 ${pad + (across === 'right' || across === 'center' ? 0 : indent)}px;text-align:${across};white-space:${wraps ? 'pre-wrap' : 'pre'};overflow-wrap:anywhere`)
    const line = document.createElement('div')
    for (const run of runs) line.append(styled(wraps ? run.text : run.text.replace(/\s*\n\s*/g, ' '), run.font ?? look.font, scale))
    el.append(line)
  }
  for (const p of pictures) {
    if (p.col < x0 || p.col > x1 || p.row < y0 || p.row > y1) continue
    const at = [xs[p.col - x0] + p.x * scale, ys[p.row - y0] + p.y * scale, p.w * scale, p.h * scale]
    if (!p.url) { box(...at, `padding:${4 * scale}px;white-space:pre-wrap;overflow:hidden;${p.framed ? 'border:1px dashed rgb(150 150 150);' : ''}`).append(styled(p.text, { name: 'Calibri', size: 14.7, color: p.framed ? 'rgb(110 110 110)' : 'rgb(0 0 0)' }, scale)); continue }
    const img = document.createElement('img')
    img.src = p.url
    img.style.cssText = `position:absolute;left:${at[0]}px;top:${at[1]}px;width:${at[2]}px;height:${at[3]}px`
    section.append(img)
  }
}

function styled(text, font, scale) {
  const el = document.createElement('span')
  el.textContent = text
  el.style.cssText = `font:${font.italic ? 'italic' : 'normal'} ${font.bold ? 700 : 400} ${font.size * scale}px ${fontStack(font.name)};color:${font.color};`
    + `text-decoration:${[font.under && 'underline', font.strike && 'line-through'].filter(Boolean).join(' ') || 'none'}`
  return el
}
