import { clamp, part, track } from './bogen.js'
import { stuecke, unterschrift } from './bilder.js'
import { h, icon } from './dom.js'
import { fromRight, later, number, t } from './sprache.js'

// Die Szenen am Himmel der Startseite: Dieselben Blätter wandern von einer Funktion zur nächsten. Alles hängt nur von der Zeit `u` ab,
// deshalb läuft es beim Zurückrollen rückwärts. Szene i spielt von u = i bis i + 1, Szene 0 ist die Unterschrift.
// Maße in Blattbreiten ab der Bildmitte. Ein Blatt ist 320 × 420 gezeichnet.

/** Je Szene: Wörter oben links, unten rechts (mit * davor zurückgenommen), Name und Satz der Funktion, Zeitpunkt für das Standbild */
export const scenes = [
  [later`*Kein Ausdruck. *Kein Scanner.`, later`*Nur deine Unterschrift.`, later`Unterschreiben`, later`Einmal anlegen, dann ein Klick.`, 0.95],
  [later`Drei Dateien.`, later`*Zusammen ein Dokument.`, later`Zusammenfügen`, later`Mehrere Dateien werden eine.`, 1.95],
  [later`*Ein Schnitt.`, later`*Zwei Dateien.`, later`Trennen`, later`Ein Klick auf die Schere.`, 2.94],
  [later`*Die *letzte Seite`, later`*kommt nach *vorn.`, later`Ordnen`, later`Seiten an ihren Platz ziehen.`, 3.62],
  [later`Leere *Seiten`, later`*fliegen raus.`, later`Leere Seiten entfernen`, later`PaperSkip findet sie selbst.`, 4.72],
  [later`*Klicken *und schreiben.`, later`*Direkt *auf *die Seite.`, later`Text schreiben`, later`Fett, kursiv, unterstrichen.`, 5.93],
  [later`Stempel *drauf.`, later`*Und erledigt.`, later`Stempeln`, later`Eigene Stempel, immer griffbereit.`, 6.66],
  [later`*Aus Linien`, later`*werden Felder *zum Ausfüllen.`, later`Formulare`, later`Felder erkennen und ausfüllen lassen.`, 7.96],
  [later`*Nur *mit Passwort`, later`*kommt *man hinein.`, later`Passwort`, later`Setzen und wieder entfernen.`, 8.94],
  [later`Word *bleibt Word.`, later`Excel *bleibt Excel.`, later`Word und Excel`, later`Öffnen, unterschreiben, sichern.`, 9.95],
  [later`*Ein *Wort suchen.`, later`*Sofort gefunden.`, later`Lesen und suchen`, later`Wort finden, Seite für Seite.`, 10.94],
]
export const END = 11.75

/** Weg eines Mitspielers: Halte [Zeit oder [von, bis], x, y, Drehung, Größe, Deckkraft, Wendung, Neigung] */
const way = (...stops) => stops.flatMap(([at, x = 0, y = 0, turn = 0, size = 1, seen = 1, yaw = 0, pitch = 0]) => [at].flat().map((u) => [u, [x, y, turn, size, seen, yaw, pitch]]))
const four = (i) => (i - 1.5) * 0.62, six = (i) => (i - 2.5) * 0.5 // Plätze in einer Reihe aus vier oder sechs Seiten

// ---------- Was auf den Blättern steht ----------

const draw = (inner, cls = '') => { const el = h('div', { class: `seitenbild ${cls}` }); el.innerHTML = `<svg viewBox="0 0 320 420">${inner}</svg>`; return el } // eigene, mitgelieferte Zeichnung
const head = (wide, color = 'var(--auf-papier)') => `<path class="kopfdruck" d="M34 52h${wide}" style="stroke:${color}"/>`
const lines = (list) => `<path class="zeilendruck" d="${list.map(([y, w, x = 34]) => `M${x} ${y}h${w}`).join('')}"/>`
/** Von rechts nach links gelesen, beginnt der Text am rechten Rand. */
const at = (x) => (fromRight() ? 320 - x : x)
const text = (x, y, words, size = 13, cls = '') => `<text class="${cls}" x="${at(x)}" y="${y}" font-size="${size}">${words}</text>`
const name = (move = '') => `<g transform="${move}"><path class="zug" pathLength="1" d="${unterschrift.zug}"/><circle class="punkt" cx="${unterschrift.punkt[0]}" cy="${unterschrift.punkt[1]}" r="3.4"/></g>`

