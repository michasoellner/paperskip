import plus from '../node_modules/@tabler/icons/icons/outline/plus.svg?raw'
import scissors from '../node_modules/@tabler/icons/icons/outline/scissors.svg?raw'
import fileOff from '../node_modules/@tabler/icons/icons/outline/file-off.svg?raw'
import forms from '../node_modules/@tabler/icons/icons/outline/forms.svg?raw'
import signature from '../node_modules/@tabler/icons/icons/outline/signature.svg?raw'
import stamp from '../node_modules/@tabler/icons/icons/outline/rubber-stamp.svg?raw'
import lock from '../node_modules/@tabler/icons/icons/outline/lock.svg?raw'
import x from '../node_modules/@tabler/icons/icons/outline/x.svg?raw'
import check from '../node_modules/@tabler/icons/icons/outline/check.svg?raw'
import undo from '../node_modules/@tabler/icons/icons/outline/arrow-back-up.svg?raw'
import redo from '../node_modules/@tabler/icons/icons/outline/arrow-forward-up.svg?raw'
import left from '../node_modules/@tabler/icons/icons/outline/chevron-left.svg?raw'
import right from '../node_modules/@tabler/icons/icons/outline/chevron-right.svg?raw'
import zoomIn from '../node_modules/@tabler/icons/icons/outline/zoom-in.svg?raw'
import zoomOut from '../node_modules/@tabler/icons/icons/outline/zoom-out.svg?raw'
import trash from '../node_modules/@tabler/icons/icons/outline/trash.svg?raw'
import wand from '../node_modules/@tabler/icons/icons/outline/wand.svg?raw'
import text from '../node_modules/@tabler/icons/icons/outline/cursor-text.svg?raw'
import checkbox from '../node_modules/@tabler/icons/icons/outline/checkbox.svg?raw'
import select from '../node_modules/@tabler/icons/icons/outline/select.svg?raw'
import photo from '../node_modules/@tabler/icons/icons/outline/photo-plus.svg?raw'
import pencil from '../node_modules/@tabler/icons/icons/outline/pencil.svg?raw'
import typography from '../node_modules/@tabler/icons/icons/outline/typography.svg?raw'
import letter from '../node_modules/@tabler/icons/icons/outline/letter-t.svg?raw'
import copy from '../node_modules/@tabler/icons/icons/outline/copy.svg?raw'
import grid from '../node_modules/@tabler/icons/icons/outline/layout-grid.svg?raw'
import link from '../node_modules/@tabler/icons/icons/outline/link.svg?raw'
import eye from '../node_modules/@tabler/icons/icons/outline/eye.svg?raw'
import home from '../node_modules/@tabler/icons/icons/outline/home.svg?raw'
import print from '../node_modules/@tabler/icons/icons/outline/printer.svg?raw'
import mail from '../node_modules/@tabler/icons/icons/outline/mail.svg?raw'
import down from '../node_modules/@tabler/icons/icons/outline/chevron-down.svg?raw'
import rotate from '../node_modules/@tabler/icons/icons/outline/rotate.svg?raw'
import minus from '../node_modules/@tabler/icons/icons/outline/minus.svg?raw'
import up from '../node_modules/@tabler/icons/icons/outline/chevron-up.svg?raw'
import tools from '../node_modules/@tabler/icons/icons/outline/writing.svg?raw'
import settings from '../node_modules/@tabler/icons/icons/outline/settings.svg?raw'
import sign from '../../PaperSkip.svg'
import search from '../node_modules/@tabler/icons/icons/outline/search.svg?raw'
import wide from '../node_modules/@tabler/icons/icons/outline/arrow-autofit-width.svg?raw'
import look from '../node_modules/@tabler/icons/icons/outline/palette.svg?raw'
import file from '../node_modules/@tabler/icons/icons/outline/file-check.svg?raw'
import help from '../node_modules/@tabler/icons/icons/outline/help-circle.svg?raw'
import history from '../node_modules/@tabler/icons/icons/outline/history.svg?raw'
import info from '../node_modules/@tabler/icons/icons/outline/info-circle.svg?raw'
import tablet from '../node_modules/@tabler/icons/icons/outline/device-ipad.svg?raw'
import save from '../node_modules/@tabler/icons/icons/outline/device-floppy.svg?raw'
import camera from '../node_modules/@tabler/icons/icons/outline/camera.svg?raw'
import list from '../node_modules/@tabler/icons/icons/outline/list-tree.svg?raw'
import full from '../node_modules/@tabler/icons/icons/outline/maximize.svg?raw'
import small from '../node_modules/@tabler/icons/icons/outline/minimize.svg?raw'
import align from '../node_modules/@tabler/icons/icons/outline/layout-align-left.svg?raw'
import order from '../node_modules/@tabler/icons/icons/outline/list-numbers.svg?raw'
import rows from '../node_modules/@tabler/icons/icons/outline/layout-rows.svg?raw'
import fit from '../node_modules/@tabler/icons/icons/outline/arrows-maximize.svg?raw'
import columns from '../node_modules/@tabler/icons/icons/outline/layout-columns.svg?raw'
import language from '../node_modules/@tabler/icons/icons/outline/language.svg?raw'
import { fromRight, onLanguage, t } from './sprache.js'

