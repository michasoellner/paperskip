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

// ---------- Scan auf A4 ----------

const [SHORT, LONG] = [595.28, 841.89], WHOLE = { x: 0, y: 0, w: 1, h: 1 }
const ratioOf = (r, { width, height }) => (r.w * width) / (r.h * height)

/** Das Blatt für einen Scan: A4, hoch oder quer wie er selbst. `scan`: sein Rahmen auf der Seite `f` */
export const sheetFor = (scan, f) => (ratioOf(scan, f) > 1 ? { width: LONG, height: SHORT } : { width: SHORT, height: LONG })

/** Der größte Rahmen mit diesem Seitenverhältnis, mittig auf dem Blatt. */
function centered(ratio) {
  const w = Math.min(1, ratio), h = Math.min(1, 1 / ratio)
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}
/** Rechnet einen Rahmen der Seite auf den Ausschnitt `crop` um, der danach das ganze Blatt füllt. */
export const within = (r, crop) => ({ x: (r.x - crop.x) / crop.w, y: (r.y - crop.y) / crop.h, w: r.w / crop.w, h: r.h / crop.h })
/** Der Ausschnitt der Seite, der das Blatt füllen muss, damit der Scan bei `to` liegt. */
export const cropFor = (scan, to) => ({ x: scan.x - (to.x * scan.w) / to.w, y: scan.y - (to.y * scan.h) / to.h, w: scan.w / to.w, h: scan.h / to.h })

/** Wo der Scan liegt, wenn seine Seite unverzerrt aufs Blatt kommt. */
export function laid(scan, f, sheet) {
  const page = centered(ratioOf(WHOLE, f) / ratioOf(WHOLE, sheet))
  return { x: page.x + scan.x * page.w, y: page.y + scan.y * page.h, w: scan.w * page.w, h: scan.h * page.h }
}
/** Wo der Scan liegt, wenn er das Blatt füllt. Weicht seine Form um mehr als 6 % von A4 ab, bleibt er unverzerrt und behält an zwei Seiten einen Rand. */
export function filled(scan, f, sheet) {
  const ratio = ratioOf(scan, f) / ratioOf(WHOLE, sheet)
  return Math.abs(Math.log(ratio)) < 0.06 ? WHOLE : centered(ratio)
}

const LEAST = 0.1 // so viel vom Scan bleibt mindestens auf dem Blatt
/** Zieht den Scan an den genannten Seiten: „nw“ an der Ecke links oben, „nesw“ verschiebt ihn. `near`: Fang am Blattrand. Erst wer dreimal so weit darüber hinaus zieht, schneidet ab. */
export function pulled(r, sides, dx, dy, near = { x: 0, y: 0 }) {
  const [x, w] = pullAlong(r.x, r.w, sides.includes('w'), sides.includes('e'), dx, near.x)
  const [y, h] = pullAlong(r.y, r.h, sides.includes('n'), sides.includes('s'), dy, near.y)
  return { x, y, w, h }
}
function pullAlong(at, size, low, high, by, near) {
  if (!by) return [at, size]
  // Abstand einer Kante vom Blattrand nach innen, vom Mauszeiger aus gesehen und so, wie er dann gilt
  const pointed = (gap) => (gap < 0 ? gap - 3 * near : gap), held = (gap) => (gap < -3 * near ? gap + 3 * near : gap < 0 || gap < near ? 0 : gap)
  if (low && high) {
    const next = Math.max(LEAST - size, Math.min(1 - LEAST, at + by))
    return [Math.abs(next) < near ? 0 : Math.abs(1 - next - size) < near ? 1 - size : next, size]
  }
  const end = at + size
  if (low) { const next = Math.min(held(pointed(at) + by), Math.min(1, end) - LEAST); return [next, end - next] }
  if (high) return [at, 1 - Math.min(held(pointed(1 - end) - by), 1 - Math.max(0, at) - LEAST) - at]
  return [at, size]
}
