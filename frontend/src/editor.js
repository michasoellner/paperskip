import { fitFrame, leaveFit, lookForScan, paperOf } from './anpassen.js'
import { $, button, calm, h, icon, keyOf, swap, toast } from './dom.js'
import { drag, isNear, landOnWheel, layWheel, leaveWheel, onWheel, placesOnWheel, settle, wheelEvents, wheelTo } from './rad.js'
import { chosen, fieldsOf, fontRows, nextNumber, numberNext, numberRow, orderLine, patchAll, dressNew, removeFields, withFields } from './felder.js'
import { turned } from './geometry.js'
import { itemElement, placeImage } from './items.js'
import { markOutline } from './inhalt.js'
import { dress, openSearch, syncSearch, undress } from './lesen.js'
import { turnLeft } from './library.js'
import { setDirty } from './backend.js'
import { commonStyle, hasText, isTick, snap } from './ordnung.js'
import { detect, drawLarge, printed } from './render.js'
import { blankPages, remove, removeBlank } from './seiten.js'
import { later, onLanguage, t } from './sprache.js'
import { boxOf, lookOf, newText, restyle } from './text.js'
import { changed, commit, facts, isLocked, pageById, pages, state, undo } from './store.js'
import { uid, updatePage } from './table.js'

// Größe neuer Felder in Punkten, wenn man nur klickt statt zu ziehen
export const fieldKinds = {
  text: { label: later`Textfeld`, icon: 'text', size: [180, 18] },
  check: { label: later`Häkchen`, icon: 'checkbox', size: [12, 12] },
  choice: { label: later`Auswahl`, icon: 'select', size: [150, 18] },
  sign: { label: later`Unterschriftsfeld`, icon: 'signature', size: [180, 36] },
}
const names = { text: later`Textfeld`, check: later`Häkchen`, choice: later`Auswahl`, sign: later`Unterschrift` }
const placedNames = { sign: later`Unterschrift`, stamp: later`Stempel` }
const nameOf = (item) => (item.type === 'field' ? t(names[item.field] ?? later`Feld`) : item.type === 'text' ? t`Text` : t(placedNames[item.kind] ?? later`Bild`))

const sheets = new Map() // Seite -> {el, read, layer, strip, scale, near, asked}
const root = $('#mappe')
let picked = null // ausgewähltes Element
let group = new Set() // mehrere markierte Felder, sonst leer. `picked` ist dann das zuletzt angefasste, nach ihm richten sich die anderen
let zoom = 1 // 1 = Lesegröße
let wide = false // so breit wie das Fenster statt Lesegröße
let other = [1, false] // zoom und wide der anderen Ansicht: Leseansicht und Bearbeiten merken sich je ihre Größe
export const otherSize = () => { [[zoom, wide], other] = [other, [zoom, wide]] }
/** Im „Karussell“ und in der Leseansicht passt die ganze Seite ins Fenster und man blättert. */
const leafing = () => state.flight || state.reading
/** Im „Karussell“ liegen die Seiten dann auf dem Rad. Vergrößert rollt man wie gewohnt. */
const wheeling = () => state.flight && !wide && zoom <= 1
let thunk = null // zuletzt gesetzter Stempel, bekommt die Stempel-Animation
let writing = null // Text, der gerade getippt wird: {item, was, page, area, bar, el}, `was` ist der Stand davor
const pen = { size: 11, bold: false, italic: false, underline: false } // so beginnt neuer Text, merkt sich die letzte Änderung
let focusItem = false // nach dem Zeichnen das ausgewählte Element fokussieren
let grabbing = false

const pageWith = (id) => pages().find((p) => p.items.some((i) => i.id === id))
const current = (id) => pageWith(id)?.items.find((i) => i.id === id)
export const pickedItem = () => current(picked)
/** Die markierten Felder, wenn es mehrere sind, und das, nach dem sie sich richten. */
export const pickedGroup = () => (group.size ? { ids: group, main: picked } : null)
function pick(ids, main = ids.at(-1)) {
  picked = main ?? null
  group = new Set(ids.length > 1 ? ids : [])
}
/** Nimmt ein Feld zu den markierten dazu oder wieder heraus. */
function toggle(id) {
  const ids = new Set(group.size ? group : current(picked)?.type === 'field' ? [picked] : [])
  if (!ids.delete(id)) ids.add(id)
  pick([...ids])
}
export function pickAllFields() {
  const ids = chosen().map((i) => i.id)
  pick(ids, ids.includes(picked) ? picked : undefined)
  changed()
}
const change = (page, fn) => commit({ parts: updatePage(state.parts, page, (p) => ({ items: fn(p.items) })) })
const patch = (id, props) => change(pageWith(id).id, (items) => items.map((i) => (i.id === id ? { ...i, ...props } : i)))
function removeItem(id) {
  const page = pageWith(id).id
  pick([])
  change(page, (items) => items.filter((i) => i.id !== id))
}

/** Hebt Auswahl und angefangenen Text auf. Liefert false, wenn es nichts aufzuheben gab. */
export function unpick() {
  if (!picked && !group.size) return false
  pick([])
  document.activeElement?.blur()
  changed()
  return true
}

/** Schließt die Eigenschaften eines Felds und legt das Feldwerkzeug weg. */
export function finishField() {
  document.activeElement?.blur() // übernimmt, was noch im Eingabefeld steht
  if (state.hand?.field) state.hand = null
  state.order = false
  pick([])
  changed()
  $('#zeug').focus()
}
/** Beginnt, die Reihenfolge der Felder zu zeigen und zu ändern. */
export function startOrder() {
  pick([])
  Object.assign(state, { order: true, hand: null, writes: false })
  const here = pageById(state.open), page = here && fieldsOf(here).length ? here : pages().find((p) => fieldsOf(p).length)
  if (page !== here) return openEditor(page.id)
  changed()
}

// ---------- Blättern ----------

/** Schlägt eine Seite auf, auf Wunsch mit einem ausgewählten Element. */
export function openEditor(id, itemId = null) {
  state.open = id
  pick(itemId ? [itemId] : [])
  thunk = itemId
  state.selected.clear()
  changed()
  showPage(id, itemId ? current(itemId)?.y : 0)
  if (!itemId) root.focus({ preventScroll: true })
}