const icons = {
  plus, scissors, fileOff, forms, signature, stamp, lock, x, check, undo, redo, left, right, zoomIn, zoomOut, trash,
  wand, text, checkbox, select, photo, pencil, typography, letter, copy, grid, link, eye,
  home, print, mail, up, down, minus, tablet, rotate, tools, settings, search, wide, look, file, help, history, info, save, camera, list, full, small, align, order, rows, columns, fit, language,
}

export const $ = (selector) => document.querySelector(selector)
/** Tastenkürzel, wie das System sie schreibt. */
export const keyOf = (key, shift) => {
  const keys = /Mac/.test(navigator.userAgent) ? `${shift ? '⇧' : ''}⌘${key}` : `${t`Strg`}+${shift ? `${t`Umschalt`}+` : ''}${key}`
  return fromRight() ? `\u2066${keys}\u2069` : keys // die Tasten bleiben auch im arabischen Satz in ihrer Reihenfolge
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Für alles, was nur einmal gebaut wird: `put` läuft jetzt und nach jedem Wechsel der Sprache. */
export const live = (put) => { put(); onLanguage(put) }

/** Kleiner Elementbauer. Zeichenketten landen immer als Text im DOM, nie als HTML. Beschriftungen als Funktion wechseln mit der Sprache, nur für Elemente, die einmal gebaut werden. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue
    const put = (now) => { if (key in el) el[key] = now; else el.setAttribute(key, now === true ? '' : now) }
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value)
    else if (typeof value === 'function') live(() => put(value()))
    else put(value)
  }
  el.append(...children.flat().filter((c) => c != null && c !== false).map((c) => {
    if (typeof c !== 'function') return c
    const text = new Text()
    live(() => { text.data = c() })
    return text
  }))
  return el
}

export function icon(name) {
  const el = h('span', { class: 'icon', 'aria-hidden': 'true' })
  el.innerHTML = icons[name] // eigene, mitgelieferte SVGs
  return el
}

/** Tauscht den Inhalt aus, ohne dass der Tastaturfokus verloren geht: Er kehrt zum gleichnamigen Element zurück. */
export function swap(root, ...children) {
  const at = root.contains(document.activeElement) && document.activeElement, k = at && (at.dataset.k ?? at.id)
  root.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false))
  if (k) [...root.querySelectorAll('[data-k], [id]')].find((el) => (el.dataset.k ?? el.id) === k)?.focus({ preventScroll: true })
}

/** Schaltfläche mit Icon; ohne sichtbare Beschriftung wird `label` zu Name und Hinweis. */
export function button(name, label, onclick, { only = false, class: cls = '', ...rest } = {}) {
  return h('button', {
    type: 'button', class: `${only ? 'nur-icon' : ''} ${cls}`.trim(), onclick, 'data-k': label,
    ...(only ? { 'aria-label': label, title: label } : {}), ...rest,
  }, name && icon(name), !only && h('span', {}, label))
}

/** Farben zum Auswählen, immer mit Namen: {vorgemerkter Name: Farbe} */
export const palette = (label, list, chosen, pick) => h('div', { class: 'farben', role: 'radiogroup', 'aria-label': label }, Object.entries(list).map(([name, value]) => h('label', { class: 'farbe' },
  h('input', { type: 'radio', name: 'farbe', checked: value === chosen, onchange: () => pick(value) }), h('i', { style: `background:${value}` }), t(name))))

/** Knopf, der eine Bilddatei aussuchen lässt. */
export function pickImage(name, onpick, props) {
  const file = h('input', { type: 'file', accept: 'image/*,.heic,.heif,.jxl', hidden: true, onchange: () => { if (file.files[0]) onpick(file.files[0]); file.value = '' } })
  return [button('photo', t`Bild laden`, () => file.click(), { 'aria-label': name, ...props }), file]
}

/** Das Icon des Programms. */
export const emblem = () => h('img', { class: 'zeichen', src: sign, alt: '', draggable: false })
export const slogan = () => h('p', { class: 'slogan', lang: 'en' }, 'Keep it simple. Skip the paper')

