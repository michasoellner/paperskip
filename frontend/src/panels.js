import { isMacApp, signOnDevice } from './backend.js'
import { unlock } from './dateien.js'
import { $, button, foot, h, keyOf, openSheet, passwordField, problem, swap, toast } from './dom.js'
import { detectAll, fieldKinds, finishField, inspector, taking, openEditor, pickedItem, placeCentered, placeOnSpot, writeAt } from './editor.js'
import { addEntry, colors, imageOf, importImage, inks, libraryState, listOf, loadImage, removeEntry, trim, turnLeft } from './library.js'
import { openSpots } from './stellen.js'
import { renderDesk } from './tisch.js'
import { changed, commit, isLocked, pageById, pages, state } from './store.js'

// Das Schreibzeug rechts: immer offen, damit die Seite beim Werkzeugwechsel nie ihre Größe ändert.
// Auf dem Tisch liegen dieselben Abschnitte einzeln in der Leiste unten, siehe tisch.js.

const root = $('#zeug')
const unfolded = new Set() // aufgeklappte Abschnitte
let drawn = null // Stand der letzten Zeichnung
let editing = false, scrolled = 0 // Eigenschaften zu sehen, und wohin das Schreibzeug davor gerollt war

export function renderTools() {
  root.hidden = !pages().length
  if (root.hidden) state.tool = null
  if (root.hidden || state.desk) { drawn = null; editing = false }
  if (root.hidden) return
  if (state.desk) return renderDesk()
  const item = pickedItem(), field = item?.type === 'field' && item
  // Eingaben nicht wegräumen, während sich nur die Seiten ändern.
  const key = isLocked() ? ['nur lesen'] : field ? [field, state.hand] : [state.hand, state.writes, state.spot, state.password, state.busy, hint, libraryState()]
  if (drawn?.length === key.length && key.every((v, i) => v === drawn[i])) return
  drawn = key
  if (field && taking) return
  root.setAttribute('aria-label', field ? 'Formularfeld' : 'Schreibzeug')
  if (field && !editing) scrolled = root.scrollTop
  swap(root, ...(field ? [properties(field)] : isLocked() ? [readOnly()] : [signatures(), text(), stamps(), formular(), passwort()]))
  if (!!field !== editing) root.scrollTop = field ? 0 : scrolled
  editing = !!field
}

export const properties = (field) => h('section', { onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); finishField() } } }, inspector(field))

// Auf dem Tisch steht der Satz aus satz.js in der Leiste, Hinweise im Abschnitt entfallen dort.
const say = (message) => !state.desk && h('p', { class: 'hinweis', role: 'status' }, message)
const note = (text, props = {}) => !state.desk && h('p', props, text)
/** Statt der Werkzeuge, solange ein schreibgeschütztes PDF nur zum Lesen offen ist. */
export const readOnly = () => h('section', {}, h('h2', {}, 'Nur zum Lesen'), note('Dieses PDF ist gegen Änderungen geschützt. Mit dem Besitzer-Passwort kannst du es ausfüllen und unterschreiben.'),
  button('lock', 'Bearbeiten …', unlock, { class: 'ruhig' }))
