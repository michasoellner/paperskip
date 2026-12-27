import { stepBack, stepOn } from './anpassen.js'
import { $, button, h, icon, keyOf, swap } from './dom.js'
import { goHome, isSaved, mail, print, save } from './dateien.js'
import { openSettings } from './einstellungen.js'
import { finishText, openEditor } from './editor.js'
import { fitInput } from './register.js'
import { canRedo, canUndo, changed, commit, fileOf, isLocked, pageById, pages, state, titleOf } from './store.js'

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
    button('undo', 'Rückgängig', stepBack, { only: true, title: `Rückgängig (${keyOf('Z')})`, disabled: !canUndo() }),
    button('redo', 'Wiederholen', stepOn, { only: true, title: `Wiederholen (${keyOf('Z', true)})`, disabled: !canRedo() }),
    button('print', 'Drucken', print, { class: 'knapp', title: `Drucken (${keyOf('P')})`, 'aria-label': 'Drucken', disabled }),
    button('mail', 'E-Mail', mail, { class: 'knapp', title: 'Neue E-Mail mit PDF im Anhang', 'aria-label': 'Per E-Mail teilen', disabled }), settings)
  // Der Hauptknopf bleibt beim Sichern anfahrbar, sonst verlöre er den Tastaturfokus.
  swap($('#sichern'), [
    h('button', { type: 'button', class: 'haupt', 'data-k': 'sichern', title: `Sichern (${keyOf('S')})`, 'aria-disabled': String(disabled), onclick: () => save() }, state.busy || (many ? `${state.parts.length} PDFs sichern` : 'Sichern')),
    !many && fileOf(part) && button('down', 'Überschreiben oder neue Datei …', () => save(true), { only: true, title: `Überschreiben oder neue Datei … (${keyOf('S', true)})`, class: 'haupt', disabled }),
  ])
}

/** Ob alles gesichert ist. Neu geschrieben wird das nur bei Änderungen, weil Screenreader es vorlesen. */
let told = null
function renderStand() {
  const saved = pages().length > 0 && isSaved()
  if (saved === told) return
  told = saved
  swap($('#stand'), saved && h('span', {}, icon('check'), 'Gesichert'))
}
