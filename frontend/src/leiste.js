import { fitButton, fitTools, scanHere } from './anpassen.js'
import { $, button, h, keyOf, swap } from './dom.js'
import { pickFiles } from './dateien.js'
import { isWriting, taking } from './editor.js'
import { deviceButton } from './geraet.js'
import { libraryState, listOf } from './library.js'
import { allFields, closeTool, fieldView, formular, fromDevice, hint, passwort, properties, readOnly, signatures, stamps, startText } from './panels.js'
import { chosenButtons, cutButtons } from './register.js'
import { sentence } from './satz.js'
import { blankPages, removeBlank } from './seiten.js'
import { onLanguage, t } from './sprache.js'
import { changed, isLocked, state } from './store.js'

// Die schwebende Leiste im „Karussell“: die Werkzeuge oder der Inhalt des geöffneten, darüber der Satz, was gerade zu tun ist.
// Die Inhalte sind dieselben Abschnitte wie im Schreibzeug.

const root = $('#zeug')
const words = h('div', { class: 'spruch', role: 'status' })
const speaker = h('div', { class: 'sprecher' }, words)
const tray = h('div', {
  class: 'werkzeug',
  onkeydown: (e) => { if (e.key === 'Escape' && openTool()) { e.stopPropagation(); close(true) } },
})
const aside = h('div', { class: 'eigenschaften', hidden: true }) // Eigenschaften der Formularfelder, schwebt rechts über den Seiten
let drawn = null, said = null, shown = null // zuletzt Gezeichnetes: Leiste, Satz, Formularfelder
onLanguage(() => { drawn = shown = null })

const openTool = () => {
  if (state.fit) return 'fit'
  if (state.hand?.field || state.order) return 'form'
  return state.hand?.kind ?? (state.tool === 'cut' && state.open ? null : state.tool)
}

export function renderToolbar() {
  if (!tray.isConnected) { root.replaceChildren(speaker, tray, aside); drawn = said = null }
  root.setAttribute('aria-label', t`Werkzeuge`)
  renderWords()
  renderAside()
  const tool = openTool(), chosen = [...state.selected].join()
  const key = [isLocked(), tool, state.hand, state.writes, state.password, state.busy, hint, libraryState(), chosen, !state.open, state.parts, scanHere()]
  if (drawn?.length === key.length && key.every((v, i) => v === drawn[i])) return
  drawn = key
  document.body.classList.toggle('schneidet', tool === 'cut')
  swap(tray, isLocked() ? readOnly() : tool ? [contents[tool](), h('span', { class: 'dehner' }), button('x', t`Werkzeug schließen`, (e) => close(e.detail === 0), { only: true, class: 'zu' })]
    : state.selected.size ? h('section', { class: 'auswahl' }, chosenButtons()) : groups())
}

const contents = {
  sign: () => (hint?.length > 1 ? h('section', {}, h('ol', {}, hint.slice(1).map((step) => h('li', {}, step))), fromDevice('ruhig', t`Noch einmal`)) : signatures()),
  stamp: stamps,
  cut: () => h('section', {}, h('h2', {}, t`Trennen`), h('div', { class: 'paar' }, cutButtons())),
  form: formular,
  lock: passwort,
  fit: fitTools,
}

/** Legt das Werkzeug weg. Mit der Tastatur geht es dort weiter, wo man es geöffnet hat. */
function close(byKeyboard) {
  const tool = openTool()
  closeTool()
  if (byKeyboard) tray.querySelector(`[data-k="werkzeug-${tool}"]`)?.focus()
}

const group = (name, ...knobs) => h('div', { class: 'gruppe', role: 'group', 'aria-label': name }, knobs)
const opens = (tool) => (e) => {
  Object.assign(state, { tool, hand: null, writes: false })
  if (tool === 'cut') state.open = null
  changed()
  if (e.detail === 0) tray.querySelector('section :is(button, input)')?.focus()
}
const groups = () => {
  const blank = blankPages().length, knob = (tool, name, label) => button(name, label, opens(tool), { 'data-k': `werkzeug-${tool}`, title: label })
  return [
    group(t`Seiten`, button('plus', t`Hinzufügen`, pickFiles, { title: t`Datei hinzufügen (${keyOf('O')})` }), deviceButton(t`Vom iPhone`), fitButton(t`Auf A4`, { 'data-k': 'werkzeug-fit' }), knob('cut', 'scissors', t`Trennen`),
      button('fileOff', t`Leere Seiten`, removeBlank, { title: blank ? t`Leere Seiten entfernen (${blank})` : t`Leere Seiten entfernen` })),
    group(t`Auf die Seite setzen`, button('letter', t`Text`, startText, { 'aria-pressed': String(state.writes), title: t`Text schreiben` }),
      knob('sign', 'signature', t`Unterschrift`), knob('stamp', 'stamp', t`Stempel`), knob('form', 'forms', t`Formular`)),
    group(t`Datei`, knob('lock', 'lock', t`Passwort`)),
  ]
}

function renderAside() {
  const view = isLocked() || state.fit ? null : fieldView() ?? (openTool() === 'form' && state.open ? ['all', state.parts] : null)
  if (view && shown && view.length === shown.length && view.every((v, i) => v === shown[i])) return
  if (view?.[0] === 'field' && taking) return
  shown = view
  const content = view && (view[0] === 'all' ? allFields() : properties(...view))
  aside.hidden = !content
  content ? swap(aside, content) : aside.replaceChildren()
}

/** Neuer Satz nur, wenn sich etwas ändert, denn Screenreader lesen ihn vor. */
function renderWords() {
  const tool = openTool(), text = sentence({
    busy: state.busy, locked: isLocked(), order: state.order, writing: isWriting(), writes: state.writes, hand: state.hand && (state.hand.field ? 'field' : state.hand.kind),
    tool, hint: hint?.[0], stock: listOf(tool).length,
  })
  if (text !== said) words.textContent = said = text
}
