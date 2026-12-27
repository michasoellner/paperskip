// Erkennt Leerseiten und Formularfelder am gerenderten Bild. Dadurch funktionieren Vektor-PDFs und Scans gleich.
// Maße in Punkten (1/72 Zoll), `scale` = Pixel pro Punkt.

/** Abweichung jedes Pixels von der Papierfarbe. Positiv = dunkler als das Papier. */
import { t } from './sprache.js'

function contrast({ data, width, height }) {
  const lum = new Uint8Array(width * height)
  const histogram = new Uint32Array(256)
  for (let i = 0, p = 0; p < lum.length; i += 4, p++) {
    histogram[lum[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8]++
  }
  let paper = 255
  for (let seen = 0; paper > 0; paper--) if ((seen += histogram[paper]) >= lum.length / 2) break
  return { lum, paper }
}

/** Zusammenhängende Flächen aller Pixel mit mask === 1. */
function components(mask, width, height) {
  const label = new Int32Array(mask.length)
  const stack = new Int32Array(mask.length)
  const found = [null]
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue
    const id = found.length
    const c = { id, x0: width, y0: height, x1: 0, y1: 0, area: 0 }
    let top = 0
    stack[top++] = start
    label[start] = id
    while (top) {
      const p = stack[--top]
      const x = p % width, y = (p - x) / width
      c.area++
      if (x < c.x0) c.x0 = x
      if (y < c.y0) c.y0 = y
      if (x >= c.x1) c.x1 = x + 1
      if (y >= c.y1) c.y1 = y + 1
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = id; stack[top++] = p - 1 }
      if (x < width - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = id; stack[top++] = p + 1 }
      if (y > 0 && mask[p - width] && !label[p - width]) { label[p - width] = id; stack[top++] = p - width }
      if (y < height - 1 && mask[p + width] && !label[p + width]) { label[p + width] = id; stack[top++] = p + width }
    }
    found.push(c)
  }
  return { label, list: found.slice(1) }
}

/** Leer heißt: kein Text und nichts, was größer als ein Staubkorn ist. Dunkle Scanränder zählen nicht. */
export function isBlank(image, scale, hasText) {
  if (hasText) return false
  const { width, height } = image
  const { lum, paper } = contrast(image)
  const { list } = components(lum.map((v) => (Math.abs(paper - v) > 60 ? 1 : 0)), width, height)
  let dust = 0
  for (const c of list) {
    const w = c.x1 - c.x0, h = c.y1 - c.y0
    const atEdge = c.x0 === 0 || c.y0 === 0 || c.x1 === width || c.y1 === height
    if (atEdge && (w < width * 0.06 || h < height * 0.06)) continue
    if (Math.max(w, h) >= 4 * scale) return false
    dust += c.area
  }
  return dust < width * height * 0.003
}

/** Liegt auf der Seite nichts als ein Scan oder Foto, dann dessen Rahmen als Anteil der Seite, sonst null. Erkannter Text darf darin liegen.
 *  `ops`: Zeichenbefehle von pdf.js, `OPS`: ihre Namen, `texts`: siehe readTexts */
export function scanIn({ fnArray, argsArray }, OPS, viewport, texts) {
  const stack = [], pictures = [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]
  let m = [1, 0, 0, 1, 0, 0], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const turn = ([a, b, c, d, e, f]) => { m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]] }
  fnArray.forEach((fn, i) => {
    if (fn === OPS.save || fn === OPS.paintFormXObjectBegin) stack.push(m)
    if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m
    if (fn === OPS.transform) turn(argsArray[i])
    if (fn === OPS.paintFormXObjectBegin && argsArray[i][0]) turn(argsArray[i][0])
    if (!pictures.includes(fn)) return
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { // jedes Bild ist im PDF ein Einheitsquadrat
      const [x, y] = viewport.convertToViewportPoint(m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5])
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
  })
  const { width, height } = viewport
  if (texts.some((t) => t.x < x0 - 2 || t.x > x1 + 2 || t.y < y0 - 2 || t.y > y1 + 2)) return null
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(width, x1); y1 = Math.min(height, y1)
  if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) < (width * height) / 4) return null
  return { x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height }
}

