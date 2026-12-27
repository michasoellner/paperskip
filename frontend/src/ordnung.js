// Ordnung in Formularen: Lage, Schrift und Reihenfolge der Felder. Hier wird nur gerechnet, in Punkten der angezeigten Seite.

/** Schriften für Felder. Alle drei gehören zum PDF-Standard und stecken deshalb nicht in der Datei. */
import { later } from './sprache.js'

export const fonts = {
  klar: { label: later`Klar`, css: 'Arial, Helvetica, sans-serif', pdf: 'Helvetica' },
  klassisch: { label: later`Klassisch`, css: '"Times New Roman", Times, serif', pdf: 'Times-Roman' },
  maschine: { label: later`Maschine`, css: '"Courier New", Courier, monospace', pdf: 'Courier' },
}
const usual = { size: 11, font: 'klar' }, least = 8
/** So groß steht die Schrift in Feldern, die keine feste Größe haben, weil sie sich dem Feld anpassen soll. */
export const autoSize = (height) => Math.round(Math.min(12, Math.max(6, height * 0.65)))

export const hasText = ({ field }) => field === 'text' || field === 'choice'
export const isTick = ({ field }) => field === 'check' || field === 'radio'
const middle = (r) => r.y + r.h / 2, right = (r) => r.x + r.w
const shared = (a, a1, b, b1) => Math.min(a1, b1) - Math.max(a, b)
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1]
const mostly = (list) => { const count = new Map(); for (const v of list) count.set(v, (count.get(v) ?? 0) + 1); return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] }
const sameRow = (a, b) => { const inside = (r, o) => middle(r) > o.y && middle(r) < o.y + o.h; return inside(a, b) || inside(b, a) }
const collide = (a, b) => shared(a.x, right(a), b.x, right(b)) > 0.5 && shared(a.y, a.y + a.h, b.y, b.y + b.h) > 0.5

/** Vom Anteil an der Seite in Punkte und zurück. Zurück bleibt der Rahmen auf der Seite. */
export const inPoints = (i, { width, height }) => ({ ...i, x: i.x * width, y: i.y * height, w: i.w * width, h: i.h * height })
export function inShares(change, { width, height }) {
  if (!('w' in change)) return change
  const w = Math.min(1, change.w / width), h = Math.min(1, change.h / height), clamp = (v, length) => Math.max(0, Math.min(1 - length, v))
  return { ...change, x: clamp(change.x / width, w), y: clamp(change.y / height, h), w, h }
}

// ---------- Schrift ----------

/** Die Schrift, die das Formular schon hat. */
export const commonStyle = (list) => {
  const texts = list.filter(hasText)
  return { size: mostly(texts.map((i) => i.size).filter(Boolean)) ?? usual.size, font: mostly(texts.map((i) => i.font).filter(Boolean)) ?? usual.font }
}
/** Diese Größe, aber höchstens so groß, dass sie auch in das niedrigste einzeilige Feld passt. */
export const fitSize = (size, list) => Math.max(least, Math.min(size, ...list.filter((i) => hasText(i) && !i.multiline).map((i) => Math.floor((i.h - 2) / 0.93 + 0.01))))
/** So hoch muss ein Feld für diese Schriftgröße mindestens sein. */
export const heightFor = (size) => size * 0.93 + 2 // Ober- und Unterlänge, dazu ringsum ein Punkt Luft

// ---------- Reihenfolge ----------

/** Zeile für Zeile, darin von links nach rechts. */
export function byRow(list) {
  if (list.length < 2) return list
  const [first] = [...list].sort((a, b) => a.y - b.y || a.x - b.x), row = list.filter((r) => r === first || sameRow(r, first))
  return [...row.sort((a, b) => a.x - b.x || a.y - b.y), ...byRow(list.filter((r) => !row.includes(r)))]
}

/** Teilt an senkrechten Lücken, die durch die ganze Gruppe gehen. */
function columnsOf(list) {
  const columns = []
  let end = -Infinity
  for (const r of [...list].sort((a, b) => a.x - b.x)) {
    if (r.x >= end - 1) columns.push([])
    columns.at(-1).push(r)
    end = Math.max(end, right(r))
  }
  return columns
}
/** Stehen Blöcke nebeneinander, erst der linke ganz, dann der rechte. Was über die ganze Breite geht, trennt die Abschnitte. */
export function byColumn(list) {
  const rows = []
  for (let rest = list; rest.length;) {
    const [first] = [...rest].sort((a, b) => a.y - b.y || a.x - b.x)
    rows.push(rest.filter((r) => r === first || sameRow(r, first)))
    rest = rest.filter((r) => !rows.at(-1).includes(r))
  }
  if (rows.length < 2) return byRow(list)
  const sorted = []
  for (let from = 0; from < rows.length;) {
    let to = rows.length
    while (to > from && columnsOf(rows.slice(from, to).flat()).length < 2) to--
    if (to === from) sorted.push(...byRow(rows[from++]))
    else { sorted.push(...columnsOf(rows.slice(from, to).flat()).flatMap(byColumn)); from = to }
  }
  return sorted
}

