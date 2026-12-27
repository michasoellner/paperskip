import { cancelFit, fitButton, fitTools, scanHere } from './anpassen.js'
import { isMacApp, startDevice } from './backend.js'
import { unlock } from './dateien.js'
import { $, button, foot, h, keyOf, openSheet, palette, passwordField, pickImage, problem, swap, toast } from './dom.js'
import { detectAll, fieldKinds, finishField, inspector, taking, openEditor, pickedGroup, pickedItem, placeCentered, startOrder, writeAt } from './editor.js'
import { openSettings } from './einstellungen.js'
import { alignFields, chosen, fieldsOf, flagRow, fontRows, nextNumber, removeFields, sameHeight, sameWidth, setNextNumber, sortFields, tidyUp } from './felder.js'
import { addEntry, imageOf, importImage, inks, keepEntry, libraryState, listOf, loadImage, removeEntry, trim, turnLeft } from './library.js'
import { renderToolbar } from './leiste.js'
import { changed, commit, isLocked, pageById, pages, state } from './store.js'

// Das Schreibzeug rechts: immer offen, damit die Seite beim Werkzeugwechsel nie ihre Größe ändert.
// Im „Karussell“ liegen dieselben Abschnitte einzeln in der Leiste unten, siehe leiste.js.

const root = $('#zeug')
const unfolded = new Set() // aufgeklappte Abschnitte
let drawn = null // Stand der letzten Zeichnung
let editing = false, scrolled = 0 // Eigenschaften zu sehen, und wohin das Schreibzeug davor gerollt war

export function renderTools() {
  root.hidden = !pages().length
  showNames()
  if (root.hidden) state.tool = null
  if (root.hidden || state.flight) { drawn = null; editing = false }
  if (root.hidden) return
  if (state.flight) return renderToolbar()
  const field = fieldView()
  // Eingaben nicht wegräumen, während sich nur die Seiten ändern.
  const key = isLocked() ? ['nur lesen'] : field ? [...field, state.hand] : [state.hand, state.writes, state.password, state.busy, hint, libraryState(), stylesOf(), scanHere()]
  if (drawn?.length === key.length && key.every((v, i) => v === drawn[i])) return
  drawn = key
  if (field && taking) return
  root.setAttribute('aria-label', state.fit ? 'Scan auf A4' : field ? 'Formularfelder' : 'Schreibzeug')
  if (field && !editing) scrolled = root.scrollTop
  const fresh = !editing && !field && !root.querySelector('.feldtafel') && unfolded.has('formular')
  swap(root, ...(field ? [properties(...field)] : isLocked() ? [readOnly()] : [signatures(), text(), stamps(), scan(), formular(), passwort()].filter(Boolean)))
  if (!!field !== editing) root.scrollTop = field ? 0 : scrolled
  if (fresh) root.querySelector('.feldtafel')?.scrollIntoView({ block: 'nearest' }) // gerade gibt es die ersten Felder
  editing = !!field
}

/** Was die Eigenschaften gerade zeigen: einen Scan, der auf A4 kommt, die Reihenfolge, mehrere markierte Felder oder ein einzelnes. Null: nichts davon. */
export function fieldView() {
  const item = pickedItem(), several = pickedGroup()
  if (state.fit) return ['fit', state.fit, state.busy, pages().length > 1]
  if (state.order) return ['order', pageById(state.open).items, nextNumber(pageById(state.open)), state.open]
  return several ? ['group', several.ids, state.parts] : item?.type === 'field' ? ['field', item] : null
}
export const properties = (view, item) => h('section', { onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); state.fit ? cancelFit() : finishField() } } },
  view === 'fit' ? fitTools() : view === 'order' ? orderPanel(pageById(state.open)) : view === 'group' ? groupPanel(pickedGroup()) : inspector(item))

// ---------- Mehrere Formularfelder und ihre Reihenfolge ----------

