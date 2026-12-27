import { button, h, toast } from './dom.js'
import { align, byColumn, byRow, commonStyle, edges, fitSize, fonts, hasText, heightFor, inPoints, inShares, insertInOrder, isTick, limitWidth, tidy } from './ordnung.js'
import { printed } from './render.js'
import { language, t } from './sprache.js'
import { changed, commit, facts, pages, state, undo } from './store.js'
import { updatePage } from './table.js'

// Formularfelder gemeinsam ändern und ordnen. `ids`: Menge der markierten Felder. Ist nichts markiert (null), gilt alles für jedes Feld im Dokument.

const isField = (item) => item.type === 'field'
const hit = (ids) => (item) => isField(item) && (!ids || ids.has(item.id))
export const fieldsOf = (page) => page.items.filter(isField)
export const chosen = (ids) => pages().flatMap((p) => p.items.filter(hit(ids)))
const back = () => ({ label: t`Rückgängig`, run: undo })

/** Übernimmt Änderungen {id: {...}} als einen Schritt. Liefert false, wenn sich nichts ändert. */
export function patchAll(changes) {
  const news = new Map(chosen().filter((i) => changes.has(i.id) && Object.entries(changes.get(i.id)).some(([key, v]) => (typeof v === 'number' ? !(Math.abs(v - i[key]) < 1e-6) : v !== i[key]))).map((i) => [i.id, changes.get(i.id)]))
  return news.size > 0 && commit({
    parts: state.parts.map((part) => ({
      ...part, pages: part.pages.map((p) => (p.items.some((i) => news.has(i.id)) ? { ...p, items: p.items.map((i) => (news.has(i.id) ? { ...i, ...news.get(i.id) } : i)) } : p)),
    })),
  })
}

/** `change` bekommt je Seite ihre betroffenen Felder in Punkten und liefert zu jedem die Änderung. */
function edit(ids, change) {
  const changes = new Map()
  for (const page of pages()) {
    const list = page.items.filter(hit(ids)), f = facts.get(page.id)
    if (list.length) change(list.map((i) => inPoints(i, f)), f, page).forEach((c, n) => changes.set(list[n].id, inShares(c, f)))
  }
  return patchAll(changes)
}

/** Erst nachsehen, was auf den Seiten gedruckt ist, dann ändern. */
async function withPaper(ids, job) {
  if (state.busy) return
  const todo = pages().filter((p) => p.items.some(hit(ids)) && !facts.get(p.id).paper), slow = todo.length > 3
  try {
    for (const [i, page] of todo.entries()) {
      if (slow) { state.busy = t`Sieht nach … ${i + 1}/${todo.length}`; changed() }
      await printed(facts.get(page.id))
    }
  } catch (error) {
    console.error(error) // dann eben ohne die gedruckten Linien
  } finally {
    if (slow) { state.busy = false; changed() }
  }
  job()
}
const paperOf = (page) => facts.get(page.id).paper ?? { spots: [], texts: [] }

// ---------- Lage und Größe ----------

export const tidyUp = () => withPaper(null, () => {
  const all = chosen(), { size: usual, font } = commonStyle(all), frames = new Map()
  for (const page of pages()) frames.set(page.id, tidy(fieldsOf(page).map((i) => inPoints(i, facts.get(page.id))), { ...paperOf(page), size: usual }))
  const size = fitSize(usual, pages().flatMap((p) => fieldsOf(p).map((i, n) => ({ ...i, ...frames.get(p.id)[n] }))))
  const done = edit(null, (list, f, page) => list.map((i, n) => ({ ...frames.get(page.id)[n], ...(hasText(i) && { size, font }) })))
  toast(done ? t`${all.length} Felder aufgeräumt.` : t`Hier ist schon alles aufgeräumt.`, done && back())
})

export const alignFields = (ids, main) => edit(ids, (list) => align(list, Math.max(0, list.findIndex((i) => i.id === main))))