const contract = `${head(120)}${lines([[92, 240], [110, 252], [128, 220], [146, 246], [164, 90]])}<path class="linie" d="M34 330h252"/>${name('translate(0 86)')}`
const bill = `${head(96, 'var(--stempelrot)')}${[108, 140, 172, 204, 236].map((y, i) => lines([[y, [130, 96, 148, 110, 84][i]], [y, 40, 246]])).join('')}<path class="linie" d="M34 268h252"/><path class="kopfdruck" d="M34 298h60M222 298h64"/>${lines([[346, 180], [364, 120]])}`
const photo = `${head(150)}<image href="${stuecke.foto}" x="34" y="84" width="252" height="150"/>${lines([[268, 252], [286, 236], [304, 246], [322, 210], [340, 120]])}`
const letter = () => `${head(140)}${lines([[92, 246], [110, 252], [128, 214], [146, 240]])}<text class="getippt gross" x="${at(34)}" y="254"></text><path class="linie" d="M${at(34)} 336h${fromRight() ? -170 : 170}"/><text class="getippt" x="${at(36)}" y="328" font-size="21"></text>${text(34, 354, t`Ort, Datum`, 11, 'blass')}
  <g class="abdruck" transform="translate(206 118) rotate(-9)"><rect x="-98" y="-28" width="196" height="56" rx="7"/><text y="12" font-size="34">${t`ERLEDIGT`}</text></g>`
const empty = () => `<rect class="leerrand" x="7" y="7" width="306" height="406" rx="4"/>${text(160, 222, t`Leer`, 34, 'blass mittig')}`

const boxAt = () => (fromRight() ? 266 : 34)
const answers = [[112, later`Name`, later`Alex Beispiel`], [170, later`Straße`, later`Gartenweg 14`], [228, later`Ort`, later`Apolda`]], ticks = [[290, later`Ich komme`], [326, later`Ich bringe Kuchen mit`]]
const form = () => `<g class="klartext">${text(34, 62, t`Anmeldung Sommerfest`, 22, 'stark')}
  ${answers.map(([y, label, value]) => `${text(34, y - 7, t(label), 12, 'blass')}<path class="linie" d="M34 ${y + 31}h252"/><rect class="formfeld" x="34" y="${y}" width="252" height="31" rx="3"/><text class="wertfeld" x="${at(42)}" y="${y + 21}" font-size="16">${t(value)}</text>`).join('')}
  ${ticks.map(([y, label]) => `<rect class="linie" fill="none" x="${boxAt()}" y="${y}" width="20" height="20"/><rect class="formfeld" x="${boxAt()}" y="${y}" width="20" height="20" rx="3"/><path class="hakenfeld" pathLength="1" d="M${boxAt() + 4.5} ${y + 10.5}l4 4.500 7.500 -9.500"/>${text(64, y + 15, t(label), 14)}`).join('')}
  <g class="suchlauf"><rect x="14" y="-44" width="292" height="44"/><path d="M14 0h292"/></g></g>
  <path class="wirr" d="${[62, 104, 130, 162, 188, 220, 246, 278, 304, 336].map((y, i) => `M34 ${y}h${[190, 252, 210, 252, 150, 236, 252, 120, 224, 176][i]}`).join('')}"/>`