const headed = (title) => h('div', { class: 'kopfzeile' }, h('h2', {}, title), button('check', 'Fertig', finishField, { class: 'ruhig' }))
const sizeKnobs = (ids, main) => h('div', { class: 'zu-zweit' },
  button(null, 'Gleich breit', () => sameWidth(ids, main), { class: 'ruhig' }), button(null, 'Gleich hoch', () => sameHeight(ids, main), { class: 'ruhig' }))

const groupPanel = ({ ids, main }) => h('div', { class: 'feldtafel' }, headed(`${ids.size} markiert`),
  ids.size > 1 ? button('align', 'Ausrichten', () => alignFields(ids, main), { class: 'ruhig' }) : h('p', { class: 'hinweis' }, 'Geh mit der Tabulatortaste weiter und nimm mit der Leertaste weitere dazu.'),
  ids.size > 1 && sizeKnobs(ids, main), ...fontRows(ids), flagRow(ids, 'Pflichtfeld', 'required'), flagRow(ids, 'Rahmen zeigen', 'frame'),
  button('trash', 'Felder entfernen', () => { removeFields(ids); root.focus() }, { class: 'gefahr' }))

/** Was sich an den Feldern zeigt, solange keines markiert ist. */
const stylesOf = () => { const list = chosen(); return `${list.length} ${[...new Set(list.map((i) => `${i.size} ${i.font}`))].sort()}` }
/** Ohne Auswahl gilt alles für alle Felder. */
export function allFields() {
  const n = chosen().length
  return n > 1 && h('div', { class: 'feldtafel' }, h('h3', {}, `Alle ${n} Felder`),
    button('align', 'Alles aufräumen', tidyUp, { class: 'ruhig' }), sizeKnobs(null), ...fontRows(null), button('order', 'Reihenfolge', startOrder, { class: 'ruhig' }))
}

function orderPanel(page) {
  const n = fieldsOf(page).length, next = nextNumber(page)
  return h('div', { class: 'feldtafel' }, headed('Reihenfolge'),
    n ? [
      h('p', {}, 'So springt die Tabulatortaste von Feld zu Feld.'),
      h('div', { class: 'zeile', role: 'group', 'aria-label': 'Von selbst sortieren' }, h('span', { class: 'klein' }, 'Von selbst sortieren'),
        button('rows', 'Zeile für Zeile', () => sortFields(page, 'rows'), { class: 'ruhig' }), button('columns', 'Spalte für Spalte', () => sortFields(page, 'columns'), { class: 'ruhig' })),
      h('p', {}, h('strong', {}, 'Oder selbst:'), ' Klick die Felder der Reihe nach an.'),
      h('div', { class: 'zeile' }, h('label', { htmlFor: 'naechste' }, 'Das nächste angeklickte Feld bekommt Nummer'),
        h('input', { id: 'naechste', type: 'number', min: 1, max: n, value: next, onchange: ({ target }) => setNextNumber(page, target.valueAsNumber) })),
    ].flat() : h('p', {}, 'Auf dieser Seite gibt es keine Felder.'))
}

// Im „Karussell“ steht der Satz aus satz.js über der Leiste, Hinweise im Abschnitt entfallen dort.
const say = (message) => !state.flight && h('p', { class: 'hinweis', role: 'status' }, message)
const note = (text, props = {}) => !state.flight && h('p', props, text)
/** Statt der Werkzeuge, solange ein schreibgeschütztes PDF nur zum Lesen offen ist. */
export const readOnly = () => h('section', {}, h('h2', {}, 'Nur zum Lesen'), note('Dieses PDF ist gegen Änderungen geschützt. Mit dem Besitzer-Passwort kannst du es ausfüllen und unterschreiben.'),
  button('lock', 'Bearbeiten …', unlock, { class: 'ruhig' }))