let aimed = null // [Seite, ...], wohin gerade gerollt wird: Unterwegs gilt schon diese Seite als aufgeschlagen
let arrived = false // Mappe gerade erst aufgegangen: gleich an der Stelle sein statt hinzurollen
/** Rollt zu einer Stelle der Seite, `y` und `x` als Anteil. `lead`: so weit unten im Fenster soll sie stehen. */
export function showPage(id, y = 0, lead = 0.6, x = null) {
  const el = sheets.get(id)?.el
  if (!el) return
  if (onWheel()) return wheelTo(pages().findIndex((p) => p.id === id))
  const top = Math.max(0, el.offsetTop - headroom() + (y ? Math.max(0, y * el.offsetHeight - root.clientHeight * lead) : 0))
  const left = x === null || el.offsetWidth <= root.clientWidth ? root.scrollLeft : Math.max(0, el.offsetLeft + x * el.offsetWidth - root.clientWidth / 2)
  const far = Math.abs(top - root.scrollTop)
  if (far < 2 && Math.abs(left - root.scrollLeft) < 2) return
  aimed = [id, y, lead, x]
  root.scrollTo({ top, left, behavior: calm() || arrived || far > 4 * root.clientHeight ? 'auto' : 'smooth' })
  arrived = false
}
/** Blättert zu einer Seite oder einer Stelle darauf. */
export function goTo(id, ...place) {
  finishText()
  pick([])
  if (state.open !== id) { state.open = id; changed() }
  showPage(id, ...place)
}
/** Beim Rollen oder Anklicken ist eine andere Seite dran. */
function turnTo(id) {
  state.open = id
  if (onWheel()) { wheelTo(pages().findIndex((p) => p.id === id)); paintNear() }
  markHere()
  markOutline()
  renderPager()
  if (state.order || state.hand?.field) changed()
}
for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) root.addEventListener(type, () => { aimed = null }, { passive: true })

let resting
root.addEventListener('scroll', () => {
  if (onWheel()) return
  clearTimeout(resting)
  resting = setTimeout(() => {
    paintNear()
    if (aimed) { aimed = null; return }
    if (writing || state.fit || !state.open) return
    const middle = root.getBoundingClientRect().top + root.clientHeight / 2
    const here = pages().findLast((p) => sheets.get(p.id)?.el.getBoundingClientRect().top < middle)
    if (here && here.id !== state.open) turnTo(here.id)
  }, 90)
})

/** Zeigt im Register, welche Seite aufgeschlagen ist. */
let marked = null
export function markHere() {
  for (const card of document.querySelectorAll('.karte')) {
    const here = card.dataset.id === state.open
    card.classList.toggle('hier', here)
    card.querySelector('.papier').setAttribute('aria-current', here ? 'page' : 'false')
    for (const el of card.querySelectorAll('button')) el.tabIndex = here || !state.open ? 0 : -1
    if (here && marked !== state.open) card.scrollIntoView({ block: 'nearest' })
  }
  marked = state.open
}

export const isWriting = () => !!writing

// ---------- Seiten zeichnen ----------

const pad = (side) => (state.flight ? parseFloat(getComputedStyle(root)[side]) : 24)
const headroom = () => pad('paddingTop') // darunter beginnt die Seite, im „Karussell“ schwebt darüber der Kopf
const tall = () => root.clientHeight - pad('paddingTop') - pad('paddingBottom')
const margin = () => (wide ? 24 : root.clientWidth < 420 ? 14 : root.clientWidth < 560 ? 34 : 84)
/** Lesegröße: so breit wie der Platz, höchstens 660 px oder so groß, dass die ganze Seite ins Fenster passt. */
function scaleFor(f, whole) {
  if (wide && !whole) return ((root.clientWidth - 2 * margin()) / f.width) * zoom
  if (leafing() || whole) { // die ganze Seite, seitlich ist Platz zum Blättern
    const side = root.clientWidth < 420 ? 14 : 5 * parseFloat(getComputedStyle(root).fontSize)
    return Math.max(300 / f.height, Math.min((root.clientWidth - 2 * side) / f.width, tall() / f.height)) * (whole ? 1 : zoom)
  }
  const roomy = Math.max(660 / 595, Math.min(1.6, (root.clientHeight - 48) / f.height))
  return Math.max(0.2, Math.min((root.clientWidth - 2 * margin()) / f.width, roomy)) * zoom
}

export function renderEditor() {
  leaveFit()
  lookForScan()
  const list = pages(), wasHidden = root.hidden
  root.hidden = !state.open
  $('#zoom').hidden = !state.open || !!state.fit // beim Anpassen eines Scans ist immer das ganze Blatt zu sehen
  syncSearch()
  if (!state.open || state.hand || state.writes || state.reading || isLocked()) state.order = false
  document.body.classList.toggle('ordnet', !!state.order)
  if (!list.length) { for (const id of sheets.keys()) undress(id); sheets.clear(); pick([]); root.replaceChildren(); return renderPager() }
  if (picked && !pageWith(picked)) picked = null
  if ([...group].some((id) => !pageWith(id))) pick([...group].filter(pageWith), picked ?? undefined)
  if (state.hand?.field && state.open) printed(facts.get(state.open)).catch(console.error) // damit neue Felder gleich in gedruckte Kästen passen
  if (!state.open) return renderPager()
  if (wasHidden) arrived = true
  const wheel = wheeling()
  const left = !wheel && onWheel()
  if (left) leaveWheel()

  // Was man gerade liest, bleibt stehen, auch wenn darüber eine leere Seite zusammenklappt.
  const anchor = sheets.get(state.open)?.el, before = !wasHidden && anchor?.isConnected ? anchor.getBoundingClientRect().top : null
  const alive = new Set(list.map((p) => p.id))
  for (const id of sheets.keys()) if (!alive.has(id)) { undress(id); sheets.delete(id) }
  const els = list.map((p) => sheetOf(p.id).el)
  if (els.length !== root.children.length || els.some((el, i) => el !== root.children[i])) root.replaceChildren(...els)
  list.forEach((page, i) => renderSheet(page, i, list.length))
  renderPager()
  if (wheel) {
    const size = (p) => { const f = paperOf(p.id), { scale } = sheets.get(p.id); return { id: p.id, el: sheets.get(p.id).el, w: f.width * scale, h: f.height * scale } }
    layWheel(root, list.map(size), { w: root.clientWidth, top: headroom(), h: tall() }, list.findIndex((p) => p.id === state.open), goTo)
    if (wasHidden) settle()
  }
  const moved = before === null ? 0 : anchor.getBoundingClientRect().top - before
  if (!wheel && Math.abs(moved) > 0.5) { // Jede Zuweisung bricht ein laufendes Rollen ab, deshalb nur, wenn nötig.
    root.scrollTop += moved
    if (aimed) showPage(...aimed)
  }
  if (left && !wasHidden) showPage(state.open)
  if (writing) fitArea()
  paintNear()
  if (focusItem && picked) sheets.get(pageWith(picked).id).layer.querySelector(`[data-k="${picked}"]`)?.focus({ preventScroll: true })
  focusItem = false
}
onLanguage(() => { for (const s of sheets.values()) s.key = null }) // die Beschriftungen auf den Seiten neu zeichnen
/** Die Vorschau einer Seite ist da. */
export const pageReady = (id) => { if (state.open && pageById(id)) renderEditor() }
new ResizeObserver(() => { if (state.open) renderEditor() }).observe(root)

