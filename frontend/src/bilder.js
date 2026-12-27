// Bilder der Gestaltung „Papierflug“: alle selbst gezeichnet, als Scherenschnitt aus übereinander liegenden Papierlagen.
// Jede Lage wirft einen Schatten auf die darunter, das Korn darüber (`korn`) macht aus Flächen Papier. 300 × 396, oben links steht der Titel.

const c = { muschel: '#F1ECEA', creme: '#FBF5EC', sand: '#EBC9AE', pfirsich: '#DDAD95', koralle: '#D0785E', rose: '#BF9FA5', flieder: '#B0AEC6', eis: '#BAD9E6', hafen: '#7DA3BB', schiefer: '#4C6165', tief: '#2C4A63', nacht: '#232B45', tinte: '#1F2430', licht: '#F6DC9A' }

// Schatten aus versetzten, breiter werdenden Umrissen. Ein Weichzeichner sähe gleich aus, kostet in WebKit aber über 100 ms je Bild.
const defs = '<style>.d *{fill:#1F2430!important;stroke:#1F2430!important;stroke-opacity:1!important}.d [fill=none]{fill:none!important}.d>g>:not([fill=none]),.d>g>g>:not([fill=none]){stroke-width:var(--w)!important;stroke-linejoin:round}</style>'
const schatten = [[1, 1, 0.13], [2.5, 3, 0.07], [4, 6, 0.05], [5.5, 9, 0.04], [7, 13, 0.03], [8.5, 17, 0.02]]
const lage = (inner) => `${schatten.map(([down, wide, dark]) => `<g class="d" style="--w:${wide}" opacity="${dark}" transform="translate(0 ${down})"><g>${inner}</g></g>`).join('')}<g>${inner}</g>`
const form = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" stroke="#fff" stroke-opacity=".28" stroke-width="1" ${extra}/>`
const kreis = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="#fff" stroke-opacity=".28"/>`
const strich = (d, color, width = 4, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
/** Eine Welle über die ganze Breite: Höhe y, Ausschlag, halbe Wellenlänge, Versatz. */
const welle = (y, up, half, shift, fill) => lage(form(`M${-half * 2 - shift} ${y}q${half / 2} ${-up} ${half} 0${`t${half} 0`.repeat(Math.ceil(420 / half) + 2)}V420H${-half * 2 - shift}z`, fill))
const zeilen = (x, y, widths, color = c.hafen, gap = 13, thick = 4) => strich(widths.map((w, i) => `M${x} ${y + i * gap}h${w}`).join(''), color, thick, 'stroke-opacity=".75"')
const blatt = (x, y, w, turn, fill = c.creme, inside = '') => lage(`<g transform="translate(${x} ${y}) rotate(${turn})">${form(`M${-w / 2} ${-w * 0.7}h${w * 0.76}l${w * 0.24} ${w * 0.24}v${w * 1.16}h${-w}z`, fill)}${form(`M${w * 0.26} ${-w * 0.7}v${w * 0.24}h${w * 0.24}z`, '#E3D8CC')}<g transform="translate(${-w / 2} ${-w * 0.7})">${inside}</g></g>`)
const bild = (sky, ...layers) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 396" width="600" height="792">${defs}<rect width="300" height="396" fill="${sky}"/>${layers.join('')}</svg>`

