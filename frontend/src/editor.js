import { $, button, calm, h, icon, keyOf, swap, toast } from './dom.js'
import { turned } from './geometry.js'
import { itemElement, placeImage } from './items.js'
import { dress, openSearch, syncSearch, undress } from './lesen.js'
import { turnLeft } from './library.js'
import { setDirty } from './backend.js'
import { signHere } from './panels.js'
import { detect, drawLarge } from './render.js'
import { blankPages, remove, removeBlank } from './seiten.js'
import { isFilled, isMain, nextOpen, openSpots, signBox, spotStyle } from './stellen.js'
import { boxOf, newText } from './text.js'
import { renderWords } from './tisch.js'
import { changed, commit, facts, isLocked, pageById, pages, state, undo } from './store.js'
import { uid, updatePage } from './table.js'

// Größe neuer Felder in Punkten, wenn man nur klickt statt zu ziehen
export const fieldKinds = {
  text: { label: 'Textfeld', icon: 'text', size: [180, 18] },
  check: { label: 'Häkchen', icon: 'checkbox', size: [12, 12] },
  choice: { label: 'Auswahl', icon: 'select', size: [150, 18] },
  sign: { label: 'Unterschriftsfeld', icon: 'signature', size: [180, 36] },
}
const names = { text: 'Textfeld', check: 'Häkchen', choice: 'Auswahl', sign: 'Unterschrift' }
const nameOf = (item) => (item.type === 'field' ? names[item.field] ?? 'Feld' : item.type === 'text' ? 'Text' : { sign: 'Unterschrift', stamp: 'Stempel' }[item.kind] ?? 'Bild')

const sheets = new Map() // Seite -> {el, read, layer, flags, strip, scale, near, asked}
const root = $('#mappe')
let picked = null // ausgewähltes Element
let zoom = 1 // 1 = Lesegröße
let wide = false // so breit wie das Fenster statt Lesegröße
let thunk = null // zuletzt gesetzter Stempel, bekommt die Stempel-Animation
let writing = null // Text, der gerade getippt wird: {item, page, area, onward}
let typeSize = 11 // Schriftgröße für neuen Text, merkt sich die letzte Änderung
let focusItem = false // nach dem Zeichnen das ausgewählte Element fokussieren
let grabbing = false
let visited = null // zuletzt angesprungene offene Stelle

const pageWith = (id) => pages().find((p) => p.items.some((i) => i.id === id))
const current = (id) => pageWith(id)?.items.find((i) => i.id === id)
export const pickedItem = () => current(picked)
const change = (page, fn) => commit({ parts: updatePage(state.parts, page, (p) => ({ items: fn(p.items) })) })
const patch = (id, props) => change(pageWith(id).id, (items) => items.map((i) => (i.id === id ? { ...i, ...props } : i)))
function removeItem(id) {
  const page = pageWith(id).id
  picked = null
  change(page, (items) => items.filter((i) => i.id !== id))
}

/** Hebt Auswahl und angefangenen Text auf. Liefert false, wenn es nichts aufzuheben gab. */
export function unpick() {
  if (!picked) return false
  picked = null
  document.activeElement?.blur()
  changed()
  return true
}

/** Schließt die Eigenschaften eines Felds und legt das Feldwerkzeug weg. */
export function finishField() {
  document.activeElement?.blur() // übernimmt, was noch im Eingabefeld steht
  if (state.hand?.field) state.hand = null
  picked = null
  changed()
  $('#zeug').focus()
}

// ---------- Blättern ----------

/** Schlägt eine Seite auf, auf Wunsch mit einem ausgewählten Element. */
export function openEditor(id, itemId = null) {
  state.open = id
  picked = thunk = itemId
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
  const top = Math.max(0, el.offsetTop - 24 + (y ? Math.max(0, y * el.offsetHeight - root.clientHeight * lead) : 0))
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
  picked = null
  if (state.open !== id) { state.open = id; changed() }
  showPage(id, ...place)
}
/** Beim Rollen oder Anklicken ist eine andere Seite dran. */
function turnTo(id) {
  state.open = id
  markHere()
  renderPager()
  renderWords()
}
for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) root.addEventListener(type, () => { aimed = null }, { passive: true })

