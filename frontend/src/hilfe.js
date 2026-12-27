// Die Bereiche „FAQ“, „Änderungen“ und „Info“ der Einstellungen.
import changelog from '../../CHANGELOG.md?raw'
import { isMacApp } from './backend.js'
import { parseChangelog } from './changelog.js'
import { button, emblem, h, keyOf, slogan } from './dom.js'
import { openIntro } from './einfuehrung.js'

const versions = parseChangelog(changelog)
const paragraphs = (lines) => lines.map((line) => h('p', {}, line))

const questions = [
  ['Welche Dateien kann ich öffnen?', 'PDF, Word (.docx, .docm), Excel (.xlsx, .xlsm) und Fotos (JPG, PNG, WebP, AVIF, HEIC, JXL, GIF, BMP).',
    `Aus jedem Foto wird eine A4-Seite. Gesichert wird ein neues PDF, das Foto bleibt unverändert.${isMacApp ? '' : ' HEIC-Fotos vom iPhone kann Windows hier nicht lesen, sichere sie vorher als JPG.'}`,
    'Die alten Formate .doc und .xls gehen nicht. Sichere sie in Word oder Excel zuerst im neuen Format.'],
  ['Wie öffnen sich PDFs immer mit PaperSkip?', 'In den Einstellungen unter „Öffnen“.',
    isMacApp ? 'Für eine einzelne Datei: Rechtsklick, „Öffnen mit“, PaperSkip.' : 'Windows zeigt danach seine eigene Liste, dort wählst du PaperSkip für .pdf aus. Lass die Programmdatei danach an ihrem Platz.'],
  ['Wie suche und kopiere ich Text?', `${keyOf('F')} öffnet die Suche. Zum Kopieren zieh mit der Maus über den Text und drück ${keyOf('C')}.`, 'In eingescannten Seiten geht beides nicht, sie sind nur Bilder.'],
  ['Wie lese ich ein PDF im Vollbild?', `Mit der Leseansicht: ${keyOf('L')} oder der letzte Knopf in der Leiste unten rechts. Die Pfeiltasten blättern, Esc beendet.`],
  ['Wo ist das Inhaltsverzeichnis?', 'In der Leiste unten rechts, ganz links. Der Knopf erscheint nur, wenn das PDF eines mitbringt.'],
  ['Wie werde ich die Liste der letzten Dateien los?', 'In den Einstellungen unter „Öffnen“. Abschalten löscht sie auch. Deine Dateien bleiben, wo sie sind.'],
  ['Verlassen meine Dateien den Computer?', 'Nein, PaperSkip lädt nichts hoch. „E-Mail“ legt nur einen Entwurf mit dem PDF an, abschicken musst du ihn selbst.'],
  ['Wie mache ich Text fett, kursiv, unterstrichen oder größer?', 'Mit der kleinen Leiste am Text: F, K und U zeichnen ihn aus, das kleine und das große A ändern die Größe. Das gilt für den ganzen Text im Feld.', `Mit der Tastatur: ${keyOf('B')}, ${keyOf('I')} und ${keyOf('U')}.`],
  ['Wie werden alle Formularfelder gleich?', 'Bei „Ausfüllbar machen“ mit „Alles aufräumen“. Schrift, Größe, Breite und Höhe kannst du dort auch einzeln für alle Felder ändern.',
    `Nur für einige: Zieh auf einer freien Stelle einen Rahmen um sie oder klick sie mit gedrückter Umschalttaste an. ${keyOf('A')} markiert alle, wenn schon ein Feld markiert ist.`],
  ['Die Tabulatortaste springt im Formular hin und her. Was kann ich tun?', 'Wähl bei „Ausfüllbar machen“ die „Reihenfolge“. „Zeile für Zeile“ oder „Spalte für Spalte“ sortiert von selbst. Oder du klickst die Felder der Reihe nach an.',
    'Das geht auch bei Formularen aus anderen Programmen. Danach sichern.'],
  ['Wo lege ich neue Stempel an?', 'In den Einstellungen unter „Stempel“. Dort löschst du sie auch. Beim Werkzeug „Stempel“ liegen dann alle bereit.'],
  isMacApp && ['Wie unterschreibe ich auf dem iPhone oder iPad?', 'Wähl bei der Unterschrift „Neu auf dem iPhone“, bei mehreren Geräten danach deins. Halte das iPhone quer, mit der Kamera links.',
    'Die Unterschrift bleibt da, bis du PaperSkip beendest. Mit „Dauerhaft speichern“ liegt sie auch danach bereit.',
    'Das Gerät muss entsperrt in der Nähe liegen und denselben Apple Account haben wie dein Mac. WLAN, Bluetooth und Handoff müssen an sein.'],
  isMacApp && ['Wie kommen Fotos und Scans vom iPhone ins PDF?', 'Wähl „Vom iPhone“, dann dein Gerät und „Foto aufnehmen“ oder „Dokumente scannen“. Danach geht es auf dem Gerät weiter.',
    'Jedes Foto wird eine Seite. Ein Scan bringt alle Seiten auf einmal mit und füllt von selbst das A4-Blatt.'],
  ['Um meinen Scan ist ein weißer Rand. Wie wird daraus ein ganzes A4?', 'Schlag die Seite auf und wähl „Auf A4“. „Ganzes A4“ macht es mit einem Klick, „Alle Scans“ für das ganze Dokument.',
    'Oder du ziehst Ecken und Kanten selbst bis an den Blattrand. Zieh weiter darüber hinaus, um dunkle Ränder abzuschneiden. Der Knopf erscheint nur, wenn auf der Seite ein Scan oder Foto liegt.'],
  isMacApp && ['Kann ich direkt aus dem Finder unterschreiben?', 'Ja. Klick mit der rechten Maustaste auf die Datei und wähl „Mit PaperSkip unterschreiben“. Bei vielen Einträgen steht das unter „Dienste“.'],
  ['Sind das digitale Signaturen?', 'Nein. Unterschriften sind Bilder, keine Zertifikats-Signaturen.'],
  ['Wo liegen meine Unterschriften und Stempel?', 'Nur auf diesem Computer und nur für dein Benutzerkonto:', isMacApp ? '~/Library/Application Support/PaperSkip' : '%AppData%\\PaperSkip'],
  ['Was wird aus meiner Word- oder Excel-Datei?', 'Sie bleibt, was sie ist: Unterschrift, Stempel und Text kommen als Bild hinein. Änderst du mehr, etwa Seiten oder Formularfelder, bekommst du ein PDF.',
    'Schließ die Datei vorher in Word oder Excel, sonst überschreibt das spätere Sichern dort deine Unterschrift.'],
  ['Überschreibt „Sichern“ mein Original?', 'Nur, wenn du es willst. Beim ersten Mal fragt PaperSkip, ob es die Datei überschreiben oder eine neue anlegen soll. Danach sichert es ohne Frage in dieselbe Datei.', `Mit ${keyOf('S', true)} fragt es wieder.`],
  ['Kann ich gedruckten Text im PDF ändern?', 'Nein. Du kannst Text dazuschreiben und Formularfelder ausfüllen.'],
  ['Warum kann ich ein PDF nur lesen?', 'Es ist gegen Änderungen geschützt. „Bearbeiten …“ fragt nach dem Besitzer-Passwort, das kennt, wer den Schutz gesetzt hat.'],
  ['Ich habe das Passwort eines PDFs vergessen.', 'Dann kommt auch PaperSkip nicht hinein. Ein Passwort lässt sich nur entfernen, wenn du es kennst.'],
  ['Wie mache ich Schrift und Knöpfe im Programm größer?', `Mit ${keyOf('+')} und ${keyOf('-')}. ${keyOf('0')} stellt die normale Größe wieder her.`],
].filter(Boolean)

