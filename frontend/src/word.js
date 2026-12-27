import { renderAsync } from 'docx-preview'
import JSZip from 'jszip'
import * as fontkit from 'fontkit'
import { PDFDocument, rgb } from '@cantoo/pdf-lib'
import { END, FAR, MARK, PAGE, PAGES, START, markFields, markFloating, markPageNumbers, markParagraphs, paragraphOf } from './wordxml.js'

// docx-preview setzt das Dokument als HTML, dieses Modul zeichnet das Ergebnis Wort für Wort in ein PDF.
// Die mitgelieferten Schriften haben dieselben Zeichenbreiten wie Calibri, Arial, Times New Roman und Courier New.
const files = import.meta.glob(
  '../node_modules/@fontsource/{carlito,arimo,tinos,cousine}/files/*-{latin,latin-ext}-{400,700}-{normal,italic}.woff',
  { query: '?url', import: 'default', eager: true },
)
const PT = 0.75 // CSS-Pixel -> Punkt

function familyFor(css) {
  const name = css.split(',')[0].toLowerCase() // dahinter stehen nur Schriften für andere Alphabete
  if (/courier|consolas|mono|menlo|lucida console/.test(name)) return 'cousine'
  if (/times|cambria|georgia|garamond|palatino|book|roman|serif(?!.*sans)/.test(name) && !/sans/.test(name)) return 'tinos'
  if (/arial|helvetica|verdana|tahoma|segoe|liberation sans/.test(name)) return 'arimo'
  return 'carlito'
}
export const fontStack = (name) => { const family = familyFor(name); return `paperskip-${family}-latin, paperskip-${family}-latin-ext, sans-serif` }
const styleKey = (cs) => `${+cs.fontWeight >= 600 ? 700 : 400}-${cs.fontStyle === 'normal' ? 'normal' : 'italic'}`

let fontsReady
function loadFonts() {
  return (fontsReady ??= Promise.all(Object.entries(files).map(async ([path, url]) => {
    const [, family, set, weight, style] = /([a-z]+)-(latin(?:-ext)?)-(\d+)-(\w+)\.woff$/.exec(path)
    const bytes = await (await fetch(url)).arrayBuffer()
    const face = new FontFace(`paperskip-${family}-${set}`, bytes.slice(0), { weight, style })
    document.fonts.add(await face.load())
    return [`${family}-${set}-${weight}-${style}`, new Uint8Array(bytes)]
  })).then((list) => new Map(list)))
}

/** Lässt `fill` ein Dokument als HTML-Abschnitte aufbauen und zeichnet sie in ein PDF. */
export async function typeset(fill) {
  const fonts = await loadFonts()
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:-20000px;top:0;width:max-content;font-kerning:none;font-variant-ligatures:none;color:#000;line-height:normal;text-align:left'
  const styles = document.createElement('div')
  document.body.append(styles, host)
  try {
    return await paint(host, await fill(host, styles) ?? [], fonts)
  } finally {
    host.remove()
    styles.remove()
  }
}

function useOwnFonts(host) {
  host.querySelectorAll('*').forEach((el) => {
    const stack = fontStack(getComputedStyle(el).fontFamily)
    el.style.hyphens = el.style.webkitHyphens = 'manual' // sonst trennt der Browser Wörter, wo Word es nicht tut
    el.style.fontFamily = stack
  })
}