const klammer = (x, y, turn, color) => lage(`<g transform="translate(${x} ${y}) rotate(${turn})">${strich('M14 -34v66a14 14 0 0 1-28 0v-84a22 22 0 0 1 44 0v90a30 30 0 0 1-60 0v-62', color, 8)}${strich('M13 -34v66a14 14 0 0 1-28 0v-84', '#fff', 1.5, 'stroke-opacity=".4"')}</g>`)
const schere = (x, y, turn, size = 1, klinge = c.tief, dunkler = '#3D6482') => lage(`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${form('M-5 6L-24 -104Q-13 -112 -7 -100L9 0z', klinge)}${form('M5 6L24 -104Q13 -112 7 -100L-9 0z', dunkler)}<circle cx="-21" cy="36" r="19" fill="none" stroke="${c.koralle}" stroke-width="11"/><circle cx="21" cy="36" r="19" fill="none" stroke="${c.koralle}" stroke-width="11"/>${strich('M-9 18L6 -6M9 18L-6 -6', c.koralle, 11)}${kreis(0, -2, 4.5, c.tinte)}</g>`)
const flieger = (x, y, size = 1, turn = 0) => lage(`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${form('M100 -70L-96 6L-34 32z', c.creme)}${form('M100 -70L-34 32L-22 78L-2 44z', '#D9CCC0')}${form('M100 -70L-10 40L46 70z', '#F4EADF')}${form('M-22 78L-2 44L16 54z', '#C3B4A8')}</g>`)
const boot = (x, y, size = 1, turn = 0, inside = '') => lage(`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${form('M0 -96L46 6H-46z', c.creme)}${form('M0 -96L46 6H0z', '#E9DDD0')}${form('M-100 -18L-46 6H46L100 -18L66 48H-66z', '#F7EEE3')}${form('M-100 -18L-46 6L0 48H-66z', c.creme)}${inside}</g>`)
const haken = (x, y, size, color) => strich(`M${x - size} ${y}l${size * 0.7} ${size * 0.8}l${size * 1.3} ${-size * 1.7}`, color, size * 0.42)
const ziffer = { 1: 'M-7 -12L3 -20V20', 2: 'M-11 -10a11 11 0 1 1 20 7L-11 20H12', 3: 'M-10 -19H10L-1 -4a12 12 0 1 1-10 18' }
const haus = (x, w, h, fill, dach, fenster) => lage(`${form(`M${x} ${330 - h}h${w}v${h + 20}h${-w}z`, fill)}${form(`M${x - 6} ${330 - h}L${x + w / 2} ${330 - h - 34}L${x + w + 6} ${330 - h}z`, dach)}`) + fenster
const feld = (x, y, w, h, color = c.creme) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5" fill="${color}" stroke="${c.tinte}" stroke-width="2"/>`

const zug = 'M34 214c14-54 34-84 44-66s-34 84-20 88 40-66 54-62-18 54 2 54 24-50 42-50-14 48 4 50 26-70 44-94-8 96 14 92 26-44 44-44 0 38 22 38'

