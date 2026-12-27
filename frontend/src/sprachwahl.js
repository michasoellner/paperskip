import { isMacApp } from './backend.js'
import { $, button, h, icon, openSheet } from './dom.js'
import { flag } from './flaggen.js'
import { asksLanguage, keepLanguage, keepsLanguage, language, languages, setLanguage, t } from './sprache.js'

/** Auswahlmenü mit Flaggen. Das eingebaute <select> kann in seinen Einträgen keine Bilder zeigen. */
function languageMenu(pick) {
  const keys = Object.keys(languages), entry = (key) => [flag(key), h('span', { lang: key }, languages[key].name)]
  let at = keys.indexOf(language()), open = false
  const options = keys.map((key, i) => h('li', { role: 'option', id: `sprache-${key}`, onclick: () => pick(key), onpointermove: () => mark(i) }, entry(key)))
  const list = h('ul', { role: 'listbox', id: 'sprachliste', 'aria-labelledby': 'sprache-name', hidden: true }, options)
  const box = h('button', {
    type: 'button', role: 'combobox', id: 'sprache', 'aria-labelledby': 'sprache-name sprache', 'aria-haspopup': 'listbox', 'aria-controls': 'sprachliste', 'aria-expanded': 'false',
    onclick: () => { box.focus(); show(!open) }, onblur: () => show(false), onkeydown,
  }, entry(language()), icon('down'))
  const mark = (i, scroll) => {
    at = i
    options.forEach((one, k) => { one.ariaSelected = String(k === i) })
    box.setAttribute('aria-activedescendant', options[i].id)
    if (scroll) options[i].scrollIntoView({ block: 'nearest' })
  }
  function show(now) {
    if (now === open) return
    open = now
    list.hidden = !open
    box.ariaExpanded = String(open)
    if (!open) return box.removeAttribute('aria-activedescendant')
    // Die Liste öffnet nach unten und rückt so weit hoch, dass sie ins Fenster passt.
    const here = box.getBoundingClientRect(), { top, bottom } = box.closest('.bereich')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight }, gap = 8
    list.style.maxHeight = `${bottom - top - 2 * gap}px`
    list.style.top = `${Math.max(top + gap, Math.min(here.bottom + gap / 2, bottom - gap - list.offsetHeight)) - here.top}px`
    mark(keys.indexOf(language()), true)
  }
  function onkeydown(e) {
    const last = keys.length - 1, first = !e.metaKey && !e.ctrlKey && e.key.trim().length === 1 && keys.findIndex((_, i) => languages[keys[(at + 1 + i) % keys.length]].name.toLowerCase().startsWith(e.key.toLowerCase()))
    const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key] ?? (first !== false && first >= 0 ? (at + 1 + first) % keys.length : null)
    if (to !== null) { e.preventDefault(); if (open) mark(to, true); else show(true) }
    if (!open) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(keys[at]) }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); show(false) } // schließt nur die Liste, nicht den Dialog
  }
  // Auf dem Mac nimmt ein Mausklick dem Feld sonst den Fokus. Es muss ihn behalten, damit Tasten wirken und ein Klick daneben die Liste schließt.
  return h('div', { class: 'sprachmenue', onmousedown: (e) => e.preventDefault() }, box, list)
}

/** Die Sprachen und der Haken. `done(keep)` läuft nach jeder Wahl und baut alles in der neuen Sprache auf. */
export function languageChoice(keep, done) {
  const chose = (id, now) => { done(now); $(`#${id}`).focus() } // das angeklickte Feld ist danach ein neues
  return [
    h('section', {}, h('p', { id: 'sprache-name' }, t`Sprache der Oberfläche`), languageMenu((key) => { setLanguage(key); chose('sprache', keep) })),
    h('section', {}, h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'sprache-merken', checked: keep, 'aria-describedby': 'sprache-hinweis', onchange: ({ target }) => chose(target.id, target.checked) }), t`Sprache dauerhaft speichern`),
      h('p', { id: 'sprache-hinweis', class: 'klein' }, t`Ohne Haken fragt PaperSkip bei jedem Start nach der Sprache.`)),
  ]
}

/** Bereich „Sprache“ der Einstellungen. `again` baut die Einstellungen neu auf. */
export const languageArea = (again) => [...languageChoice(keepsLanguage(), (keep) => { keepLanguage(keep); again() }),
  isMacApp && h('p', { class: 'klein' }, t`Die Fenster von macOS, etwa zum Öffnen und Sichern, wechseln beim nächsten Start.`)].filter(Boolean)

/** Fragt beim Start nach der Sprache, solange sie nicht dauerhaft gespeichert ist. Esc nimmt sie nur für dieses Mal. */
export const askLanguage = () => new Promise((resolve) => {
  if (!asksLanguage()) return resolve()
  let keep = keepsLanguage()
  const show = () => {
    const sheet = openSheet(t`In welcher Sprache möchtest du PaperSkip nutzen?`, h('div', { class: 'sprachwahl' }, languageChoice(keep, (now) => { keep = now; show() })),
      h('div', { class: 'knopfreihe' }, h('span', { class: 'klein dehner' }, t`Ändern geht jederzeit in den Einstellungen.`), button(null, t`Weiter`, () => sheet.close('ok'), { class: 'haupt' })))
    sheet.onclose = () => { if (sheet.returnValue) keepLanguage(keep); resolve() }
  }
  show()
  $('#sprache').focus()
})