let resting
root.addEventListener('scroll', () => {
  clearTimeout(resting)
  resting = setTimeout(() => {
    paintNear()
    if (aimed) { aimed = null; return }
    if (writing || !state.open) return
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

// ---------- Offene Stellen ----------

const allSpots = () => pages().flatMap((page) => (facts.get(page.id).spots ?? []).map((spot) => ({ page, spot, open: openSpots(page, [spot]).length > 0 })))
/** {left, filled}: wie viele Stellen noch offen sind und ob schon jemand etwas eingetragen hat */
export const spotState = () => ({ left: allSpots().filter((x) => x.open).length, filled: pages().some((p) => isFilled(p, facts.get(p.id).spots)) })

/** Wovon der Satz auf dem Tisch handelt: die angesprungene Stelle, sonst die erste auf dieser Seite, sonst die nächste. */
export function spotNow() {
  const list = allSpots(), here = list.filter((x) => x.open && x.page.id === state.open)
  return here.find((x) => x.spot.id === visited) ?? here[0] ?? nextOpen(list, visited)
}
/** 'spot' beim Ausfüllen einer Stelle, 'free' bei freiem Text, sonst null */
export const writingNow = () => writing && (writing.spot ? 'spot' : 'free')

/** Springt zur nächsten offenen Stelle. Nach der letzten wartet „Sichern“. */
export function goOn() {
  const next = nextOpen(allSpots(), visited)
  if (!next) return void $('#kopf .haupt')?.focus({ preventScroll: true })
  visited = next.spot.id
  if (state.open !== next.page.id) { state.open = next.page.id; changed() }
  const flag = sheets.get(next.page.id).flags.querySelector(`[data-k="f${visited}"]`), box = root.getBoundingClientRect(), r = flag?.getBoundingClientRect()
  if (!r || r.top < box.top + 30 || r.bottom > box.bottom - 60) showPage(next.page.id, next.spot.y)
  flag?.focus({ preventScroll: true })
}

export function fill(spot, page) {
  visited = spot.id
  if (state.hand?.data) return placeOnSpot(state.hand, spot, page)
  if (spot.field === 'sign' && !(state.desk && state.writes)) return signHere(spot, page)
  const f = facts.get(page), height = spot.h * f.height
  // Auf der Linie, in Kästen in der Mitte, in großen Feldern oben
  const line = height < 16 ? spot.h : height > 32 ? (typeSize * 1.3) / f.height : spot.h / 2 + (typeSize * 0.4) / f.height
  writeAt(spot.x + 3 / f.width, spot.y + line, spot)
}

/** Setzt eine Unterschrift genau auf die Stelle und geht weiter. */
export function placeOnSpot(hand, spot, page) {
  const f = facts.get(page), item = { ...placeImage(hand, f, 0.5, 0.5), ...signBox(spot, hand, f) }
  state.hand = state.spot = null
  picked = null
  thunk = item.id
  change(page, (items) => [...items, item])
  goOn()
}

export function dropFlag(spot, page) {
  const f = facts.get(page), before = f.spots
  f.spots = before.filter((s) => s !== spot)
  changed()
  toast(state.desk ? 'Stelle ausgelassen.' : 'Fahne entfernt.', { label: 'Rückgängig', run: () => { f.spots = before; changed() } })
}

function flag(spot, page) {
  const main = isMain(spot), left = main && !spot.beside && spot.x < 0.25
  const name = spot.field === 'sign' ? 'Hier unterschreiben' : spot.name
  const press = {
    type: 'button', 'data-k': `f${spot.id}`, 'aria-label': spot.field === 'sign' ? name : `${name} ausfüllen`, onclick: () => fill(spot, page),
    onkeydown: (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); dropFlag(spot, page) } },
  }
  // Auf dem Tisch ist die Stelle selbst mit Textmarker angestrichen.
  if (state.desk) return h('button', { ...press, class: 'leuchte', title: name, style: spotStyle(spot), onpointerdown: (e) => e.stopPropagation() })
  const el = h('div', { class: `fahne${main ? '' : ' klein'}${left ? ' von-links' : ''}`, onpointerdown: (e) => e.stopPropagation() },
    h('button', { ...press, class: 'fahne-text' }, h('span', {}, name)),
    button('x', `Fahne „${name}“ entfernen`, () => dropFlag(spot, page), { only: true }))
  const drop = spot.field === 'sign' ? 14 : 8, height = facts.get(page).height
  el.style.top = `${(spot.y + spot.h - Math.min(spot.h / 2, drop / height)) * 100}%`
  if (left) el.style.right = `${(1 - spot.x) * 100 + 0.6}%`
  else el.style.left = `${(spot.x + spot.w * (main ? 0.72 : 1)) * 100}%`
  return el
}

/** Schiebt Fahnen, die seitlich aus der Mappe ragen würden, nach innen und über die Linie, bei Bedarf übereinander. */
function tuckIn(s) {
  const box = root.getBoundingClientRect(), sheet = s.el.getBoundingClientRect().left - box.left, placed = []
  for (const el of s.flags.querySelectorAll('.fahne:not(.klein)')) {
    el.classList.toggle('dicht', el.offsetWidth > root.clientWidth - 12)
    const left = el.classList.contains('von-links'), x = sheet + el.offsetLeft
    const room = left ? x - 6 : root.clientWidth - 6 - x - el.offsetWidth
    const from = x + (room < 0 ? (left ? -room : room) : 0), to = from + el.offsetWidth
    let lift = room < 0 ? 1.15 : 0.5
    const top = () => el.offsetTop - lift * el.offsetHeight
    if (room < 0 && placed.some((p) => p.from < to && from < p.to && Math.abs(p.top - top()) < el.offsetHeight)) lift += 1.1
    if (room < 0) el.style.translate = `${from - x}px ${-lift * 100}%`
    placed.push({ from, to, top: top() })
  }
}

// ---------- Seiten zeichnen ----------

const margin = () => (wide ? 24 : root.clientWidth < 420 ? 14 : root.clientWidth < 560 ? 34 : 84)
/** Lesegröße: so breit wie der Platz, höchstens 660 px oder so groß, dass die ganze Seite ins Fenster passt. */
function scaleFor(f) {
  if (wide) return ((root.clientWidth - 2 * margin()) / f.width) * zoom
  if (state.desk) { // auf dem Tisch die ganze Seite, seitlich ist Platz zum Blättern
    const side = root.clientWidth < 420 ? 14 : 5 * parseFloat(getComputedStyle(root).fontSize)
    return Math.max(300 / f.height, Math.min((root.clientWidth - 2 * side) / f.width, (root.clientHeight - 48) / f.height)) * zoom
  }
  const roomy = Math.max(660 / 595, Math.min(1.6, (root.clientHeight - 48) / f.height))
  return Math.max(0.2, Math.min((root.clientWidth - 2 * margin()) / f.width, roomy)) * zoom
}

export function renderEditor() {
  const list = pages(), wasHidden = root.hidden
  root.hidden = $('#zoom').hidden = !state.open
  syncSearch()
  if (!list.length) { for (const id of sheets.keys()) undress(id); sheets.clear(); picked = null; root.replaceChildren(); return renderPager() }
  if (picked && !pageWith(picked)) picked = null
  if (!state.open) return renderPager()
  if (wasHidden) arrived = true

  // Was man gerade liest, bleibt stehen, auch wenn darüber eine leere Seite zusammenklappt.
  const anchor = sheets.get(state.open)?.el, before = !wasHidden && anchor?.isConnected ? anchor.getBoundingClientRect().top : null
  const alive = new Set(list.map((p) => p.id))
  for (const id of sheets.keys()) if (!alive.has(id)) { undress(id); sheets.delete(id) }
  const els = list.map((p) => sheetOf(p.id).el)
  if (els.length !== root.children.length || els.some((el, i) => el !== root.children[i])) root.replaceChildren(...els)
  list.forEach((page, i) => renderSheet(page, i, list.length))
  renderPager()
  const moved = before === null ? 0 : anchor.getBoundingClientRect().top - before
  if (Math.abs(moved) > 0.5) { // Jede Zuweisung bricht ein laufendes Rollen ab, deshalb nur, wenn nötig.
    root.scrollTop += moved
    if (aimed) showPage(...aimed)
  }
  if (writing) fitArea()
  paintNear()
  if (focusItem && picked) sheets.get(pageWith(picked).id).layer.querySelector('.gewaehlt')?.focus({ preventScroll: true })
  focusItem = false
}
/** Vorschau oder offene Stellen einer Seite sind da. */
export const pageReady = (id) => { if (state.open && pageById(id)) renderEditor() }
new ResizeObserver(() => { if (state.open) renderEditor() }).observe(root)

// ---------- Leseleiste ----------

const total = h('span')
const pageField = h('input', {
  type: 'text', inputMode: 'numeric', autocomplete: 'off', 'aria-label': 'Gehe zu Seite', title: 'Gehe zu Seite', onfocus: () => pageField.select(),
  onkeydown: (e) => { if (e.key === 'Enter') root.focus({ preventScroll: true }) }, // übernimmt die Eingabe
  onchange: () => { const n = parseInt(pageField.value, 10), list = pages(); if (n) goTo(list[Math.max(1, Math.min(list.length, n)) - 1].id) },
  onblur: () => setTimeout(renderPager),
})
const pageOf = h('label', { class: 'seite-von' }, h('span', {}, 'Seite'), pageField, total)
const wideKnob = button('wide', 'Breite anpassen', () => { wide = !wide; zoom = 1; renderEditor() }, { only: true })
$('#zoom').append(
  button('search', 'Suchen', openSearch, { only: true, title: `Suchen (${keyOf('F')})` }), pageOf,
  button('zoomOut', 'Seite kleiner', () => { zoom = Math.max(0.4, zoom / 1.2); renderEditor() }, { only: true }),
  button('zoomIn', 'Seite größer', () => { zoom = Math.min(5, zoom * 1.2); renderEditor() }, { only: true }), wideKnob)

// ---------- Auf dem Tisch: von Seite zu Seite blättern ----------

function leaf(step) {
  const list = pages(), next = list[list.findIndex((p) => p.id === state.open) + step]
  if (next) goTo(next.id)
}
const pager = [button('left', 'Vorige Seite', () => leaf(-1), { only: true, class: 'blaettern' }), button('right', 'Nächste Seite', () => leaf(1), { only: true, class: 'blaettern weiter' })]
$('#zoom').before(...pager)
function renderPager() {
  const list = pages(), at = list.findIndex((p) => p.id === state.open)
  // Der Knopf bleibt anfahrbar, sonst verlöre er auf der letzten Seite den Tastaturfokus.
  pager.forEach((knob, i) => { knob.hidden = !state.desk || !state.open || list.length < 2; knob.setAttribute('aria-disabled', String(i ? at === list.length - 1 : !at)) })
  pageOf.hidden = list.length < 2
  total.textContent = `von ${list.length}`
  pageField.style.width = `calc(${String(list.length).length}ch + 1.25rem)`
  if (document.activeElement !== pageField) pageField.value = at + 1
  wideKnob.setAttribute('aria-pressed', String(wide))
}
root.addEventListener('keydown', (e) => {
  // Ist nur ein Teil der Seite zu sehen, rollen die Tasten wie gewohnt.
  if (!state.desk || wide || zoom > 1 || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.nodeName === 'TEXTAREA') return
  const step = { PageUp: -1, PageDown: 1, ...(e.target === root && { ArrowLeft: -1, ArrowRight: 1 }) }[e.key]
  if (step) { e.preventDefault(); leaf(step) }
})

function sheetOf(id) {
  if (sheets.has(id)) return sheets.get(id)
  const s = { read: h('div', { class: 'lesen' }), layer: h('div', { class: 'ebene' }), flags: h('div', { class: 'fahnen' }), strip: h('div', { class: 'leer-hinweis', hidden: true }) }
  s.el = h('div', { class: 'grossblatt', onpointerdown: (e) => startOnSheet(e, id) }, s.read, s.layer, s.flags, s.strip)
  s.el.dataset.id = id
  // Wer hier klickt oder hierher tabbt, arbeitet auf dieser Seite. Hilfstechnik löst oft nur den Klick aus, ohne Zeiger und Fokus.
  for (const type of ['pointerdown', 'focusin', 'click']) s.el.addEventListener(type, () => { if (state.open && state.open !== id) turnTo(id) }, true)
  sheets.set(id, s)
  return s
}

function renderSheet(page, index, count) {
  const s = sheetOf(page.id), f = facts.get(page.id), scale = scaleFor(f)
  if (grabbing) return
  const locked = isLocked(), folded = !locked && !state.desk && !!f.blank && !f.kept && !page.items.length && count > 1 && writing?.page !== page.id
  if (s.scale !== scale || s.folded !== folded) {
    s.scale = scale
    s.folded = folded
    s.el.classList.toggle('gefaltet', folded)
    s.el.style.setProperty('--total-scale-factor', scale) // so heißt es bei pdf.js, danach richtet sich der Text zum Markieren
    s.el.style.width = `${f.width * scale}px`
    s.el.style.height = folded ? '' : `${f.height * scale}px`
  }
  if (f.thumb && s.thumb !== f.thumb) { s.thumb = f.thumb; s.el.style.backgroundImage = `url(${f.thumb})` }
  const pick = page.items.find((i) => i.id === picked)
  const key = [page.items, scale, folded, pick, writing?.page === page.id && writing.item.id, f.spots, index, count, folded && blankPages().length, state.desk, locked]
  if (s.key && key.every((v, i) => v === s.key[i])) return
  s.key = key
  s.el.setAttribute('role', 'group')
  s.el.setAttribute('aria-label', `Seite ${index + 1}`)
  s.strip.hidden = !folded
  if (folded) {
    const blank = blankPages().length
    swap(s.strip, h('span', {}, `Seite ${index + 1} ist leer.`),
      button('trash', 'Entfernen', () => remove(new Set([page.id]))),
      blank > 1 && blank < count && button(null, `Alle ${blank} leeren entfernen`, removeBlank),
      button(null, 'Beschreiben', () => { f.kept = true; changed() }))
  }
  s.read.hidden = s.layer.hidden = s.flags.hidden = folded
  s.layer.inert = locked
  // Die Leiste folgt im Dokument direkt auf ihr Element, damit Tab von dort hineinführt. Felder haben alles in den Eigenschaften.
  swap(s.layer, page.items.filter((i) => i.id !== writing?.item.id).map((item) => [interactive(item, scale, f), item === pick && item.type !== 'field' && handles(item, s, f)]))
  if (f.spots) { s.flags.classList.toggle('neu', !s.flagged); s.flagged = true } // nur beim ersten Mal stecken sie sich hinein
  swap(s.flags, openSpots(page, f.spots).map((spot) => flag(spot, page.id)))
  tuckIn(s)
}

/** Scharfe Bilder gibt es nur für Seiten in Sichtweite, sonst wird der Speicher bei langen Dokumenten knapp. */
function paintNear() {
  const box = root.getBoundingClientRect()
  for (const [id, s] of sheets) {
    const r = s.el.getBoundingClientRect()
    s.near = s.el.isConnected && !s.folded && r.bottom > box.top - 500 && r.top < box.bottom + 500
    if (s.near) paint(id, s)
    else if (!s.el.isConnected || r.bottom < box.top - 4000 || r.top > box.bottom + 4000) {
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
  const el = itemElement(item, scale, f.height)
  const label = item.type === 'text' ? `Text ${item.text}, Eingabetaste ändert` : item.type === 'field' ? `${nameOf(item)} ${item.name}, Eingabetaste öffnet die Eigenschaften` : nameOf(item)
  Object.assign(el, { tabIndex: 0 })
  el.dataset.k = item.id
  el.setAttribute('role', 'button')
  el.setAttribute('aria-label', `${label}. Pfeiltasten verschieben, Plus und Minus ändern die Größe, Entf entfernt`)
  if (item.type === 'field') el.title = item.name
  if (item.id === picked) {
    el.classList.add('gewaehlt')
    // Vier Griffe würden kleine Schrift und kleine Häkchen verdecken.
    const corners = item.type === 'text' || item.w * f.width * scale < 32 ? ['se'] : ['nw', 'ne', 'sw', 'se']
    for (const corner of corners) el.append(h('span', { class: `griff ${corner} ${corners.length === 1 ? 'allein' : ''}`, onpointerdown: (e) => grab(e, item, el, corner) }))
  }
  if (item.id === thunk) { el.classList.add('stempelt'); thunk = null }
  el.addEventListener('pointerdown', (e) => {
    if (!e.button && state.hand?.field) state.hand = null // wer ein Feld anfasst, will es verschieben und kein neues anlegen
    if (!state.hand && !state.writes) grab(e, item, el, null)
  })
  el.addEventListener('focus', () => { if (picked !== item.id && !state.hand && !grabbing) { picked = item.id; focusItem = true; changed() } })
  el.addEventListener('keydown', (e) => keys(e, item, f))
  return el
}

/** Die kleine Leiste am ausgewählten Element: Alles, was die Maus ziehen kann, geht hier per Klick. */
function handles(item, s, f) {
  const redo = (fn) => () => { focusItem = false; fn(current(item.id)) }
  const bar = h('div', { class: 'griffe', role: 'toolbar', 'aria-label': nameOf(item), onpointerdown: (e) => e.stopPropagation() },
    button('minus', 'Kleiner', redo((i) => grow(i, 1 / 1.12)), { only: true }),
    button('plus', 'Größer', redo((i) => grow(i, 1.12)), { only: true }),
    item.type === 'text' && button('pencil', 'Text ändern', redo(write), { only: true }),
    item.type === 'image' && button('rotate', 'Drehen', () => turn(item.id), { only: true }),
    item.type === 'image' && pages().length > 1 && button('copy', 'Auf alle Seiten', redo(onAllPages), { only: true }),
    button('trash', `${nameOf(item)} entfernen`, () => removeItem(item.id), { only: true, class: 'gefahr' }))
  const w = f.width * s.scale, wide = bar.childElementCount * 36 + 8, top = item.y * f.height * s.scale
  bar.style.left = `${Math.max(4, Math.min(w - wide - 4, (item.x + item.w / 2) * w - wide / 2))}px`
  bar.style.top = top > 60 ? `${top - 56}px` : `${(item.y + item.h) * f.height * s.scale + 14}px`
  return bar
}

function keys(e, item, f) {
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return removeItem(item.id) }
  if (e.key === 'Enter' && item.type === 'text') { e.preventDefault(); return write(item) }
  if (e.key === 'Enter' && item.type === 'field') { e.preventDefault(); return $('#zeug input').select() }
  if (!e.metaKey && !e.ctrlKey && (e.key === '+' || e.key === '-')) { e.preventDefault(); return grow(item, e.key === '+' ? 1.12 : 1 / 1.12) }
  const step = e.shiftKey ? 10 : 1
  const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
  if (!d) return
  e.preventDefault()
  patch(item.id, inside({ ...item, x: item.x + d[0] / f.width, y: item.y + d[1] / f.height }))
}

const inside = ({ x, y, w, h }) => ({ x: Math.max(0, Math.min(1 - w, x)), y: Math.max(0, Math.min(1 - h, y)), w, h })

/** Größer oder kleiner per Knopf und Taste. Text wächst von seiner Grundlinie aus, alles andere aus der Mitte. */
function grow(item, by) {
  const f = facts.get(pageWith(item.id).id)
  if (item.type === 'text') {
    const size = typeSize = Math.max(4, Math.min(96, item.size * by)), box = boxOf({ ...item, size }, f)
    return patch(item.id, { size, ...inside({ ...box, y: item.y + item.h - box.h }) })
  }
  const step = Math.min(by, 1 / item.w, 1 / item.h), w = Math.max(8 / f.width, item.w * step), height = Math.max(8 / f.height, item.h * step)
  patch(item.id, inside({ x: item.x + (item.w - w) / 2, y: item.y + (item.h - height) / 2, w, h: height }))
}

function grab(e, item, el, corner) {
  if (e.button) return
  e.preventDefault()
  e.stopPropagation()
  grabbing = true
  const s = sheets.get(pageWith(item.id).id), box = s.el.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY }
  let now = null
  const again = item.type === 'text' && !corner && picked === item.id // zweiter Klick auf einen Text: ändern
  const move = (ev) => {
    const dx = (ev.clientX - from.x) / box.width, dy = (ev.clientY - from.y) / box.height
    if (!now && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 3) return
    s.layer.querySelector('.griffe')?.remove()
    now = corner ? resize(item, corner, dx, dy, box) : inside({ ...item, x: item.x + dx, y: item.y + dy })
    Object.assign(el.style, { left: `${now.x * 100}%`, top: `${now.y * 100}%`, width: `${now.w * 100}%`, height: `${now.h * 100}%` })
    if (item.type === 'text' && corner) {
      now.size = typeSize = item.size * (now.w / item.w)
      el.style.fontSize = `${now.size * s.scale}px`
    }
  }
  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
    grabbing = false
    if (again && !now) return write(item)
    picked = item.id
    focusItem = true
    document.activeElement?.blur()
    now ? patch(item.id, now) : changed()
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
  if (e.button || s.folded || e.target === writing?.area) return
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
  if (!state.hand?.field) { if (!e.target.closest('.element')) unpick(); return }

  e.preventDefault()
  const field = state.hand.field
  const frame = h('div', { class: 'element feld entwurf' })
  s.layer.append(frame)
  let rect = null
  const move = (ev) => {
    const [x1, y1] = at(ev)
    rect = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
    Object.assign(frame.style, { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` })
  }
  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    frame.remove()
    const [w, height] = fieldKinds[field].size
    if (!rect || rect.w * f.width < 6 || rect.h * f.height < 6) rect = inside({ x: x0, y: y0 - height / 2 / f.height, w: w / f.width, h: height / f.height })
    add(id, {
      id: uid(), type: 'field', field, name: freeName(names[field]), frame: field !== 'sign', required: false,
      multiline: field === 'text' && rect.h * f.height > 32, value: field === 'check' ? false : '',
      ...(field === 'choice' ? { options: ['Option 1', 'Option 2'] } : {}), ...rect,
    })
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
}
root.addEventListener('pointerdown', (e) => { if (e.target === root) unpick() })

// ---------- Text schreiben ----------

/** Neuer Text an dieser Stelle der offenen Seite, ohne Angabe in der Mitte. `spot`: Danach geht es zur nächsten offenen Stelle. */
export function writeAt(x = 0.5, y = 0.5, spot = null) {
  finishText()
  state.writes = false
  write(newText(x, y, typeSize, facts.get(state.open)), spot)
}

/** Öffnet das Schreibfeld. Es liegt neben der Ebene, damit ein Neuzeichnen der Seite die Eingabe nicht wegräumt. */
function write(item, spot) {
  const page = pageWith(item.id)?.id ?? state.open, name = spot?.name ?? 'Text'
  const area = h('textarea', {
    class: 'schreibfeld', value: item.text, placeholder: name, 'aria-label': spot ? name : 'Text auf der Seite', spellcheck: false, wrap: 'off', rows: 1,
    oninput: () => { setDirty(true); fitArea() },
    onkeydown: (e) => {
      const onward = spot && ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey))
      if (e.isComposing || !(onward || e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey))) return
      e.preventDefault()
      e.stopPropagation()
      finishText()
      if (onward) goOn()
    },
    onblur: () => { if (!pressing && document.hasFocus()) finishText() },
  })
  writing = { item, page, area, spot }
  picked = null
  sheetOf(page).el.append(area)
  changed()
  area.focus({ preventScroll: true })
  area.select()
}

const clean = (text) => text.replaceAll('\t', ' ').replace(/[^\S\n]+$/gm, '').replace(/\n+$/, '')
function fitArea() {
  const { item, page, area } = writing, f = facts.get(page), box = boxOf({ ...item, text: area.value || area.placeholder }, f)
  Object.assign(area.style, {
    left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `calc(${box.w * 100}% + 2px)`, height: `${box.h * 100}%`, fontSize: `${item.size * sheetOf(page).scale}px`,
  })
}

/** Übernimmt den getippten Text. Leer heißt: nichts anlegen oder den alten löschen. */
export function finishText() {
  if (!writing) return
  const { item, page, area, spot } = writing, text = clean(area.value), before = pageById(page)
  writing = null
  area.remove()
  if (!before || text === item.text) return changed()
  const next = { ...item, text, ...boxOf({ ...item, text }, facts.get(page)) }
  if (text && !spot) { picked = item.id; focusItem = !!state.open }
  const known = before.items.some((i) => i.id === item.id)
  change(page, (items) => (!text ? items.filter((i) => i.id !== item.id) : known ? items.map((i) => (i.id === item.id ? next : i)) : [...items, next]))
}

// Ein Klick daneben beendet das Schreiben erst beim Loslassen: Sonst wäre der angeklickte Knopf schon neu gezeichnet und der Klick verloren.
let pressing = false
addEventListener('pointerdown', (e) => {
  if (!writing || e.target === writing.area) return
  pressing = true
  const end = () => { if (pressing) { pressing = false; finishText() } }
  addEventListener('click', end, { capture: true, once: true })
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => setTimeout(end), { once: true })
}, true)

function add(page, item, stamped) {
  picked = item.id
  if (stamped) thunk = item.id
  focusItem = true
  document.activeElement?.blur()
  change(page, (items) => [...items, item])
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
    text: () => row('Vorausgefüllt mit', h(item.multiline ? 'textarea' : 'input', { value: item.value ?? '', rows: 3, onchange: take((el) => patch(item.id, { value: el.value })) }), 'wert'),
    choice: () => {
      const picks = (options, value) => [['', 'nichts'], ...options.map((o) => [o, o])].map(([v, label]) => h('option', { value: v, selected: v === value }, label))
      const first = h('select', { onchange: set('value') }, picks(item.options ?? [], item.value ?? ''))
      return [
        row('Auswahlmöglichkeiten, je Zeile eine', h('textarea', {
          rows: Math.max(3, Math.min(8, (item.options ?? []).length + 1)), value: (item.options ?? []).join('\n'),
          onchange: take((el) => {
            const options = [...new Set(el.value.split('\n').map((s) => s.trim()).filter(Boolean))], { value: was } = now(), value = options.includes(was) ? was : ''
            patch(item.id, { options, value })
            el.value = options.join('\n')
            first.replaceChildren(...picks(options, value))
          }),
        }), 'optionen'),
        row('Vorausgewählt', first, 'wert'),
      ]
    },
    check: () => tick('Vorab angehakt', 'value'),
    radio: () => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: !!item.value, onchange: (e) => pickRadio(now(), e.target.checked) }), h('span', {}, 'Vorab gewählt')),
    sign: () => null,
  }[item.field]()

  return [
    h('div', { class: 'kopfzeile' }, h('h2', {}, 'Formularfeld'), button('check', 'Fertig', finishField, { class: 'ruhig' })),
    state.hand?.field && h('p', { class: 'hinweis', role: 'status' }, 'Du kannst gleich das nächste Feld aufziehen.'),
    row('Name', h('input', { value: item.name, onchange: take((el) => { el.value = el.value.trim() || now().name; rename(now(), el.value) }) }), 'name'),
    item.field !== 'radio' && row('Art', select(Object.entries(fieldKinds).map(([k, v]) => [k, v.label]), item.field, (e) => retype(now(), e.target.value)), 'art'),
    ...[value].flat(),
    item.field === 'text' && tick('Mehrere Zeilen', 'multiline'),
    item.field !== 'radio' && tick('Pflichtfeld', 'required'),
    !item.ref && item.field !== 'sign' && tick('Rahmen zeigen', 'frame'),
    h('div', { class: 'kopfzeile' }, h('span', {}, 'Größe'), h('span', { class: 'kopfzeile' },
      button('minus', 'Feld kleiner', () => grow(now(), 1 / 1.12), { only: true }), button('plus', 'Feld größer', () => grow(now(), 1.12), { only: true }))),
    button('trash', 'Feld entfernen', () => { removeItem(item.id); $('#zeug').focus() }, { class: 'gefahr' }),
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
  patch(item.id, {
    field, ref: undefined, frame: item.frame ?? false, value: field === 'check' ? false : '', multiline: false,
    ...(field === 'choice' ? { options: item.options ?? ['Option 1', 'Option 2'] } : {}),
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
  toast(`Auf allen ${pages().length} Seiten.`, { label: 'Rückgängig', run: undo })
}

/** Sucht auf allen Seiten nach Stellen, an denen etwas auszufüllen ist, und legt dort Felder an. */
export async function detectAll() {
  if (state.busy) return
  const list = pages(), found = new Map()
  try {
    for (const [i, page] of list.entries()) {
      state.busy = `Sucht … ${i + 1}/${list.length}`
      changed()
      const fields = await detect(facts.get(page.id), page.items)
      if (fields.length) found.set(page.id, fields.map(({ line, beside, ...f }) => ({ ...f, id: uid(), frame: false, required: false, value: f.field === 'check' ? false : '' })))
    }
  } finally {
    state.busy = false
    changed()
  }
  const count = [...found.values()].flat().length
  if (!count) return toast('Keine weiteren Felder gefunden. Du kannst sie von Hand aufziehen.')
  commit({
    parts: state.parts.map((part) => ({
      ...part, pages: part.pages.map((p) => (found.has(p.id) ? { ...p, items: [...p.items, ...found.get(p.id)] } : p)),
    })),
  })
  if (!found.has(state.open)) openEditor(found.keys().next().value)
  if (!calm()) root.classList.add('gefunden')
  setTimeout(() => root.classList.remove('gefunden'), 900)
  toast(`${count} ${count === 1 ? 'Feld' : 'Felder'} angelegt. Anklicken zum Anpassen.`, { label: 'Rückgängig', run: undo })
}
