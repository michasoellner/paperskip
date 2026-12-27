import { fullscreen, isFullscreen } from './backend.js'
import { $, button, icon, keyOf, toast } from './dom.js'
import { finishText, openEditor, otherSize, showPage } from './editor.js'
import { t } from './sprache.js'
import { changed, pages, state } from './store.js'

// Leseansicht: nur die Seite, bildschirmfüllend, ohne Leisten. Sieht in beiden Gestaltungen gleich aus.

let ours = false, entered = false // das Vollbild kommt von hier und ist inzwischen da
const knob = button('full', '', () => toggleReading(), { only: true })
$('#zoom').append(knob)

export function toggleReading() {
  if (state.reading) { stop(); return changed() }
  if (!pages().length || state.busy) return
  finishText()
  if (!state.open) openEditor(pages()[0].id)
  Object.assign(state, { reading: true, hand: null, writes: false })
  otherSize()
  enter()
  changed()
  showPage(state.open)
  $('#mappe').focus({ preventScroll: true, focusVisible: false })
  toast(t`Esc beendet die Leseansicht.`)
  awake()
}
async function enter() {
  entered = false
  ours = !(await isFullscreen())
  if (ours && state.reading) fullscreen(true)
}
function stop() {
  state.reading = false
  awake()
  otherSize()
  if (ours) fullscreen(false)
  ours = false
  $('#meldung').replaceChildren() // der Hinweis auf Esc gilt nicht mehr
}
/** Wer schreiben, unterschreiben oder alle Seiten sehen will, braucht die Leisten wieder. */
export function renderReading() {
  if (state.reading && (!pages().length || !state.open || state.hand || state.writes)) stop()
  document.body.classList.toggle('vollbild', state.reading)
  const label = state.reading ? t`Leseansicht beenden` : t`Leseansicht`
  if (knob.ariaLabel === label) return
  Object.assign(knob, { ariaLabel: label, title: `${label} (${keyOf('L')})` })
  knob.replaceChildren(icon(state.reading ? 'small' : 'full'))
}

// Das Vollbild lässt sich auch am Fenster beenden, dann endet die Leseansicht mit.
addEventListener('resize', async () => {
  if (!ours) return
  if (await isFullscreen()) entered = true
  else if (entered && state.reading) toggleReading()
})

// Esc gehört hier der Oberfläche. Sonst beendete macOS das Vollbild auch, wenn nur die Suche zugehen soll.
addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.reading && !$('#frage').open) e.preventDefault() }, true)

// Ruht die Maus, tritt auch die Leseleiste zurück.
let resting
function awake() {
  document.body.classList.remove('ruht')
  clearTimeout(resting)
  if (state.reading) resting = setTimeout(() => document.body.classList.add('ruht'), 2500)
}
addEventListener('pointermove', () => { if (state.reading) awake() })