// ---------- Leseleiste ----------

const total = h('span')
const pageField = h('input', {
  type: 'text', inputMode: 'numeric', autocomplete: 'off', 'aria-label': () => t`Gehe zu Seite`, title: () => t`Gehe zu Seite`, onfocus: () => pageField.select(),
  onkeydown: (e) => { if (e.key === 'Enter') root.focus({ preventScroll: true }) }, // übernimmt die Eingabe
  onchange: () => { const n = parseInt(pageField.value, 10), list = pages(); if (n) goTo(list[Math.max(1, Math.min(list.length, n)) - 1].id) },
  onblur: () => setTimeout(renderPager),
})
const pageOf = h('label', { class: 'seite-von' }, h('span', {}, () => t`Seite`), pageField, total)
const wideKnob = button('wide', () => t`Breite anpassen`, () => { wide = !wide; zoom = 1; renderEditor() }, { only: true })
$('#zoom').append(
  button('search', () => t`Suchen`, openSearch, { only: true, title: () => t`Suchen (${keyOf('F')})` }), pageOf,
  button('zoomOut', () => t`Seite kleiner`, () => { zoom = Math.max(0.4, zoom / 1.2); renderEditor() }, { only: true }),
  button('zoomIn', () => t`Seite größer`, () => { zoom = Math.min(5, zoom * 1.2); renderEditor() }, { only: true }), wideKnob)

// ---------- „Karussell“ und Leseansicht: von Seite zu Seite blättern ----------

function leaf(step) {
  const list = pages(), next = list[list.findIndex((p) => p.id === state.open) + step]
  if (next) goTo(next.id)
}
const pager = [button('left', () => t`Vorige Seite`, () => leaf(-1), { only: true, class: 'blaettern' }), button('right', () => t`Nächste Seite`, () => leaf(1), { only: true, class: 'blaettern weiter' })]
$('#zoom').before(...pager)
function renderPager() {
  const list = pages(), at = list.findIndex((p) => p.id === state.open)
  // Der Knopf bleibt anfahrbar, sonst verlöre er auf der letzten Seite den Tastaturfokus.
  pager.forEach((knob, i) => { knob.hidden = !leafing() || !state.open || list.length < 2; knob.setAttribute('aria-disabled', String(i ? at === list.length - 1 : !at)) })
  pageOf.hidden = list.length < 2
  total.textContent = t`von ${list.length}`
  pageField.style.width = `calc(${String(list.length).length}ch + 1.25rem)`
  if (document.activeElement !== pageField) pageField.value = at + 1
  wideKnob.setAttribute('aria-pressed', String(wide))
}
root.addEventListener('keydown', (e) => {
  // Ist nur ein Teil der Seite zu sehen, rollen die Tasten wie gewohnt.
  if (!leafing() || wide || zoom > 1 || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.nodeName === 'TEXTAREA') return
  const step = { PageUp: -1, PageDown: 1, ...(e.target === root && { ArrowLeft: -1, ArrowRight: 1 }) }[e.key]
  if (step) { e.preventDefault(); leaf(step) }
})

function sheetOf(id) {
  if (sheets.has(id)) return sheets.get(id)
  const s = { read: h('div', { class: 'lesen' }), layer: h('div', { class: 'ebene' }), strip: h('div', { class: 'leer-hinweis', hidden: true }) }
  s.el = h('div', { class: 'grossblatt', onpointerdown: (e) => startOnSheet(e, id) }, s.read, s.layer, s.strip)
  s.el.dataset.id = id
  // Wer hier klickt oder hierher tabbt, arbeitet auf dieser Seite. Hilfstechnik löst oft nur den Klick aus, ohne Zeiger und Fokus.
  for (const type of ['pointerdown', 'focusin', 'click']) s.el.addEventListener(type, (e) => {
    if (onWheel() && type === 'pointerdown') {
      if (state.open === id) return settle()
      e.stopImmediatePropagation()
      return drag(e, id)
    }
    if (state.open && state.open !== id) turnTo(id)
  }, true)
  sheets.set(id, s)
  return s
}

function renderSheet(page, index, count) {
  const s = sheetOf(page.id), f = paperOf(page.id), fitting = state.fit === page.id, scale = scaleFor(f, fitting)
  if (grabbing) return
  const locked = isLocked(), folded = !locked && !leafing() && !!f.blank && !f.kept && !page.items.length && count > 1 && writing?.page !== page.id
  if (s.scale !== scale || s.folded !== folded) {
    s.scale = scale
    s.folded = folded
    s.el.classList.toggle('gefaltet', folded)
    s.el.style.setProperty('--total-scale-factor', scale) // so heißt es bei pdf.js, danach richtet sich der Text zum Markieren
    s.el.style.width = `${f.width * scale}px`
    s.el.style.height = folded ? '' : `${f.height * scale}px`
  }
  if (f.thumb && s.thumb !== f.thumb) { s.thumb = f.thumb; s.el.style.backgroundImage = `url(${f.thumb})` }
  if (fitting) { const frame = fitFrame(scale); if (frame.parentNode !== s.el) s.el.append(frame) } // neu angehängt verlöre ein Griff den Tastaturfokus
  else s.el.querySelector(':scope > .anpassen')?.remove()
  const one = page.items.find((i) => i.id === picked)
  const key = [page.items, scale, folded, one, writing?.page === page.id && writing.item.id, index, count, folded && blankPages().length, leafing(), locked, state.reading, group, group.size > 0 && picked, state.order && nextNumber(page), fitting]
  if (s.key && key.every((v, i) => v === s.key[i])) return
  s.key = key
  s.el.setAttribute('role', 'group')
  s.el.setAttribute('aria-label', t`Seite ${index + 1}`)
  s.strip.hidden = !folded
  if (folded) {
    const blank = blankPages().length
    swap(s.strip, h('span', {}, t`Seite ${index + 1} ist leer.`),
      button('trash', t`Entfernen`, () => remove(new Set([page.id]))),
      blank > 1 && blank < count && button(null, t`Alle ${blank} leeren entfernen`, removeBlank),
      button(null, t`Beschreiben`, () => { f.kept = true; changed() }))
  }
  s.read.hidden = s.layer.hidden = folded || fitting
  s.layer.inert = locked || state.reading
  // Die Leiste folgt im Dokument direkt auf ihr Element, damit Tab von dort hineinführt. Felder haben alles in den Eigenschaften.
  swap(s.layer, page.items.filter((i) => i.id !== writing?.item.id).map((item) => [interactive(item, scale, f), item === one && item.type !== 'field' && handles(item, s, f)]),
    state.order && fieldsOf(page).length > 0 && orderLine(page))
}

