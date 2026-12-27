import { $, button, calm, h, icon, keyOf, swap } from './dom.js'
import { pickFiles } from './dateien.js'
import { markHere, openEditor, showPage, writeAt } from './editor.js'
import { fitPages, pageWidth } from './geometry.js'
import { deviceButton } from './geraet.js'
import { itemElement, placeImage } from './items.js'
import { blankPages, remove, removeBlank, shift } from './seiten.js'
import { onLanguage, t } from './sprache.js'
import { changed, commit, facts, isLocked, pages, sources, state, titleOf } from './store.js'
import { cutBefore, cutEverywhere, joinWithPrevious, movePages, updatePage } from './table.js'

// Die Seiten als Karten: neben der Mappe eine schmale Spalte, in der Übersicht über die ganze Breite.

const root = $('#register')
const cards = new Map()
onLanguage(() => cards.clear())
const isOverview = () => !state.open
const oneFile = () => new Set(pages().map((p) => p.src)).size === 1

/** So breit ist eine A4-Seite gerade. */
function cardWidth() {
  const one = parseFloat(getComputedStyle(document.documentElement).fontSize), count = pages().length, many = state.parts.length > 1
  if (!isOverview()) return parseFloat(getComputedStyle(document.body).getPropertyValue('--mini')) * one
  // Maße wie in style.css: Rand, Platz für die Schere, Fußzeile der Karte, Leiste oben (nicht im „Karussell“), Kopf je Datei
  const room = { width: root.clientWidth - (many ? 1 : 2) * one, height: root.clientHeight - (state.flight ? padding() : 4.5 * one) }
  return fitPages(state.parts.map((part) => part.pages.map((p) => facts.get(p.id))), room, {
    least: Math.max(4.75 * one, state.flight ? 122 : count <= 4 ? 180 : count <= 14 ? 172 : count <= 48 ? 146 : 122), most: 300, // 300: darüber wird die Vorschau unscharf
    gap: 2 * one, foot: (oneFile() ? 3.75 : 5) * one, frame: many ? { side: 2.5 * one, head: 6.25 * one, least: 12 * one } : null,
  })
}
const padding = () => { const { paddingTop, paddingBottom } = getComputedStyle(root); return parseFloat(paddingTop) + parseFloat(paddingBottom) }
const plain = (name) => name.replace(/\.\w+$/, '')

export const fitInput = (input) => { input.style.width = `calc(${Math.min(44, input.value.length * 0.8)}ch + 2.25rem)`; return input }

function card(page) {
  if (cards.has(page.id)) return cards.get(page.id)
  const { id } = page, f = facts.get(id), source = sources[page.src], only = new Set([id])
  const el = h('div', { class: 'karte' },
    h('button', { type: 'button', class: 'schere', 'data-k': `s${id}`, title: t`Hier trennen`, onclick: () => commit({ parts: cutBefore(state.parts, id) }) }, icon('scissors'), h('span', {}, t`Trennen`)),
    h('div', { class: 'rahmen' },
      h('button', { type: 'button', class: 'papier', 'data-k': `p${id}`, onclick: (e) => clickPage(e, id) },
        h('img', { alt: '', draggable: false, hidden: true }), h('div', { class: 'ebene' }), h('span', { class: t`leer`, hidden: true }, t`Leer`)),
      h('div', { class: 'fuss' },
        button('check', t`Seite auswählen`, () => toggle(id), { only: true, class: 'haken', 'data-k': `h${id}` }),
        h('b', { class: 'nr', 'aria-hidden': 'true' }),
        button('x', t`Seite entfernen`, () => remove(only), { only: true, class: 'weg', 'data-k': `w${id}` })),
      h('div', { class: 'ordnen' },
        button('up', t`Seite nach vorn`, () => shift(only, -1), { only: true, 'data-k': `v${id}` }),
        button('down', t`Seite nach hinten`, () => shift(only, 1), { only: true, 'data-k': `n${id}` }),
        button('trash', t`Seite entfernen`, () => remove(only), { only: true, class: 'gefahr', 'data-k': `e${id}` }))),
    h('div', { class: 'name', title: t`${plain(source.name)}, Seite ${f.number}` }, h('i', { style: `background:${source.color}` }), h('span', {}, plain(source.name))))
  el.dataset.id = id
  el.querySelector('.papier').addEventListener('pointerdown', (e) => startDrag(e, id))
  el.addEventListener('focusin', () => rove(id))
  cards.set(id, el)
  return el
}

