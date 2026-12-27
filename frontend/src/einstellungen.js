import { isDefault, isMacApp, makeDefault } from './backend.js'
import { $, button, emblem, h, openSheet } from './dom.js'
import { openIntro } from './einfuehrung.js'
import { changes, faq, info } from './hilfe.js'
import { finishText } from './editor.js'
import { changed, state } from './store.js'

// Die Wahl gilt für diesen Computer und liegt wie die Schriftgröße im Browserspeicher der App.
state.desk = localStorage.gestaltung === 'tisch'

function setDesk(desk) {
  finishText()
  Object.assign(state, { desk, tool: null })
  localStorage.gestaltung = desk ? 'tisch' : 'mappe'
  changed()
}

const sheets = (list, w, y) => list.map((x) => `<rect class="s-blatt" x="${x}" y="${y}" width="${w}" height="${w * 1.4}" rx="1"/>`).join('')
const pictures = {
  mappe: `<rect class="s-leiste" width="20" height="70"/><rect class="s-leiste" x="88" width="32" height="70"/>${[6, 25, 44].map((y) => sheets([5], 10, y)).join('')}${sheets([34], 40, 7)}<path class="s-gelb" d="M66 44l5-4h17v8H71z"/><path class="s-strich" d="M94 10h18M94 18h12M94 32h18M94 40h12"/>`,
  tisch: `${sheets([9, 36, 63, 90], 21, 11)}<rect class="s-leiste" y="52" width="120" height="18"/><image href="${emblem().src}" x="4" y="54.5" width="13" height="13"/><path class="s-strich" d="M20 59h14M20 63h9M50 61h7M64 61h7M78 61h7M92 61h7"/>`,
}
const designs = [
  ['mappe', 'Unterschriftsmappe', 'Die Seite groß, die Werkzeuge rechts. Gelbe Fahnen zeigen, wo etwas fehlt.'],
  ['tisch', 'Aufgeräumter Tisch', 'Alle Seiten im Blick, die Werkzeuge unten. Unten links steht der nächste Schritt.'],
]

/** PDFs per Doppelklick öffnen. Im Browser bleibt der Abschnitt weg. */
function opening() {
  const box = h('section', { hidden: true })
  const show = async (focus) => {
    const already = await isDefault()
    if (already === null) return
    const failed = h('p', { class: 'fehler', role: 'alert' })
    box.replaceChildren(h('p', { class: 'hinweis' }, 'PDFs per Doppelklick öffnen'), ...(already ? [
      h('p', {}, 'PaperSkip ist dein Standardprogramm für PDFs. Ändern kannst du das im Finder: Datei anklicken, „Ablage“, „Informationen“, „Öffnen mit“.'),
    ] : [
      h('p', {}, isMacApp ? 'Im Finder steht PaperSkip schon unter „Öffnen mit“. Als Standardprogramm öffnet es PDFs auch per Doppelklick.'
        : 'Ein Klick meldet PaperSkip bei Windows an und öffnet die Windows-Einstellungen. Wähl es dort für .pdf aus. Liegt PaperSkip.exe später in einem anderen Ordner, klick hier noch einmal.'),
      button(null, 'Als Standardprogramm festlegen', async () => {
        try { await makeDefault() } catch (error) { failed.textContent = error?.message ?? error; return }
        if (isMacApp) show(true)
      }, { class: 'ruhig' }), failed,
    ]))
    box.hidden = false
    if (focus) $('#bereich').focus() // der gedrückte Knopf ist weg
  }
  show()
  return box
}

const general = () => [design(), opening()]

function design() {
  const now = state.desk ? 'tisch' : 'mappe'
  return h('fieldset', { class: 'gestaltungen' }, h('legend', {}, 'So sieht PaperSkip aus'), designs.map(([name, title, text]) => {
    const picture = h('span', { class: 'bildchen', 'aria-hidden': 'true' })
    picture.innerHTML = `<svg viewBox="0 0 120 70">${pictures[name]}</svg>` // eigene, mitgelieferte Zeichnung
    return h('label', {}, h('input', { type: 'radio', name: 'gestaltung', value: name, checked: name === now, 'aria-describedby': `g-${name}`, onchange: () => setDesk(name === 'tisch') }),
      picture, h('strong', {}, title), h('span', { id: `g-${name}` }, text))
  }))
}

const areas = [['Allgemein', general], ['FAQ', faq], ['Änderungen', changes], ['Info', info]]

export function openSettings() {
  const panel = h('div', { class: 'bereich', id: 'bereich', role: 'tabpanel', tabIndex: 0 })
  const show = (tab) => {
    for (const other of tabs) Object.assign(other, { ariaSelected: String(other === tab), tabIndex: other === tab ? 0 : -1 })
    panel.setAttribute('aria-labelledby', tab.id)
    panel.replaceChildren(...[areas[tabs.indexOf(tab)][1]()].flat())
    panel.scrollTop = 0
  }
  const tabs = areas.map(([name], i) => h('button', { type: 'button', role: 'tab', id: `reiter-${i}`, 'aria-controls': 'bereich', onclick: () => show(tabs[i]) }, name))
  const walk = (e) => {
    const to = { ArrowRight: tabs.indexOf(e.target) + 1, ArrowLeft: tabs.indexOf(e.target) - 1, Home: 0, End: -1 }[e.key]
    if (to == null) return
    e.preventDefault()
    const tab = tabs.at(to % tabs.length)
    show(tab)
    tab.focus()
  }
  const sheet = openSheet('Einstellungen', h('div', { class: 'reiter', role: 'tablist', 'aria-label': 'Bereiche', onkeydown: walk }, tabs), panel,
    h('div', { class: 'knopfreihe' }, button(null, 'Einführung ansehen', openIntro), h('span', { class: 'dehner' }), button(null, 'Fertig', () => sheet.close(), { class: 'haupt' })))
  sheet.onclose = () => $('#tun [data-k="Einstellungen"]')?.focus() // der Knopf wurde beim Umschalten neu gezeichnet
  show(tabs[0])
  tabs[0].focus()
}