export const faq = () => [
  h('div', { class: 'einladung' }, h('p', {}, 'Neu hier? Die Einführung zeigt dir in sieben kurzen Schritten, was geht.'), button(null, 'Einführung ansehen', openIntro)),
  h('div', { class: 'fragen' }, questions.map(([question, ...answer]) => h('details', {}, h('summary', {}, question), h('div', { class: 'antwort' }, paragraphs(answer))))),
]

export const changes = () => versions.map(({ version, date, blocks }) => h('section', {}, h('h4', {}, version), date && h('p', { class: 'klein' }, date),
  blocks.map((block) => (Array.isArray(block) ? h('ul', {}, block.map((line) => h('li', {}, line))) : h('p', {}, block)))))

const parts = [
  ['PDF', 'pdf.js (Apache 2.0), pdf-lib (MIT)'], ['Word und Excel', 'docx-preview (Apache 2.0), JSZip (MIT)'], ['Programm', 'Wails (MIT), Go (BSD)'],
  ['Schriften', 'Barlow, Arimo, Carlito, Cousine, Tinos (alle SIL OFL 1.1), fontkit (MIT)'], ['Symbole', 'Tabler Icons (MIT)'],
]
export function info() {
  const text = h('pre', { tabIndex: 0, role: 'region', 'aria-label': 'Lizenztexte' })
  return [
    h('div', { class: 'ausweis' }, emblem(), h('div', {}, h('h4', {}, 'PaperSkip'), slogan(), h('p', {}, `Version ${versions[0].version}`), h('p', {}, '© 2026 Michael Söllner. MIT-Lizenz.'))),
    h('p', {}, 'PaperSkip nutzt freie Bausteine. Danke an alle, die daran arbeiten:'),
    h('dl', {}, parts.flatMap(([name, list]) => [h('dt', {}, name), h('dd', {}, list)])),
    h('details', { ontoggle: async () => { text.textContent ||= (await import('./lizenzen.txt?raw')).default } }, h('summary', {}, 'Lizenztexte'), text),
    h('p', { class: 'klein' }, 'Word, Excel, Outlook und Windows sind Marken von Microsoft. Mac, iPhone, iPad und Finder sind Marken von Apple. PaperSkip gehört zu keinem der beiden Unternehmen.'),
  ]
}