/** Erst worum es geht, dann die Schritte. */
const steps = ([message, ...list]) => h('div', { role: 'status' }, h('p', { class: 'hinweis' }, message), list.length > 0 && h('ol', {}, list.map((one) => h('li', {}, one))))
const fold = (name, title, ...children) => (state.flight ? h('section', {}, h('h2', {}, title), ...children) : h('section', { 'data-kind': name }, h('details', {
  open: unfolded.has(name), ontoggle: ({ target }) => {
    if (target.open && !unfolded.has(name)) target.scrollIntoView({ block: 'nearest' }) // sonst klappt es unterhalb des Fensters auf
    target.open ? unfolded.add(name) : unfolded.delete(name)
    showNames()
  },
}, h('summary', { 'data-k': title }, title), ...children)))
const put = 'Klick jetzt auf die Stelle im Dokument. Esc beendet.'

// ---------- Unterschriften und Stempel ----------

// Je Sorte liegt nur ein Eintrag auf dem Weg der Tabulatortaste, zu den anderen führen die Pfeiltasten.
const near = {}

function shelf(kind, nameOf) {
  const list = listOf(kind)
  if (!list.some((e) => e.id === near[kind])) near[kind] = list[0]?.id
  const rows = list.map((entry, i) => template(entry, nameOf(entry, i), (list[i + 1] ?? list[i - 1])?.id))
  const reach = () => rows.forEach((row, i) => { for (const b of row.children) b.tabIndex = list[i].id === near[kind] ? 0 : -1 })
  reach()
  const at = (e) => rows.findIndex((row) => row.contains(e.target))
  return h('div', {
    class: `vorrat ${kind}`, role: 'group', 'aria-label': `${kind === 'sign' ? 'Unterschriften' : 'Stempel'}. Pfeiltasten wechseln.`,
    onfocusin: (e) => { near[kind] = list[at(e)].id; reach() },
    onkeydown: (e) => {
      const next = { ArrowLeft: at(e) - 1, ArrowUp: at(e) - 1, ArrowRight: at(e) + 1, ArrowDown: at(e) + 1, Home: 0, End: rows.length - 1 }[e.key]
      if (next == null) return
      e.preventDefault()
      rows[next]?.children[[...e.target.parentNode.children].indexOf(e.target)].focus()
    },
  }, rows)
}

function template(entry, name, neighbour) {
  const data = imageOf(entry), held = state.hand?.id === entry.id
  return h('div', { class: `vorlage${entry.text?.length > 14 ? ' lang' : ''}` },
    h('button', { type: 'button', 'data-k': entry.id, 'aria-label': `${name} nehmen`, 'aria-pressed': String(held), onclick: (e) => take(entry, e.detail === 0) }, h('img', { src: data, alt: '' })),
    entry.kind === 'sign' && button('x', `${name} aus der Bibliothek löschen`, async (e) => {
      const byKeyboard = e.detail === 0
      if (held) state.hand = null
      const restore = await removeEntry(entry.id)
      changed()
      if (byKeyboard) (root.querySelector(`[data-k="${neighbour}"]`) ?? root.querySelector(`[data-kind="${entry.kind}"] button`)).focus()
      toast(`${name} gelöscht.`, { label: 'Rückgängig', run: async () => { await restore(); changed() } })
    }, { only: true, class: 'loeschen', 'data-k': `x${entry.id}` }),
    entry.temp && button('save', 'Dauerhaft speichern', (e) => keep(entry.id, e.detail === 0), { class: 'behalten', title: 'Sonst ist die Unterschrift nach dem Beenden weg', 'data-k': `b${entry.id}` }))
}
async function keep(id, byKeyboard) {
  try {
    await keepEntry(id)
    toast('Dauerhaft gespeichert. Die Unterschrift liegt ab jetzt immer bereit.')
  } catch (error) {
    console.error(error)
    problem('Speichern hat nicht geklappt. Bis zum Beenden ist die Unterschrift trotzdem da.')
  }
  changed()
  if (byKeyboard) root.querySelector(`[data-k="${id}"]`)?.focus() // der gedrückte Knopf ist weg
}
export function signatures() {
  const list = listOf('sign'), held = state.hand?.kind === 'sign', look = list.length ? 'breit' : 'ruhig' // die erste Unterschrift ist der nächste Schritt
  return h('section', { 'data-kind': 'sign' }, h('h2', {}, 'Unterschrift'),
    list.length > 0 && shelf('sign', (entry, i) => (list.length > 1 ? `Unterschrift ${i + 1}` : 'Unterschrift')),
    !list.length && note('Einmal anlegen, dann genügt ein Klick.'),
    held && say(put),
    h('div', { class: 'paar' },
      fromDevice(look),
      button('pencil', 'Neu zeichnen', drawPad, { class: look }), ...pickImage('Bild laden als Unterschrift', importFile, { class: look, 'data-k': 'bild-sign' })),
    hint && !state.flight && steps(hint))
}
export const fromDevice = (look, label = 'Neu auf dem iPhone') => isMacApp && button('tablet', label, () => askDevice(), { class: look, title: 'Auf iPhone oder iPad unterschreiben', 'aria-disabled': searching ? 'true' : null })

