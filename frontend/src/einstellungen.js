import { isApp, isDefault, isMacApp, makeDefault } from './backend.js'
import { $, button, h, openSheet, problem } from './dom.js'
import { changes, faq, info } from './hilfe.js'
import { finishText } from './editor.js'
import { later, t } from './sprache.js'
import { stampArea } from './stempel.js'
import { languageArea } from './sprachwahl.js'
import { changed, state } from './store.js'
import { keepRecent, keepsRecent } from './zuletzt.js'

// Die Wahl gilt für diesen Computer und liegt wie die Schriftgröße im Browserspeicher der App.
state.flight = localStorage.gestaltung === 'flug'

function setLook(name) {
  finishText()
  Object.assign(state, { flight: name === 'flug', tool: null })
  localStorage.gestaltung = name
  changed()
}

const sheets = (list, w, y) => list.map((x) => `<rect class="s-blatt" x="${x}" y="${y}" width="${w}" height="${w * 1.4}" rx="1"/>`).join('')
const pictures = {
  mappe: `<rect class="s-leiste" x="4" y="4" width="26" height="7" rx="3.5"/><rect class="s-dunkel" x="98" y="4" width="18" height="7" rx="3.5"/><rect class="s-leiste" x="4" y="15" width="18" height="51" rx="4"/><rect class="s-leiste" x="88" y="15" width="28" height="51" rx="4"/>${[19, 36, 53].map((y) => sheets([8], 7, y)).join('')}${sheets([36], 36, 15)}<path class="s-strich" d="M95 23h14M95 32h14M95 41h14M95 50h9"/>`,
  flug: `${[[-38, 2.4], [-19, 0.6], [0, 0], [19, 0.6], [38, 2.4]].map(([turn]) => `<rect class="s-blatt" x="48" y="9" width="24" height="33.6" rx="1.5" transform="rotate(${turn / 1.45} 60 92)"/>`).join('')}<rect class="s-leiste" x="28" y="52" width="64" height="12" rx="6"/><path class="s-strich" d="M38 58h6M51 58h6M64 58h6M77 58h5"/>`,
}
const designs = [
  ['mappe', later`Klemmbrett`, later`Eine Seite liegt fest vor dir, die übrigen links daneben. Die Werkzeuge liegen rechts.`],
  ['flug', later`Karussell`, later`Die Seiten drehen sich auf einem großen Rad vorbei. Die Werkzeuge schweben darunter.`],
]

/** Was beim Öffnen gilt, nur in der App: Doppelklick und Startseite. */
function opening() {
  const box = h('section')
  const show = async (focus) => {
    const already = await isDefault(), failed = h('p', { class: 'fehler', role: 'alert' })
    box.replaceChildren(...(already ? [
      h('p', {}, t`PDFs öffnen sich per Doppelklick in PaperSkip. Ändern kannst du das im Finder: Datei anklicken, „Ablage“, „Informationen“, „Öffnen mit“.`),
    ] : [
      h('p', {}, isMacApp ? t`Im Finder steht PaperSkip schon unter „Öffnen mit“. Als Standardprogramm öffnet es PDFs auch per Doppelklick.`
        : t`Ein Klick meldet PaperSkip bei Windows an und öffnet die Windows-Einstellungen. Wähl es dort für .pdf aus. Liegt PaperSkip.exe später in einem anderen Ordner, klick hier noch einmal.`),
      button(null, t`Als Standardprogramm festlegen`, async () => {
        try { await makeDefault() } catch (error) { failed.textContent = error?.message ?? error; return }
        if (isMacApp) show(true)
      }, { class: 'haupt' }), failed,
    ]))
    if (focus) $('#bereich').focus() // der gedrückte Knopf ist weg
  }
  show()
  return [h('h4', {}, t`Standardprogramm`), box, h('h4', {}, t`Zuletzt geöffnet`), h('section', {},
    h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: keepsRecent(), 'aria-describedby': 'merken', onchange: (e) => keepRecent(e.target.checked).catch((error) => problem(t`Die Liste ließ sich nicht löschen: ${error?.message ?? error}`)) }), t`Letzte Dateien auf der Startseite zeigen`),
    h('p', { id: 'merken' }, t`PaperSkip merkt sich dafür Name und Ort der letzten fünf Dateien, nur auf diesem Computer. Abschalten löscht die Liste.`))]
}

