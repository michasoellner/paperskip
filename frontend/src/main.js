import { isMacApp, onCommand, onFiles, onOpened, onPages, onSignature, onSignRequest, setMenu } from './backend.js'
import { $, button, emblem, h, keyOf, slogan, toast } from './dom.js'
import { addFiles, goHome, mail, openFromSystem, pickFiles, print, save, signFile, unlock } from './dateien.js'
import { finishField, land, pageReady, places, pickAllFields, pickedItem, renderEditor, unpick } from './editor.js'
import { openIntro } from './einfuehrung.js'
import { openFlight, pileSpot, wake } from './flug.js'
import { addFromDevice, deviceButton, receivePages } from './geraet.js'
import { openSettings } from './einstellungen.js'
import { renderOutline } from './inhalt.js'
import { renderReading, toggleReading } from './leseansicht.js'
import { closeSearch, openSearch, searchAgain, selectPage } from './lesen.js'
import { renderHead } from './kopf.js'
import { closeTool, receiveSignature, renderTools } from './panels.js'
import { cardPlaces, cardReady, landCards, renderRegister } from './register.js'
import { recentBox, showRecent } from './zuletzt.js'
import { changed, facts, isLocked, onChange, onReady, onRefused, pages, redo, state, undo } from './store.js'

// ---------- Dateien ablegen ----------

addEventListener('dragover', (e) => {
  e.preventDefault()
  if ([...e.dataTransfer.types].includes('Files')) document.body.classList.add('datei-drueber')
})
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('datei-drueber') })
const nativeDrop = onFiles(addFiles)
addEventListener('drop', (e) => {
  e.preventDefault()
  document.body.classList.remove('datei-drueber')
  if (!nativeDrop) addFiles([...e.dataTransfer.files])
})

// ---------- Startseite ----------

function renderWelcome() {
  const start = $('#start'), was = start.hidden
  start.hidden = pages().length > 0
  if (start.hidden) return
  const look = state.flight ? 'flug' : 'schlicht', other = start.dataset.look !== look
  if (state.flight && (was || other)) openFlight()
  if (other) start.dataset.look = look
  if (was || other) showRecent()
  if (state.flight) return wake()
  if (other) start.replaceChildren(h('div', { class: 'willkommen' }, emblem(), slogan(),
    h('h1', {}, 'Leg deine PDFs hier ab'),
    h('p', {}, 'Zusammenfügen, trennen, ausfüllbar machen, stempeln, unterschreiben. Word und Excel gehen auch.'),
    h('div', { class: 'knopfreihe' }, button('plus', 'Dateien auswählen', pickFiles, { class: 'haupt', title: `Dateien auswählen (${keyOf('O')})` }), deviceButton('Foto oder Scan vom iPhone')),
    h('p', { class: 'klein' }, 'Alles bleibt auf diesem Computer.'), recentBox))
}

// ---------- Größe der Oberfläche ----------

const sizes = [0.9, 1, 1.15, 1.3, 1.5, 1.75, 2]
let size = sizes.includes(+localStorage.groesse) ? +localStorage.groesse : 1
function fitWindow() {
  document.documentElement.style.fontSize = `${size * 100}%`
  document.body.classList.toggle('eng', innerWidth / size < 1080)
  document.body.classList.toggle('schmal', innerWidth / size < 620)
}
function resizeText(step) {
  size = step ? sizes[Math.max(0, Math.min(sizes.length - 1, sizes.indexOf(size) + step))] : 1
  localStorage.groesse = size
  fitWindow()
  changed()
}
addEventListener('resize', () => { const was = document.body.className; fitWindow(); if (document.body.className !== was) changed() })

// ---------- Befehle aus Tastatur und Menü „Ablage“ ----------

const commands = { open: pickFiles, device: addFromDevice, close: goHome, save: () => save(), saveAs: () => save(true), mail, print, find: openSearch, read: toggleReading, settings: openSettings }
function run(command) {
  if ($('#frage').open) return
  if (document.activeElement.matches('input, textarea')) document.activeElement.blur() // übernimmt, was gerade getippt wird
  commands[command]()
}
onCommand(run)

const menuState = () => { const free = !state.busy && !$('#frage').open; setMenu(free, free && pages().length > 0) }
new MutationObserver(menuState).observe($('#frage'), { attributeFilter: ['open'] })