/** Gleich breit oder hoch wie `main`. Ohne Auswahl so breit wie das breiteste Feld, das an derselben Kante beginnt. */
export const sameWidth = (ids, main) => withPaper(ids, () => edit(ids, (list, f, page) => {
  const lead = list.find((i) => i.id === main), ticks = list.every(isTick), all = fieldsOf(page).map((i) => inPoints(i, f)), { texts } = paperOf(page)
  const wide = list.filter((r) => ticks || !isTick(r)), goal = new Map()
  for (const group of ids ? [wide] : edges(wide)) { const w = ids && lead && (ticks || !isTick(lead)) ? lead.w : Math.max(...group.map((r) => r.w)); for (const r of group) goal.set(r, w) }
  return list.map((r) => (!goal.has(r) ? {} : ticks ? { ...frame(r), y: r.y + r.h - goal.get(r), w: goal.get(r), h: goal.get(r) } : { ...frame(r), w: limitWidth(r, goal.get(r), all.filter((o) => o.id !== r.id), texts, f.width) }))
}))
export const sameHeight = (ids, main) => {
  const pts = pages().flatMap((p) => p.items.filter(hit(ids)).map((i) => inPoints(i, facts.get(p.id)))), ticks = pts.every(isTick)
  const fits = (r) => ticks || (!isTick(r) && (ids || (hasText(r) && !r.multiline))), list = pts.filter(fits).sort((a, b) => a.h - b.h)
  const lead = pts.find((i) => i.id === main), goal = lead && fits(lead) ? lead.h : list[list.length >> 1]?.h
  return edit(ids, (some) => some.map((r) => (fits(r) ? { ...frame(r), y: r.y + r.h - goal, h: goal, ...(ticks && { w: goal }) } : {}))) // die Unterkante bleibt auf der Linie
}
const frame = ({ x, y, w, h }) => ({ x, y, w, h })

// ---------- Schrift ----------

const setFont = (ids, font) => edit(ids, (list) => list.map((i) => (hasText(i) ? { font } : {})))
/** Größer oder kleiner um einen Punkt. Wird ein Feld dafür zu niedrig, wächst es nach oben. */
function stepSize(ids, by) {
  const all = chosen(ids), sizes = all.filter(hasText).map((i) => i.size), was = sizes.some(Boolean) ? commonStyle(all).size : 11, size = Math.max(6, Math.min(24, Math.round(was) + by)), least = heightFor(size)
  edit(ids, (list) => list.map((i) => (!hasText(i) ? {} : i.multiline || i.h >= least ? { size } : { size, ...frame(i), y: i.y + i.h - least, h: least })))
}
/** Dieselbe Schrift für neue Felder. Hat das Dokument schon welche, geben die den Ton an. */
export function dressNew(perPage) {
  const old = chosen(), { size, font } = commonStyle(old), all = [...perPage].flatMap(([id, list]) => list.map((i) => inPoints(i, facts.get(id))))
  const fit = old.some((i) => i.size) ? size : fitSize(size, all)
  return new Map([...perPage].map(([id, list]) => [id, list.map((i) => (hasText(i) ? { ...i, size: fit, font } : i))]))
}

/** Zeilen „Schrift“ und „Schriftgröße“, für ein Feld, mehrere oder alle. */
export function fontRows(ids) {
  const texts = chosen(ids).filter(hasText)
  if (!texts.length) return []
  const faces = new Set(texts.map((i) => i.font)), sizes = new Set(texts.map((i) => i.size || 0)), [one] = sizes
  const now = sizes.size > 1 ? t`gemischt` : one ? t`${one.toLocaleString(language())} Punkt` : t`automatisch`
  const step = (by, label, look) => {
    const knob = button(null, label, () => stepSize(ids, by), { only: true, class: 'buchstabe', 'data-k': label, 'aria-label': t`${label}, jetzt ${now}` })
    knob.append(h('span', { class: look, 'aria-hidden': 'true' }, 'A'))
    return knob
  }
  return [
    h('div', { class: 'zeile', role: 'group', 'aria-label': t`Schrift` }, h('span', { class: 'klein' }, t`Schrift`), h('div', { class: 'wahl' }, Object.entries(fonts).map(([key, { label, css }]) =>
      button(null, t(label), () => setFont(ids, key), { class: 'ruhig', style: `font-family:${css}`, 'data-k': `schrift-${key}`, 'aria-pressed': String(faces.size === 1 && faces.has(key)) })))),
    h('div', { class: 'kopfzeile' }, h('span', {}, t`Schriftgröße`), h('span', { class: 'kopfzeile' }, step(-1, t`Schrift kleiner`, 'a-klein'), h('span', { class: 'jetzt klein' }, now), step(1, t`Schrift größer`, 'a-gross'))),
  ]
}

// ---------- Pflicht, Rahmen, Entfernen ----------

/** Schalter, der für alle markierten Felder gilt. Sind sie verschieden, zeigt er einen Strich. */
export function flagRow(ids, label, key) {
  const list = chosen(ids).filter((i) => i.field !== 'radio' && (key !== 'frame' || (!i.ref && i.field !== 'sign')))
  if (!list.length) return null
  const on = list.filter((i) => i[key]).length, may = new Set(list.map((i) => i.id))
  const box = h('input', { type: 'checkbox', id: `alle-${key}`, checked: on === list.length, indeterminate: on > 0 && on < list.length, onchange: (e) => edit(may, (some) => some.map(() => ({ [key]: e.target.checked }))) })
  return h('label', { class: 'schalter' }, box, h('span', {}, label))
}
export function removeFields(ids) {
  const n = chosen(ids).length
  commit({ parts: state.parts.map((part) => ({ ...part, pages: part.pages.map((p) => (p.items.some(hit(ids)) ? { ...p, items: p.items.filter((i) => !hit(ids)(i)) } : p)) })) })
  toast(t`${n} Felder entfernt.`, back())
}

