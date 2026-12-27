import { $, button, h, icon, keyOf, swap } from './dom.js'
import { goHome, isSaved, mail, print, save } from './dateien.js'
import { openSettings } from './einstellungen.js'
import { finishText, goOn, openEditor, spotState } from './editor.js'
import { fitInput } from './register.js'
import { renderWords } from './tisch.js'
import { canRedo, canUndo, changed, commit, facts, fileOf, isLocked, pageById, pages, redo, state, titleOf, undo } from './store.js'

let lastOpen = null
function toggleOverview() {
  finishText()
  if (!state.open) return openEditor((pageById(lastOpen) ?? pages()[0]).id)
  lastOpen = state.open
  state.open = null
  changed()
}

export function renderHead() {
  const any = pages().length > 0, many = state.parts.length > 1, disabled = !!state.busy
  const settings = button('settings', 'Einstellungen', openSettings, { only: true, title: `Einstellungen (${keyOf(',')})` })
  $('#stand').hidden = $('#sichern').hidden = !any || isLocked()
  renderStand()
  if (!any) { swap($('#tun'), settings); return swap($('#datei'), h('strong', {}, 'PaperSkip')) }
  const [part] = state.parts
  swap($('#datei'), [
    button('home', 'Startseite', goHome, { class: 'knapp', title: `Zurück zur Startseite (${keyOf('W')})`, 'aria-label': 'Startseite', disabled }),
    button('grid', 'Übersicht', toggleOverview, { class: 'knapp', title: state.open ? 'Alle Seiten nebeneinander' : 'Zurück zur Seite', 'aria-label': 'Übersicht', 'aria-pressed': String(!state.open) }),
    many ? h('span', { class: 'titel' }, `${state.parts.length} Dateien`) : fitInput(h('input', {
      class: 'titel', id: 'dateiname', value: titleOf(part), title: titleOf(part), 'aria-label': 'Dateiname', spellcheck: false, readOnly: isLocked(),
      onchange: (e) => commit({ parts: [{ ...part, title: e.target.value.trim() }] }),
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur() },
    })),
    state.password && h('span', { title: 'Wird mit Passwort gesichert', role: 'img', 'aria-label': 'Wird mit Passwort gesichert' }, icon('lock')),
  ])
  swap($('#tun'),
    button('undo', 'Rückgängig', undo, { only: true, title: `Rückgängig (${keyOf('Z')})`, disabled: !canUndo() }),
    button('redo', 'Wiederholen', redo, { only: true, title: `Wiederholen (${keyOf('Z', true)})`, disabled: !canRedo() }),
    button('print', 'Drucken', print, { class: 'knapp', title: `Drucken (${keyOf('P')})`, 'aria-label': 'Drucken', disabled }),
    button('mail', 'E-Mail', mail, { class: 'knapp', title: 'Neue E-Mail mit PDF im Anhang', 'aria-label': 'Per E-Mail teilen', disabled }), settings)
  // Der Hauptknopf bleibt beim Sichern anfahrbar, sonst verlöre er den Tastaturfokus.
  swap($('#sichern'), [
    h('button', { type: 'button', class: 'haupt', 'data-k': 'sichern', title: `Sichern (${keyOf('S')})`, 'aria-disabled': String(disabled), onclick: () => save() }, state.busy || (many ? `${state.parts.length} PDFs sichern` : 'Sichern')),
    !many && fileOf(part) && button('down', 'Überschreiben oder neue Datei …', () => save(true), { only: true, title: `Überschreiben oder neue Datei … (${keyOf('S', true)})`, class: 'haupt', disabled }),
  ])
}

/** Der Zähler im Kopf: wie viele Stellen noch offen sind. Er wird nur bei Änderungen neu geschrieben, weil Screenreader ihn vorlesen. */
let told = null
export function renderStand() {
  renderWords() // auf dem Tisch steht es in der Leiste
  const list = pages(), searching = list.some((p) => !facts.get(p.id).spots), { left, filled } = spotState()
  const say = !list.length ? '' : searching ? (list.length > 12 ? 'Sucht offene Stellen …' : '')
    : left ? `Noch ${left} ${left === 1 ? 'Stelle' : 'Stellen'}` : isSaved() ? 'Gesichert' : filled ? 'Alles ausgefüllt' : ''
  if (say === told) return
  told = say
  swap($('#stand'), ...(!say ? [] : left && !searching ? [button(null, say, goOn, { class: 'naechste', 'data-k': 'naechste', title: 'Zur nächsten offenen Stelle' })]
    : [h('span', { class: searching ? '' : 'fertig' }, !searching && icon('check'), say)]))
}