/** Was sich an einer Karte durch Vorschau und Eintragungen ändert. */
function dress(page, index) {
  const el = card(page), f = facts.get(page.id), paper = el.querySelector('.papier'), img = paper.querySelector('img')
  if (f.thumb && img.src !== f.thumb) { img.src = f.thumb; img.hidden = false }
  const blank = !!f.blank && !page.items.length
  paper.querySelector('.leer').hidden = !blank
  const many = Object.keys(sources).length > 1
  paper.setAttribute('aria-label', [t`Seite ${index + 1}`, many && t`aus ${plain(sources[page.src].name)}`, state.selected.has(page.id) && t`ausgewählt`, blank && t`leer`].filter(Boolean).join(', '))
  return el
}
/** Nur diese eine Karte auffrischen: Ein ganzer Neuaufbau je Seite bremst und risse Eingaben weg. */
export function cardReady(id) {
  const index = pages().findIndex((p) => p.id === id)
  dress(pages()[index], index)
  if (facts.get(id).blank && isOverview()) renderBar()
}

function renderCard(page, index, count, first, width) {
  const el = dress(page, index), f = facts.get(page.id), paper = el.querySelector('.papier')
  const w = isOverview() ? pageWidth(f, width) : width
  paper.style.width = `${w}px`
  paper.style.aspectRatio = `${f.width} / ${f.height}`
  el.querySelector('.nr').textContent = index + 1
  el.classList.toggle('gewaehlt', state.selected.has(page.id))
  const tick = el.querySelector('.haken')
  tick.setAttribute('aria-pressed', String(state.selected.has(page.id)))
  tick.setAttribute('aria-label', t`Seite ${index + 1} auswählen`)
  el.querySelector('.weg').setAttribute('aria-label', t`Seite ${index + 1} entfernen`)
  const cut = el.querySelector('.schere'), [up, down] = el.querySelectorAll('.ordnen button')
  cut.hidden = first
  cut.setAttribute('aria-label', t`Vor Seite ${index + 1} trennen`)
  up.disabled = !index
  down.disabled = index === count - 1
  el.querySelector('.ordnen').hidden = count < 2
  if (el.items !== page.items || el.w !== w) {
    paper.querySelector('.ebene').replaceChildren(...page.items.map((i) => itemElement(i, w / f.width, f.height)))
    el.items = page.items
    el.w = w
  }
  return el
}

const one = { class: 'ruhig' }
export const cutButtons = () => [
  button('scissors', t`Nach jeder Seite trennen`, () => commit({ parts: cutEverywhere(state.parts) }), { ...one, disabled: state.parts.length === pages().length }),
  state.parts.length > 1 && button('link', t`Alles verbinden`, () => commit({ parts: [{ ...state.parts[0], pages: pages() }] }), one),
]
export const chosenButtons = (chosen = state.selected) => [
  h('strong', { role: 'status' }, chosen.size === 1 ? t`1 Seite ausgewählt` : t`${chosen.size} Seiten ausgewählt`),
  button('left', t`Nach vorn`, () => shift(chosen, -1), one), button('right', t`Nach hinten`, () => shift(chosen, 1), one),
  button('trash', t`Entfernen`, () => remove(new Set(chosen)), { class: 'ruhig gefahr' }),
  button('x', t`Auswahl aufheben`, () => { chosen.clear(); changed() }),
]
const bar = h('div', { class: 'seitenleiste', role: 'toolbar', 'aria-label': () => t`Seiten bearbeiten` })
function renderBar() {
  const blank = blankPages().length
  swap(bar, state.selected.size ? chosenButtons() : [
    button('plus', t`Datei anfügen`, pickFiles, { ...one, title: t`Datei anfügen (${keyOf('O')})` }), deviceButton(t`Vom iPhone anfügen`, one),
    ...cutButtons(),
    button('fileOff', blank ? t`Leere Seiten entfernen (${blank})` : t`Leere Seiten entfernen`, removeBlank, one),
  ])
}