const story = [later`Der Verein mietet den Festplatz für den`, later`Zeitraum vom 12. bis zum 14. Juni.`, '', later`Die Frist für eine Absage beträgt vier`, later`Wochen. Danach gilt die Miete als`, later`vereinbart.`, '', later`Strom und Wasser sind enthalten. Der`, later`Platz wird sauber übergeben.`]
/** Wo das gesuchte Wort in seiner Zeile steht: [linker Rand, Breite] */
function found() {
  const pen = document.createElement('canvas').getContext('2d'), line = t(story[3])
  pen.font = '12.5px system-ui'
  const before = pen.measureText(line.slice(0, line.indexOf(t`Frist`))).width, wide = pen.measureText(t`Frist`).width
  return [fromRight() ? 286 - before - wide : 34 + before, wide]
}
const word = ([left, wide] = found()) => `${text(34, 62, t`Vereinbarung`, 24, 'stark')}<rect class="fundstelle" x="${left - 2}" y="152" width="${wide + 4}" height="17" rx="2"/>${story.map((one, i) => text(34, 108 + i * 19, one && t(one), 12.5)).join('')}<path class="linie" d="M34 372h150"/>${text(fromRight() ? 136 : 34, 388, t`Unterschrift`, 11, 'blass')}${name('translate(24 276) scale(.42)')}`

const costs = [[later`Zelt`, 480], [later`Musik`, 350], [later`Strom`, 120], [later`Kuchen`, 0]], money = (sum) => number(sum, { minimumFractionDigits: 2 })
const sheet = () => `<rect class="tabellenkopf" x="34" y="40" width="252" height="26"/>${text(44, 58, t`Posten`, 13, 'stark')}${text(276, 58, t`Euro`, 13, 'stark rechts')}
  ${costs.map(([what, sum], i) => text(44, 88 + i * 28, t(what)) + text(276, 88 + i * 28, money(sum), 13, 'rechts')).join('')}${text(44, 200, t`Summe`, 13, 'stark')}${text(276, 200, money(950), 13, 'stark rechts')}
  <path class="linie" fill="none" d="M34 66h252v144h-252zM34 98h252M34 126h252M34 154h252M34 182h252M${at(170)} 40v170M34 40h252v26M34 40v26"/>
  ${[[54, 62], [104, 46], [154, 18], [204, 6]].map(([x, tall], i) => `<rect x="${x}" y="${312 - tall}" width="34" height="${tall}" style="fill:${['var(--sorte-excel)', 'var(--sorte-word)', 'var(--sorte-pdf)', 'var(--zettel)'][i]}"/>`).join('')}<path class="linie" d="M34 312h252"/><path class="linie" d="M34 372h150"/>${text(fromRight() ? 136 : 34, 388, t`Unterschrift`, 11, 'blass')}${name('translate(24 276) scale(.42)')}`

// ---------- Die Mitspieler ----------