/** Was PaperSkip kann, eine Karte je Handgriff: [Titel, Satz, Schriftfarbe, Bild] */
export const karten = [
  ['Zusammen\u00adfügen', 'Mehrere Dateien werden eine.', c.tinte, bild('#F0CDB9',
    lage(kreis(222, 142, 50, c.licht)), welle(262, 34, 74, 20, c.flieder),
    blatt(112, 214, 112, -13, '#F1E4D6', zeilen(16, 34, [54, 76, 66, 78, 40], c.rose)), blatt(172, 226, 112, 8, c.creme, zeilen(16, 34, [50, 78, 70, 78, 58, 34])),
    klammer(168, 154, 8, c.tief), welle(334, 26, 62, 0, c.hafen), welle(366, 20, 52, 30, c.tief))],
  ['Trennen', 'Ein Klick auf die Schere.', c.tinte, bild(c.eis,
    welle(214, 40, 92, 10, '#D7E6EA'), welle(280, 28, 70, 40, c.hafen),
    lage(`<g transform="rotate(-7 100 210)">${form('M42 116H138L130 144l12 26l-13 28l12 28l-13 28l10 26H42z', c.creme)}${zeilen(58, 146, [54, 62, 48, 62, 36], c.rose, 20)}</g>`),
    lage(`<g transform="translate(20 4) rotate(8 200 210)">${form('M146 116H212l28 28V280H146l-10 -26l13 -28l-12 -28l13 -28l-12 -26z', '#F4EADF')}${form('M212 116v28h28z', '#E3D8CC')}${zeilen(166, 156, [40, 54, 46, 54], c.rose, 20)}</g>`),
    welle(346, 22, 58, 10, c.schiefer), schere(152, 312, 4, 1.05))],
  ['Ordnen', 'Seiten an ihren Platz ziehen.', c.tinte, bild('#CFCBE0',
    lage(kreis(76, 142, 32, c.creme)), welle(236, 44, 100, 50, c.flieder),
    ...[[70, 262, -4, 1, c.sand], [150, 222, 0, 2, c.creme], [230, 182, 4, 3, c.pfirsich]].map(([x, y, turn, n, fill]) => blatt(x, y, 84, turn, fill, `<g transform="translate(42 62) scale(1.15)">${strich(ziffer[n], c.tinte, 7)}</g>`)),
    welle(322, 30, 70, 0, '#8E8FB4'), welle(360, 22, 54, 30, c.nacht))],
  ['Leere Seiten entfernen', 'PaperSkip findet sie selbst.', c.tinte, bild('#EFD3CB',
    lage(kreis(96, 170, 40, c.creme)), strich('M22 330C70 260 60 210 118 232S116 300 84 276S112 214 150 236', c.koralle, 3.5, 'stroke-dasharray="1 11"'),
    lage(form('M170 180q12 -26 36 -16q14 -24 38 -8q28 -6 30 22h-104z', c.muschel)), flieger(176, 226, 1.02, -4),
    welle(318, 30, 80, 20, c.pfirsich), welle(350, 24, 60, 0, c.koralle), welle(376, 16, 46, 20, '#7E4A44'))],
  ['Text schreiben', 'Fett, kursiv, unterstrichen.', c.tinte, bild(c.sand,
    welle(196, 40, 96, 30, '#F3DDC8'), welle(256, 34, 78, 0, c.pfirsich),
    lage(form('M60 310L118 142H158L216 310H176L164 270H112L100 310zM121 240H155L138 184z', c.creme, 'fill-rule="evenodd"')),
    lage(form('M228 156h34v9h-12v138h12v9h-34v-9h12v-138h-12z', c.tief)), welle(330, 24, 60, 40, c.hafen), welle(364, 20, 50, 10, c.schiefer))],
  ['Unter\u00adschreiben', 'Einmal anlegen, dann ein Klick.', c.creme, bild(c.tief,
    welle(150, 36, 90, 20, '#35597A'), welle(222, 32, 74, 60, '#43708F'), welle(300, 26, 62, 10, '#35597A'), welle(352, 20, 52, 30, c.nacht),
    lage(`<g transform="translate(6 52) scale(.78)">${strich(zug, c.creme, 9)}</g>`), lage(`<g transform="translate(236 236) rotate(24)">${form('M0 0L-19 -56Q-22 -84 -13 -112H13Q22 -84 19 -56z', c.licht)}${form('M-14 -112h28v-84h-28z', c.koralle)}${strich('M0 -6V-52', c.tinte, 3)}${kreis(0, -58, 6, c.tinte)}</g>`))],
  ['Stempeln', 'Bezahlt, geprüft, erledigt.', c.tinte, bild('#F4E6DC',
    welle(210, 36, 88, 0, '#F0CDB9'), lage(kreis(150, 214, 90, c.koralle)), `<circle cx="150" cy="214" r="74" fill="none" stroke="${c.creme}" stroke-width="4"/><circle cx="150" cy="214" r="64" fill="none" stroke="${c.creme}" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>`,
    haken(146, 208, 34, c.creme), welle(296, 26, 64, 30, c.rose), welle(334, 24, 56, 0, c.flieder), welle(366, 18, 48, 24, c.tief))],
  ['Formulare', 'Felder anlegen, ausfüllen lassen.', c.tinte, bild('#CFE4EC',
    lage(kreis(232, 128, 30, c.creme)), welle(236, 30, 90, 40, c.hafen),
    haus(24, 78, 116, c.pfirsich, c.koralle, feld(40, 236, 46, 15) + feld(40, 262, 46, 15) + feld(40, 288, 15, 15) + haken(47, 294, 6, c.koralle)),
    haus(108, 84, 158, c.creme, c.schiefer, feld(124, 194, 52, 15) + feld(124, 220, 52, 15) + feld(124, 246, 52, 40, '#F4EADF')),
    haus(198, 78, 100, c.licht, c.tief, feld(214, 252, 15, 15) + haken(221, 258, 6, c.koralle) + feld(214, 278, 46, 15)),
    welle(338, 18, 60, 0, c.schiefer), welle(366, 16, 46, 20, c.tief))],
  ['Passwort', 'Nur wer es kennt, kommt hinein.', c.creme, bild(c.nacht,
    [[40, 110], [96, 142], [250, 96], [222, 168], [66, 196], [272, 214], [30, 250]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1.6 + (i % 3) * 0.7}" fill="${c.licht}"/>`).join(''),
    `<path d="M154 142L-20 84V210zM154 142L320 92V204z" fill="${c.licht}" opacity=".26"/>`, welle(300, 30, 90, 10, '#33406B'),
    lage(form('M112 330L126 166H182L196 330z', c.creme) + form('M121 226H187L190.5 268H117.5z', c.koralle)), lage(form('M122 166h64v-10h-64zM132 156v-30h44v30z', c.tief) + form('M126 126L154 100L182 126z', c.koralle)), `<rect x="141" y="130" width="26" height="22" rx="3" fill="${c.licht}"/>`,
    `<path d="M154 282a12 12 0 0 1 6 22.4l5 25.6h-22l5 -25.6a12 12 0 0 1 6 -22.4z" fill="${c.tinte}"/>`,
    lage(form('M64 352L92 322L132 334L186 324L226 330L250 356z', c.schiefer)), welle(352, 20, 56, 30, c.tief), welle(376, 14, 44, 0, c.tinte))],
  ['Word-Dateien', 'Öffnen, unterschreiben, sichern.', c.tinte, bild('#D9D3E4',
    lage(kreis(216, 176, 56, '#F0CDB9')), welle(250, 34, 84, 0, c.flieder), welle(292, 28, 70, 30, c.hafen),
    boot(148, 268, 1.12, -4, strich('M-14 -40h22M-22 -24h34M-30 -8h48', c.tief, 4, 'stroke-opacity=".7"') + strich('M-52 22h104M-46 34h70', c.tief, 4, 'stroke-opacity=".55"')),
    welle(326, 24, 60, 10, '#5D88A4'), welle(362, 18, 50, 26, c.tief))],
  ['Excel-Dateien', 'So, wie sie gedruckt würden.', c.tinte, bild('#E7D9C4',
    lage(`<g transform="rotate(-9 150 250)">${[0, 1, 2, 3, 4].flatMap((r) => [0, 1, 2, 3].map((k) => form(`M${-26 + k * 88} ${118 + r * 60}h84v56h-84z`, [c.schiefer, '#8FA98F', c.sand, '#6F8F86', '#B9C7A2', c.pfirsich, '#A7B98F'][(r * 3 + k * 5) % 7]))).join('')}${strich('M-20 148h60M-20 160h44M68 268h60M68 280h40M244 206h50M156 326h60M156 338h36', c.creme, 3, 'stroke-opacity=".7"')}</g>`),
    lage(`<g transform="rotate(-9 150 250)">${form('M146 234h92v64h-92z', c.creme)}<rect x="146" y="234" width="92" height="64" fill="none" stroke="${c.koralle}" stroke-width="5"/>${strich('M164 256h54M164 274h34', c.tief, 5)}</g>`),
    lage(form('M-10 372C60 340 90 392 160 366S260 340 310 352V410H-10z', c.hafen)))],
  ['Lesen und suchen', 'Wort finden, Seite für Seite.', c.creme, bild(c.schiefer,
    welle(178, 34, 84, 20, '#5E7A80'), welle(238, 30, 72, 50, '#73939B'), welle(296, 26, 62, 0, '#5E7A80'), welle(346, 22, 54, 26, '#3B4E53'),
    lage(strich('M202 282L252 344', c.koralle, 24)), lage(kreis(142, 210, 88, c.tinte)), `<clipPath id="l"><circle cx="142" cy="210" r="74"/></clipPath><g clip-path="url(#l)"><rect x="60" y="120" width="170" height="180" fill="${c.eis}"/>${lage(kreis(180, 176, 20, c.licht))}${boot(138, 236, 0.62, -5)}${welle(248, 26, 58, 14, c.hafen)}${welle(272, 18, 44, 30, c.tief)}</g>`,
    strich('M88 176a62 62 0 0 1 34 -28', '#fff', 6, 'stroke-opacity=".75"'))],
].map(([titel, satz, farbe, svg]) => ({ titel, satz, farbe, src: `data:image/svg+xml,${encodeURIComponent(svg)}` }))