export function startText(e) {
  state.tool = null
  if (e.detail === 0 && state.open) return writeAt() // per Tastatur gleich losschreiben, verschieben geht danach mit den Pfeilen
  state.writes = !state.writes
  state.hand = null
  changed()
}
const text = () => h('section', { 'data-kind': 'text' }, h('h2', {}, 'Text'),
  button('letter', 'Text schreiben', startText, { class: 'ruhig', 'aria-pressed': String(state.writes) }),
  state.writes && say('Klick dorthin, wo der Text beginnen soll.'))

const scan = () => scanHere() && h('section', { 'data-kind': 'scan' }, h('h2', {}, 'Scan'), fitButton('Auf A4 bringen', { class: 'ruhig' }))

export function stamps() {
  return h('section', { 'data-kind': 'stamp' }, h('h2', {}, 'Stempel'),
    listOf('stamp').length > 0 && shelf('stamp', (entry, i) => `Stempel ${entry.text ?? i + 1}`),
    state.hand?.kind === 'stamp' && say(put),
    !listOf('stamp').length && button('plus', 'Stempel anlegen …', () => openSettings('Stempel'), { class: 'ruhig' }))
}

/** Rat zum Unterschreiben auf dem iPhone: [Satz, ...Schritte] */
export let hint = null
let searching = false
/** Aus dem Finder: Die Zeichenfläche auf iPhone oder iPad gleich mit öffnen. */
export function signNow() {
  askDevice()
}

export const noDevice = ['Gerade ist kein iPhone oder iPad erreichbar. Prüf am Gerät:', 'Es ist entsperrt und liegt in der Nähe.', 'Es hat denselben Apple Account wie dieser Mac.', 'WLAN, Bluetooth und Handoff sind an.']
/** Öffnet auf iPhone oder iPad die Zeichenfläche. Bei mehreren Geräten liegt vorher eine Auswahl am Mauszeiger. */
async function askDevice() {
  if (searching) return
  state.tool = 'sign'
  const tell = (busy, ...message) => { searching = busy; hint = message; renderTools() }
  tell(true, 'Sucht iPhones und iPads in der Nähe …')
  try {
    const started = await startDevice(true)
    tell(false, ...(started ? ['Weiter auf dem iPhone oder iPad:'] : ['So geht es weiter:', 'Gerät auswählen.']),
      'iPhone quer halten, Kamera links.', 'Unterschreiben und auf „Fertig“ tippen.')
  } catch (error) {
    console.error(error)
    tell(false, ...noDevice)
  }
}

