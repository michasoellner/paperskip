import { isMacApp } from './backend.js'
import { $, button, emblem, h, openSheet } from './dom.js'
import { asksLanguage, keepLanguage, keepsLanguage, language, languages, setLanguage, t } from './sprache.js'

/** Die Sprachen und der Haken. `done(keep)` läuft nach jeder Wahl und baut alles in der neuen Sprache auf. */
export function languageChoice(keep, done) {
  const chose = (id, now) => { done(now); $(`#${id}`).focus() } // das angeklickte Feld ist danach ein neues
  return [
    h('fieldset', { class: 'gestaltungen' }, h('legend', {}, t`Sprache der Oberfläche`), Object.entries(languages).map(([key, { name }]) => h('label', { lang: key },
      h('input', { type: 'radio', name: 'sprache', id: `sprache-${key}`, checked: key === language(), onchange: ({ target }) => { setLanguage(key); chose(target.id, keep) } }), h('strong', {}, name)))),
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
    const sheet = openSheet(t`In welcher Sprache möchtest du PaperSkip nutzen?`, h('div', { class: 'sprachwahl' }, emblem(), languageChoice(keep, (now) => { keep = now; show() })),
      h('div', { class: 'knopfreihe' }, h('span', { class: 'klein dehner' }, t`Ändern geht jederzeit in den Einstellungen.`), button(null, t`Weiter`, () => sheet.close('ok'), { class: 'haupt' })))
    sheet.onclose = () => { if (sheet.returnValue) keepLanguage(keep); resolve() }
  }
  show()
  $('#frage :checked').focus()
})