/** @returns {[{type:'field', field, name, multiline, x, y, w, h, line, beside}]} Positionen als Anteil der Seite. `line`: beschriftete Schreiblinie, `beside`: links daneben steht etwas */
export function findFields(image, scale, texts = [], taken = []) {
  const { width, height } = image
  const { lum, paper } = contrast(image)
  const dark = lum.map((v) => (paper - v > 48 ? 1 : 0))
  const words = texts.flatMap(splitWords)
  const { label, list } = components(dark.map((v) => 1 - v), width, height)
  const pt = (px) => px / scale
  const found = []

  // 1. Umrandete Flächen: Kästchen, Eingabefelder, Tabellenzellen
  const boxes = list.filter((c) => {
    const w = c.x1 - c.x0, h = c.y1 - c.y0
    if (pt(w) < 5.5 || pt(h) < 5.5 || c.x0 === 0 || c.y0 === 0 || c.x1 === width || c.y1 === height) return false
    let edge = 0
    for (let x = c.x0; x < c.x1; x++) {
      edge += (label[c.y0 * width + x] === c.id) + (label[(c.y1 - 1) * width + x] === c.id)
    }
    for (let y = c.y0; y < c.y1; y++) {
      edge += (label[y * width + c.x0] === c.id) + (label[y * width + c.x1 - 1] === c.id)
    }
    return edge / (2 * (w + h)) > 0.82
  })
  for (const c of boxes) c.ink = inkInside(c)
  const empty = boxes.filter((c) => !c.ink && pt(c.x1 - c.x0) >= 24 && pt(c.y1 - c.y0) >= 9)

  for (const c of boxes) {
    const w = pt(c.x1 - c.x0), h = pt(c.y1 - c.y0)
    if (!c.ink && w <= 22 && h <= 22 && w / h > 0.75 && w / h < 1.34) {
      add('check', c.x0, c.y0, c.x1, c.y1, labelBeside(c))
    } else if (w >= 24 && h >= 9 && h <= 400) {
      const inset = scale
      if (!c.ink) {
        add('text', c.x0 + inset, c.y0 + inset, c.x1 - inset, c.y1 - inset, labelLeft(c) || labelAbove(c))
        continue
      }
      // Beschriftung steht mit im Kasten: den freien Rest nutzen, außer daneben oder darunter ist eine leere Zelle.
      const partner = empty.some((e) =>
        (Math.abs(e.x0 - c.x1) < 5 * scale && Math.min(e.y1, c.y1) - Math.max(e.y0, c.y0) > 0.6 * (c.y1 - c.y0)) ||
        (Math.abs(e.y0 - c.y1) < 5 * scale && Math.min(e.x1, c.x1) - Math.max(e.x0, c.x0) > 0.6 * (c.x1 - c.x0)))
      if (partner || pt(c.ink.x0 - c.x0) > 14) continue
      const name = labelInside(c)
      const below = pt(c.y1 - c.ink.y1), right = pt(c.x1 - c.ink.x1)
      if (below >= 11 && c.ink.y1 - c.y0 <= 0.6 * (c.y1 - c.y0)) {
        add('text', c.x0 + inset, c.ink.y1 + inset, c.x1 - inset, c.y1 - inset, name)
      } else if (right >= 40 && c.ink.x1 - c.x0 <= 0.7 * (c.x1 - c.x0)) {
        add('text', c.ink.x1 + 3 * scale, c.y0 + inset, c.x1 - inset, c.y1 - inset, name)
      }
    }
  }

  // 2. Schreiblinien
  const lines = horizontalLines().filter((l) => !boxes.some((c) =>
    (Math.abs(l.y0 - c.y1) <= 3 || Math.abs(l.y1 - c.y0) <= 3) &&
    Math.min(l.x1, c.x1) - Math.max(l.x0, c.x0) > 0.5 * Math.min(l.x1 - l.x0, c.x1 - c.x0)))
  for (const l of lines) {
    const free = freeAbove(l, 13)
    const length = free ? free[1] - free[0] : 0
    if (pt(length) < 36 || length < 0.55 * (l.x1 - l.x0)) continue
    const hasLabel = anyInk(l.x0 - 160 * scale, l.y0 - 9 * scale, l.x0 - 2, l.y0 + 2)
    const isRuled = lines.some((o) => o !== l && Math.abs(o.x0 - l.x0) < 6 * scale && Math.abs(o.x1 - l.x1) < 6 * scale &&
      pt(Math.abs(o.y0 - l.y0)) > 12 && pt(Math.abs(o.y0 - l.y0)) < 42)
    if (!hasLabel && !isRuled && l.x1 - l.x0 > 0.6 * width) continue
    const area = { x0: free[0], x1: free[1], y0: l.y0 - 14 * scale, y1: l.y0 }
    const name = labelLeft(area) || labelBelow(area)
    const tall = isSignature(name) && freeAbove({ ...l, x0: free[0], x1: free[1] }, 28)
    add('text', free[0], l.y0 - (tall && tall[1] - tall[0] >= length ? 28 : 14) * scale, free[1], l.y0, name, { line: !!name, beside: hasLabel })
  }

  // 3. Gepunktete Linien, die nur als Zeichen vorliegen
  for (const word of words) {
    if (!/^(\.{5,}|…{2,}|[.…]{4,})$/.test(word.str) || word.w < 30) continue
    const area = { x0: word.x * scale, x1: (word.x + word.w) * scale, y0: (word.y - 13) * scale, y1: (word.y + 1) * scale }
    const left = labelLeft(area), name = left || labelBelow(area)
    add('text', area.x0, area.y0, area.x1, area.y1, name, { line: !!name, beside: !!left })
  }

  return named(found)

  // ---------- Hilfen ----------

  function add(field, x0, y0, x1, y1, name = '', more) {
    const r = { x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height }
    if (r.w <= 0 || r.h <= 0 || [...taken, ...found].some((o) => overlap(r, o) > 0.3)) return
    if (field === 'text' && isSignature(name)) field = 'sign'
    found.push({ type: 'field', field, name, multiline: field === 'text' && pt(y1 - y0) > 32, ...more, ...r })
  }

  function inkInside(c) {
    const pad = Math.max(1, Math.round(scale / 2))
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 }
    let count = 0
    for (let y = c.y0 + pad; y < c.y1 - pad; y++) for (let x = c.x0 + pad; x < c.x1 - pad; x++) {
      if (label[y * width + x] === c.id) continue
      count++
      if (x < box.x0) box.x0 = x
      if (y < box.y0) box.y0 = y
      if (x >= box.x1) box.x1 = x + 1
      if (y >= box.y1) box.y1 = y + 1
    }
    return count > 0.004 * (c.x1 - c.x0) * (c.y1 - c.y0) ? box : null
  }

  function anyInk(x0, y0, x1, y1) {
    for (let y = Math.max(0, y0 | 0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0 | 0); x < Math.min(width, x1); x++) if (dark[y * width + x]) return true
    }
    return false
  }

  /** Längster Abschnitt über der Linie, in dem auf `points` Höhe nichts steht. */
  function freeAbove(l, points) {
    const y0 = Math.max(0, Math.round(l.y0 - points * scale))
    let best = null, start = -1
    for (let x = l.x0; x <= l.x1; x++) {
      const blocked = x === l.x1 || anyInk(x, y0, x + 1, l.y0 - scale)
      if (!blocked && start < 0) start = x
      if (blocked && start >= 0) {
        if (!best || x - start > best[1] - best[0]) best = [start, x]
        start = -1
      }
    }
    return best
  }

  function horizontalLines() {
    const min = 36 * scale, gap = 3
    const done = []
    let active = []
    for (let y = 0; y < height; y++) {
      const next = []
      for (let x = 0; x < width; x++) {
        if (!dark[y * width + x]) continue
        const start = x
        let last = x
        while (x < width && x - last <= gap) { if (dark[y * width + x]) last = x; x++ }
        if (last - start < min) continue
        const above = active.find((l) => Math.min(l.x1, last) - Math.max(l.x0, start) > 0.8 * (last - start))
        if (above) { above.y1 = y + 1; next.push(above) } else next.push({ x0: start, x1: last + 1, y0: y, y1: y + 1 })
      }
      done.push(...active.filter((l) => !next.includes(l)))
      active = next
    }
    return [...done, ...active].filter((l) => l.y1 - l.y0 <= 3 * scale)
  }

  // Beschriftungen: Wörter in Punkten, Flächen in Pixeln
  function row(y0, y1) {
    return words.filter((t) => t.y > pt(y0) - 1 && t.y - t.h * 0.7 < pt(y1) + 1)
  }
  function join(list) {
    return list.map((t) => t.str).join(' ').replace(/[\s:._…*]+$/g, '').replace(/^[\s:._…*(]+/g, '').replace(/^([^(]*)\)$/, '$1').slice(0, 60)
  }
  // Wortbreiten sind nur geschätzt (splitWords), deshalb darf ein Wort etwas in die Fläche ragen.
  function labelLeft(a) {
    const line = row(Math.max(a.y0, a.y1 - 14 * scale), a.y1).filter((t) => t.x + 0.8 * t.w <= pt(a.x0) + 3).sort((p, q) => q.x - p.x)
    const picked = []
    let edge = pt(a.x0)
    for (const t of line) {
      if (edge - (t.x + t.w) > (picked.length ? 12 : 120) || /^[._…]{3,}$/.test(t.str)) break
      picked.unshift(t)
      edge = t.x
    }
    return join(picked)
  }
  function labelBeside(c) {
    const line = row(c.y0, c.y1).filter((t) => t.x >= pt(c.x1) - 2).sort((p, q) => p.x - q.x)
    const picked = []
    let edge = pt(c.x1)
    for (const t of line) {
      if (t.x - edge > (picked.length ? 9 : 40)) break
      picked.push(t)
      edge = t.x + t.w
    }
    return join(picked) || labelLeft(c)
  }
  function near(a, y0, y1) {
    const inRange = words.filter((t) => t.y > y0 && t.y < y1 && t.x + t.w > pt(a.x0) && t.x < pt(a.x1) && !/^[._…]{3,}$/.test(t.str))
    return join(inRange.sort((p, q) => Math.round((p.y - q.y) / 4) || p.x - q.x))
  }
  function labelBelow(a) { return near(a, pt(a.y1) + 3, pt(a.y1) + 16) }
  function labelAbove(a) { return near(a, pt(a.y0) - 13, pt(a.y0) + 1) }
  function labelInside(c) { return near(c, pt(c.y0), pt(c.ink.y1) + 3) }
}

