import { setDirty } from './backend.js'
import { allPages } from './table.js'

export const state = {
  parts: [], password: null, // das, was Rückgängig zurückholt
  selected: new Set(), // markierte Seiten auf dem Tisch
  open: null, // aufgeschlagene Seite, null zeigt die Übersicht
  hand: null, // Stempel oder Feldwerkzeug, das auf eine Seite gesetzt werden will
  writes: false, // der nächste Klick auf eine Seite beginnt einen Text
  order: false, // die Reihenfolge der Formularfelder ist zu sehen und lässt sich anklicken
  busy: false,
  reading: false, // Leseansicht: nur die Seite, ohne Leisten
  desk: false, // Werkzeuge in der Leiste unten: Gestaltungen „Aufgeräumter Tisch“ und „Papierflug“
  flight: false, // Gestaltung „Papierflug“
  tool: null, // auf dem Tisch: geöffnetes Werkzeug, 'sign', 'stamp', 'cut', 'form' oder 'lock'
}
/** Dateien: {doc, bytes, password, name, path, stamp, color, signed, office, locked, noPrint, noCopy}. `locked`: schreibgeschützt und nur zum Lesen offen. `bytes` ist immer PDF, `office` die Word- oder Excel-Datei dahinter: {kind, bytes, spots, items} */
export const sources = {}
/** Unveränderliches je Seite: {page, width, height, widgets, blank, thumb, number}, dazu `words` (Text, erst wenn ihn jemand liest oder sucht) und `kept` (leere Seite soll offen bleiben) */
export const facts = new Map()

let past = [], future = [], saved = {}, listener = () => {}, ready = () => {}, refuse = () => {}
const snapshot = () => ({ parts: state.parts, password: state.password })
export const isDirty = () => state.parts.length > 0 && (state.parts !== saved.parts || state.password !== saved.password)

export const onChange = (fn) => { listener = fn }
/** Die Vorschau einer einzelnen Seite ist da. Das zeichnet nur diese Seite neu, nicht alles. */
export const onReady = (fn) => { ready = fn }
/** Eine Änderung an einem schreibgeschützten PDF wurde abgewiesen. */
export const onRefused = (fn) => { refuse = fn }
export const pageKnown = (id) => { if (pageById(id)) ready(id) }
export const changed = () => { setDirty(isDirty()); listener() }
export const pages = () => allPages(state.parts)
export const pageById = (id) => pages().find((p) => p.id === id)
export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0
export const markSaved = () => { saved = snapshot(); changed() }

/** Schreibgeschützte PDFs liegen immer allein auf dem Tisch, deshalb genügt die erste Seite. */
export const isLocked = () => !!sources[pages()[0]?.src]?.locked

/** Liefert false, wenn das PDF schreibgeschützt ist. Schließen geht immer. */
export function commit(change) {
  if (isLocked() && change.parts?.length !== 0) { refuse(); return false }
  past = [...past.slice(-99), snapshot()]
  future = []
  apply(change)
  return true
}
export function undo() {
  if (!past.length) return
  future.push(snapshot())
  apply(past.pop())
}
export function redo() {
  if (!future.length) return
  past.push(snapshot())
  apply(future.pop())
}
function apply(change) {
  const before = pages(), at = before.findIndex((p) => p.id === state.open)
  Object.assign(state, change)
  const list = pages(), alive = new Set(list.map((p) => p.id))
  state.selected = new Set([...state.selected].filter((id) => alive.has(id)))
  // Ist die aufgeschlagene Seite weg, kommt ihre Nachbarin. Eine frisch geöffnete Datei liegt gleich aufgeschlagen da, auf dem aufgeräumten Tisch nur, wenn sie eine einzige Seite hat.
  if (!alive.has(state.open)) state.open = (at >= 0 && list[Math.min(at, list.length - 1)]?.id) || (!before.length && (!state.desk || state.flight || list.length === 1) && list[0]?.id) || null
  changed()
}

export const officeKind = (name) => ({ doc: 'word', xls: 'excel' })[/\.(doc|xls)[xm]$/i.exec(name)?.[1].toLowerCase()]
export const base = (name) => name.replace(/\.(pdf|(doc|xls)[xm])$/i, '')
export function titleOf(part) {
  if (part.title) return part.title
  const source = sources[part.pages[0].src]
  // „Vertrag Teil 2“ nur, wenn mehrere Teile mit derselben Datei beginnen
  const alike = state.parts.filter((p) => sources[p.pages[0].src].name === source.name)
  return alike.length > 1 ? `${base(source.name)} Teil ${alike.indexOf(part) + 1}` : base(source.name)
}
/** Vorschlag für eine neue Datei neben dem Original. */
export function newNameOf(part, ext = 'pdf') {
  const { office } = sources[part.pages[0].src]
  if (part.title || (office && ext === 'pdf')) return titleOf(part)
  return `${titleOf(part)} ${office ? 'unterschrieben' : 'bearbeitet'}`
}

/** Unterschriften, Stempel und Texte [{item, page}] für die Word- oder Excel-Datei selbst. Null, sobald eine Änderung nur als PDF geht. */
export function marksOf(part) {
  const { src } = part.pages[0], { office } = sources[src]
  if (!office || state.password || part.pages.length !== office.spots.length) return null
  const marks = []
  for (const [i, { src: from, index, items }] of part.pages.entries()) {
    const added = items.filter((item) => !office.items[i].includes(item))
    if (from !== src || index !== i || items.length !== added.length + office.items[i].length || added.some((item) => item.type === 'field')) return null
    marks.push(...added.map((item) => ({ item, page: i })))
  }
  return marks
}

let target = null // zuletzt gesicherte Datei: {part, title, path}
/** Die Datei, die „Sichern“ überschreiben kann. `chosen`: Dafür hat sich der Benutzer schon entschieden. */
export function fileOf(part) {
  const { path, stamp, office } = sources[part.pages[0].src], marks = marksOf(part)
  if (target?.part === part.id && target.title === part.title && (marks || !officeKind(target.path))) return { path: target.path, stamp: target.stamp, chosen: true }
  return path && (!office || marks?.length) ? { path, stamp, chosen: false } : null
}
export function setFile(part, path, stamp) {
  target = { part: part.id, title: part.title, path, stamp }
  for (const source of Object.values(sources)) if (source.path === path) source.stamp = stamp
}