/** Das Korn des Papiers, liegt über jeder Karte. Es wird nur einmal gerechnet. */
export const korn = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 396" width="600" height="792"><filter id="k" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .12  0 0 0 0 .14  0 0 0 0 .19  0 0 0 -1.5 .95"/></filter>
<filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".02 .3" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2 1.1"/></filter><rect width="300" height="396" filter="url(#f)" opacity=".1"/><rect width="300" height="396" filter="url(#k)" opacity=".2"/></svg>`)}`

const alone = (box, inner, width = 480, height = 480) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${width}" height="${height}">${defs}${inner}</svg>`)}`
/** Eine Hälfte der Schere, Drehpunkt in der Bildmitte. `side`: 1 oder -1, spiegelt sie. */
const klinge = (side, blade) => alone('-140 -140 280 280', lage(`<g transform="scale(${side} 1)">${form('M5 6L24 -118Q13 -126 7 -112L-9 0z', blade)}<circle cx="-23" cy="42" r="21" fill="none" stroke="${c.koralle}" stroke-width="12"/>${strich('M-10 22L6 -6', c.koralle, 12)}</g>`) + kreis(0, -2, 4.5, c.tinte))
/** Einzelne Stücke für den Flug und die Szenen am Himmel. */
export const stuecke = {
  flieger: alone('-120 -100 240 240', flieger(0, 0, 1)), klammer: alone('-90 -100 200 200', klammer(4, -6, 16, c.hafen)),
  klingeLinks: klinge(1, '#3D6482'), klingeRechts: klinge(-1, c.tief),
  stempler: alone('-110 -160 220 220', lage(form('M-58 14h116q10 0 10 10v20h-136v-20q0 -10 10 -10z', c.tief)) + lage(form('M-20 14Q-24 -30 -34 -62h68Q24 -30 20 14z', c.koralle)) + lage(form('M-42 -96a42 38 0 0 1 84 0q0 34 -42 34t-42 -34z', '#B9614A')) + strich('M-22 -104a26 20 0 0 1 20 -16', '#fff', 6, 'stroke-opacity=".5"')),
  buegel: alone('-120 -140 240 240', lage(strich('M-44 20V-42a44 44 0 0 1 88 0V20', c.schiefer, 20))),
  schloss: alone('-120 -140 240 240', lage(form('M-70 -20q0 -12 12 -12h116q12 0 12 12v88q0 14 -14 14h-112q-14 0 -14 -14z', c.licht)) + `<path d="M0 4a14 14 0 0 1 7 26l6 26h-26l6 -26a14 14 0 0 1 7 -26z" fill="${c.tinte}"/>`),
  lupe: alone('-140 -140 280 280', lage(strich('M66 66L112 112', c.koralle, 26)) + lage(`<circle r="84" fill="none" stroke="${c.tinte}" stroke-width="18"/>`) + strich('M-58 -30a66 66 0 0 1 34 -32', '#fff', 6, 'stroke-opacity=".8"')),
  foto: alone('0 0 252 150', `<rect width="252" height="150" fill="#F0CDB9"/>${lage(kreis(186, 48, 22, c.licht))}${welle(82, 24, 54, 10, c.flieder)}${welle(108, 18, 44, 30, c.hafen)}${welle(130, 12, 36, 0, c.tief)}`, 504, 300),
}
/** Unterschrift, 300 breit. Sie endet mit einem Punkt. */
export const unterschrift = { zug, punkt: [292, 236] }

// ---------- Pixel-Zeichen: 9 × 9, daraus entsteht die Überschrift ----------

const farben = { k: 'currentColor', b: c.hafen, w: c.creme, p: c.pfirsich, r: c.koralle }
const muster = {
  flieger: '........k ......kkw ....kkwwk ..kkwwwk. kkwwwwkb. ..kkwkbb. ....kbk.. ....kk... ....k....',
  blatt: '.kkkkk... .kwwwkk.. .kwwwkkk. .kbbbwwk. .kwwwwwk. .kbbbbwk. .kwwwwwk. .kbbwwwk. .kkkkkkk.',
  stift: '......kk. .....kppk ....kpppk ...kpppk. ..kpppk.. .kwppk... .kwwk.... .kkk..... k........',
  stempel: '...kkk... ..krrrk.. ..krrrk.. ...krk... ...krk... .kkrrrkk. krrrrrrrk kkkkkkkkk .bbbbbbb.',
  schere: '.k.....k. .kk...kk. ..kk.kk.. ...kkk... ....k.... ..kk.kk.. .krk.krk. .krk.krk. ..k...k..',
  schloss: '...kkk... ..k...k.. ..k...k.. .kkkkkkk. .kpppppk. .kppkppk. .kppkppk. .kpppppk. .kkkkkkk.',
  haken: '......... ........k .......kb ......kb. .k...kb.. .bk.kb... ..bkb.... ...b..... .........',
}
export const pixel = Object.values(muster).map((rows) => `<svg viewBox="0 0 9 9" shape-rendering="crispEdges">${rows.split(' ').flatMap((row, y) => [...row].map((k, x) => (k === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${farben[k]}"/>`))).join('')}</svg>`)
