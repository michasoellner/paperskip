// Elemente liegen als Anteil (0..1) der angezeigten Seite vor, Ursprung oben links.
// PDF rechnet in Punkten ab unten links und dreht die Seite erst bei der Anzeige.

/** Sichtbarer Bereich wie in pdf.js: CropBox geschnitten mit MediaBox, normalisiert. */
export function visibleBox(media, crop) {
  const norm = (b) => ({
    x0: Math.min(b.x, b.x + b.width), y0: Math.min(b.y, b.y + b.height),
    x1: Math.max(b.x, b.x + b.width), y1: Math.max(b.y, b.y + b.height),
  })
  const m = norm(media), c = norm(crop)
  const x0 = Math.max(m.x0, c.x0), y0 = Math.max(m.y0, c.y0)
  const x1 = Math.min(m.x1, c.x1), y1 = Math.min(m.y1, c.y1)
  const box = x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : m
  return { x: box.x0, y: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0 }
}

/** Rahmen eines Bildes nach einer Vierteldrehung um die eigene Mitte, notfalls verkleinert, damit es auf die Seite passt. */
export function turned({ x, y, w, h }, { width, height }) {
  const across = (h * height) / width, down = (w * width) / height
  const fit = Math.min(1, 1 / across, 1 / down)
  const size = { w: across * fit, h: down * fit }
  const clamp = (v, length) => Math.max(0, Math.min(1 - length, v))
  return { x: clamp(x + w / 2 - size.w / 2, size.w), y: clamp(y + h / 2 - size.h / 2, size.h), ...size }
}

export const quarter = (angle) => ((Math.round(angle / 90) * 90) % 360 + 360) % 360

function toPdfPoint(box, rotate, u, v) {
  const { x, y, width: W, height: H } = box
  if (rotate === 90) return [x + v * W, y + u * H]
  if (rotate === 180) return [x + (1 - u) * W, y + v * H]
  if (rotate === 270) return [x + (1 - v) * W, y + (1 - u) * H]
  return [x + u * W, y + (1 - v) * H]
}

/** Ankerpunkt unten links (aus Sicht des Betrachters) samt Maßen in Punkten, passend für pdf-lib. */
export function toPdf(box, rotate, r) {
  const turned = rotate % 180 !== 0
  const [x, y] = toPdfPoint(box, rotate, r.x, r.y + r.h)
  return {
    x, y,
    width: r.w * (turned ? box.height : box.width),
    height: r.h * (turned ? box.width : box.height),
  }
}

/** Achsenparalleles PDF-Rechteck [x0, y0, x1, y1]. */
export function toPdfRect(box, rotate, r) {
  const [ax, ay] = toPdfPoint(box, rotate, r.x, r.y)
  const [bx, by] = toPdfPoint(box, rotate, r.x + r.w, r.y + r.h)
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
}

export function fromPdfRect(box, rotate, [x0, y0, x1, y1]) {
  const unmap = (px, py) => {
    const a = (px - box.x) / box.width, b = (py - box.y) / box.height
    if (rotate === 90) return [b, a]
    if (rotate === 180) return [1 - a, b]
    if (rotate === 270) return [1 - b, 1 - a]
    return [a, 1 - b]
  }
  const [ax, ay] = unmap(x0, y0), [bx, by] = unmap(x1, y1)
  return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(ax - bx), h: Math.abs(ay - by) }
}

// ---------- Größe der Seiten in der Übersicht ----------

/** Breite einer Seite, wenn eine A4-Seite `width` breit ist. Querformat und Plakate wachsen höchstens auf das 1,6-Fache. */
export const pageWidth = (page, width) => Math.max(70, Math.min((page.width / 595) * width, width * 1.6))

/** Legt Kästen [Breite, Höhe] in Zeilen und liefert, wie viel Platz das braucht. */
function flow(boxes, room) {
  let x = 0, line = 0, above = 0, wide = 0
  for (const [w, h] of boxes) {
    if (x && x + w > room) { above += line; x = line = 0; wide = room }
    x += w
    line = Math.max(line, h)
    wide = Math.max(wide, x)
  }
  return [wide, above + line]
}

/** Sucht die Breite für A4: so groß, dass alles ohne Rollen zu sehen ist. Passt es nicht, dann mindestens `least`, auf volle Zeilen gestreckt.
 *  parts: Seiten je Datei; gap: Platz neben, foot: unter einer Seite; frame: Rand und Kopf je Datei, null bei nur einer. */
export function fitPages(parts, room, { least, most, gap, foot, frame }) {
  const usual = parts.flat().map((p) => Math.min(p.width / 595, 1.6)).sort((a, b) => a - b)
  const unit = usual[usual.length >> 1], side = frame?.side ?? 0, inner = room.width - side, longest = Math.max(...parts.map((pages) => pages.length))
  let width = least
  for (let columns = 1; ; columns++) {
    const frames = Math.ceil(columns / longest) // so viele Dateien liegen dann mindestens nebeneinander
    const next = Math.floor(Math.min(most, ((room.width - side * frames) / columns - gap) / unit))
    if (next < least) return width
    width = next
    const [, height] = flow(parts.map((pages) => {
      const [w, h] = flow(pages.map((p) => { const own = pageWidth(p, width); return [own + gap, (own * p.height) / p.width + foot] }), inner)
      return frame ? [Math.max(w, frame.least) + side, h + frame.head] : [w, h]
    }), room.width)
    if (height <= room.height) return width
  }
}
