import { isMacApp } from './backend.js'
import { $, button, emblem, h, icon, openSheet, slogan } from './dom.js'
import { t } from './sprache.js'

// ---------- Zeichnungen: 320 × 150, Farben über Klassen aus leiste.css ----------

const sheet = (x, y, w, turn = 0, inside = '') => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect class="s-blatt" width="${w}" height="${w * 1.4}" rx="2"/>${inside}</g>`
const lines = (...list) => `<path class="s-strich" d="${list.map(([x, y, w]) => `M${x} ${y}h${w}`).join('')}"/>`
const word = (x, y, text, cls = 's-wort') => `<text class="${cls}" x="${x}" y="${y}">${text}</text>`
const symbol = (name, x, y, size = 24) => `<g class="s-symbol" transform="translate(${x} ${y}) scale(${size / 24})">${icon(name).innerHTML}</g>`
const name = (x, y, scale = 1) => `<path class="s-tinte" pathLength="1" transform="translate(${x} ${y}) scale(${scale})" d="M0 14C6-2 12-8 13-2S4 20 8 18 18 2 21 4s-4 11 0 11 6-10 9-10-3 10 1 10 5-14 9-19-1 20 4 19 6-9 10-9 0 8 5 8 9-3 14-5"/>`

const scenes = () => ({
  open: `<rect class="s-rahmen" x="176" y="18" width="120" height="114" rx="8"/>${sheet(26, 44, 44, -10, word(8, 36, 'PDF'))}${sheet(66, 38, 44, 0, word(6, 36, 'Word'))}${sheet(110, 36, 44, 10, word(7, 36, 'Excel'))}${sheet(212, 42, 48, 0, lines([8, 14, 32], [8, 23, 26], [8, 32, 30], [8, 41, 18]))}`,
  order: `${sheet(22, 42, 48, 0, lines([8, 14, 32], [8, 23, 24], [8, 32, 30]))}${sheet(84, 42, 48, 0, lines([8, 14, 20], [8, 23, 32], [8, 32, 26]))}<path class="s-schnitt" d="M146 28v96"/>${symbol('scissors', 135, 8, 22)}${sheet(166, 30, 48, 6, `<rect class="s-wahl" x="-3" y="-3" width="54" height="73.2" rx="4"/>${lines([8, 14, 28], [8, 23, 32], [8, 32, 18])}`)}${sheet(250, 42, 48, 0, word(13, 38, t`Leer`))}`,
  fill: `${sheet(92, 12, 136, 0, `${lines([16, 20, 60], [16, 34, 104], [16, 46, 96], [16, 58, 102])}${word(18, 106, t`Apolda, 12. Mai`, 's-wort tinte')}<path class="s-linie" d="M16 111h64M88 111h34"/>`)}<rect class="s-dunkel" x="102" y="80" width="104" height="24" rx="6"/>${[['A', 112, 9], ['A', 127, 14], [t`F|fett`, 150, 13], [t`K|kursiv`, 168, 13, 'font-style:italic'], [t`U|unterstrichen`, 186, 13, 'text-decoration:underline']]
    .map(([sign, x, size, look = '']) => `<text class="s-wort auf-dunkel" x="${x}" y="96.5" style="font-size:${size}px;${look}">${sign}</text>`).join('')}`,
  sign: `${sheet(24, 14, 150, 0, `${lines([16, 20, 70], [16, 34, 116], [16, 46, 100])}<path class="s-linie" d="M16 104h72"/>`)}${name(46, 98)}<g transform="translate(118 70) rotate(-9)"><rect class="s-stempel" width="70" height="24" rx="3"/>${word(9, 15.5, t`BEZAHLT`, 's-wort stempel')}</g><rect class="s-leiste rand" x="206" y="42" width="96" height="58" rx="8"/><rect class="s-blatt" x="214" y="47" width="80" height="48" rx="2"/>${name(224, 68, 0.8)}`,
  form: `${sheet(56, 12, 136, 0, `${lines([16, 20, 60], [16, 40, 26], [16, 62, 26], [16, 84, 26])}<rect class="s-feld" x="52" y="32" width="68" height="15" rx="2"/><rect class="s-feld" x="52" y="54" width="68" height="15" rx="2"/><rect class="s-feld" x="52" y="77" width="13" height="13" rx="2"/><path class="s-haken" d="M55 83l3 3 5-6"/>${lines([72, 84, 40])}`)}<circle class="s-leiste rand" cx="244" cy="74" r="30"/>${symbol('lock', 227, 57, 34)}`,
  save: `${sheet(40, 28, 68, 0, `${lines([10, 16, 38], [10, 28, 48], [10, 40, 42])}<path class="s-linie" d="M10 80h34"/>`)}${name(52, 100, 0.55)}<circle class="s-gut" cx="106" cy="34" r="13"/><path class="s-haken hell" d="M100 34l4 4 8-9"/><path class="s-schnitt" d="M130 75h34"/>${['print', 'mail'].map((which, i) => `<rect class="s-leiste rand" x="${178 + i * 64}" y="48" width="52" height="52" rx="10"/>${symbol(which, 188 + i * 64, 58, 32)}`).join('')}`,
})

// ---------- Schritte ----------

const steps = () => [
  [null, t`Willkommen bei PaperSkip`, t`Hier füllst du PDFs aus, unterschreibst sie und bringst Seiten in Ordnung. Sechs kurze Schritte zeigen dir, was geht. Alles bleibt auf diesem Computer.`],
  ['open', t`Dateien hineinziehen`, isMacApp ? t`Zieh PDFs, Word- und Excel-Dateien oder Fotos ins Fenster oder klick auf „Dateien auswählen“. Es dürfen auch mehrere sein, sie liegen dann nebeneinander. Fotos und Scans kommen auch direkt vom iPhone.`
    : t`Zieh PDFs, Word- und Excel-Dateien oder Fotos ins Fenster oder klick auf „Dateien auswählen“. Es dürfen auch mehrere sein, sie liegen dann nebeneinander.`],
  ['order', t`Seiten ordnen und trennen`, t`In der Übersicht ziehst du Seiten an ihren Platz oder entfernst sie. Ein Klick auf die Schere trennt das Dokument, „Verbinden“ fügt Dateien zusammen. Leere Seiten findet PaperSkip selbst.`],
  ['fill', t`Text auf die Seite schreiben`, t`Wähl „Text“, klick auf die Stelle und schreib los, zum Beispiel Ort und Datum. In der kleinen Leiste darüber machst du ihn fett, kursiv oder unterstrichen. Das große und das kleine A ändern die Größe.`],
  ['sign', t`Unterschreiben und stempeln`, isMacApp ? t`Leg deine Unterschrift einmal an: gezeichnet, als Bild oder auf dem iPhone. Danach nimmst du sie und klickst auf die Linie. Mit Stempeln geht es genauso, eigene legst du in den Einstellungen an.`
    : t`Leg deine Unterschrift einmal an: gezeichnet oder als Bild. Danach nimmst du sie und klickst auf die Linie. Mit Stempeln geht es genauso, eigene legst du in den Einstellungen an.`],
  ['form', t`Formulare und Passwort`, t`Mach aus einem PDF ein Formular, das andere am Computer ausfüllen. „Felder erkennen“ und „Alles aufräumen“ nehmen dir das meiste ab. Mit einem Passwort lässt sich die Datei nur damit öffnen.`],
  ['save', t`Sichern, drucken, verschicken`, t`Beim ersten Sichern fragt PaperSkip, ob es die Datei überschreiben oder eine neue anlegen soll. Das Zahnrad oben rechts führt zu Einstellungen, FAQ und dieser Einführung.`],
]

/** Die Einführung durch die Funktionen. Sie kommt beim ersten Start von selbst und steht danach in den Einstellungen. */
export function openIntro() {
  const list = steps(), pictures = scenes()
  let at = 0
  const picture = h('div', { class: 'szene', 'aria-hidden': 'true' }), text = h('p'), motto = slogan(), count = h('span', { class: 'klein dehner' })
  const next = button(null, t`Weiter`, () => (at === list.length - 1 ? dialog.close() : show(at + 1)), { class: 'haupt' })
  const back = button(null, t`Zurück`, () => { show(at - 1); if (!at) next.focus() })
  const skip = button(null, t`Überspringen`, () => dialog.close())
  const show = (to) => {
    at = to
    const [scene, title, words] = list[at], last = at === list.length - 1
    picture.replaceChildren(emblem())
    if (scene) picture.innerHTML = `<svg viewBox="0 0 320 150">${pictures[scene]}</svg>` // eigene, mitgelieferte Zeichnung
    $('#frage-titel').textContent = title
    text.textContent = words
    motto.hidden = at > 0
    count.textContent = t`${at + 1} von ${list.length}`
    back.hidden = !at
    skip.hidden = last
    next.lastChild.textContent = last ? t`Los geht’s` : t`Weiter`
  }
  const dialog = openSheet('', picture, h('div', { class: 'einfuehrung' }, motto, text), h('div', { class: 'knopfreihe' }, skip, count, back, next))
  $('.einfuehrung').prepend($('#frage-titel')) // Titel und Text werden zusammen vorgelesen, wenn der Schritt wechselt
  $('.einfuehrung').setAttribute('aria-live', 'polite')
  dialog.onclose = () => { localStorage.eingefuehrt = '1'; $('#tun [data-k="einstellungen"]')?.focus() }
  show(0)
  next.focus()
}

/** Wer mitten in der Einführung oder in den Einstellungen eine Datei öffnet, will anfangen. */
export const leaveIntro = () => { if ($('#frage').open && $('#frage :is(.einfuehrung, .einstellungen)')) $('#frage').close() }
