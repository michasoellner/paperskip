// Die Bereiche „FAQ“, „Änderungen“ und „Info“ der Einstellungen.
import changelog from '../../CHANGELOG.md?raw'
import { isMacApp } from './backend.js'
import { parseChangelog } from './changelog.js'
import { button, emblem, h, keyOf, slogan } from './dom.js'
import { openIntro } from './einfuehrung.js'
import { language, t } from './sprache.js'

const lists = import.meta.glob('./sprachen/*.md', { query: '?raw', import: 'default', eager: true })
const versions = () => parseChangelog(lists[`./sprachen/${language()}.md`] ?? changelog)
const paragraphs = (lines) => lines.map((line) => h('p', {}, line))

const questions = () => [
  [t`Welche Dateien kann ich öffnen?`, t`PDF, Word (.docx, .docm), Excel (.xlsx, .xlsm) und Fotos (JPG, PNG, WebP, AVIF, HEIC, JXL, GIF, BMP).`,
    isMacApp ? t`Aus jedem Foto wird eine A4-Seite. Gesichert wird ein neues PDF, das Foto bleibt unverändert.`
      : t`Aus jedem Foto wird eine A4-Seite. Gesichert wird ein neues PDF, das Foto bleibt unverändert. HEIC-Fotos vom iPhone kann Windows hier nicht lesen, sichere sie vorher als JPG.`,
    t`Die alten Formate .doc und .xls gehen nicht. Sichere sie in Word oder Excel zuerst im neuen Format.`],
  [t`Wie öffnen sich PDFs immer mit PaperSkip?`, t`In den Einstellungen unter „Öffnen“.`,
    isMacApp ? t`Für eine einzelne Datei: Rechtsklick, „Öffnen mit“, PaperSkip.` : t`Windows zeigt danach seine eigene Liste, dort wählst du PaperSkip für .pdf aus. Lass die Programmdatei danach an ihrem Platz.`],
  [t`Wie suche und kopiere ich Text?`, t`${keyOf('F')} öffnet die Suche. Zum Kopieren zieh mit der Maus über den Text und drück ${keyOf('C')}.`, t`In eingescannten Seiten geht beides nicht, sie sind nur Bilder.`],
  [t`Wie lese ich ein PDF im Vollbild?`, t`Mit der Leseansicht: ${keyOf('L')} oder der letzte Knopf in der Leiste unten rechts. Die Pfeiltasten blättern, Esc beendet.`],
  [t`Wo ist das Inhaltsverzeichnis?`, t`In der Leiste unten rechts, ganz links. Der Knopf erscheint nur, wenn das PDF eines mitbringt.`],
  [t`Wie werde ich die Liste der letzten Dateien los?`, t`In den Einstellungen unter „Öffnen“. Abschalten löscht sie auch. Deine Dateien bleiben, wo sie sind.`],
  [t`Wie ändere ich die Sprache?`, t`In den Einstellungen unter „Sprache“. Dort legst du auch fest, ob PaperSkip bei jedem Start danach fragt.`],
  [t`Verlassen meine Dateien den Computer?`, t`Nein, PaperSkip lädt nichts hoch. „E-Mail“ legt nur einen Entwurf mit dem PDF an, abschicken musst du ihn selbst.`],
  [t`Wie mache ich Text fett, kursiv, unterstrichen oder größer?`, t`Mit der kleinen Leiste am Text: F, K und U zeichnen ihn aus, das kleine und das große A ändern die Größe. Das gilt für den ganzen Text im Feld.`, t`Mit der Tastatur: ${keyOf('B')}, ${keyOf('I')} und ${keyOf('U')}.`],
  [t`Wie werden alle Formularfelder gleich?`, t`Bei „Ausfüllbar machen“ mit „Alles aufräumen“. Schrift, Größe, Breite und Höhe kannst du dort auch einzeln für alle Felder ändern.`,
    t`Nur für einige: Zieh auf einer freien Stelle einen Rahmen um sie oder klick sie mit gedrückter Umschalttaste an. ${keyOf('A')} markiert alle, wenn schon ein Feld markiert ist.`],
  [t`Die Tabulatortaste springt im Formular hin und her. Was kann ich tun?`, t`Wähl bei „Ausfüllbar machen“ die „Reihenfolge“. „Zeile für Zeile“ oder „Spalte für Spalte“ sortiert von selbst. Oder du klickst die Felder der Reihe nach an.`,
    t`Das geht auch bei Formularen aus anderen Programmen. Danach sichern.`],
  [t`Wo lege ich neue Stempel an?`, t`In den Einstellungen unter „Stempel“. Dort löschst du sie auch. Beim Werkzeug „Stempel“ liegen dann alle bereit.`],
  isMacApp && [t`Wie unterschreibe ich auf dem iPhone oder iPad?`, t`Wähl bei der Unterschrift „Neu auf dem iPhone“, bei mehreren Geräten danach deins. Halte das iPhone quer, mit der Kamera links.`,
    t`Die Unterschrift bleibt da, bis du PaperSkip beendest. Mit „Dauerhaft speichern“ liegt sie auch danach bereit.`,
    t`Das Gerät muss entsperrt in der Nähe liegen und denselben Apple Account haben wie dein Mac. WLAN, Bluetooth und Handoff müssen an sein.`],
  isMacApp && [t`Wie kommen Fotos und Scans vom iPhone ins PDF?`, t`Wähl „Vom iPhone“, dann dein Gerät und „Foto aufnehmen“ oder „Dokumente scannen“. Danach geht es auf dem Gerät weiter.`,
    t`Jedes Foto wird eine Seite. Ein Scan bringt alle Seiten auf einmal mit und füllt von selbst das A4-Blatt.`],
  [t`Um meinen Scan ist ein weißer Rand. Wie wird daraus ein ganzes A4?`, t`Schlag die Seite auf und wähl „Auf A4“. „Ganzes A4“ macht es mit einem Klick, „Alle Scans“ für das ganze Dokument.`,
    t`Oder du ziehst Ecken und Kanten selbst bis an den Blattrand. Zieh weiter darüber hinaus, um dunkle Ränder abzuschneiden. Der Knopf erscheint nur, wenn auf der Seite ein Scan oder Foto liegt.`],
  isMacApp && [t`Kann ich direkt aus dem Finder unterschreiben?`, t`Ja. Klick mit der rechten Maustaste auf die Datei und wähl „Mit PaperSkip unterschreiben“. Bei vielen Einträgen steht das unter „Dienste“.`],
  [t`Sind das digitale Signaturen?`, t`Nein. Unterschriften sind Bilder, keine Zertifikats-Signaturen.`],
  [t`Wo liegen meine Unterschriften und Stempel?`, t`Nur auf diesem Computer und nur für dein Benutzerkonto:`, isMacApp ? '~/Library/Application Support/PaperSkip' : '%AppData%\\PaperSkip'],
  [t`Was wird aus meiner Word- oder Excel-Datei?`, t`Sie bleibt, was sie ist: Unterschrift, Stempel und Text kommen als Bild hinein. Änderst du mehr, etwa Seiten oder Formularfelder, bekommst du ein PDF.`,
    t`Schließ die Datei vorher in Word oder Excel, sonst überschreibt das spätere Sichern dort deine Unterschrift.`],
  [t`Überschreibt „Sichern“ mein Original?`, t`Nur, wenn du es willst. Beim ersten Mal fragt PaperSkip, ob es die Datei überschreiben oder eine neue anlegen soll. Danach sichert es ohne Frage in dieselbe Datei.`, t`Mit ${keyOf('S', true)} fragt es wieder.`],
  [t`Kann ich gedruckten Text im PDF ändern?`, t`Nein. Du kannst Text dazuschreiben und Formularfelder ausfüllen.`],
  [t`Warum kann ich ein PDF nur lesen?`, t`Es ist gegen Änderungen geschützt. „Bearbeiten …“ fragt nach dem Besitzer-Passwort, das kennt, wer den Schutz gesetzt hat.`],
  [t`Ich habe das Passwort eines PDFs vergessen.`, t`Dann kommt auch PaperSkip nicht hinein. Ein Passwort lässt sich nur entfernen, wenn du es kennst.`],
  [t`Wie mache ich Schrift und Knöpfe im Programm größer?`, t`Mit ${keyOf('+')} und ${keyOf('-')}. ${keyOf('0')} stellt die normale Größe wieder her.`],
].filter(Boolean)