/** Scharfe Bilder gibt es nur für Seiten in Sichtweite, sonst wird der Speicher bei langen Dokumenten knapp. */
function paintNear() {
  const box = root.getBoundingClientRect()
  for (const [id, s] of sheets) {
    const r = s.el.getBoundingClientRect()
    s.near = s.el.isConnected && !s.folded && (onWheel() ? isNear(id) : r.bottom > box.top - 500 && r.top < box.bottom + 500)
    if (s.near) paint(id, s)
    else if (!s.el.isConnected || (onWheel() ? !isNear(id, 4) : r.bottom < box.top - 4000 || r.top > box.bottom + 4000)) {
      s.canvas?.remove()
      s.canvas = s.asked = null
      if (getSelection().isCollapsed) undress(id) // sonst verlöre eine lange Markierung ihren Anfang
    }
  }
}
let painting = Promise.resolve()
function paint(id, s) {
  if (s.asked === s.scale) return
  s.asked = s.scale
  painting = painting.then(async () => {
    const { scale } = s
    if (s.asked !== scale) return // inzwischen anders bestellt
    if (!s.near) { s.asked = null; return }
    const canvas = h('canvas', { 'aria-hidden': 'true' })
    await drawLarge(facts.get(id), scale * Math.min(3, devicePixelRatio), canvas)
    if (s.asked !== scale) return
    s.canvas?.remove()
    s.el.prepend(s.canvas = canvas)
    if (!s.read.childElementCount) await dress(id, s.read, scale).catch(console.error) // auch ohne Text ist die Seite lesbar
  }).catch((error) => { s.asked = null; console.error(error) })
}

// ---------- Elemente anfassen ----------

function interactive(item, scale, f) {
  const el = itemElement(item, scale, f.height), isField = item.type === 'field'
  Object.assign(el, { tabIndex: 0 })
  el.dataset.k = item.id
  el.setAttribute('role', 'button')
  if (state.order) return isField ? numbered(el, item) : Object.assign(el, { inert: true })
  const label = item.type === 'text' ? t`Text ${item.text}, Eingabetaste ändert.` : isField ? t`${nameOf(item)} ${item.name}, Eingabetaste öffnet die Eigenschaften, Leertaste markiert mehrere.` : `${nameOf(item)}.`
  el.setAttribute('aria-label', `${label} ${t`Pfeiltasten verschieben, Plus und Minus ändern die Größe, Entf entfernt`}`)
  if (isField) { el.title = item.name; el.setAttribute('aria-pressed', String(group.size ? group.has(item.id) : item.id === picked)) }
  if (group.size ? group.has(item.id) : item.id === picked) {
    el.classList.add('gewaehlt')
    // Vier Griffe würden kleine Schrift, kleine Häkchen und viele markierte Felder verdecken.
    const corners = item.type === 'text' || group.size || item.w * f.width * scale < 32 ? ['se'] : ['nw', 'ne', 'sw', 'se']
    for (const corner of corners) el.append(h('span', { class: `griff ${corner} ${corners.length === 1 ? 'allein' : ''}`, onpointerdown: (e) => grab(e, item, el, corner) }))
  }
  if (item.id === thunk) { el.classList.add('stempelt'); thunk = null }
  el.addEventListener('pointerdown', (e) => {
    if (!e.button && state.hand?.field) state.hand = null // wer ein Feld anfasst, will es verschieben und kein neues anlegen
    if (!state.hand && !state.writes) grab(e, item, el, null)
  })
  // Mit der Tabulatortaste bleibt markiert, was markiert ist. So kommen per Leertaste weitere dazu.
  el.addEventListener('focus', () => { if (picked !== item.id && !state.hand && !grabbing) { picked = item.id; focusItem = true; changed() } })
  el.addEventListener('keydown', (e) => keys(e, item, f))
  return el
}

/** Beim Ordnen zeigt jedes Feld seine Nummer, und ein Klick gibt ihm die nächste. */
function numbered(el, item) {
  const page = pageWith(item.id), at = fieldsOf(page).findIndex((i) => i.id === item.id) + 1, next = nextNumber(page), give = () => numberNext(pageWith(item.id), current(item.id))
  el.setAttribute('aria-label', t`${nameOf(item)} ${item.name}, Nummer ${at}. Eingabetaste gibt ihm Nummer ${next}`)
  el.append(h('span', { class: `nummer${next > 1 && at >= next ? ' offen' : ''}` }, at))
  el.addEventListener('click', give)
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); give() } })
  return el
}

/** Die kleine Leiste am ausgewählten Element: Alles, was die Maus ziehen kann, geht hier per Klick. */
function handles(item, s, f) {
  const redo = (fn) => () => { focusItem = false; fn(current(item.id)) }
  const bar = h('div', { class: 'griffe', role: 'toolbar', 'aria-label': nameOf(item), onpointerdown: (e) => e.stopPropagation() },
    item.type === 'text' ? letters(item, (look) => redo((i) => setLook(i, look(i)))()) : [
      button('minus', t`Kleiner`, redo((i) => grow(i, 1 / 1.12)), { only: true }),
      button('plus', t`Größer`, redo((i) => grow(i, 1.12)), { only: true })],
    item.type === 'text' && button('pencil', t`Text ändern`, redo(write), { only: true }),
    item.type === 'image' && button('rotate', t`Drehen`, () => turn(item.id), { only: true }),
    item.type === 'image' && pages().length > 1 && button('copy', t`Auf alle Seiten`, redo(onAllPages), { only: true }),
    button('trash', item.type === 'text' ? t`Text entfernen` : { sign: t`Unterschrift entfernen`, stamp: t`Stempel entfernen` }[item.kind] ?? t`Bild entfernen`, () => removeItem(item.id), { only: true, class: 'gefahr' }))
  dock(bar, item, s, f)
  return bar
}

/** Legt die Leiste mittig über das Element, am oberen Rand der Seite darunter. */
function dock(bar, { x, y, w, h: height }, s, f) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), page = f.width * s.scale, tall = 2.5 * rem + 16
  const long = bar.childElementCount * 2.125 * rem + 0.375 * rem, top = y * f.height * s.scale
  bar.style.left = `${Math.max(4, Math.min(page - long - 4, (x + w / 2) * page - long / 2))}px`
  bar.style.top = top > tall ? `${top - tall}px` : `${(y + height) * f.height * s.scale + 14}px`
}

// ---------- Größe und Auszeichnung von Text ----------

const marks = { bold: [later`F|fett`, later`Fett`, 'B'], italic: [later`K|kursiv`, later`Kursiv`, 'I'], underline: [later`U|unterstrichen`, later`Unterstrichen`, 'U'] }
const sized = ({ size }, by) => ({ size: Math.max(4, Math.min(96, size * by)) })

