import { $, button, h, openSheet } from './dom.js'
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
  $('#start').replaceChildren()
  changed()
}

const sheets = (list, w, y) => list.map((x) => `<rect class="s-blatt" x="${x}" y="${y}" width="${w}" height="${w * 1.4}" rx="1"/>`).join('')
const pictures = {
  mappe: `<rect class="s-leiste" width="20" height="70"/><rect class="s-leiste" x="88" width="32" height="70"/>${[6, 25, 44].map((y) => sheets([5], 10, y)).join('')}${sheets([34], 40, 7)}<path class="s-gelb" d="M66 44l5-4h17v8H71z"/><path class="s-strich" d="M94 10h18M94 18h12M94 32h18M94 40h12"/>`,
  tisch: `${sheets([9, 36, 63, 90], 21, 11)}<rect class="s-leiste" y="52" width="120" height="18"/><rect class="s-gelb" x="6" y="55" width="9" height="12" rx="1.5"/><path class="s-strich" d="M20 59h14M20 63h9M50 61h7M64 61h7M78 61h7M92 61h7"/>`,
}
const designs = [
  ['mappe', 'Unterschriftsmappe', 'Die Seite groß, die Werkzeuge rechts. Gelbe Fahnen zeigen, wo etwas fehlt.'],
  ['tisch', 'Aufgeräumter Tisch', 'Alle Seiten im Blick, die Werkzeuge unten. Das gelbe Blatt sagt, was als Nächstes kommt.'],
]

function design() {
  const now = state.desk ? 'tisch' : 'mappe'
  return h('fieldset', { class: 'gestaltungen' }, h('legend', {}, 'So sieht PaperSkip aus'), designs.map(([name, title, text]) => {
    const picture = h('span', { class: 'bildchen', 'aria-hidden': 'true' })
    picture.innerHTML = `<svg viewBox="0 0 120 70">${pictures[name]}</svg>` // eigene, mitgelieferte Zeichnung
    return h('label', {}, h('input', { type: 'radio', name: 'gestaltung', value: name, checked: name === now, 'aria-describedby': `g-${name}`, onchange: () => setDesk(name === 'tisch') }),
      picture, h('strong', {}, title), h('span', { id: `g-${name}` }, text))
  }))
}

const areas = [['Gestaltung', design], ['FAQ', faq], ['Änderungen', changes], ['Info', info]]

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