export const faq = () => [
  h('div', { class: 'einladung' }, h('p', {}, t`Neu hier? Die Einführung zeigt dir in sieben kurzen Schritten, was geht.`), button(null, t`Einführung ansehen`, openIntro)),
  h('div', { class: 'fragen' }, questions().map(([question, ...answer]) => h('details', {}, h('summary', {}, question), h('div', { class: 'antwort' }, paragraphs(answer))))),
]

export const changes = () => versions().map(({ version, date, blocks }) => h('section', {}, h('h4', {}, version), date && h('p', { class: 'klein' }, date),
  blocks.map((block) => (Array.isArray(block) ? h('ul', {}, block.map((line) => h('li', {}, line))) : h('p', {}, block)))))

const parts = () => [
  ['PDF', 'pdf.js (Apache 2.0), pdf-lib (MIT)'], [t`Word und Excel`, 'docx-preview (Apache 2.0), JSZip (MIT)'], [t`Programm`, 'Wails (MIT), Go (BSD)'],
  [t`Schriften`, t`Barlow, Arimo, Carlito, Cousine, Tinos (alle SIL OFL 1.1), fontkit (MIT)`], [t`Symbole`, 'Tabler Icons (MIT)'],
]
export function info() {
  const text = h('pre', { tabIndex: 0, role: 'region', 'aria-label': t`Lizenztexte` })
  return [
    h('div', { class: 'ausweis' }, emblem(), h('div', {}, h('h4', {}, 'PaperSkip'), slogan(), h('p', {}, t`Version ${versions()[0].version}`), h('p', {}, t`© 2026 Michael Söllner. MIT-Lizenz.`))),
    h('p', {}, t`PaperSkip nutzt freie Bausteine. Danke an alle, die daran arbeiten:`),
    h('dl', {}, parts().flatMap(([name, list]) => [h('dt', {}, name), h('dd', {}, list)])),
    h('details', { ontoggle: async () => { text.textContent ||= (await import('./lizenzen.txt?raw')).default } }, h('summary', {}, t`Lizenztexte`), text),
    h('p', { class: 'klein' }, t`Word, Excel, Outlook und Windows sind Marken von Microsoft. Mac, iPhone, iPad und Finder sind Marken von Apple. PaperSkip gehört zu keinem der beiden Unternehmen.`),
  ]
}