// ---------- Tastatur ----------

addEventListener('keydown', (e) => {
  if ($('#frage').open) return
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.nodeName) && e.target.type !== 'checkbox'
  const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
  const does = (fn) => { e.preventDefault(); fn() }
  const command = mod && (key === 's' && e.shiftKey ? 'saveAs' : { o: 'open', w: 'close', s: 'save', p: 'print', f: 'find', l: 'read', ',': 'settings' }[key])
  if (command) return does(() => run(command))
  if (mod && (key === '+' || key === '=')) return does(() => resizeText(1))
  if (mod && key === '-') return does(() => resizeText(-1))
  if (mod && key === '0') return does(() => resizeText(0))
  if (mod && key === 'g') return does(() => searchAgain(e.shiftKey ? -1 : 1))
  if (typing) return
  if (mod && key === 'a' && state.open) return does(pickedItem()?.type === 'field' ? pickAllFields : selectPage)
  if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) return does(redo)
  if (mod && key === 'z') return does(undo)
  if (mod && key === 'a' && !state.open && !isLocked()) return does(() => { state.selected = new Set(pages().map((p) => p.id)); changed() })
  if (key !== 'escape') return
  if (state.hand || state.writes) { state.hand = null; state.writes = false; return changed() }
  if (state.order) return finishField()
  if (unpick()) return
  if (state.tool) return closeTool()
  if (closeSearch()) return
  if (state.reading) return toggleReading()
  if (!state.selected.size) return
  state.selected.clear()
  changed()
})
$('.sprung').addEventListener('click', () => $('#zeug').focus())

// ---------- Stempel in der Hand ----------

const ghost = h('img', { id: 'zeiger-stempel', alt: '', hidden: true })
document.body.append(ghost)
addEventListener('pointermove', (e) => {
  ghost.hidden = !state.hand?.data
  if (ghost.hidden) return
  const paper = e.target.closest?.(state.open ? '.grossblatt' : '.papier'), id = paper?.closest('[data-id]').dataset.id
  if (ghost.src !== state.hand.data) ghost.src = state.hand.data
  ghost.style.width = `${state.hand.points * (id ? paper.getBoundingClientRect().width / facts.get(id).width : 0.5)}px`
  ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%) rotate(${paper ? 0 : -5}deg)`
})

// ---------- Start ----------

let view = null // was gerade zu sehen ist: 'start', 'alle' oder 'seite'
onChange(() => {
  const any = pages().length > 0, body = document.body.classList, next = !any ? 'start' : state.open ? 'seite' : 'alle'
  const from = state.flight && view && next !== view && { start: null, alle: cardPlaces, seite: places }[view]?.() // bevor die Ansicht wechselt
  renderReading()
  body.toggle('flug', state.flight)
  body.toggle('tisch', state.desk && !state.reading)
  if (any) body.remove('auf-tinte')
  body.toggle('leerer-tisch', !any)
  $('.sprung').hidden = !any || state.reading
  $('.sprung').textContent = state.desk ? 'Zu den Werkzeugen' : 'Zum Schreibzeug'
  body.toggle('uebersicht', any && !state.open)
  body.toggle('traegt', !!state.hand?.data)
  body.toggle('zeichnet', !!state.hand?.field)
  body.toggle('schreibt', state.writes)
  body.toggle('beschaeftigt', !!state.busy)
  body.toggle('nur-lesen', isLocked())
  if (!state.hand) ghost.hidden = true
  menuState()
  renderWelcome()
  renderHead()
  renderRegister()
  renderOutline()
  renderEditor()
  renderTools()
  if (state.flight && view && next !== view) {
    const come = view === 'start' ? (id, i) => pileSpot(i) : (id) => from?.get(id)
    if (next === 'seite') land(come)
    if (next === 'alle') landCards(come)
  }
  view = next
})
onReady((id) => { cardReady(id); pageReady(id) })
onRefused(() => toast('Dieses PDF ist gegen Änderungen geschützt.', { label: 'Bearbeiten …', run: unlock }))
if (isMacApp) document.body.classList.add('mac')
fitWindow()
onSignature(receiveSignature)
onPages(receivePages)
if (!localStorage.eingefuehrt) openIntro()
onSignRequest(signFile)
onOpened(openFromSystem)
changed()