/** Die Unterschrift vom Gerät liegt sofort in der Hand. Dauerhaft gespeichert wird sie nur auf Wunsch, sie kann von jemand anderem sein. */
export async function receiveSignature(png) {
  hint = null
  try {
    let data = await importImage(await (await fetch(`data:image/png;base64,${png}`)).blob())
    // Das iPhone liefert die Zeichenfläche immer hochkant. Quer gehalten, Kamera links, läuft der Name darin von oben nach unten.
    const { naturalWidth, naturalHeight } = await loadImage(data)
    if (naturalHeight > naturalWidth * 1.3) data = await turnLeft(data)
    const entry = await addEntry({ kind: 'sign', data, temp: true }), here = pages().length > 0
    here ? await use(entry) : changed()
    toast(`Die Unterschrift ist da. ${here ? 'Klick jetzt auf die Stelle im Dokument.' : 'Öffne ein Dokument, dann liegt sie bereit.'}`, { label: 'Dauerhaft speichern', run: () => keep(entry.id) })
  } catch (error) {
    console.error(error)
    problem('Die Unterschrift kam an, ließ sich aber nicht lesen.')
  }
}

const handOf = async (entry) => {
  const data = imageOf(entry), img = await loadImage(data)
  return { id: entry.id, kind: entry.kind, data, ratio: img.naturalWidth / img.naturalHeight, points: entry.kind === 'sign' ? 150 : 130 }
}
/** Nimmt einen Eintrag in die Hand. Per Tastatur kommt er gleich mitten auf die Seite. */
async function use(entry, byKeyboard) {
  const hand = await handOf(entry)
  hint = state.tool = null
  state.writes = false
  if (byKeyboard && state.open) { state.hand = null; return placeCentered(hand) }
  state.hand = hand
  changed()
}
function take(entry, byKeyboard) {
  if (state.hand?.id !== entry.id) return use(entry, byKeyboard)
  state.hand = null
  changed()
}

async function store(entry) {
  hint = null
  try {
    await addEntry(entry)
  } catch (error) {
    console.error(error)
    problem('Hinterlegen hat nicht geklappt. Bis zum Beenden ist es trotzdem da.')
  }
  changed()
}
async function importFile(file) {
  try { await store({ kind: 'sign', data: await importImage(file) }) } catch (error) { problem(error.message) }
}

function drawPad() {
  const canvas = h('canvas', { width: 1040, height: 360, class: 'zeichenflaeche', tabIndex: 0, role: 'img', 'aria-label': 'Hier unterschreiben' })
  const note = h('p', { role: 'status' }, 'Hier unterschreiben, mit Maus, Trackpad oder Stift.')
  const ctx = canvas.getContext('2d')
  let color = inks.Blau, strokes = [], current = null
  const paint = () => {
    note.hidden = strokes.length > 0
    back.disabled = !strokes.length
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const s of strokes) {
      if (s.length === 1) { ctx.beginPath(); ctx.arc(s[0].x, s[0].y, 4, 0, 7); ctx.fill(); continue }
      for (let i = 1; i < s.length; i++) { // schnell = dünn, langsam = satt, wie ein Füller
        const a = s[i - 1], b = s[i], before = s[i - 2] ?? a
        ctx.lineWidth = (a.width + b.width) / 2
        ctx.beginPath()
        ctx.moveTo((before.x + a.x) / 2, (before.y + a.y) / 2)
        ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
        ctx.stroke()
      }
    }
  }
  const point = (e) => {
    const r = canvas.getBoundingClientRect()
    const p = { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height, t: e.timeStamp, width: 7 }
    const last = current?.at(-1)
    if (last) {
      const speed = Math.hypot(p.x - last.x, p.y - last.y) / Math.max(1, p.t - last.t)
      p.width = last.width * 0.7 + Math.max(3, 9 - speed * 1.4) * 0.3
    }
    return p
  }
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); strokes.push(current = []); current.push(point(e)); paint() })
  canvas.addEventListener('pointermove', (e) => { if (!current) return; const all = e.getCoalescedEvents?.(); for (const c of all?.length ? all : [e]) current.push(point(c)); paint() })
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { current = null })
  const backOne = () => { strokes.pop(); paint(); if (!strokes.length) canvas.focus() }
  const back = button('undo', 'Letzten Strich zurücknehmen', backOne, { only: true, title: `Letzten Strich zurücknehmen (${keyOf('Z')})` })
  const sheet = openSheet('Unterschrift zeichnen', h('div', { class: 'unterlage' }, canvas, note),
    h('div', { class: 'knopfreihe' }, palette('Tinte', inks, color, (value) => { color = value; paint() }), h('span', { class: 'dehner' }), back),
    foot('Abbrechen', button(null, 'Hinterlegen', () => {
      if (!strokes.length) { note.textContent = 'Noch leer. Erst hier unterschreiben, dann hinterlegen.'; note.className = 'fehler'; return canvas.focus() }
      sheet.close()
      store({ kind: 'sign', data: trim(canvas).toDataURL('image/png') })
    }, { class: 'haupt' })))
  sheet.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); backOne() } }
  sheet.onclose = () => { sheet.onkeydown = null }
  paint()
}