function design() {
  const now = state.flight ? 'flug' : 'mappe'
  return [h('fieldset', { class: 'gestaltungen' }, h('legend', {}, t`So liegen deine Seiten beim Arbeiten`), designs.map(([name, title, text]) => {
    const picture = h('span', { class: 'bildchen', 'aria-hidden': 'true' })
    picture.innerHTML = `<svg viewBox="0 0 120 70">${pictures[name]}</svg>` // eigene, mitgelieferte Zeichnung
    return h('label', {}, h('input', { type: 'radio', name: 'gestaltung', value: name, checked: name === now, 'aria-describedby': `g-${name}`, onchange: () => setLook(name) }),
      picture, h('strong', {}, t(title)), h('span', { id: `g-${name}` }, t(text)))
  }))]
}

// Links die Punkte, rechts der Inhalt: [Symbol, Name, Inhalt]. Das Symbol ist zugleich das Kennwort für openSettings. Ab „FAQ“ gibt es nichts mehr einzustellen, nur zu lesen.
const areas = [
  ['look', later`Aussehen`, design], ['language', later`Sprache`, () => languageArea(() => openSettings('language'))], ['stamp', later`Stempel|Mehrzahl`, stampArea], isApp && ['file', later`Öffnen|Bereich`, opening],
  ['help', 'FAQ', faq], ['history', later`Änderungen`, changes], ['info', later`Info`, info],
].filter(Boolean)

/** `at`: Symbol des Punkts, der gleich offen sein soll. */
export function openSettings(at) {
  const from = document.activeElement
  const panel = h('div', { class: 'bereich', id: 'bereich', role: 'tabpanel', tabIndex: 0 }), title = h('h3')
  const show = (tab) => {
    const [, name, content] = areas[tabs.indexOf(tab)]
    for (const other of tabs) Object.assign(other, { ariaSelected: String(other === tab), tabIndex: other === tab ? 0 : -1 })
    title.textContent = t(name)
    panel.setAttribute('aria-labelledby', tab.id)
    panel.replaceChildren(...content())
    panel.scrollTop = 0
  }
  const tabs = areas.map(([sign, name], i) => button(sign, t(name), () => show(tabs[i]), { role: 'tab', id: `punkt-${i}`, 'aria-controls': 'bereich' }))
  const walk = (e) => {
    const here = tabs.indexOf(e.target), to = { ArrowDown: here + 1, ArrowRight: here + 1, ArrowUp: here - 1, ArrowLeft: here - 1, Home: 0, End: -1 }[e.key]
    if (to == null) return
    e.preventDefault()
    const tab = tabs.at(to % tabs.length)
    show(tab)
    tab.focus()
  }
  const sheet = openSheet(t`Einstellungen`, h('div', { class: 'einstellungen' },
    h('div', { class: 'punkte', role: 'tablist', 'aria-label': t`Einstellungen`, 'aria-orientation': 'vertical', onkeydown: walk }, tabs),
    title, panel, button('x', t`Einstellungen schließen`, () => sheet.close(), { only: true })))
  $('.einstellungen').prepend($('#frage-titel'))
  // Zurück dorthin, wo man herkam. Der Knopf im Kopf ist nach jeder Änderung ein neuer.
  sheet.onclose = () => (from !== document.body && from.isConnected ? from : $('#tun [data-k="einstellungen"]'))?.focus()
  const first = tabs[Math.max(0, areas.findIndex(([sign]) => sign === at))]
  show(first)
  first.focus()
}