/** Die Knöpfe für Text, beim Schreiben und am ausgewählten Text dieselben. `set` bekommt eine Funktion, die zum Text die Änderung liefert. */
const letters = (item, set) => [
  ...[['a-klein', t`Schrift kleiner`, 1 / 1.12], ['a-gross', t`Schrift größer`, 1.12]].map(([look, label, by]) => letter('A', look, label, () => set((i) => sized(i, by)))),
  ...Object.entries(marks).map(([key, [sign, label, short]]) => letter(t(sign), lookOf({ [key]: true }), t(label), () => set((i) => ({ [key]: !i[key] })),
    { 'data-look': key, 'aria-pressed': String(!!item[key]), title: `${t(label)} (${keyOf(short)})` })),
]
const letter = (sign, look, label, onclick, props) => {
  const knob = button(null, label, onclick, { only: true, class: 'buchstabe', ...props })
  knob.append(h('span', { class: look, 'aria-hidden': 'true' }, sign))
  return knob
}
/** ⌘B, ⌘I und ⌘U: liefert die Änderung für diesen Text oder nichts. */
function lookFrom(e, item) {
  const key = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && Object.keys(marks).find((k) => marks[k][2].toLowerCase() === e.key.toLowerCase())
  return key ? { [key]: !item[key] } : null
}
function setLook(item, look) {
  Object.assign(pen, look)
  patch(item.id, restyle(item, look, facts.get(pageWith(item.id).id)))
}

function keys(e, item, f) {
  const several = group.has(item.id) && group
  if (e.key === ' ' && item.type === 'field') {
    e.preventDefault()
    group = new Set(group)
    if (!group.delete(item.id)) group.add(item.id)
    return changed()
  }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return several ? removeFields(several) : removeItem(item.id) }
  if (e.key === 'Enter' && item.type === 'text') { e.preventDefault(); return write(item) }
  const look = item.type === 'text' && lookFrom(e, item)
  if (look) { e.preventDefault(); return setLook(item, look) }
  if (e.key === 'Enter' && item.type === 'field') { e.preventDefault(); return group.size ? $('.feldtafel > button').focus() : $('#zeug input').select() }
  if (!e.metaKey && !e.ctrlKey && (e.key === '+' || e.key === '-')) {
    e.preventDefault()
    const by = e.key === '+' ? 1.12 : 1 / 1.12
    return several ? patchAll(new Map([...several].map((id) => [id, grown(current(id), by)]))) : grow(item, by)
  }
  const step = e.shiftKey ? 10 : 1
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
  if (!d) return
  e.preventDefault()
  if (several) return patchAll(shifted([...several].map(current), d[0] / f.width, d[1] / f.height))
  patch(item.id, inside({ ...item, x: item.x + d[0] / f.width, y: item.y + d[1] / f.height }))
}
/** Verschiebt mehrere Felder gemeinsam, so weit, wie alle auf der Seite bleiben. */
function shifted(list, dx, dy) {
  const x = Math.max(...list.map((i) => -i.x), Math.min(dx, ...list.map((i) => 1 - i.w - i.x))), y = Math.max(...list.map((i) => -i.y), Math.min(dy, ...list.map((i) => 1 - i.h - i.y)))
  return new Map(list.map((i) => [i.id, { x: i.x + x, y: i.y + y, w: i.w, h: i.h }]))
}

const inside = ({ x, y, w, h }) => ({ x: Math.max(0, Math.min(1 - w, x)), y: Math.max(0, Math.min(1 - h, y)), w, h })

/** Größer oder kleiner per Knopf und Taste. Text wächst von seiner ersten Grundlinie aus, alles andere aus der Mitte. */
const grow = (item, by) => (item.type === 'text' ? setLook(item, sized(item, by)) : patch(item.id, grown(item, by)))
function grown(item, by) {
  const f = facts.get(pageWith(item.id).id)
  const step = Math.min(by, 1 / item.w, 1 / item.h), w = Math.max(8 / f.width, item.w * step), height = Math.max(8 / f.height, item.h * step)
  return inside({ x: item.x + (item.w - w) / 2, y: item.y + (item.h - height) / 2, w, h: height })
}