// ---------- Reihenfolge ----------

// Die Felder einer Seite stehen in der Reihenfolge, in der die Tabulatortaste springt, hier und später im PDF.
const counts = new WeakMap() // Elemente einer Seite -> Nummer für das nächste angeklickte Feld. So stimmt sie auch nach „Rückgängig“.
export const nextNumber = (page) => { const n = counts.get(page.items) ?? 1; return n > fieldsOf(page).length ? 1 : n }
export const setNextNumber = (page, n) => { counts.set(page.items, Math.max(1, Math.min(fieldsOf(page).length, Math.round(n) || 1))); changed() }

const inOrder = (items, fields) => { let k = 0; return items.map((i) => (isField(i) ? fields[k++] : i)) }
function reorder(page, fields, next = 1) {
  const items = inOrder(page.items, fields)
  if (items.every((i, n) => i === page.items[n])) { counts.set(page.items, next); return changed() }
  counts.set(items, next)
  commit({ parts: updatePage(state.parts, page.id, () => ({ items })) })
}
/** Gibt einem Feld die Nummer `n`, die anderen rücken auf. */
export function moveTo(page, item, n) {
  const rest = fieldsOf(page).filter((i) => i.id !== item.id)
  rest.splice(n - 1, 0, fieldsOf(page).find((i) => i.id === item.id))
  reorder(page, rest, counts.get(page.items))
}
/** Klick beim Nummerieren: Das Feld bekommt die nächste Nummer. Ein schon nummeriertes rückt ans Ende der bisherigen. */
export function numberNext(page, item) {
  const list = fieldsOf(page), n = nextNumber(page), was = list.findIndex((i) => i.id === item.id), to = was < n - 1 ? n - 1 : n, rest = list.filter((_, i) => i !== was)
  rest.splice(to - 1, 0, list[was])
  reorder(page, rest, to + 1)
  if (to === list.length && was >= n - 1) toast(t`Fertig: Alle ${list.length} Felder haben ihre Nummer.`)
}
const sorts = { rows: byRow, columns: byColumn }
const sorted = (page, how) => { const f = facts.get(page.id), list = fieldsOf(page); return sorts[how](list.map((i) => inPoints(i, f))).map(({ id }) => list.find((i) => i.id === id)) }
export function sortFields(page, how) {
  reorder(page, sorted(page, how))
  const others = pages().filter((p) => p.id !== page.id && fieldsOf(p).length > 1)
  if (others.length) toast(t`Diese Seite ist sortiert.`, { label: t`Alle Seiten sortieren`, run: () => sortAll(how) })
}
function sortAll(how) {
  commit({ parts: state.parts.map((part) => ({ ...part, pages: part.pages.map((p) => (fieldsOf(p).length > 1 ? { ...p, items: inOrder(p.items, sorted(p, how)) } : p)) })) })
  toast(t`Alle Seiten sind sortiert.`, back())
}
/** Elemente der Seite samt neuer Felder, jedes an seiner Stelle in der Reihenfolge. */
export function withFields(page, fresh) {
  const f = facts.get(page.id), items = [...page.items, ...fresh], old = fieldsOf(page).map((i) => inPoints(i, f)), added = fresh.map((i) => inPoints(i, f))
  const order = old.length ? added.reduce(insertInOrder, old) : byRow(added)
  return inOrder(items, order.map(({ id }) => items.find((i) => i.id === id)))
}

/** Feld für die Nummer, in den Eigenschaften eines Felds. */
export function numberRow(item) {
  const pageOf = () => pages().find((p) => p.items.some((i) => i.id === item.id)), list = fieldsOf(pageOf()), id = `f-${item.id}-nummer`
  return list.length > 1 && h('div', { class: 'zeile' }, h('label', { htmlFor: id }, t`Nummer in der Reihenfolge (1 bis ${list.length})`),
    h('input', { id, type: 'number', min: 1, max: list.length, value: list.findIndex((i) => i.id === item.id) + 1, onchange: ({ target }) => { const n = Math.round(target.valueAsNumber); if (n >= 1) moveTo(pageOf(), item, Math.min(n, list.length)); else changed() } }))
}

/** Die Linie, die beim Ordnen alle Felder der Seite verbindet. Sie zeigt sofort, wo es hin und her geht. */
export function orderLine(page) {
  const el = h('div', { class: 'sprunglinie', 'aria-hidden': 'true' }), at = ({ x, y, h: height }) => `${(x * 100).toFixed(3)} ${((y + height / 2) * 100).toFixed(3)}`
  el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M${fieldsOf(page).map(at).join('L')}"/></svg>` // nur eigene Zahlen
  return el
}
