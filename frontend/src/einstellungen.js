import { isApp, isDefault, isMacApp, makeDefault } from './backend.js'
import { $, button, emblem, h, openSheet, problem } from './dom.js'
import { changes, faq, info } from './hilfe.js'
import { finishText } from './editor.js'
import { stampArea } from './stempel.js'
import { changed, state } from './store.js'
import { keepRecent, keepsRecent } from './zuletzt.js'

// Die Wahl gilt für diesen Computer und liegt wie die Schriftgröße im Browserspeicher der App.
const looks = (name) => ({ desk: name === 'tisch' || name === 'flug', flight: name === 'flug' })
Object.assign(state, looks(localStorage.gestaltung))

function setLook(name) {
  finishText()
  Object.assign(state, looks(name), { tool: null })
  localStorage.gestaltung = name
  changed()
}

const sheets = (list, w, y) => list.map((x) => `<rect class="s-blatt" x="${x}" y="${y}" width="${w}" height="${w * 1.4}" rx="1"/>`).join('')
const pictures = {
  mappe: `<rect class="s-leiste" width="20" height="70"/><rect class="s-leiste" x="88" width="32" height="70"/>${[6, 25, 44].map((y) => sheets([5], 10, y)).join('')}${sheets([34], 40, 7)}<path class="s-strich" d="M94 10h18M94 18h12M94 32h18M94 40h12"/>`,
  tisch: `${sheets([9, 36, 63, 90], 21, 11)}<rect class="s-leiste" y="52" width="120" height="18"/><image href="${emblem().src}" x="4" y="54.5" width="13" height="13"/><path class="s-strich" d="M39 61h7M53 61h7M67 61h7M81 61h7"/>`,
  flug: `${[[-38, 2.4], [-19, 0.6], [0, 0], [19, 0.6], [38, 2.4]].map(([turn]) => `<rect class="s-blatt" x="48" y="9" width="24" height="33.6" rx="1.5" transform="rotate(${turn / 1.45} 60 92)"/>`).join('')}<rect class="s-leiste" x="28" y="52" width="64" height="12" rx="6"/><path class="s-strich" d="M38 58h6M51 58h6M64 58h6M77 58h5"/>`,
}
const designs = [
  ['mappe', 'Unterschriftsmappe', 'Eine Seite groß, die übrigen links daneben. Die Werkzeuge liegen rechts.'],
  ['tisch', 'Aufgeräumter Tisch', 'Alle Seiten im Blick. Die Werkzeuge liegen in einer Leiste unten.'],
  ['flug', 'Papierflug', 'Die Seiten drehen sich auf einem großen Rad vorbei. Die Werkzeuge schweben darunter.'],
]

/** Was beim Öffnen gilt, nur in der App: Doppelklick und Startseite. */
function opening() {
  const box = h('section')
  const show = async (focus) => {
    const already = await isDefault(), failed = h('p', { class: 'fehler', role: 'alert' })
    box.replaceChildren(...(already ? [
      h('p', {}, 'PDFs öffnen sich per Doppelklick in PaperSkip. Ändern kannst du das im Finder: Datei anklicken, „Ablage“, „Informationen“, „Öffnen mit“.'),
    ] : [
      h('p', {}, isMacApp ? 'Im Finder steht PaperSkip schon unter „Öffnen mit“. Als Standardprogramm öffnet es PDFs auch per Doppelklick.'
        : 'Ein Klick meldet PaperSkip bei Windows an und öffnet die Windows-Einstellungen. Wähl es dort für .pdf aus. Liegt PaperSkip.exe später in einem anderen Ordner, klick hier noch einmal.'),
      button(null, 'Als Standardprogramm festlegen', async () => {
        try { await makeDefault() } catch (error) { failed.textContent = error?.message ?? error; return }
        if (isMacApp) show(true)
      }, { class: 'haupt' }), failed,
    ]))
    if (focus) $('#bereich').focus() // der gedrückte Knopf ist weg
  }
  show()
  return [h('h4', {}, 'Standardprogramm'), box, h('h4', {}, 'Zuletzt geöffnet'), h('section', {},
    h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: keepsRecent(), 'aria-describedby': 'merken', onchange: (e) => keepRecent(e.target.checked).catch((error) => problem(`Die Liste ließ sich nicht löschen: ${error?.message ?? error}`)) }), 'Letzte Dateien auf der Startseite zeigen'),
    h('p', { id: 'merken' }, 'PaperSkip merkt sich dafür Name und Ort der letzten fünf Dateien, nur auf diesem Computer. Abschalten löscht die Liste.'))]
}