const place = (el, r) => Object.assign(el.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` })
/** Zeigt, woran ein Feld gerade einrastet. */
function showGuides(layer, guides) {
  for (const old of layer.querySelectorAll('.hilfslinie')) old.remove()
  layer.append(...guides.map(({ x, y }) => h('i', { class: `hilfslinie ${x == null ? 'quer' : 'hoch'}`, style: x == null ? `top:${y * 100}%` : `left:${x * 100}%` })))
}

function grab(e, item, el, corner) {
  if (e.button) return
  e.preventDefault()
  e.stopPropagation()
  grabbing = true
  const page = pageWith(item.id), s = sheets.get(page.id), box = s.el.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY }, isField = item.type === 'field'
  const adds = isField && !corner && (e.shiftKey || e.metaKey || e.ctrlKey), all = group.has(item.id) ? [...group].map(current) : [item]
  const rivals = isField ? fieldsOf(page).filter((i) => !all.includes(i)) : [], near = { x: 6 / box.width, y: 6 / box.height }
  if (!adds && all.length < 2) for (const other of root.querySelectorAll('.gewaehlt')) if (other !== el) other.classList.remove('gewaehlt') // neu gezeichnet wird erst beim Loslassen
  let now = null
  const again = item.type === 'text' && !corner && picked === item.id // zweiter Klick auf einen Text: ändern
  const move = (ev) => {
    let dx = (ev.clientX - from.x) / box.width, dy = (ev.clientY - from.y) / box.height
    if (!now && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 3) return
    s.layer.querySelector('.griffe')?.remove()
    if (!isField) {
      const next = corner ? resize(item, corner, dx, dy, box) : inside({ ...item, x: item.x + dx, y: item.y + dy })
      now = new Map([[item.id, next]])
      place(el, next)
      if (item.type === 'text' && corner) {
        next.size = pen.size = item.size * (next.w / item.w)
        el.style.fontSize = `${next.size * s.scale}px`
      }
      return
    }
    let guides = []
    if (corner) {
      // Wer in die Breite zieht, soll die Höhe nicht aus Versehen ändern, und umgekehrt.
      if (Math.abs(ev.clientX - from.x) < 5) dx = 0
      if (Math.abs(ev.clientY - from.y) < 5) dy = 0
      const next = resize(item, corner, dx, dy, box), hold = snap(next, rivals, { x: dx && near.x, y: dy && near.y }, corner)
      const fits = hold.x >= 0 && hold.y >= 0 && hold.x + hold.w <= 1 && hold.y + hold.h <= 1 && hold.w * box.width >= 8 && hold.h * box.height >= 8
      const { x, y, w, h: height } = fits ? hold : next
      if (fits) guides = hold.guides
      now = new Map(all.map((i) => [i.id, i === item ? { x, y, w, h: height } : isTick(i) !== isTick(item) ? {} : inside({ ...i, ...(dx && { w }), ...(dy && { h: height }) })]))
    } else {
      const hold = snap({ ...item, x: item.x + dx, y: item.y + dy }, rivals, near)
      now = shifted(all, hold.x - item.x, hold.y - item.y)
      const got = now.get(item.id)
      guides = hold.guides.filter((g) => (g.x == null ? Math.abs(got.y - hold.y) < 1e-9 : Math.abs(got.x - hold.x) < 1e-9))
    }
    for (const i of all) if ('w' in now.get(i.id)) { const other = i === item ? el : root.querySelector(`.element[data-k="${i.id}"]`); if (other) place(other, now.get(i.id)) }
    showGuides(s.layer, guides)
  }
  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
    grabbing = false
    if (again && !now) return write(item)
    if (adds && !now) toggle(item.id)
    else pick(now && all.length > 1 ? [...group] : [item.id], item.id)
    focusItem = true
    document.activeElement?.blur()
    if (!now) return changed()
    if (!isField) return patch(item.id, now.get(item.id))
    if (corner) lastSize.set(item.field, item.id)
    if (!patchAll(now)) { sheets.get(page.id).key = null; changed() } // zurück an die alte Stelle gezogen
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
}

function resize(item, corner, dx, dy, box) {
  const min = { w: 8 / box.width, h: 8 / box.height }
  let { x, y, w, h: height } = item
  const right = x + w, bottom = y + height
  w = Math.max(min.w, corner.includes('e') ? w + dx : w - dx)
  height = Math.max(min.h, corner.includes('s') ? height + dy : height - dy)
  if (item.type !== 'field') { // Bilder und Text behalten ihr Seitenverhältnis
    const grow = Math.max(w / item.w, height / item.h)
    w = item.w * grow
    height = item.h * grow
  }
  w = Math.min(w, corner.includes('e') ? 1 - x : right)
  height = Math.min(height, corner.includes('s') ? 1 - y : bottom)
  if (item.type !== 'field') {
    const grow = Math.min(w / item.w, height / item.h)
    w = item.w * grow
    height = item.h * grow
  }
  return { x: corner.includes('e') ? x : right - w, y: corner.includes('s') ? y : bottom - height, w, h: height }
}

// ---------- Neues auf die Seite setzen ----------

function startOnSheet(e, id) {
  const s = sheets.get(id)
  if (e.button || s.folded || state.fit || writing?.el.contains(e.target)) return
  const box = s.el.getBoundingClientRect(), f = facts.get(id)
  const at = (ev) => [Math.max(0, Math.min(1, (ev.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (ev.clientY - box.top) / box.height))]
  const [x0, y0] = at(e)

  if (state.writes) {
    e.preventDefault()
    return writeAt(x0, y0)
  }
  if (state.hand?.data) {
    e.preventDefault()
    const item = placeImage(state.hand, f, x0, y0)
    state.hand = null
    return add(id, item, true)
  }
  if (!state.hand?.field) return e.target.closest('.element') || state.order ? undefined : lasso(e, id, at)

  e.preventDefault()
  const field = state.hand.field
  const frame = h('div', { class: 'element feld entwurf' })
  s.layer.append(frame)
  let rect = null
  const move = (ev) => {
    const [x1, y1] = at(ev)
    rect = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
    place(frame, rect)
  }
  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    frame.remove()
    if (rect && (rect.w * f.width < 6 || rect.h * f.height < 6)) rect = null
    const page = pageById(id), r = sizeNew(field, rect, x0, y0, page, f, box), item = {
      id: uid(), type: 'field', field, name: freeName(r.name || t(names[field])), frame: field !== 'sign', required: false,
      multiline: field === 'text' && r.h * f.height > 32, value: field === 'check' ? false : '',
      ...(field === 'choice' ? { options: [t`Option 1`, t`Option 2`] } : {}), x: r.x, y: r.y, w: r.w, h: r.h,
    }
    lastSize.set(field, item.id)
    addField(page, item)
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
}

const lastSize = new Map() // Art -> Feld, das zuletzt angelegt oder in der Größe geändert wurde. Das nächste derselben Art wird genauso hoch.
/** Rahmen für ein neues Feld: ein Klick in einen gedruckten Kasten füllt ihn aus, sonst gelten Höhe, Kanten und Zeilen der Nachbarn. */
function sizeNew(field, drawn, x, y, page, f, box) {
  const near = { x: 6 / box.width, y: 6 / box.height }, tick = field === 'check', rivals = fieldsOf(page)
  if (!drawn) {
    const spot = (facts.get(page.id).paper?.spots ?? []).map((s) => ({ ...s, x: s.x / f.width, y: s.y / f.height, w: s.w / f.width, h: s.h / f.height }))
      .find((s) => isTick(s) === tick && x > s.x - near.x && x < s.x + s.w + near.x && y > s.y - near.y && y < s.y + s.h + near.y && !rivals.some((i) => x > i.x && x < i.x + i.w && y > i.y && y < i.y + i.h))
    if (spot) return spot
  }
  const model = current(lastSize.get(field)) ?? rivals.find((i) => i.field === field && !i.multiline), [w, height] = fieldKinds[field].size
  const usual = model && !model.multiline ? model : { w: w / f.width, h: height / f.height }
  if (!drawn) return snap(inside({ x, y: y - usual.h / 2, w: usual.w, h: usual.h }), rivals, near)
  const line = model && !tick && drawn.h * f.height <= Math.max(32, 1.6 * usual.h * f.height) // eine Zeile, kein großer Kasten
  const r = line ? { ...drawn, y: drawn.y + (drawn.h - usual.h) / 2, h: usual.h } : drawn, moved = snap(r, rivals, near), wide = snap(moved, rivals, near, 'ne')
  return inside({ ...moved, w: wide.w })
}

/** Zieht einen Rahmen auf und markiert alle Felder, die er berührt. Mit Umschalttaste kommen sie zu den markierten dazu. */
function lasso(e, id, at) {
  const s = sheets.get(id), page = pageById(id), list = fieldsOf(page)
  if (!list.length || e.pointerType === 'touch' || e.target.closest('.lesen span, .link')) return unpick() // über Text zieht die Maus eine Textmarkierung auf
  const keep = e.shiftKey ? [...(group.size ? group : current(picked)?.type === 'field' ? [picked] : [])] : [], [x0, y0] = at(e), frame = h('div', { class: 'auswahlrahmen' })
  const still = (ev) => ev.preventDefault() // sonst begänne darunter eine Textmarkierung
  s.el.addEventListener('mousedown', still, { capture: true, once: true })
  let ids = null
  const move = (ev) => {
    const [x1, y1] = at(ev), r = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
    if (!ids && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return
    if (!ids) { s.layer.append(frame); grabbing = true }
    place(frame, r)
    ids = [...new Set([...keep, ...list.filter((i) => i.x < r.x + r.w && i.x + i.w > r.x && i.y < r.y + r.h && i.y + i.h > r.y).map((i) => i.id)])]
    for (const el of s.layer.querySelectorAll('.feld[data-k]')) el.classList.toggle('gewaehlt', ids.includes(el.dataset.k))
  }
  const end = () => {
    removeEventListener('pointermove', move)
    for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, end)
    s.el.removeEventListener('mousedown', still, true)
    if (!ids) { if (!keep.length) unpick(); return }
    grabbing = false
    frame.remove()
    document.activeElement?.blur()
    pick(ids)
    s.key = null
    changed()
  }
  addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end)
}
root.addEventListener('pointerdown', (e) => { if (e.target !== root) return; unpick(); if (onWheel() && !state.fit) drag(e) })
// Beim Anpassen eines Scans dreht ein Wischer auf dem Trackpad nicht versehentlich das Rad.
root.addEventListener('wheel', (e) => { if (state.fit && onWheel()) { e.preventDefault(); e.stopImmediatePropagation() } }, { capture: true, passive: false })
wheelEvents(root)

/** Wo die Seiten gerade liegen, und von wo sie nach einem Wechsel der Ansicht kommen. */
export const places = placesOnWheel, land = landOnWheel

// ---------- Text schreiben ----------

/** Neuer Text an dieser Stelle der offenen Seite, ohne Angabe in der Mitte. */
export function writeAt(x = 0.5, y = 0.5) {
  finishText()
  state.writes = false
  write(newText(x, y, pen, facts.get(state.open)))
}

/** Öffnet das Schreibfeld. Es liegt neben der Ebene, damit ein Neuzeichnen der Seite die Eingabe nicht wegräumt. */
function write(item) {
  const page = pageWith(item.id)?.id ?? state.open
  const area = h('textarea', {
    class: 'schreibfeld', value: item.text, placeholder: t`Text`, 'aria-label': t`Text auf der Seite`, spellcheck: false, wrap: 'off', rows: 1,
    oninput: () => { setDirty(true); fitArea() },
    onkeydown: (e) => {
      const look = !e.isComposing && lookFrom(e, writing.item)
      if (look) { e.preventDefault(); return restyleWriting(look) }
      if (e.isComposing || !(e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey))) return
      e.preventDefault()
      e.stopPropagation()
      finishText()
    },
  })
  const bar = h('div', { class: 'griffe', role: 'toolbar', 'aria-label': t`Schrift`, onmousedown: (e) => e.preventDefault() }, // der Cursor bleibt im Text
    letters(item, (look) => restyleWriting(look(writing.item))))
  const el = h('div', {
    class: 'schreiben', onfocusout: (e) => { if (!pressing && document.hasFocus() && !el.contains(e.relatedTarget)) finishText() },
    onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishText() } },
  }, area, bar)
  writing = { item, was: item, page, area, bar, el }
  pick([])
  sheetOf(page).el.append(el)
  changed()
  area.focus({ preventScroll: true })
  area.select()
}

function restyleWriting(look) {
  Object.assign(pen, look)
  writing.item = restyle({ ...writing.item, text: writing.area.value }, look, facts.get(writing.page))
  for (const knob of writing.bar.querySelectorAll('[data-look]')) knob.setAttribute('aria-pressed', String(!!writing.item[knob.dataset.look]))
  setDirty(true)
  fitArea()
}

const clean = (text) => text.replaceAll('\t', ' ').replace(/[^\S\n]+$/gm, '').replace(/\n+$/, '')
function fitArea() {
  const { item, page, area, bar } = writing, f = facts.get(page), box = boxOf({ ...item, text: area.value || area.placeholder }, f)
  area.className = `schreibfeld ${lookOf(item)}`
  Object.assign(area.style, {
    left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `calc(${box.w * 100}% + 2px)`, height: `${box.h * 100}%`, fontSize: `${item.size * sheetOf(page).scale}px`,
  })
  dock(bar, box, sheetOf(page), f)
}

/** Übernimmt den getippten Text. Leer heißt: nichts anlegen oder den alten löschen. */
export function finishText() {
  if (!writing) return
  const { item, was, page, area, el } = writing, text = clean(area.value), before = pageById(page)
  writing = null
  el.remove()
  if (!before || (text === was.text && (!text || item === was))) return changed()
  const next = { ...item, text, ...boxOf({ ...item, text }, facts.get(page)) }
  if (text) { pick([item.id]); focusItem = !!state.open }
  const known = before.items.some((i) => i.id === item.id)
  change(page, (items) => (!text ? items.filter((i) => i.id !== item.id) : known ? items.map((i) => (i.id === item.id ? next : i)) : [...items, next]))
}

// Ein Klick daneben beendet das Schreiben erst beim Loslassen: Sonst wäre der angeklickte Knopf schon neu gezeichnet und der Klick verloren.
let pressing = false
addEventListener('pointerdown', (e) => {
  if (!writing || writing.el.contains(e.target)) return
  pressing = true
  const end = () => { if (pressing) { pressing = false; finishText() } }
  addEventListener('click', end, { capture: true, once: true })
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => setTimeout(end), { once: true })
}, true)

function add(page, item, stamped) {
  pick([item.id])
  if (stamped) thunk = item.id
  focusItem = true
  document.activeElement?.blur()
  change(page, (items) => [...items, item])
}

function addField(page, item) {
  const [dressed] = dressNew(new Map([[page.id, [item]]])).get(page.id)
  pick([item.id])
  focusItem = true
  document.activeElement?.blur()
  commit({ parts: updatePage(state.parts, page.id, () => ({ items: withFields(page, [dressed]) })) })
}

function freeName(base) {
  const taken = new Set(pages().flatMap((p) => p.items.map((i) => i.name)))
  let name = base
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`
  return name
}