/** Erst worum es geht, dann die Schritte. */
const steps = ([message, ...list]) => h('div', { role: 'status' }, h('p', { class: 'hinweis' }, message), list.length > 0 && h('ol', {}, list.map((one) => h('li', {}, one))))
const fold = (name, title, ...children) => (state.desk ? h('section', {}, h('h2', {}, title), ...children) : h('section', {}, h('details', {
  open: unfolded.has(name), ontoggle: ({ target }) => {
    if (target.open && !unfolded.has(name)) target.scrollIntoView({ block: 'nearest' }) // sonst klappt es unterhalb des Fensters auf
    target.open ? unfolded.add(name) : unfolded.delete(name)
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
    button('x', `${name} aus der Bibliothek löschen`, async (e) => {
      const byKeyboard = e.detail === 0
      if (held) state.hand = null
      const restore = await removeEntry(entry.id)
      changed()
      if (byKeyboard) (root.querySelector(`[data-k="${neighbour}"]`) ?? root.querySelector(`[data-kind="${entry.kind}"] button`)).focus()
      toast(`${name} gelöscht.`, { label: 'Rückgängig', run: async () => { await restore(); changed() } })
    }, { only: true, class: 'loeschen', 'data-k': `x${entry.id}` }))
}
function imageButton(kind, look) {
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', hidden: true, onchange: () => file.files[0] && importFile(kind, file.files[0]) })
  return [button('photo', 'Bild laden', () => file.click(), { class: look, 'aria-label': `Bild laden als ${kind === 'sign' ? 'Unterschrift' : 'Stempel'}`, 'data-k': `bild-${kind}` }), file]
}

export function signatures() {
  const list = listOf('sign'), held = state.hand?.kind === 'sign', look = list.length ? 'breit' : 'ruhig' // die erste Unterschrift ist der nächste Schritt
  return h('section', { 'data-kind': 'sign' }, h('h2', {}, 'Unterschrift'),
    waiting() && say(list.length ? 'Welche soll hier stehen?' : 'Leg jetzt eine an, sie landet gleich an dieser Stelle.'),
    list.length > 0 && shelf('sign', (entry, i) => (list.length > 1 ? `Unterschrift ${i + 1}` : 'Unterschrift')),
    !list.length && !waiting() && note('Einmal anlegen, dann genügt ein Klick.'),
    held && say(put),
    h('div', { class: 'paar' },
      fromDevice(look),
      button('pencil', 'Neu zeichnen', drawPad, { class: look }), ...imageButton('sign', look)),
    hint && !state.desk && steps(hint))
}
export const fromDevice = (look, label = 'Neu auf dem iPhone') => isMacApp && button('tablet', label, () => askDevice(), { class: look, title: 'Auf iPhone oder iPad unterschreiben', 'aria-disabled': searching ? 'true' : null })

export function startText(e) {
  state.tool = null
  if (e.detail === 0 && state.open) return writeAt() // per Tastatur gleich losschreiben, verschieben geht danach mit den Pfeilen
  state.writes = !state.writes
  state.hand = state.spot = null
  changed()
}
const text = () => h('section', {}, h('h2', {}, 'Text'),
  button('letter', 'Text schreiben', startText, { class: 'ruhig', 'aria-pressed': String(state.writes) }),
  state.writes && say('Klick dorthin, wo der Text beginnen soll.'))

export function stamps() {
  return h('section', { 'data-kind': 'stamp' }, h('h2', {}, 'Stempel'),
    listOf('stamp').length > 0 && shelf('stamp', (entry, i) => `Stempel ${entry.text ?? i + 1}`),
    state.hand?.kind === 'stamp' && say(put),
    h('div', { class: 'paar' }, button('plus', 'Neuer Stempel', textStamp, { class: 'breit' }), ...imageButton('stamp', 'breit')))
}

/** Rat zum Unterschreiben auf dem iPhone: [Satz, ...Schritte] */
export let hint = null
let searching = false
/** Aus dem Finder: Die Zeichenfläche auf iPhone oder iPad gleich mit öffnen. */
export function signNow() {
  askDevice(true)
}

/** macOS zeigt die iPhones und iPads des angemeldeten Apple Accounts zur Auswahl. `direct`: bei nur einem Gerät ohne Auswahl. */
async function askDevice(direct = false) {
  if (searching) return
  state.tool = 'sign'
  const tell = (busy, ...message) => { searching = busy; hint = message; renderTools() }
  tell(true, 'Sucht iPhones und iPads in der Nähe …')
  try {
    const started = await signOnDevice(direct)
    tell(false, ...(started ? ['Weiter auf dem iPhone oder iPad:'] : ['So geht es weiter:', 'Gerät auswählen, dann „Zeichnung hinzufügen“.']),
      'iPhone quer halten, Kamera links.', 'Unterschreiben und auf „Fertig“ tippen.')
  } catch (error) {
    console.error(error)
    tell(false, 'Gerade ist kein iPhone oder iPad erreichbar. Prüf am Gerät:', 'Es ist entsperrt und liegt in der Nähe.', 'Es hat denselben Apple Account wie dieser Mac.', 'WLAN, Bluetooth und Handoff sind an.')
  }
}

/** Die Unterschrift vom Gerät liegt sofort in der Hand. Hinterlegt wird sie nur auf Wunsch, sie kann von jemand anderem sein. */
export async function receiveSignature(png) {
  hint = null
  try {
    let data = await importImage(await (await fetch(`data:image/png;base64,${png}`)).blob())
    // Das iPhone liefert die Zeichenfläche immer hochkant. Quer gehalten, Kamera links, läuft der Name darin von oben nach unten.
    const { naturalWidth, naturalHeight } = await loadImage(data)
    if (naturalHeight > naturalWidth * 1.3) data = await turnLeft(data)
    if (!pages().length) return await store({ kind: 'sign', data })
    const placed = await use({ kind: 'sign', data })
    toast(placed ? 'Die Unterschrift sitzt.' : 'Die Unterschrift ist da. Klick jetzt auf die Stelle im Dokument.',
      { label: 'Auch hinterlegen', run: async () => { if (await store({ kind: 'sign', data })) toast('Hinterlegt.') } })
  } catch (error) {
    console.error(error)
    problem('Die Unterschrift kam an, ließ sich aber nicht lesen.')
  }
}

/** Die Stelle, die gerade auf eine Unterschrift wartet, solange es sie noch gibt. */
export function waiting() {
  const { spot, page } = state.spot ?? {}, at = spot && pageById(page)
  return at && openSpots(at, [spot]).length ? state.spot : null
}
const handOf = async (entry) => {
  const data = imageOf(entry), img = await loadImage(data)
  return { id: entry.id, kind: entry.kind, data, ratio: img.naturalWidth / img.naturalHeight, points: entry.kind === 'sign' ? 150 : 130 }
}
/** Setzt eine Unterschrift auf die wartende Stelle (liefert true), sonst liegt sie in der Hand. */
async function use(entry, byKeyboard) {
  const hand = await handOf(entry), target = entry.kind === 'sign' && waiting()
  hint = state.tool = null
  state.writes = false
  if (target) { placeOnSpot(hand, target.spot, target.page); return true }
  state.spot = null
  if (byKeyboard && state.open) { state.hand = null; placeCentered(hand); return true }
  state.hand = hand
  changed()
}
function take(entry, byKeyboard) {
  if (state.hand?.id !== entry.id) return use(entry, byKeyboard)
  state.hand = null
  changed()
}

/** Klick auf „Hier unterschreiben“: Bei genau einer Unterschrift sitzt sie sofort, sonst ist rechts die Wahl. */
export async function signHere(spot, page) {
  const list = listOf('sign')
  state.spot = { spot, page }
  if (list.length === 1) return use(list[0])
  state.hand = null
  state.writes = false
  changed()
  root.querySelector('section button')?.focus()
}

async function store(entry) {
  let stored = false
  hint = null
  try {
    await addEntry(entry)
    stored = true
  } catch (error) {
    console.error(error)
    problem('Hinterlegen hat nicht geklappt. Bis zum Beenden ist es trotzdem da.')
  }
  if (entry.kind === 'sign' && waiting()) await use(listOf('sign')[0])
  else changed()
  return stored
}
async function importFile(kind, file) {
  try { await store({ kind, data: await importImage(file) }) } catch (error) { problem(error.message) }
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

/** Farben zum Auswählen, immer mit Namen. */
const palette = (label, list, chosen, pick) => h('div', { class: 'farben', role: 'radiogroup', 'aria-label': label }, Object.entries(list).map(([name, value]) => h('label', { class: 'farbe' },
  h('input', { type: 'radio', name: 'farbe', checked: value === chosen, onchange: () => pick(value) }), h('i', { style: `background:${value}` }), name)))

function textStamp() {
  const entry = { kind: 'stamp', text: '', color: colors.Rot, date: false }
  const img = h('img', { alt: 'Vorschau des Stempels' })
  const update = () => { img.src = imageOf({ ...entry, text: entry.text || 'Text' }) }
  update()
  const input = h('input', { id: 'stempeltext', maxLength: 40, required: true, placeholder: 'z. B. Geprüft', oninput: () => { entry.text = input.value.trim(); update() } })
  const sheet = openSheet('Neuer Stempel', h('div', { class: 'vorschau' }, img),
    h('form', { onsubmit: (e) => { e.preventDefault(); if (entry.text) { sheet.close(); store(entry) } } },
      h('label', { htmlFor: 'stempeltext' }, 'Stempeltext'), input,
      palette('Farbe', colors, entry.color, (value) => { entry.color = value; update() }),
      h('label', { class: 'schalter' }, h('input', { type: 'checkbox', onchange: (e) => { entry.date = e.target.checked; update() } }), h('span', {}, 'mit Tagesdatum')),
      foot('Abbrechen', h('button', { type: 'submit', class: 'haupt' }, 'Hinterlegen'))))
  input.focus()
}

// ---------- Formular ----------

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
        state.spot = null
        state.writes = false
        changed()
      }, { class: 'breit', 'aria-pressed': String(state.hand?.field === field) }))))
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

/** Auf dem Tisch: legt das Werkzeug weg, die Leiste zeigt wieder alle. */
export function closeTool() {
  hint = state.tool = state.hand = state.spot = null
  state.writes = false
  changed()
}
