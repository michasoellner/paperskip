import { stepBack, stepOn } from './anpassen.js'
import { $, button, h, icon, keyOf, swap } from './dom.js'
import { goHome, isSaved, mail, print, save } from './dateien.js'
import { openSettings } from './einstellungen.js'
import { finishText, openEditor } from './editor.js'
import { fitInput } from './register.js'
import { t } from './sprache.js'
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
  const settings = button('settings', t`Einstellungen`, openSettings, { only: true, title: t`Einstellungen (${keyOf(',')})`, 'data-k': 'einstellungen' })
  $('#stand').hidden = $('#sichern').hidden = !any || isLocked()
  renderStand()
  if (!any) { swap($('#tun'), settings); return swap($('#datei'), h('strong', {}, 'PaperSkip')) }
  const [part] = state.parts
  swap($('#datei'), [
    button('home', t`Startseite`, goHome, { class: 'knapp', title: t`Zurück zur Startseite (${keyOf('W')})`, 'aria-label': t`Startseite`, disabled }),
    button('grid', t`Übersicht`, toggleOverview, { class: 'knapp', title: state.open ? t`Alle Seiten nebeneinander` : t`Zurück zur Seite`, 'aria-label': t`Übersicht`, 'aria-pressed': String(!state.open) }),
    many ? h('span', { class: 'titel' }, t`${state.parts.length} Dateien`) : fitInput(h('input', {
      class: 'titel', id: 'dateiname', value: titleOf(part), title: titleOf(part), 'aria-label': t`Dateiname`, spellcheck: false, readOnly: isLocked(),
      onchange: (e) => commit({ parts: [{ ...part, title: e.target.value.trim() }] }),
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur() },
    })),
    state.password && h('span', { title: t`Wird mit Passwort gesichert`, role: 'img', 'aria-label': t`Wird mit Passwort gesichert` }, icon('lock')),
  ])
  swap($('#tun'),
    button('undo', t`Rückgängig`, stepBack, { only: true, title: t`Rückgängig (${keyOf('Z')})`, disabled: !canUndo() }),
    button('redo', t`Wiederholen`, stepOn, { only: true, title: t`Wiederholen (${keyOf('Z', true)})`, disabled: !canRedo() }),
    button('print', t`Drucken`, print, { class: 'knapp', title: t`Drucken (${keyOf('P')})`, 'aria-label': t`Drucken`, disabled }),
    button('mail', t`E-Mail`, mail, { class: 'knapp', title: t`Neue E-Mail mit PDF im Anhang`, 'aria-label': t`Per E-Mail teilen`, disabled }), settings)
  // Der Hauptknopf bleibt beim Sichern anfahrbar, sonst verlöre er den Tastaturfokus.
  swap($('#sichern'), [
    h('button', { type: 'button', class: 'haupt', 'data-k': 'sichern', title: t`Sichern (${keyOf('S')})`, 'aria-disabled': String(disabled), onclick: () => save() }, state.busy || (many ? t`${state.parts.length} PDFs sichern` : t`Sichern`)),
    !many && fileOf(part) && button('down', t`Überschreiben oder neue Datei …`, () => save(true), { only: true, title: t`Überschreiben oder neue Datei … (${keyOf('S', true)})`, class: 'haupt', disabled }),
  ])
}

/** Ob alles gesichert ist. Neu geschrieben wird das nur bei Änderungen, weil Screenreader es vorlesen. */
let told = null
function renderStand() {
  const saved = pages().length > 0 && isSaved() && t`Gesichert`
  if (saved === told) return
  told = saved
  swap($('#stand'), saved && h('span', {}, icon('check'), saved))
}