/** Reiht ein neues Feld nach dem Feld ein, das in Leserichtung vor ihm steht. Die anderen behalten ihre Reihenfolge. */
export function insertInOrder(list, item) {
  const read = byRow([...list, item]), before = read[read.indexOf(item) - 1], at = before ? list.indexOf(before) + 1 : 0
  return [...list.slice(0, at), item, ...list.slice(at)]
}

// ---------- Aufräumen ----------

/** Gruppen, deren Werte höchstens `span` auseinanderliegen. */
function clusters(list, value, span) {
  const groups = []
  for (const r of [...list].sort((a, b) => value(a) - value(b))) {
    const last = groups.at(-1)
    last && value(r) - value(last[0]) <= span ? last.push(r) : groups.push([r])
  }
  return groups
}

const SPAN = 16 // so weit dürfen Kanten auseinanderliegen, die dieselbe sein sollen
/** Felder, die an derselben linken Kante beginnen. */
export const edges = (list) => clusters(list, (r) => r.x, SPAN)

/** Der gedruckte Kasten oder die Linie, zu der ein Feld gehört. `whole`: Das Feld füllt sie aus, statt nur ein Stück davon zu nutzen. */
function spotFor(r, spots, all) {
  const covers = (o, s) => shared(o.x, right(o), s.x, right(s)) >= 0.75 * Math.min(o.w, isTick(o) ? s.w : o.w) && shared(o.y, o.y + o.h, s.y, s.y + s.h) >= 0.4 * Math.min(o.h, s.h)
  const fits = spots.filter((s) => isTick(r) === isTick(s) && Math.max(r.h, s.h) <= 2.5 * Math.min(r.h, s.h) && covers(r, s))
  const spot = fits.sort((a, b) => Math.abs(middle(a) - middle(r)) - Math.abs(middle(b) - middle(r)))[0]
  return spot && { ...spot, whole: isTick(r) || (shared(r.x, right(r), spot.x, right(spot)) >= 0.6 * spot.w && !all.some((o) => o !== r && !isTick(o) && covers(o, spot))) }
}

/** Macht gleich, was fast gleich ist: Kanten, Höhen, Zeilen, Abstände. Gedrucktes gibt den Ton an, Felder kommen genau auf ihre Linie und in ihren Kasten.
 *  spots: gedruckte Kästen und Linien (`line`), texts: gedruckter Text samt Grundlinie, size: Schriftgröße, die hineinpassen soll. Liefert neue Rahmen in derselben Reihenfolge. */
export function tidy(list, { spots = [], texts = [], size = 0 } = {}) {
  const all = list.map((i) => ({ field: i.field, multiline: i.multiline, x: i.x, y: i.y, w: i.w, h: i.h })), was = all.map((r) => ({ ...r }))
  for (const [i, r] of all.entries()) {
    const spot = !r.multiline && spotFor(was[i], spots, was)
    if (!spot) continue
    const h = 'line' in spot && hasText(r) ? Math.max(spot.h, heightFor(size)) : spot.h
    Object.assign(r, { y: spot.y + spot.h - h, h, set: true }, spot.whole && { x: spot.x, w: spot.w, edged: true })
  }

  const kind = (r) => (isTick(r) ? 'tick' : r.field === 'sign' ? 'sign' : r.multiline ? null : 'text')
  for (const one of ['text', 'sign', 'tick']) {
    const free = all.filter((r) => !r.set && kind(r) === one)
    if (!free.length) continue
    const h = Math.max(median(free.map((r) => r.h)), one === 'text' ? heightFor(size) : 0)
    for (const r of free) {
      Object.assign(r, { y: middle(r) - h / 2, h })
      if (one === 'tick') Object.assign(r, { x: r.x + (r.w - h) / 2, w: h })
    }
  }

  // Kanten: Stehen zwei davon in einer Zeile, sind es Nachbarn und keine schiefe Kante.
  const line = (value, span, put) => {
    for (const group of clusters(all, value, span)) {
      if (group.length < 2 || group.some((a, i) => group.some((b, k) => k > i && sameRow(a, b)))) continue
      const fixed = group.filter((r) => r.edged), to = median((fixed.length ? fixed : group).map(value))
      for (const r of group) if (!r.edged) put(r, to)
    }
  }
  const ends = new Map(all.map((r) => [r, right(r)]))
  line((r) => r.x, SPAN, (r, to) => { if (isTick(r)) r.x = to; else { r.w = ends.get(r) - to; r.x = to } })
  line(right, 24, (r, to) => { if (!isTick(r)) r.w = to - r.x })

  // Zeilen: am Gedruckten, sonst an der Beschriftung links davon, sonst in gleichen Abständen
  const low = all.filter((r) => !r.multiline), rows = []
  for (const r of byRow(low)) { const last = rows.at(-1); last?.some((o) => sameRow(o, r) && Math.abs(middle(o) - middle(r)) <= 12) ? last.push(r) : rows.push([r]) }
  const label = (r) => texts.filter((t) => t.x + t.w <= r.x + 3 && t.x + t.w > r.x - 140 && Math.abs(t.y - 0.35 * t.h - middle(r)) <= 10).sort((a, b) => b.x + b.w - a.x - a.w)[0]
  const anchors = rows.map((row) => { const fixed = row.find((r) => r.set), text = fixed ? null : row.map(label).find(Boolean); return fixed ? middle(fixed) : text && text.y - 0.35 * text.h })
  let centers = rows.map((row, i) => anchors[i] ?? median(row.map(middle)))
  if (centers.length > 2 && anchors.every((a) => a == null)) {
    const step = (centers.at(-1) - centers[0]) / (centers.length - 1)
    if (centers.slice(1).every((c, i) => Math.abs(c - centers[i] - step) < 0.3 * step)) centers = centers.map((_, i) => centers[0] + i * step)
  }
  rows.forEach((row, i) => { for (const r of row) if (!r.set) r.y = centers[i] - r.h / 2 })

  // Lieber schief als übereinander
  return all.map((r, i) => {
    const bad = r.w < 4 || all.some((o, k) => k !== i && collide(r, o) && !collide(was[i], was[k])), { x, y, w, h } = bad && !r.set ? was[i] : r
    return { x, y, w, h }
  })
}