// Mit der Tabulatortaste ist nur eine Karte erreichbar, zu den anderen führen die Pfeiltasten. Sonst lägen bei 64 Seiten 255 Halte vor dem Schreibzeug.
let here = null
function rove(id) {
  here = id
  for (const el of root.querySelectorAll('.karte')) for (const b of el.querySelectorAll('button')) b.tabIndex = el.dataset.id === id ? 0 : -1
}

let shown = new Set(), wasOverview = false, lastWidth = 0
export function renderRegister(still = false) {
  const over = isOverview(), list = pages()
  root.hidden = !list.length
  if (!list.length) { shown = new Set(); return root.replaceChildren() }
  const before = new Map([...root.querySelectorAll('.karte')].map((el) => [el.dataset.id, el.getBoundingClientRect()]))
  const hadFocus = root.contains(document.activeElement), scroll = root.scrollTop
  const many = state.parts.length > 1
  const width = lastWidth = cardWidth()
  let index = 0
  if (over) renderBar()
  swap(root, [
    over && !state.flight && !isLocked() && bar,
    ...state.parts.map((part, i) => h('section', { class: `teil${many ? ' einzeln' : ''}` },
      many && h('header', {},
        h('input', {
          value: titleOf(part), 'aria-label': t`Dateiname von Teil ${i + 1}`, title: titleOf(part), spellcheck: false, 'data-k': `t${part.id}`,
          onchange: (e) => commit({ parts: state.parts.map((p) => (p === part ? { ...p, title: e.target.value.trim() } : p)) }),
          onkeydown: (e) => { if (e.key === 'Enter') e.target.blur() },
        }),
        h('div', { class: 'mehr' }, h('span', { class: 'anzahl' }, part.pages.length === 1 ? t`1 Seite` : t`${part.pages.length} Seiten`),
          i > 0 && button('link', t`Verbinden`, () => commit({ parts: joinWithPrevious(state.parts, part.id) }), { 'data-k': `z${part.id}`, title: t`Mit den Seiten davor verbinden` }))),
      h('div', { class: 'seiten', role: 'group', 'aria-label': `${many ? t`Seiten von ${titleOf(part)}.` : t`Seiten.`} ${over ? t`Pfeiltasten wechseln die Seite, die Leertaste wählt aus.` : t`Pfeiltasten wechseln die Seite.`}` }, part.pages.map((page, n) => renderCard(page, index++, list.length, n === 0, width))))),
    !over && button('plus', t`Datei anfügen`, pickFiles, { class: 'dazu', title: t`Datei anfügen (${keyOf('O')})` }), !over && deviceButton(t`Vom iPhone`, { class: 'dazu' }),
  ])
  root.classList.toggle('eine-datei', oneFile())
  root.scrollTop = scroll
  markHere()
  const ids = list.map((p) => p.id), old = [...shown]
  const gap = old.slice(0, old.indexOf(here)).filter((id) => ids.includes(id)).length // Seite weg: weiter geht es an der Lücke
  rove(state.open ?? (ids.includes(here) ? here : ids[Math.min(gap, ids.length - 1)]))
  const paper = cards.get(here).querySelector('.papier')
  if (hadFocus && !root.contains(document.activeElement)) paper.focus({ preventScroll: true })
  if (over && (!wasOverview || document.activeElement.matches('.karte :focus-visible'))) paper.scrollIntoView({ block: 'nearest' })
  if (over === wasOverview && !still) animate(before)
  shown = new Set(ids)
  wasOverview = over
}

new ResizeObserver(() => {
  if (wasOverview && isOverview() && pages().length && cardWidth() !== lastWidth) renderRegister(true)
}).observe(root)