/** @returns {{pdf: Uint8Array, fields: Object[][], spots: Object[][]}} je Seite Felder (Lage als Anteil der Seite) und Absatzanfänge (Punkt) */
export async function docxToPdf(bytes) {
  const { blob, fields } = await prepare(bytes)
  return typeset(async (host, styles) => {
    await renderAsync(blob, host, styles, {
      className: 'paperskipdocx', inWrapper: false, ignoreLastRenderedPageBreak: false, experimental: true, useBase64URL: true,
      renderAltChunks: false, // eingebettetes HTML aus fremden Dateien bleibt draußen
    })
    for (const section of host.querySelectorAll('section')) { // ohne Seitenangabe im Dokument: A4 mit 2,5 cm Rand
      if (!section.style.width) section.style.width = '595.3pt'
      if (!section.style.minHeight) section.style.minHeight = '841.9pt'
      if (!section.style.paddingTop) section.style.padding = '70.9pt'
    }
    for (const mark of host.querySelectorAll(`[id^="${MARK}"]`)) {
      const paragraph = mark.closest('p')
      if (paragraph) paragraph.dataset.absatz = paragraphOf(mark.id)
      mark.remove()
    }
    resolveNumbering(host)
    useOwnFonts(host)
    placeMarks(host)
    await Promise.all([...host.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
    await new Promise((done) => setTimeout(done, 700)) // docx-preview rückt Tabulatoren erst nach 500 ms zurecht
    floatPictures(host)
    return fields
  })
}

/** Mit Passwort verpackt Office die ganze Datei in sein altes Containerformat. */
export const unreadable = (bytes, app) => (bytes[0] === 0xd0 && bytes[1] === 0xcf
  ? `Diese ${app}-Datei ist mit einem Passwort geschützt. Bitte erst in ${app} entfernen.` : `Diese ${app}-Datei lässt sich nicht lesen.`)

async function prepare(bytes) {
  let zip
  try { zip = await JSZip.loadAsync(bytes) } catch { throw new Error(unreadable(bytes, 'Word')) }
  const main = zip.file('word/document.xml')
  if (!main) throw new Error('Diese Datei ist kein Word-Dokument im Format .docx.')
  let fields = []
  for (const file of zip.file(/^word\/(document|header\d*|footer\d*)\.xml$/)) {
    const doc = new DOMParser().parseFromString(await file.async('string'), 'application/xml')
    if (doc.querySelector('parsererror')) continue
    markPageNumbers(doc)
    markFloating(doc)
    if (file.name === main.name) {
      markParagraphs(doc)
      fields = markFields(doc)
    }
    zip.file(file.name, new XMLSerializer().serializeToString(doc))
  }
  return { blob: await zip.generateAsync({ type: 'blob' }), fields }
}

// ---------- Nachbearbeitung im DOM ----------

/** Nummerierungen liegen bei docx-preview in CSS-Zählern, die man nicht auslesen kann. Also mitzählen und als Text einsetzen. */
function resolveNumbering(host) {
  const counters = new Map()
  const apply = (value, add) => {
    if (!value || value === 'none') return
    const parts = value.split(/\s+/)
    for (let i = 0; i < parts.length; i += 2) {
      counters.set(parts[i], add ? (counters.get(parts[i]) ?? 0) + +parts[i + 1] : +parts[i + 1])
    }
  }
  apply(getComputedStyle(host).counterReset)
  for (const el of host.querySelectorAll('section, p')) {
    const cs = getComputedStyle(el), before = getComputedStyle(el, '::before')
    apply(cs.counterReset)
    const content = before.content
    const numbered = el.localName === 'p' && content && !['none', 'normal'].includes(content)
    if (numbered) apply(before.counterIncrement, true)
    apply(cs.counterSet)
    if (!numbered) continue
    let text = ''
    for (const [, string, name, style] of content.matchAll(/"((?:[^"\\]|\\.)*)"|counter\(([^,)]+)(?:,\s*([\w-]+))?\)/g)) {
      text += name ? formatCounter(counters.get(name) ?? 0, style) : string.replace(/\\([0-9a-f]{1,6}) ?|\\(.)/gi, (_, hex, ch) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : ch))
    }
    const span = document.createElement('span')
    span.textContent = text.replace(/\t/g, '').replace(/[\uF0B7\uF0A8\uF02D\uF0D8\uF0FC\uF076]/g, '•').replace(/\uF0A7/g, '▪')
    span.style.cssText = `display:inline-block;text-indent:0;white-space:pre;font-weight:${before.fontWeight};font-style:${before.fontStyle};font-size:${before.fontSize};color:${before.color}`
    span.style.minWidth = `${Math.max(0, -parseFloat(cs.textIndent)) || 18}px`
    el.classList.add('paperskip-numbered')
    el.style.listStyle = 'none'
    el.prepend(span)
  }
  const style = document.createElement('style')
  style.textContent = '.paperskip-numbered::before{content:none!important}'
  host.append(style)
}