/** Aus der Bibliothek per Tastatur gewählt: mittig auf die offene Seite. */
export function placeCentered(hand) {
  add(state.open, placeImage(hand, facts.get(state.open), 0.5, 0.5), true)
}

// ---------- Eigenschaften eines Formularfelds ----------

/** Getippter Text wird gerade übernommen. Er steht schon da; neu gezeichnet ginge der Tab oder Klick verloren, der die Eingabe beendet. */
export let taking = false
const take = (fn) => ({ target }) => { taking = true; try { fn(target) } finally { taking = false } }

export function inspector(item) {
  const id = `f-${item.id}`, now = () => current(item.id) // `item` ist nach getippten Änderungen veraltet
  const set = (key, read = (e) => e.target.value) => (e) => patch(item.id, { [key]: read(e) })
  const row = (label, input, name) => h('div', { class: 'zeile' }, h('label', { htmlFor: `${id}-${name}` }, label), Object.assign(input, { id: `${id}-${name}` }))
  const tick = (label, key) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: `${id}-${key}`, checked: !!item[key], onchange: set(key, (e) => e.target.checked) }), h('span', {}, label))

  const value = {
    text: () => row(t`Vorausgefüllt mit`, h(item.multiline ? 'textarea' : 'input', { value: item.value ?? '', rows: 3, onchange: take((el) => patch(item.id, { value: el.value })) }), 'wert'),
    choice: () => {
      const picks = (options, value) => [['', 'nichts'], ...options.map((o) => [o, o])].map(([v, label]) => h('option', { value: v, selected: v === value }, label))
      const first = h('select', { onchange: set('value') }, picks(item.options ?? [], item.value ?? ''))
      return [
        row(t`Auswahlmöglichkeiten, je Zeile eine`, h('textarea', {
          rows: Math.max(3, Math.min(8, (item.options ?? []).length + 1)), value: (item.options ?? []).join('\n'),
          onchange: take((el) => {
            const options = [...new Set(el.value.split('\n').map((s) => s.trim()).filter(Boolean))], { value: was } = now(), value = options.includes(was) ? was : ''
            patch(item.id, { options, value })
            el.value = options.join('\n')
            first.replaceChildren(...picks(options, value))
          }),
        }), 'optionen'),
        row(t`Vorausgewählt`, first, 'wert'),
      ]
    },
    check: () => tick(t`Vorab angehakt`, 'value'),
    radio: () => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: !!item.value, onchange: (e) => pickRadio(now(), e.target.checked) }), h('span', {}, t`Vorab gewählt`)),
    sign: () => null,
  }[item.field]()

  return [
    h('div', { class: 'kopfzeile' }, h('h2', {}, t`Formularfeld`), button('check', t`Fertig`, finishField, { class: 'ruhig' })),
    state.hand?.field && h('p', { class: 'hinweis', role: 'status' }, t`Du kannst gleich das nächste Feld aufziehen.`),
    row(t`Name`, h('input', { value: item.name, onchange: take((el) => { el.value = el.value.trim() || now().name; rename(now(), el.value) }) }), 'name'),
    item.field !== 'radio' && row(t`Art`, select(Object.entries(fieldKinds).map(([k, v]) => [k, t(v.label)]), item.field, (e) => retype(now(), e.target.value)), 'art'),
    ...[value].flat(),
    item.field === 'text' && tick(t`Mehrere Zeilen`, 'multiline'),
    item.field !== 'radio' && tick(t`Pflichtfeld`, 'required'),
    !item.ref && item.field !== 'sign' && tick(t`Rahmen zeigen`, 'frame'),
    ...fontRows(new Set([item.id])),
    h('div', { class: 'kopfzeile' }, h('span', {}, t`Feldgröße`), h('span', { class: 'kopfzeile' },
      button('minus', t`Feld kleiner`, () => grow(now(), 1 / 1.12), { only: true }), button('plus', t`Feld größer`, () => grow(now(), 1.12), { only: true }))),
    numberRow(item),
    button('trash', t`Feld entfernen`, () => { removeItem(item.id); $('#zeug').focus() }, { class: 'gefahr' }),
  ].filter(Boolean)
}