let hide
/** Kurze Nachricht mit höchstens einer Aktion. `stay`: bleibt bis zum Schließen, für Fehler und alles, was man wissen muss. */
export function toast(message, action, stay) {
  const box = $('#meldung'), close = () => { clearTimeout(hide); box.replaceChildren() }
  const later = () => { clearTimeout(hide); if (!stay) hide = setTimeout(close, action ? 10000 : 6000) }
  box.replaceChildren(h('div', { class: 'meldung', role: stay ? 'alert' : null, onpointerenter: () => clearTimeout(hide), onpointerleave: later }, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { close(); action.run() } }, action.label),
    button('x', t`Meldung schließen`, close, { only: true })))
  later()
}
export const problem = (message) => toast(message, null, true)

/** Zeigt, was gerade dauert. Der Zähler ist für Screenreader stumm, sonst lesen sie jede Seite vor. */
export function progress(message, count = '') {
  const box = $('#meldung')
  clearTimeout(hide)
  if (!message) return box.querySelector('.laeuft')?.remove()
  const old = box.querySelector('.laeuft')
  if (old?.firstChild.textContent === message) { old.lastChild.textContent = count; return }
  box.replaceChildren(h('div', { class: 'meldung laeuft' }, h('span', {}, message), h('span', { 'aria-hidden': 'true' }, count)))
}

/** Öffnet einen Dialog. Alle nutzen dasselbe Fenster, es ist immer nur einer offen. */
export function openSheet(title, ...children) {
  const dialog = $('#frage')
  dialog.replaceChildren(h('h2', { id: 'frage-titel' }, title), ...children.filter(Boolean))
  if ($('#frage-text')) dialog.setAttribute('aria-describedby', 'frage-text')
  else dialog.removeAttribute('aria-describedby')
  dialog.returnValue = ''
  dialog.onclose = null
  if (!dialog.open) dialog.showModal() // von den Einstellungen geht es ohne Schließen zur Einführung
  return dialog
}

/** Fußzeile jedes Dialogs: links der Weg zurück, rechts die Antworten, ganz außen der Hauptknopf. */
export const foot = (back, ...answers) => h('div', { class: 'knopfreihe' }, button(null, back, () => $('#frage').close('')), h('span', { class: 'dehner' }), ...answers)
const facts = (lines) => h('div', { id: 'frage-text' }, [lines].flat().filter(Boolean).map((line) => h('p', {}, line)))

/** Stellt eine Frage mit einem Knopf je Antwort. Der erste ist der Hauptknopf, `back` der Weg zurück. Liefert die Antwort oder '' bei Abbruch. */
export function choose(title, lines, answers, back = t`Abbrechen`) {
  return new Promise((resolve) => {
    const [main, ...others] = Object.entries(answers).map(([value, label], i) => button(null, label, () => sheet.close(value), { class: i ? '' : 'haupt' }))
    const sheet = openSheet(title, facts(lines), foot(back, ...others, main))
    sheet.onclose = () => resolve(sheet.returnValue)
    main.focus()
  })
}

/** Passwortfeld mit Auge. Liefert [Feld samt Knopf, Eingabe]. */
export function passwordField(props) {
  const input = h('input', { type: 'password', ...props })
  const eye = button('eye', t`Passwort anzeigen`, () => {
    input.type = input.type === 'password' ? 'text' : 'password'
    eye.setAttribute('aria-pressed', String(input.type === 'text'))
  }, { only: true, 'aria-pressed': 'false' })
  return [h('span', { class: 'mit-auge' }, input, eye), input]
}

/** Fragt nach einem Passwort. `tried` ist das falsche vom letzten Mal. Liefert null bei Abbruch. */
export function askPassword(fileName, message, tried) {
  const wrong = tried != null
  return new Promise((resolve) => {
    const [field, input] = passwordField({ id: 'pw', autocomplete: 'off', required: true, value: tried ?? '', ...(wrong && { 'aria-invalid': 'true', 'aria-describedby': 'pw-fehler' }) })
    const sheet = openSheet(t`Passwort für „${fileName}“`, message && facts(message),
      h('form', { method: 'dialog', class: wrong ? 'wackeln' : '', onsubmit: () => { sheet.returnValue = 'ok' } },
        h('div', { class: 'zeile' }, h('label', { htmlFor: 'pw' }, t`Passwort`), field,
          wrong && h('p', { id: 'pw-fehler', class: 'fehler', role: 'alert' }, t`Das Passwort passt nicht.`)),
        foot(message ? t`Abbrechen` : t`Nicht öffnen`, h('button', { type: 'submit', class: 'haupt', value: 'ok' }, message ? t`Bearbeiten` : t`Öffnen`))))
    sheet.onclose = () => resolve(sheet.returnValue === 'ok' ? input.value : null)
    input.select()
  })
}