function formatCounter(n, style = 'decimal') {
  const letters = () => { let s = ''; for (let v = n; v > 0; v = Math.floor((v - 1) / 26)) s = String.fromCharCode(97 + ((v - 1) % 26)) + s; return s }
  const roman = () => {
    let s = '', v = n
    for (const [k, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (v >= k) { s += r; v -= k }
    return s
  }
  if (style === 'lower-alpha') return letters()
  if (style === 'upper-alpha') return letters().toUpperCase()
  if (style === 'lower-roman') return roman()
  if (style === 'upper-roman') return roman().toUpperCase()
  if (style === 'decimal-leading-zero') return String(n).padStart(2, '0')
  if (style === 'disc') return '•'
  if (style === 'none') return ''
  return String(n)
}

/** Frei schwebende Bilder stehen bei docx-preview im Textfluss. Hier kommen sie an ihre Stelle und nehmen keinen Platz mehr weg. */
function floatPictures(host) {
  const pictures = [...host.querySelectorAll('p div')].filter((el) => el.style.position === 'relative' && el.style.width === '0px').map((el) => {
    const [x, y] = [el.style.left, el.style.top].map((v) => {
      const kind = Math.max(0, Math.round((parseFloat(v) || 0) / FAR))
      return { kind, by: ((parseFloat(v) || 0) - kind * FAR) / PT }
    })
    Object.assign(el.style, { position: 'absolute', left: 0, top: 0 })
    return { el, x, y }
  })
  for (const { el, x, y } of pictures) {
    const section = el.closest('section'), p = el.closest('p')
    const page = section.getBoundingClientRect(), text = p.getBoundingClientRect(), here = el.getBoundingClientRect(), pad = getComputedStyle(section)
    const left = [, page.left, page.left + parseFloat(pad.paddingLeft)][x.kind] ?? text.left - parseFloat(getComputedStyle(p).marginLeft)
    const top = [, page.top, page.top + parseFloat(pad.paddingTop)][y.kind] ?? text.top
    el.dataset.frei = y.kind === 1 || y.kind === 2 ? 'seite' : 'absatz'
    Object.assign(el.style, { left: `${left + x.by - here.left}px`, top: `${top + y.by - here.top}px` })
  }
}

/** Ersetzt die Marken durch leere Elemente, damit sie keinen Platz einnehmen. */
function placeMarks(host) {
  const nodes = textNodes(host).filter((n) => n.data.includes(START) || n.data.includes(END))
  for (const node of nodes) {
    const parts = document.createDocumentFragment()
    for (const piece of node.data.split(new RegExp(`(${START}[\\uE100-\\uF8FF]|${END})`))) {
      if (piece[0] !== START && piece !== END) { if (piece) parts.append(piece); continue }
      const mark = document.createElement('i')
      mark.dataset.field = piece === END ? 'end' : piece.charCodeAt(1) - 0xe100
      parts.append(mark)
    }
    node.replaceWith(parts)
  }
}

function textNodes(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const list = []
  while (walker.nextNode()) if (!/^(STYLE|SCRIPT)$/.test(walker.currentNode.parentNode.nodeName)) list.push(walker.currentNode)
  return list
}

// ---------- Zeichnen ----------

async function paint(host, fields, fonts) {
  const sheets = []
  for (const section of host.querySelectorAll('section')) sheets.push(...paginate(section, fields))
  if (!sheets.length) throw new Error('Das Dokument enthält keine Seiten.')

  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const embedded = new Map()
  const embedFont = async (key) => {
    if (!embedded.has(key)) {
      const font = await pdf.embedFont(fonts.get(key), { subset: true, features: { liga: false, kern: false } })
      embedded.set(key, { font, has: new Set(font.getCharacterSet()) })
    }
    return embedded.get(key)
  }
  const images = new Map()
  const result = [], spots = []

  for (const [index, sheet] of sheets.entries()) {
    const page = pdf.addPage([sheet.width * PT, sheet.height * PT])
    const put = (r) => ({ x: r.left * PT, y: (sheet.height - r.top - r.height) * PT, width: r.width * PT, height: r.height * PT })
    for (const op of sheet.ops) {
      if (op.kind === 'fill') page.drawRectangle({ ...put(op), color: op.color, opacity: op.alpha })
      if (op.kind === 'line') {
        page.drawLine({
          start: { x: op.x0 * PT, y: (sheet.height - op.y0) * PT }, end: { x: op.x1 * PT, y: (sheet.height - op.y1) * PT },
          thickness: op.size * PT, color: op.color, dashArray: op.dash?.map((d) => d * PT),
        })
      }
      if (op.kind === 'image') {
        if (!images.has(op.src)) images.set(op.src, await embedImage(pdf, op.element))
        const image = images.get(op.src)
        if (image) page.drawImage(image, put(op))
      }
      if (op.kind === 'text') await drawText(op, page, sheet.height, { index, count: sheets.length }, pdf, embedFont)
    }
    spots.push(sheet.ops.filter((op) => op.kind === 'spot').map(({ p, left, top }) => ({ p, x: left * PT, y: top * PT })))
    result.push(sheet.fields.map(({ id, left, top, width, height }) => ({
      type: 'field', frame: fields[id].field === 'check', ...fields[id], name: fields[id].name || 'Feld',
      multiline: fields[id].field === 'text' && height > 45,
      x: left / sheet.width, y: top / sheet.height, w: width / sheet.width, h: height / sheet.height,
    })))
  }
  return { pdf: await pdf.save(), fields: result, spots }
}

async function drawText(op, page, pageHeight, { index, count }, pdf, embedFont) {
  const text = op.text.replaceAll(PAGE, index + 1).replaceAll(PAGES, count).replace(/[\u00AD\u200B-\u200F\uFEFF]/g, '').replace(/[\t\n\r]/g, ' ')
  if (!text.trim()) return
  const main = await embedFont(`${op.family}-latin-${op.style}`)
  const y = (pageHeight - op.baseline) * PT, size = op.size * PT
  let x = op.left * PT
  for (const part of text.match(/[\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20BF\u2100-\u214F]+|[^\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20BF\u2100-\u214F]+/g)) {
    const chars = [...part]
    if (chars.every((c) => main.has.has(c.codePointAt(0)))) {
      page.drawText(part, { x, y, size, font: main.font, color: op.color })
      x += main.font.widthOfTextAtSize(part, size)
      continue
    }
    const ext = await embedFont(`${op.family}-latin-ext-${op.style}`)
    if (chars.every((c) => main.has.has(c.codePointAt(0)) || ext.has.has(c.codePointAt(0)))) {
      for (const c of chars) {
        const { font } = main.has.has(c.codePointAt(0)) ? main : ext
        page.drawText(c, { x, y, size, font, color: op.color })
        x += font.widthOfTextAtSize(c, size)
      }
      continue
    }
    x += await drawAsPicture(part, op, page, x, y, size, pdf)
  }
}

/** Zeichen, die keine der Schriften kennt (Symbole, Emoji, andere Alphabete), als Bild einsetzen. */
async function drawAsPicture(text, op, page, x, y, size, pdf) {
  const zoom = 4
  const canvas = document.createElement('canvas')
  let ctx = canvas.getContext('2d')
  const font = `${op.style.startsWith('700') ? 'bold ' : ''}${size * zoom}px paperskip-${op.family}-latin, "Segoe UI Symbol", "Apple Symbols", sans-serif`
  ctx.font = font
  const width = ctx.measureText(text).width
  canvas.width = Math.ceil(width) + 2
  canvas.height = Math.ceil(size * zoom * 1.5)
  ctx = canvas.getContext('2d')
  ctx.font = font
  ctx.fillStyle = op.css
  ctx.fillText(text, 0, size * zoom * 1.1)
  page.drawImage(await pdf.embedPng(canvas.toDataURL('image/png')), { x, y: y - size * 0.4, width: canvas.width / zoom, height: canvas.height / zoom })
  return width / zoom
}

// shortcut: In Word zugeschnittene Bilder erscheinen ungeschnitten, EMF/WMF fehlen; bei Bedarf hier ergänzen.
async function embedImage(pdf, img) {
  if (!img.naturalWidth) return null
  try {
    const bytes = new Uint8Array(await (await fetch(img.src)).arrayBuffer())
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await pdf.embedJpg(bytes)
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await pdf.embedPng(bytes)
  } catch { /* unten über die Zeichenfläche */ }
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  canvas.getContext('2d').drawImage(img, 0, 0)
  return pdf.embedPng(canvas.toDataURL('image/png'))
}

/** Zerlegt einen Abschnitt in Blätter. docx-preview lässt zu lange Seiten einfach wachsen, hier werden sie umbrochen. */
function paginate(section, fields) {
  const box = section.getBoundingClientRect()
  const cs = getComputedStyle(section)
  const width = box.width, height = parseFloat(cs.minHeight) || box.height
  const header = section.querySelector(':scope > header'), footer = section.querySelector(':scope > footer')
  const first = section.querySelector(':scope > article')?.getBoundingClientRect() ?? box
  const top = first.top - box.top
  const reserve = Math.max(parseFloat(cs.paddingBottom), footer ? box.bottom - footer.getBoundingClientRect().top : 0)
  const available = Math.max(100, height - top - reserve)

  const part = (el, dx, dy) => collect(el, box.left - dx, box.top - dy)
  const body = [...section.children].filter((el) => el !== header && el !== footer && !/^(STYLE|SCRIPT)$/.test(el.nodeName))
  const ops = body.flatMap((el) => part(el, 0, 0))
  const atoms = ops.filter((o) => o.kind === 'text' || (o.kind === 'image' && o.at === undefined) || o.kind === 'field')
  const slack = footer?.textContent.trim() ? 4 : Math.min(40, reserve / 2)

  const cuts = [top]
  while (!section.dataset.fest) { // Excel-Blätter sind schon aufgeteilt
    const start = cuts.at(-1), limit = start + available + slack
    const over = atoms.filter((a) => a.top + a.height > limit && a.top >= start - 1)
    if (!over.length) break
    const next = Math.min(...over.map((a) => a.top))
    cuts.push(next > start + 1 ? next : limit)
  }

  return cuts.map((start, i) => {
    const from = i ? start : -Infinity, to = cuts[i + 1] ?? Infinity
    const shift = top - start
    const clipped = ops.flatMap((o) => {
      if (o.kind === 'line') {
        if (o.y1 <= from || o.y0 > to || (o.y0 === o.y1 && o.y0 >= to)) return []
        return [{ ...o, y0: Math.max(o.y0, from) + shift, y1: Math.min(o.y1, to) + shift }]
      }
      if (o.kind === 'fill') {
        const a = Math.max(o.top, from), b = Math.min(o.top + o.height, to)
        return b > a ? [{ ...o, top: a + shift, height: b - a }] : []
      }
      const at = o.at ?? o.top // Schwebendes gehört auf das Blatt seines Absatzes, auch wenn es darüber hinausragt
      return at >= from && at < to ? [{ ...o, top: o.top + (o.fixed ? 0 : shift), baseline: o.baseline + shift }] : []
    })
    const frame = [
      ...(header ? part(header, 0, 0) : []),
      ...(footer ? part(footer, 0, height - box.height) : []),
    ]
    const drawn = [...frame, ...clipped]
    return { width, height, ops: drawn.filter((o) => o.kind !== 'field'), fields: mergeFields(drawn, fields, width - parseFloat(cs.paddingRight)) }
  })
}

/** Ein Feld kann aus mehreren Textstücken bestehen; leere Textfelder dürfen bis zum nächsten Text wachsen. */
function mergeFields(ops, fields, rightEdge) {
  const merged = new Map()
  for (const o of ops) {
    if (o.kind !== 'field') continue
    const m = merged.get(o.id)
    if (!m) { merged.set(o.id, { ...o }); continue }
    const right = Math.max(m.left + m.width, o.left + o.width), bottom = Math.max(m.top + m.height, o.top + o.height)
    m.left = Math.min(m.left, o.left); m.top = Math.min(m.top, o.top)
    m.width = right - m.left; m.height = bottom - m.top
  }
  for (const f of merged.values()) {
    if (fields[f.id].field === 'check') {
      const side = Math.min(f.width, f.height)
      f.left += (f.width - side) / 2; f.top += (f.height - side) / 2
      f.width = f.height = side
      continue
    }
    const limit = Math.min(rightEdge, f.cellRight, ...ops
      .filter((o) => (o.kind === 'text' ? o.text.trim() : o.kind === 'field' && o.id !== f.id) && o.left >= f.left + f.width - 1 && o.top < f.top + f.height - 2 && o.top + o.height > f.top + 2)
      .map((o) => o.left - 4))
    f.width = Math.max(f.width, Math.min(limit - f.left, 260), 12)
  }
  return [...merged.values()]
}

function parseColor(css) {
  const [r, g, b, a = 1] = (css.match(/[\d.]+/g) || [0, 0, 0]).map(Number)
  return { color: rgb(r / 255, g / 255, b / 255), alpha: a }
}

const ascents = new Map()
let measure
function ascentShare(cs, family) {
  const key = `${family}-${styleKey(cs)}`
  if (!ascents.has(key)) {
    measure ??= document.createElement('canvas').getContext('2d')
    measure.font = `${cs.fontStyle} ${cs.fontWeight} 100px paperskip-${family}-latin`
    const m = measure.measureText('x')
    ascents.set(key, m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent))
  }
  return ascents.get(key)
}

function decoration(el) {
  const found = { under: null, strike: null }
  for (let e = el; e && !/^(P|TD|ARTICLE|SECTION)$/.test(e.nodeName); e = e.parentElement) {
    const cs = getComputedStyle(e), line = cs.textDecorationLine
    if (line.includes('underline')) found.under ??= cs.textDecorationStyle
    if (line.includes('line-through')) found.strike ??= 'solid'
  }
  return found
}

/** Mitte der ersten Zeile: Seitenumbrüche liegen an der Oberkante des Textes, nicht des Absatzes. */
function firstLine(p, originY) {
  const cs = getComputedStyle(p), { top, height } = p.getBoundingClientRect()
  return top - originY + Math.min(height, parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2) / 2
}

/** Sammelt alles Sichtbare unterhalb von `root`, Lage relativ zu (originX, originY) in CSS-Pixeln. */
function collect(root, originX, originY) {
  const ops = []
  let field = null
  const rel = (r) => ({ left: r.left - originX, top: r.top - originY, width: r.width, height: r.height })

  const visitText = (node) => {
    const el = node.parentElement, cs = getComputedStyle(el)
    if (cs.visibility === 'hidden') return
    const family = /paperskip-(\w+)-latin/.exec(cs.fontFamily)?.[1] ?? 'carlito'
    const base = { family, style: styleKey(cs), size: parseFloat(cs.fontSize), css: cs.color, ...parseColor(cs.color) }
    const deco = decoration(el)
    const range = document.createRange()
    const emit = (start, end) => {
      range.setStart(node, start)
      range.setEnd(node, end)
      const rects = [...range.getClientRects()].filter((r) => r.width > 0)
      if (rects.length > 1 && end - start > 1) { // Wort über zwei Zeilen: zeichenweise
        for (let i = start; i < end; i++) emit(i, i + 1)
        return
      }
      if (!rects.length) return
      const r = rel(rects[0])
      if (field) {
        const cell = el.closest('td')?.getBoundingClientRect()
        ops.push({ kind: 'field', ...field, ...r, cellRight: cell ? cell.right - originX - 4 : Infinity })
        return
      }
      const text = cs.textTransform === 'uppercase' ? node.data.slice(start, end).toUpperCase() : node.data.slice(start, end)
      const baseline = r.top + r.height * ascentShare(cs, family)
      ops.push({ kind: 'text', text, ...r, baseline, ...base })
      const rule = (y, dash) => ops.push({ kind: 'line', x0: r.left, x1: r.left + r.width, y0: y, y1: y, size: Math.max(0.7, base.size / 16), color: base.color, dash })
      if (deco.under) rule(baseline + base.size * 0.12, deco.under === 'dotted' ? [1, 2.5] : undefined)
      if (deco.strike) rule(baseline - base.size * 0.28)
    }
    for (const m of node.data.matchAll(/\s+|\S+\s*/g)) emit(m.index, m.index + m[0].length)
  }

  const visit = (el) => {
    if (el.dataset?.field) {
      field = el.dataset.field === 'end' ? null : { id: +el.dataset.field }
      return
    }
    const cs = getComputedStyle(el)
    if (cs.display === 'none') return
    if (el.dataset?.absatz) { // linker Rand der Textspalte, also ohne den Einzug des Absatzes
      const r = rel(el.getBoundingClientRect())
      ops.push({ kind: 'spot', p: +el.dataset.absatz, left: r.left - parseFloat(cs.marginLeft), top: r.top, at: firstLine(el, originY), width: 0, height: 0 })
    }
    const inline = cs.display === 'inline'
    const { color, alpha } = parseColor(cs.backgroundColor)
    const rects = inline ? [...el.getClientRects()] : [el.getBoundingClientRect()]
    for (const raw of rects) {
      const r = rel(raw)
      if (alpha > 0 && el.nodeName !== 'SECTION') ops.push({ kind: 'fill', ...r, color, alpha })
      const collapsed = cs.borderCollapse === 'collapse'
      const side = (name, x0, y0, x1, y1, nx, ny) => {
        const size = parseFloat(cs[`border${name}Width`]), style = cs[`border${name}Style`]
        if (!size || style === 'none' || style === 'hidden') return
        const half = collapsed ? 0 : size / 2
        ops.push({
          kind: 'line', x0: x0 + nx * half, y0: y0 + ny * half, x1: x1 + nx * half, y1: y1 + ny * half, size,
          color: parseColor(cs[`border${name}Color`]).color,
          dash: style === 'dotted' ? [size, size * 2] : style === 'dashed' ? [size * 3, size * 2] : undefined,
        })
      }
      const { left: l, top: t } = r, rr = l + r.width, b = t + r.height
      side('Top', l, t, rr, t, 0, 1)
      side('Bottom', l, b, rr, b, 0, -1)
      side('Left', l, t, l, b, 1, 0)
      side('Right', rr, t, rr, b, -1, 0)
    }
    if (el.nodeName === 'IMG') {
      const free = el.closest('[data-frei]')
      ops.push({ kind: 'image', ...rel(el.getBoundingClientRect()), src: el.src, element: el, ...(free && { at: firstLine(free.closest('p'), originY), fixed: free.dataset.frei === 'seite' }) })
    }
    for (const child of el.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) visitText(child)
      else if (child.nodeType === Node.ELEMENT_NODE && !/^(STYLE|SCRIPT)$/.test(child.nodeName)) visit(child)
    }
  }
  visit(root)
  return ops
}