const select = (options, value, onchange) =>
  h('select', { onchange }, options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)))

/** Gleichnamige vorhandene Felder sind im PDF ein Feld mit mehreren Stellen und behalten einen gemeinsamen Namen. */
function rename(item, name) {
  const home = pageWith(item.id)
  commit({
    parts: state.parts.map((part) => ({
      ...part,
      pages: part.pages.map((p) => (p.src !== home.src && p.id !== home.id ? p : {
        ...p, items: p.items.map((i) => (i.id === item.id || (item.ref && i.ref && p.src === home.src && i.name === item.name) ? { ...i, name } : i)),
      })),
    })),
  })
}

/** Ein anderer Typ ist im PDF ein neues Feld, deshalb fällt der Bezug zum alten weg. */
function retype(item, field) {
  const { size, font } = commonStyle(chosen())
  patch(item.id, {
    ...(hasText({ field }) && !item.size && { size, font }),
    field, ref: undefined, frame: item.frame ?? false, value: field === 'check' ? false : '', multiline: false,
    ...(field === 'choice' ? { options: item.options ?? [t`Option 1`, t`Option 2`] } : {}),
  })
}

function pickRadio(item, on) {
  change(pageWith(item.id).id, (items) => items.map((i) => (i.field === 'radio' && i.name === item.name ? { ...i, value: on && i.id === item.id } : i)))
}

let turning = Promise.resolve()
/** Nacheinander, damit zwei schnelle Klicks auch zwei Vierteldrehungen ergeben. */
function turn(id) {
  turning = turning.then(async () => {
    const data = await turnLeft(current(id).data)
    const item = current(id)
    if (item) patch(id, { data, ...turned(item, facts.get(pageWith(id).id)) })
  }).catch(console.error)
}

function onAllPages(item) {
  const home = pageWith(item.id).id, from = facts.get(home)
  commit({
    parts: state.parts.map((part) => ({
      ...part,
      pages: part.pages.map((p) => {
        if (p.id === home) return p
        const f = facts.get(p.id)
        const w = Math.min(1, (item.w * from.width) / f.width), height = (w * f.width * ((item.h * from.height) / (item.w * from.width))) / f.height
        return { ...p, items: [...p.items, { ...item, id: uid(), ...inside({ x: item.x, y: item.y, w, h: height }) }] }
      }),
    })),
  })
  toast(t`Auf allen ${pages().length} Seiten.`, { label: t`Rückgängig`, run: undo })
}

/** Sucht auf allen Seiten nach Stellen, an denen etwas auszufüllen ist, und legt dort Felder an. */
export async function detectAll() {
  if (state.busy) return
  const list = pages(), found = new Map()
  try {
    for (const [i, page] of list.entries()) {
      state.busy = t`Sucht … ${i + 1}/${list.length}`
      changed()
      const fields = await detect(facts.get(page.id), page.items)
      if (fields.length) found.set(page.id, fields.map(({ line, beside, ...f }) => ({ ...f, id: uid(), frame: false, required: false, value: f.field === 'check' ? false : '' })))
    }
  } finally {
    state.busy = false
    changed()
  }
  const count = [...found.values()].flat().length
  if (!count) return toast(t`Keine weiteren Felder gefunden. Du kannst sie von Hand aufziehen.`)
  const dressed = dressNew(found)
  commit({
    parts: state.parts.map((part) => ({
      ...part, pages: part.pages.map((p) => (found.has(p.id) ? { ...p, items: withFields(p, dressed.get(p.id)) } : p)),
    })),
  })
  if (!found.has(state.open)) openEditor(found.keys().next().value)
  if (!calm()) root.classList.add('gefunden')
  setTimeout(() => root.classList.remove('gefunden'), 900)
  toast(count === 1 ? t`Ein Feld angelegt. Anklicken zum Anpassen.` : t`${count} Felder angelegt. Anklicken zum Anpassen.`, { label: t`Rückgängig`, run: undo })
}