/** Baut die Bühne auf. Liefert {el, show(u, seconds, sheet)}, `sheet` ist die Breite eines Blatts in Pixeln. */
export function buildStage() {
  const [left, wide] = found(), FOUND = [(left + wide / 2 - 160) / 320, -0.117], side = fromRight() ? -1 : 1 // Mitte der Fundstelle
  const el = h('div', { class: 'himmelsbuehne', 'aria-hidden': 'true' }), cast = []
  /** `wide`: Breite in Blattbreiten, `swing`: Takt des Schwebens. Was zusammengehört, schwebt im selben Takt. */
  const join = (one, stops, { wide, swing = 0 } = {}) => {
    one.classList.add('mitspieler')
    if (wide) one.style.width = `calc(var(--blatt) * ${wide})`
    el.append(one)
    cast.push({ el: one, stops, swing })
    return one
  }
  const paper = (front, stops, swing, back) => join(h('div', { class: 'blattflug' }, draw(front), back && draw(back, 'rueckseite')), stops, { wide: 1, swing })
  const piece = (src, wide, stops, props) => join(h('img', { src: stuecke[src], alt: '', draggable: false, ...props }), stops, { wide })
  const tag = (words, color, stops) => join(h('span', { class: 'namensschild', style: `--farbe:var(--${color})` }, h('span', {}, words), icon('check')), stops)

  paper(bill, way([1, -2.6, 0.5, -30, 0.74, 0], [[1.3, 1.46], -0.64, 0.05, -8, 0.74], [[1.72, 2], -0.02, 0.02, -5.5, 0.86], [[2.28, 2.62], four(1), 0, 0, 0.5], [[2.85, 3], four(1) - 0.13, 0, -2.5, 0.5],
    [[3.2, 3.48], four(1), 0, 0, 0.5], [[3.66, 4], four(2), 0, 0, 0.5], [[4.25, 4.66], six(3), 0, 0, 0.42], [[4.88, 5], four(2), 0, 0, 0.5], [5.24, 0.9, 2.2, 14, 0.5, 0]), 2.1)
  paper(photo, way([1, 2.6, 0.5, 30, 0.74, 0], [[1.34, 1.46], 0.64, 0.03, 8, 0.74], [[1.72, 2], 0.03, -0.01, 3.5, 0.86], [[2.28, 2.62], four(2), 0, 0, 0.5], [[2.85, 3], four(2) + 0.13, 0, 2.5, 0.5],
    [[3.2, 3.52], four(2), 0, 0, 0.5], [[3.7, 4], four(3), 0, 0, 0.5], [[4.25, 4.66], six(5), 0, 0, 0.42], [[4.88, 5], four(3), 0, 0, 0.5], [5.24, 2.6, 0.9, 24, 0.5, 0]), 4.4)
  const blanks = [1, 4].map((place, i) => paper(empty(), way([4 + i * 0.04, six(place), i ? 1.9 : -1.9, i ? 16 : -16, 0.42, 0], [[4.28 + i * 0.04, 4.48 + i * 0.06], six(place), 0, 0, 0.42], [4.6 + i * 0.06, six(place), -0.04, 24, 0.08, 0]), 1 + i * 2))
  const vertrag = paper(contract, way([1, 0, 0, -3, 1, 1, 12, 6], [[1.3, 1.46], 0, -0.02, 1.5, 0.74], [[1.72, 2], 0, 0, -1.5, 0.86], [[2.28, 2.62], four(0), 0, 0, 0.5], [[2.85, 3], four(0) - 0.13, 0.025, -2.5, 0.5],
    [[3.2, 3.44], four(0), 0, 0, 0.5], [[3.62, 4], four(1), 0, 0, 0.5], [[4.25, 4.66], six(2), 0, 0, 0.42], [[4.88, 5], four(1), 0, 0, 0.5], [5.24, -2.4, 1.4, -24, 0.5, 0]), 0)
  const zusage = paper(letter(), way([2, 2.6, 0.3, 24, 0.5, 0], [[2.3, 2.62], four(3), 0, 0, 0.5], [[2.85, 3], four(3) + 0.13, 0.025, 2.5, 0.5], [[3.2, 3.32], four(3), 0, 0, 0.5], [3.44, four(3), -0.42, 5, 0.56], [3.7, four(0), -0.42, -4, 0.56], [[3.84, 4], four(0), 0, 0, 0.5],
    [[4.25, 4.66], six(0), 0, 0, 0.42], [[4.88, 5], four(0), 0, 0, 0.5], [[5.28, 6.38], 0, 0, -1, 1], [6.42, 0, 0.01, -1, 0.975], [[6.5, 7], 0, 0, -1, 1], [[7.28, 8], 0, 0, 0, 1, 1, 180], [[8.28, 8.6], 0, 0, 0, 0.88, 1, 180], [8.64, 0, 0.012, 0, 0.86, 1, 180], [[8.7, 9], 0, 0, 0, 0.88, 1, 180], [9.26, 0.2, -2, 14, 0.7, 0, 180]), 0, form())

  piece('klammer', 0.34, way([1.7, 0.2, -1.7, 34, 1.2, 0], [[1.86, 2], 0.2, -0.53, 4], [2.16, 0.5, -1.8, -30, 1, 0]))
  const naht = join(h('div', { class: 'naht' }), way([2.2, 0, 0, 0, 1, 0], [[2.3, 2.68], 0], [2.8, 0, 0, 0, 1, 0]))
  const schere = join(h('div', { class: 'schere-flug' }, h('img', { src: stuecke.klingeLinks, alt: '' }), h('img', { src: stuecke.klingeRechts, alt: '' })), way([2.26, 0, 1.7, 0, 1, 0], [2.38, 0, 0.66], [2.72, 0, -0.56], [2.9, 0.1, -1.9, 10, 1, 0]), { wide: 0.52 })
  for (let i = 0; i < 4; i++) join(h('b', { class: 'ziffer' }, i + 1), way([3.1 + i * 0.02, four(i), 0.5, 0, 0.8, 0], [[3.2 + i * 0.02, 3.96], four(i), 0.45], [4.04, four(i), 0.45, 0, 0.9, 0]))
  for (const [i, place] of [1, 4].entries()) piece('flieger', 0.46, way([4.5 + i * 0.06, six(place), 0, -30, 0.3, 0], [4.62 + i * 0.06, six(place), -0.05, -14], [4.98, 1.7 + i * 0.3, -1.5 + i * 0.35, 8, 1.05, 0]))

  const leiste = join(h('div', { class: 'schriftleiste' }, [t`F|fett`, t`K|kursiv`, t`U|unterstrichen`, 'A'].map((sign, i) => h('span', { class: ['fett', 'kursiv', 'unterstrichen', ''][i] }, sign))), way([5.64, -0.18, 0, 0, 0.8, 0], [[5.7, 5.98], -0.18, -0.045], [6.05, -0.18, -0.08, 0, 0.9, 0]))
  piece('stempler', 0.6, way([6, 1.6, -1.6, 35, 1.2, 0], [6.24, 0.26, -0.8, 10, 1.15], [[6.39, 6.44], 0.17, -0.48, -9], [6.6, 0.34, -0.86, 10, 1.12], [6.86, 1.7, -1.7, 32, 1.2, 0]))

  piece('buegel', 0.62, way([8.02, 0, -1.9, -8, 1, 0], [[8.3, 8.6], 0, -0.16], [[8.66, 9], 0, -0.095], [9.2, 0, 1.7, 20, 1, 0]))
  piece('schloss', 0.62, way([8.02, 0, -1.9, -8, 1, 0], [[8.3, 9], 0, -0.06], [9.2, 0, 1.75, 20, 1, 0]))
  const kennwort = join(h('span', { class: 'kennwort' }, h('span')), way([8.24, 0, 0.42, 0, 0.8, 0], [[8.34, 9], 0, 0.36], [9.12, 0, 0.5, 0, 0.9, 0]))

  const tabelle = paper(sheet(), way([9.02, 2.7, 0.4, 24, 0.8, 0], [[9.34, 10], 0.5, 0.02, 4, 0.8], [10.26, 2.7, -0.3, 20, 0.8, 0]), 0)
  const brief = paper(word(), way([9, -2.7, 0.4, -24, 0.8, 0], [[9.32, 10], -0.5, 0, -4, 0.8], [[10.28, 11], 0, 0, 0, 1], [11.24, 0, 0, 0, 0.12, 0]), 0)

  tag(t`Vertrag.pdf`, 'sorte-pdf', way([1.24, 0, 0.5, 0, 1, 0], [[1.34, 1.46], 0, 0.6], [1.62, 0, 0.6, 0, 0.7, 0]))
  tag(t`Rechnung.pdf`, 'sorte-pdf', way([1.28, -0.7, 0.5, 0, 1, 0], [[1.38, 1.46], -0.7, 0.67], [1.62, 0, 0.6, 0, 0.7, 0]))
  tag(t`Fotos.pdf`, 'sorte-pdf', way([1.32, 0.7, 0.5, 0, 1, 0], [[1.42, 1.46], 0.7, 0.65], [1.62, 0, 0.6, 0, 0.7, 0]))
  tag(t`Alles.pdf`, 'sorte-pdf', way([1.78, 0, 0.6, 0, 0.7, 0], [[1.88, 2], 0, 0.7], [2.1, 0, 0.6, 0, 0.9, 0])).classList.add('gut')
  tag(t`Vertrag.pdf`, 'sorte-pdf', way([2.78, -0.75, 0.38, 0, 0.8, 0], [[2.88, 3], -0.75, 0.47], [3.1, -0.75, 0.5, 0, 0.9, 0]))
  tag(t`Anhang.pdf`, 'sorte-pdf', way([2.8, 0.75, 0.38, 0, 0.8, 0], [[2.9, 3], 0.75, 0.47], [3.1, 0.75, 0.5, 0, 0.9, 0]))
  const files = [tag(t`Vereinbarung.docx`, 'sorte-word', way([9.3, -0.5, 0.5, 0, 0.8, 0], [[9.42, 10], -0.5, 0.63], [10.1, -0.5, 0.7, 0, 0.9, 0])), tag(t`Kosten.xlsx`, 'sorte-excel', way([9.34, 0.5, 0.5, 0, 0.8, 0], [[9.46, 10], 0.5, 0.65], [10.1, 0.5, 0.7, 0, 0.9, 0]))]

  const suche = join(h('span', { class: 'suchzeile' }, icon('search'), h('span')), way([10.22, 0, -0.7, 0, 0.8, 0], [[10.34, 11], 0, -0.8], [11.1, 0, -0.9, 0, 0.9, 0]))
  const glass = way([10.4, 1.5, 0.9, 20, 1, 0], [10.6, 0.16, 0.2], [[10.8, 11], ...FOUND], [11.16, -1.6, 0.9, -20, 1, 0]), zoomed = draw(word(), 'vergroessert')
  join(h('div', { class: 'glas' }, zoomed), glass)
  piece('lupe', 0.9, glass)
  const zeiger = join(draw(''), way([3.08, 1.6, 0.9, 0, 1, 0], [3.3, four(3), 0.08], [3.44, four(3), -0.34], [3.7, four(0), -0.34], [3.84, four(0), 0.08], [3.98, -0.4, 0.9, 0, 1, 0],
    ...[[5.14, 1.2, 0.9, 0, 1, 0], [[5.36, 5.5], -0.36, 0.38], [[5.55, 5.68], -0.34, 0.13], [5.73, -0.335, -0.03], [5.79, -0.23, -0.03], [5.85, -0.125, -0.03], [[5.91, 5.97], -0.02, -0.03], [6.1, 1.2, 0.9, 0, 1, 0]].map(([u, x, ...rest]) => [u, x * side, ...rest])))
  zeiger.innerHTML = '<svg viewBox="-24 -24 48 48"><path d="M0 0v22l5.400-4.800 3.700 8.300 4.200-1.900-3.700-8.200h7.200z"/></svg>'
  zeiger.className = 'zeiger mitspieler'
  piece('flieger', 0.8, way([11.1, 0, 0, 0, 0.2, 0], [11.26, 0, 0, -10], [11.46, -1.05, 0.3, 40, 0.9], [11.75, 1.02, -0.74, 0, 0.9]))

  // ---------- Was sich auf den Blättern tut ----------
  const all = (where, what) => [...where.querySelectorAll(what)], [ink] = all(vertrag, '.zug'), [dot] = all(vertrag, '.punkt')
  const fields = all(zusage, '.formfeld'), values = all(zusage, '.wertfeld'), hooks = all(zusage, '.hakenfeld'), [scan] = all(zusage, '.suchlauf'), [plain] = all(zusage, '.klartext'), [secret] = all(zusage, '.wirr'), [stamp] = all(zusage, '.abdruck'), [big, small] = all(zusage, '.getippt')
  const marks = [...all(brief, '.fundstelle'), ...all(zoomed, '.fundstelle')], rims = blanks.map((one) => one.querySelector('.leerrand')), signed = [brief, tabelle, zoomed].map((one) => [one.querySelector('.zug'), one.querySelector('.punkt')])
  const write = (box, words) => { if (box.textContent !== words) box.textContent = words }
  /** So weit getippt, solange der Zeiger dort ist mit Schreibmarke. */
  const typed = (words, q, here) => words.slice(0, Math.round(q * words.length)) + (here ? '|' : '')

  function details(u, sheet) {
    small.style.opacity = big.style.opacity = u > 5.3 ? 1 : 0
    write(small, typed(t`Apolda, 12. Mai`, part(u, 5.39, 5.52), u > 5.37 && u < 5.54))
    write(big, typed(t`Ich komme gern!`, part(u, 5.57, 5.68), u > 5.55 && u < 5.98))
    const looks = [5.73, 5.79, 5.85, 5.91].map((at) => u > at)
    looks.forEach((on, i) => { leiste.children[i].classList.toggle('an', on); if (i < 3) big.classList.toggle(['fett', 'kursiv', 'unterstrichen'][i], on) })
    big.style.fontSize = `${22 + 8 * part(u, 5.91, 5.95)}px`
    stamp.style.opacity = u > 6.42 ? 1 : 0
    rims.forEach((rim, i) => { rim.style.opacity = part(u, 4.34 + i * 0.05, 4.4 + i * 0.05) })
    const down = part(u, 7.3, 7.62)
    scan.style.opacity = down > 0 && down < 1 ? 1 : 0
    scan.style.transform = `translateY(${90 + 280 * down}px)`
    fields.forEach((field, i) => { const q = part(u, 7.345 + i * 0.05, 7.42 + i * 0.05); field.style.opacity = q > 0 ? 1 : 0; field.style.transform = `scaleX(${q})` })
    values.forEach((value, i) => { const rest = `${100 - 100 * part(u, 7.64 + i * 0.06, 7.7 + i * 0.06)}%`; value.style.clipPath = fromRight() ? `inset(-20% 0 -20% ${rest})` : `inset(-20% ${rest} -20% 0)` })
    hooks.forEach((hook, i) => { const q = part(u, 7.83 + i * 0.05, 7.88 + i * 0.05); hook.style.opacity = q > 0 ? 1 : 0; hook.style.strokeDashoffset = 1 - q })
    const shut = part(u, 8.6, 8.72)
    plain.style.opacity = 1 - shut
    secret.style.opacity = shut
    write(kennwort.firstChild, typed('••••••••', part(u, 8.38, 8.56), u > 8.36 && u < 8.6))
    signed.forEach(([pen, end], i) => { const q = part(u, 9.5 + (i % 2) * 0.1, 9.74 + (i % 2) * 0.1); pen.style.strokeDashoffset = 1 - q; end.style.opacity = q === 1 ? 1 : 0 })
    files.forEach((file, i) => file.classList.toggle('gut', u > 9.8 + i * 0.05))
    write(suche.lastChild, typed(t`Frist`, part(u, 10.38, 10.52), u > 10.36 && u < 10.56))
    for (const mark of marks) mark.style.opacity = part(u, 10.54, 10.6)
    const [x, y] = track(glass, u)
    zoomed.style.transform = `translate(${-x * 1.9 * sheet}px, ${-y * 1.9 * sheet}px)`
    const cut = part(u, 2.36, 2.74), open = cut > 0 && cut < 1 ? 13 + 13 * Math.sin(cut * 44) : 14
    schere.children[0].style.transform = `rotate(${open}deg)`
    schere.children[1].style.transform = `rotate(${-open}deg)`
    naht.style.clipPath = `inset(0 0 ${cut * 100}% 0)`
  }

  /** `sign`: wie weit unterschrieben ist, `open`: wie weit der Himmel offen steht, `early`: Wendung des Vertrags davor. */
  function show(u, seconds, sheet, { sign = 1, open = 1, early = 0 } = {}) {
    for (const one of cast) {
      const [x, y, turn, size, seen, yaw, pitch] = track(one.stops, u), shown = seen > 0.01, { style } = one.el
      style.visibility = shown ? '' : 'hidden'
      if (!shown) continue
      const back = one.el.lastChild?.classList?.contains('rueckseite') && yaw > 90, first = one.el === vertrag && u <= 1
      if (one.el === zusage) for (const side of one.el.children) side.style.visibility = (side === one.el.lastChild) === back ? '' : 'hidden'
      style.opacity = clamp(seen * 1.6)
      style.transform = `translate(-50%, -50%) translate(${x * sheet}px, ${y * sheet + Math.sin(seconds * 1.6 + one.swing) * 6 * size}px) perspective(1100px) rotateX(${pitch}deg) rotateY(${(back ? yaw - 180 : yaw) + (first ? early : 0)}deg) rotate(${turn}deg) scale(${size * (first ? 0.5 + 0.5 * open : 1)})`
    }
    ink.style.strokeDashoffset = 1 - sign
    dot.style.opacity = sign === 1 ? 1 : 0
    details(u, sheet)
  }
  return { el, show }
}