const isSignature = (name) => /unterschrift|unterzeichn|signatur|signed\b|\bsign (here|below)|[iİ]mza|podpis|подпис|підпис|semnătur|nënshkrim|îmze|توقيع/i.test(name) // „signatur“ steckt auch in „signature“

export function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0
}

/** pdf.js liefert oft ganze Zeilen. Wortpositionen über grobe Zeichenbreiten schätzen. */
function splitWords(t) {
  const weight = (ch) => (/[.,:;…'|ijlI!() ]/.test(ch) ? 0.28 : /[frt-]/.test(ch) ? 0.34 : /[mwMW]/.test(ch) ? 0.85 : 0.54)
  const total = [...t.str].reduce((sum, ch) => sum + weight(ch), 0)
  const parts = []
  let x = 0
  for (const part of t.str.split(/(\s+|[._…]{3,})/)) {
    const w = [...part].reduce((sum, ch) => sum + weight(ch), 0)
    if (part.trim()) parts.push({ str: part, x: t.x + (x / total) * t.w, w: (w / total) * t.w, y: t.y, h: t.h })
    x += w
  }
  return parts
}

function named(list) {
  const line = (f) => Math.round((f.y + f.h) * 150)
  list.sort((a, b) => line(a) - line(b) || a.x - b.x)
  const count = new Map()
  for (const f of list) {
    const base = f.name || { check: t`Häkchen`, sign: t`Unterschrift` }[f.field] || t`Feld`
    const n = (count.get(base) || 0) + 1
    count.set(base, n)
    f.name = n > 1 ? `${base} ${n}` : base
  }
  return list
}