/** Seiten gleiten an ihren neuen Platz. */
function animate(before) {
  if (calm()) return
  for (const el of root.querySelectorAll('.karte')) {
    const old = before.get(el.dataset.id), rect = el.getBoundingClientRect()
    if (rect.top > innerHeight || rect.bottom < 0 || !old || !shown.has(el.dataset.id)) continue
    if (Math.abs(old.left - rect.left) < 1 && Math.abs(old.top - rect.top) < 1) continue
    el.animate([{ transform: `translate(${old.left - rect.left}px,${old.top - rect.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' })
  }
}

/** Wo die Seiten in der Übersicht liegen, soweit sie zu sehen sind: id → {x, y, w}, x und y sind die Mitte. */
export function cardPlaces() {
  const found = new Map()
  for (const [id, el] of cards) {
    const r = el.isConnected && el.querySelector('.papier').getBoundingClientRect()
    if (r && r.width && r.bottom > 0 && r.top < innerHeight) found.set(id, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width })
  }
  return found
}
/** Die Seiten fliegen nacheinander an ihren Platz. `from(id, i)` liefert {x, y, w, turn}, woher sie kommen, oder nichts. */
export function landCards(from) {
  if (calm()) return
  let late = 0
  for (const [i, { id }] of pages().entries()) for (const paper of [cards.get(id).querySelector('.papier'), $(`#mappe [data-id="${id}"]`)]) {
    const r = paper?.getBoundingClientRect(), place = from(id, i)
    if (!place || !r?.width || r.top > innerHeight || r.bottom < 0) continue
    paper.animate([{ transform: `translate(${place.x - r.left - r.width / 2}px, ${place.y - r.top - r.height / 2}px) rotate(${place.turn ?? 0}deg) scale(${place.w / r.width})`, zIndex: 40 - i }, { transform: 'none' }],
      { duration: 780, delay: Math.min(late++ * 26, 420), easing: 'cubic-bezier(.22,1.12,.32,1)', fill: 'backwards' })
  }
}

function toggle(id) {
  if (isLocked()) return // Auswählen dient nur dem Ändern
  state.tool = null // im „Karussell“ macht das Werkzeug den Knöpfen für die Auswahl Platz
  state.selected.has(id) ? state.selected.delete(id) : state.selected.add(id)
  changed()
}
let lastDrag = 0
function clickPage(e, id) {
  if (Date.now() - lastDrag < 200) return
  if (isOverview()) {
    if (state.hand?.data) return dropHand(e, id)
    if (state.writes) { const at = pointOn(e, id); openEditor(id); return writeAt(...at) }
    if (e.metaKey || e.ctrlKey || e.shiftKey || state.selected.size) return toggle(id)
  }
  openEditor(id)
}

/** Angeklickte Stelle auf einer Karte, per Tastatur die Mitte. */
function pointOn(e, id) {
  if (e.detail === 0) return [0.5, 0.5]
  const r = cards.get(id).querySelector('.papier').getBoundingClientRect()
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
}
/** Stempel aus der Hand auf eine Seite der Übersicht setzen und zum Feinjustieren aufschlagen. */
function dropHand(e, id) {
  const item = placeImage(state.hand, facts.get(id), ...pointOn(e, id))
  state.hand = null
  commit({ parts: updatePage(state.parts, id, (p) => ({ items: [...p.items, item] })) })
  openEditor(id, item.id)
}

// ---------- Tastatur ----------

addEventListener('keydown', (e) => {
  if (e.defaultPrevented || $('#frage').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.nodeName)) return
  const focused = e.target.closest?.('.karte')?.dataset.id
  if (e.key === 'Delete' || e.key === 'Backspace') return remove(state.selected.size ? new Set(state.selected) : new Set(focused ? [focused] : []))
  if (!focused || e.metaKey || e.ctrlKey) return
  const over = isOverview(), list = pages(), at = list.findIndex((p) => p.id === focused)
  if (e.key === ' ' && over && e.target.classList.contains('papier')) { e.preventDefault(); return toggle(focused) }
  const step = { ArrowLeft: -1, ArrowRight: 1, ...(!over && { ArrowUp: -1, ArrowDown: 1 }) }[e.key]
  const next = step ? list[at + step]?.id : { ArrowUp: () => across(focused, -1), ArrowDown: () => across(focused, 1), Home: () => list[0].id, End: () => list.at(-1).id }[e.key]?.()
  if (step || next) e.preventDefault()
  if (e.altKey) return step && shift(new Set([focused]), step)
  if (!next) return
  // Von der Schere geht es zur nächsten Schere, vom Häkchen zum nächsten Häkchen.
  const kind = ['schere', 'haken', 'weg'].find((c) => e.target.classList.contains(c)), same = kind && cards.get(next).querySelector(`.${kind}`)
  ;(same && !same.hidden ? same : cards.get(next).querySelector('.papier')).focus()
  if (over) {
    if (!e.shiftKey) return
    state.selected.add(focused).add(next)
    return changed()
  }
  state.open = next
  changed()
  showPage(next)
})

/** Die Seite in der Zeile darüber (-1) oder darunter (1). */
function across(id, step) {
  const middle = (one) => { const r = cards.get(one).querySelector('.papier').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height] }
  const [x, y, tall] = middle(id)
  return pages().map((p) => { const [px, py] = middle(p.id); return { id: p.id, down: (py - y) * step, aside: Math.abs(px - x) } })
    .filter((p) => p.down > tall / 2).sort((a, b) => a.down * 10 + a.aside - b.down * 10 - b.aside)[0]?.id
}

// ---------- Seiten ziehen ----------

function startDrag(e, id) {
  if (e.button || state.hand || isLocked()) return
  const from = { x: e.clientX, y: e.clientY }, column = !isOverview()
  let ghost, target, scroller, edge = 0
  const ids = state.selected.has(id) ? new Set(state.selected) : new Set([id])
  const line = h('div', { class: 'einfuegen' })

  const move = (ev) => {
    if (!ghost) {
      if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return
      ghost = h('div', { class: 'hand-seite' }, cards.get(id).querySelector('.papier').cloneNode(true), ids.size > 1 && h('b', { class: 'zahl' }, ids.size))
      document.body.append(ghost, line)
      for (const one of ids) cards.get(one).classList.add('unterwegs')
      scroller = setInterval(() => { root.scrollTop += edge }, 16)
    }
    const box = root.getBoundingClientRect()
    edge = ev.clientY < box.top + 50 ? -12 : ev.clientY > box.bottom - 50 ? 12 : 0
    ghost.style.transform = `translate(${ev.clientX}px,${ev.clientY}px)`
    target = nearest(ev.clientX, ev.clientY, ids, column)
    if (!target) return
    const r = target.rect, before = target.side === 'before'
    Object.assign(line.style, column
      ? { left: `${r.left - 6}px`, top: `${before ? r.top - 18 : r.bottom + 14}px`, width: `${r.width + 12}px`, height: '4px' }
      : { left: `${before ? r.left - 18 : r.right + 14}px`, top: `${r.top}px`, width: '4px', height: `${r.height}px` })
  }
  const end = (ev) => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
    if (!ghost) return
    clearInterval(scroller)
    ghost.remove()
    line.remove()
    lastDrag = Date.now()
    for (const one of ids) cards.get(one).classList.remove('unterwegs')
    if (ev.type === 'pointerup' && target) commit({ parts: movePages(state.parts, ids, target.id, target.side) })
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
}

function nearest(x, y, skip, column) {
  let best = null
  for (const page of pages()) {
    if (skip.has(page.id)) continue
    const rect = cards.get(page.id).querySelector('.papier').getBoundingClientRect()
    const cx = Math.max(rect.left, Math.min(rect.right, x)), cy = Math.max(rect.top, Math.min(rect.bottom, y))
    const distance = Math.hypot(x - cx, (y - cy) * 3) // die Zeile zählt mehr als die Spalte
    const before = column ? y < rect.top + rect.height / 2 : x < rect.left + rect.width / 2
    if (!best || distance < best.distance) best = { id: page.id, rect, distance, side: before ? 'before' : 'after' }
  }
  return best
}