function design() {
  const now = state.flight ? 'flug' : state.desk ? 'tisch' : 'mappe'
  return [h('fieldset', { class: 'gestaltungen' }, h('legend', {}, 'So sieht PaperSkip aus'), designs.map(([name, title, text]) => {
    const picture = h('span', { class: 'bildchen', 'aria-hidden': 'true' })
    picture.innerHTML = `<svg viewBox="0 0 120 70">${pictures[name]}</svg>` // eigene, mitgelieferte Zeichnung
    return h('label', {}, h('input', { type: 'radio', name: 'gestaltung', value: name, checked: name === now, 'aria-describedby': `g-${name}`, onchange: () => setLook(name) }),
      picture, h('strong', {}, title), h('span', { id: `g-${name}` }, text))
  }))]
}

// Links die Punkte, rechts der Inhalt: [Symbol, Name, Inhalt]. Ab „FAQ“ gibt es nichts mehr einzustellen, nur zu lesen.
const areas = [
  ['look', 'Aussehen', design], ['stamp', 'Stempel', stampArea], isApp && ['file', 'Öffnen', opening],
  ['help', 'FAQ', faq], ['history', 'Änderungen', changes], ['info', 'Info', info],
].filter(Boolean)

/** `at`: Name des Punkts, der gleich offen sein soll. */
export function openSettings(at) {
  const from = document.activeElement
  const panel = h('div', { class: 'bereich', id: 'bereich', role: 'tabpanel', tabIndex: 0 }), title = h('h3')
  const show = (tab) => {
    const [, name, content] = areas[tabs.indexOf(tab)]
    for (const other of tabs) Object.assign(other, { ariaSelected: String(other === tab), tabIndex: other === tab ? 0 : -1 })
    title.textContent = name
    panel.setAttribute('aria-labelledby', tab.id)
    panel.replaceChildren(...content())
    panel.scrollTop = 0
  }
  const tabs = areas.map(([sign, name], i) => button(sign, name, () => show(tabs[i]), { role: 'tab', id: `punkt-${i}`, 'aria-controls': 'bereich' }))
  const walk = (e) => {
    const here = tabs.indexOf(e.target), to = { ArrowDown: here + 1, ArrowRight: here + 1, ArrowUp: here - 1, ArrowLeft: here - 1, Home: 0, End: -1 }[e.key]
    if (to == null) return
    e.preventDefault()
    const tab = tabs.at(to % tabs.length)
    show(tab)
    tab.focus()
  }
  const sheet = openSheet('Einstellungen', h('div', { class: 'einstellungen' },
    h('div', { class: 'punkte', role: 'tablist', 'aria-label': 'Einstellungen', 'aria-orientation': 'vertical', onkeydown: walk }, tabs),
    title, panel, button('x', 'Einstellungen schließen', () => sheet.close(), { only: true })))
  $('.einstellungen').prepend($('#frage-titel'))
  // Zurück dorthin, wo man herkam. Der Knopf im Kopf ist nach jeder Änderung ein neuer.
  sheet.onclose = () => (from !== document.body && from.isConnected ? from : $('#tun [data-k="Einstellungen"]'))?.focus()
  const first = tabs[Math.max(0, areas.findIndex(([, name]) => name === at))]
  show(first)
  first.focus()
}