/** Richtet markierte Felder am Feld `main` aus: untereinander an der linken Kante, nebeneinander auf einer Höhe. */
export function align(list, main) {
  const all = list.map(({ field, x, y, w, h }) => ({ field, x, y, w, h })), lead = all[main]
  const rows = clusters(all, middle, 0.6 * median(all.map((r) => r.h))), stacked = rows.every((row) => row.length === 1)
  for (const row of rows) { const c = middle(row.includes(lead) ? lead : row[0]); for (const r of row) r.y = c - r.h / 2 }
  if (rows.length > 1) {
    for (const group of stacked ? [all] : clusters(all, (r) => r.x, 24)) { const x = group.includes(lead) ? lead.x : median(group.map((r) => r.x)); for (const r of group) r.x = x }
  }
  return all.map(({ x, y, w, h }) => ({ x, y, w, h }))
}

/** So breit darf ein Feld werden, ohne in den Nachbarn, gedruckten Text oder über den Rand zu ragen. */
export function limitWidth(r, w, others, texts, page) {
  const stops = [...others.filter((o) => o !== r && sameRow(o, r)).map((o) => o.x - 4), ...texts.filter((t) => t.y > r.y && t.y - 0.7 * t.h < r.y + r.h).map((t) => t.x - 4)].filter((x) => x > r.x + 8 && x >= right(r) - 4)
  return Math.min(w, Math.min(page, ...stops) - r.x)
}

// ---------- Einrasten beim Ziehen ----------

/** Rückt einen Rahmen an Kanten und Zeilen der anderen, wenn er näher als `near` {x, y} ist. `corner`: beim Größerziehen nur die bewegten Kanten.
 *  Liefert {x, y, w, h, guides}, guides: Hilfslinien als {x} oder {y}. */
export function snap(r, others, near, corner) {
  const guides = [], { x, y, w, h } = r
  const nearest = (value, list, limit) => list.map((v) => v - value).filter((d) => Math.abs(d) < limit).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
  if (corner) {
    const east = corner.includes('e'), south = corner.includes('s')
    const dx = nearest(east ? x + w : x, others.map(east ? right : (o) => o.x), near.x), dy = nearest(south ? y + h : y, others.map((o) => (south ? o.y + o.h : o.y)), near.y)
    if (dx != null) guides.push({ x: (east ? x + w : x) + dx })
    if (dy != null) guides.push({ y: (south ? y + h : y) + dy })
    return { x: east ? x : x + (dx ?? 0), y: south ? y : y + (dy ?? 0), w: w + (east ? 1 : -1) * (dx ?? 0), h: h + (south ? 1 : -1) * (dy ?? 0), guides }
  }
  const left = nearest(x, others.map((o) => o.x), near.x), end = left == null ? nearest(x + w, others.map(right), near.x) : null, dy = nearest(y + h / 2, others.map(middle), near.y)
  if (left != null || end != null) guides.push({ x: left != null ? x + left : x + w + end })
  if (dy != null) guides.push({ y: y + h / 2 + dy })
  return { x: x + (left ?? end ?? 0), y: y + (dy ?? 0), w, h, guides }
}