// ---------- Formular ----------

/** Wer Formularfelder einrichtet, sieht in den leeren ihren Namen, in ihrer Schrift und Größe. */
export const showNames = () => document.body.classList.toggle('richtet-ein', state.flight ? state.tool === 'form' || !!state.hand?.field : unfolded.has('formular'))

export function formular() {
  if (state.hand?.field) unfolded.add('formular')
  return fold('formular', 'Ausfüllbar machen',
    state.hand?.field ? say('Auf die Seite klicken oder aufziehen. Esc beendet.') : note('Felder anlegen, die andere am Computer ausfüllen.'),
    h('div', { class: 'paar' },
      button('wand', state.busy || 'Felder erkennen', detectAll, { class: 'ruhig', 'data-k': 'erkennen', 'aria-disabled': state.busy ? 'true' : null }),
      ...Object.entries(fieldKinds).map(([field, kind]) => button(kind.icon, kind.label, () => {
        const off = state.hand?.field === field
        if (!state.open) openEditor([...state.selected][0] ?? pages()[0].id)
        state.hand = off ? null : { field }
        state.writes = false
        changed()
      }, { class: 'breit', 'aria-pressed': String(state.hand?.field === field) }))),
    !state.flight && allFields())
}

// ---------- Passwort ----------

export function passwort() {
  const set = state.password
  const [field, input] = passwordField({ id: 'neues-pw', autocomplete: 'new-password', ...(set ? { value: set, readOnly: true } : { required: true }) })
  const warning = h('p', { class: 'hinweis', 'aria-live': 'polite' })
  input.addEventListener('input', () => {
    warning.textContent = /[^\x20-\x7e]/.test(input.value) ? 'Mit Umlauten im Passwort öffnet Apples Vorschau die Datei nicht.' : ''
  })
  const knob = { class: 'ruhig', 'data-k': 'pw-knopf' } // gleicher Name, damit der Fokus beim Wechsel bleibt
  return fold('passwort', 'Passwort',
    h('form', { class: 'gruppe', onsubmit: (e) => { e.preventDefault(); if (set) return; commit({ password: input.value }); toast('Passwort gesetzt. Es gilt ab dem nächsten Sichern.') } },
      h('div', { class: 'zeile' }, h('label', { htmlFor: 'neues-pw' }, 'Passwort zum Öffnen'), field, warning),
      set ? button('x', 'Passwort entfernen', () => { commit({ password: null }); toast('Passwort entfernt. Es gilt ab dem nächsten Sichern.') }, knob)
        : h('button', { type: 'submit', ...knob }, 'Passwort setzen'),
      note('Gut merken: Ohne Passwort bleibt die Datei zu, auch für PaperSkip.', { class: 'klein' })))
}

/** Im „Karussell“: legt das Werkzeug weg, die Leiste zeigt wieder alle. */
export function closeTool() {
  hint = state.tool = state.hand = state.fit = null
  state.writes = state.order = false
  changed()
}
