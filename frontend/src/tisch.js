import { $, button, emblem, h, keyOf, swap } from './dom.js'
import { isSaved, pickFiles } from './dateien.js'
import { dropFlag, fill, goOn, pickedItem, spotNow, spotState, taking, writingNow } from './editor.js'
import { libraryState, listOf } from './library.js'
import { closeTool, formular, fromDevice, hint, passwort, properties, readOnly, signatures, stamps, startText, waiting } from './panels.js'
import { chosenButtons, cutButtons } from './register.js'
import { sentence } from './satz.js'
import { blankPages, remove, removeBlank } from './seiten.js'
import { changed, facts, isLocked, pages, state } from './store.js'

// Gestaltung „Aufgeräumter Tisch“: unten eine feste Leiste. Links steht neben dem Icon der nächste Schritt, rechts liegen
// die Werkzeuge oder der Inhalt des geöffneten. Die Inhalte sind dieselben Abschnitte wie im Schreibzeug.

const root = $('#zeug')
const words = h('div', { class: 'spruch', role: 'status' })
const speaker = h('div', { class: 'sprecher' }, emblem(), words)
const tray = h('div', {
  class: 'werkzeug',
  onkeydown: (e) => { if (e.key === 'Escape' && openTool()) { e.stopPropagation(); close(true) } },
})
const aside = h('div', { class: 'eigenschaften', hidden: true }) // Eigenschaften eines Formularfelds, schwebt rechts über dem Tisch
let drawn = null, said = null, shown = null // zuletzt Gezeichnetes: Leiste, Satz, Formularfeld

const openTool = () => {
  if (state.hand?.field) return 'form'
  if (waiting()) return 'sign'
  return state.hand?.kind ?? (state.tool === 'cut' && state.open ? null : state.tool)
}

export function renderDesk() {
  if (!tray.isConnected) { root.replaceChildren(speaker, tray, aside); root.setAttribute('aria-label', 'Werkzeuge'); drawn = said = null }
  renderWords()
  renderAside()
  const tool = openTool(), chosen = [...state.selected].join()
  const key = [isLocked(), tool, state.hand, state.writes, state.spot, state.password, state.busy, hint, libraryState(), chosen, !state.open, state.parts]
  if (drawn?.length === key.length && key.every((v, i) => v === drawn[i])) return
  drawn = key
  document.body.classList.toggle('schneidet', tool === 'cut')
  swap(tray, isLocked() ? readOnly() : tool ? [contents[tool](), h('span', { class: 'dehner' }), button('x', 'Werkzeug schließen', (e) => close(e.detail === 0), { only: true, class: 'zu' })]
    : state.selected.size ? h('section', { class: 'auswahl' }, chosenButtons()) : groups())
}

const contents = {
  sign: () => (hint?.length > 1 ? h('section', {}, h('ol', {}, hint.slice(1).map((step) => h('li', {}, step))), fromDevice('ruhig', 'Noch einmal')) : signatures()),
  stamp: stamps,
  cut: () => h('section', {}, h('h2', {}, 'Trennen'), h('div', { class: 'paar' }, cutButtons())),
  form: formular,
  lock: passwort,
}

/** Legt das Werkzeug weg. Mit der Tastatur geht es dort weiter, wo man es geöffnet hat. */
function close(byKeyboard) {
  const tool = openTool()
  closeTool()
  if (byKeyboard) tray.querySelector(`[data-k="werkzeug-${tool}"]`)?.focus()
}

const group = (name, ...knobs) => h('div', { class: 'gruppe', role: 'group', 'aria-label': name }, knobs)
const opens = (tool) => (e) => {
  Object.assign(state, { tool, hand: null, spot: null, writes: false })
  if (tool === 'cut') state.open = null
  changed()
  if (e.detail === 0) tray.querySelector('section :is(button, input)')?.focus()
}
const groups = () => {
  const blank = blankPages().length, knob = (tool, name, label) => button(name, label, opens(tool), { 'data-k': `werkzeug-${tool}`, title: label })
  return [
    group('Seiten', button('plus', 'Hinzufügen', pickFiles, { title: `Datei hinzufügen (${keyOf('O')})` }), knob('cut', 'scissors', 'Trennen'),
      button('fileOff', 'Leere Seiten', removeBlank, { title: blank ? `Leere Seiten entfernen (${blank})` : 'Leere Seiten entfernen' })),
    group('Auf die Seite setzen', button('letter', 'Text', startText, { 'aria-pressed': String(state.writes), title: 'Text schreiben' }),
      knob('sign', 'signature', 'Unterschrift'), knob('stamp', 'stamp', 'Stempel'), knob('form', 'forms', 'Formular')),
    group('Datei', knob('lock', 'lock', 'Passwort')),
  ]
}

function renderAside() {
  const item = pickedItem(), field = item?.type === 'field' ? item : null
  if (field === shown || (field && taking)) return
  shown = field
  aside.hidden = !field
  field ? swap(aside, properties(field)) : aside.replaceChildren()
}

// ---------- Der nächste Schritt ----------

const doing = {
  show: ['Zeig sie mir', goOn],
  fill: ['Ausfüllen', () => fillNow()],
  sign: ['Unterschreiben', () => fillNow()],
  skip: ['Auslassen', () => { const { spot, page } = spotNow(); dropFlag(spot, page.id) }],
  drop: ['Entfernen', () => { const here = blankPages().find((p) => p.id === state.open); here ? remove(new Set([here.id])) : removeBlank() }],
  keep: ['Behalten', () => { for (const p of blankPages()) if (!state.open || p.id === state.open) facts.get(p.id).kept = true; changed() }],
}
const fillNow = () => { const { spot, page } = spotNow(); fill(spot, page.id) }

/** Neuer Satz nur, wenn sich etwas ändert, denn Screenreader lesen ihn vor. */
export function renderWords() {
  if (!state.desk || !words.isConnected) return
  const list = pages(), next = spotNow(), pageOf = (page) => list.indexOf(page) + 1, saved = isSaved(), { left, filled } = spotState()
  const [text, ...names] = sentence({
    busy: state.busy, locked: isLocked(), writing: writingNow(), writes: state.writes, hand: state.hand && (state.hand.field ? 'field' : state.hand.kind),
    tool: openTool(), hint: hint?.[0], waiting: !!waiting(), signs: listOf('sign').length, chosen: state.selected.size, picked: pickedItem()?.type, saved,
    open: list.findIndex((p) => p.id === state.open) + 1, count: list.length, blank: blankPages().filter((p) => !facts.get(p.id).kept).map(pageOf),
    spot: next && { page: pageOf(next.page), name: next.spot.name, sign: next.spot.field === 'sign' }, left, filled,
  })
  const now = [text, ...names].join()
  if (now === said) return
  said = now
  const inside = words.contains(document.activeElement)
  swap(words, h('p', {}, text), names.length > 0 && h('div', {}, names.map((name) => button(null, doing[name][0], doing[name][1], { 'data-k': 'spruch-' + name }))))
  if (inside && !words.contains(document.activeElement)) (words.querySelector('button') ?? tray.querySelector('button'))?.focus() // der gedrückte Knopf ist weg
}
