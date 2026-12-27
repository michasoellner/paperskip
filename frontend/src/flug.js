import { backOut, chase, clamp, easeInOut, easeOut, fan, mix, part, pile, scatter, TALL, wheel } from './bogen.js'
import { isMacApp } from './backend.js'
import { karten, korn, pixel, stuecke, unterschrift } from './bilder.js'
import { $, button, calm, emblem, h, keyOf, slogan } from './dom.js'
import { pickFiles } from './dateien.js'
import { deviceButton } from './geraet.js'
import { sky } from './himmel.js'
import { state } from './store.js'
import { recentBox, showRecent, takeRecent } from './zuletzt.js'

// Startseite der Gestaltung „Papierflug“: eine Reise durch Scrollen. Oben liegt alles, was man zum Anfangen braucht. Weiter unten
// streuen sich die Karten, werden ein Stapel, dann ein Rad mit allem, was PaperSkip kann. Der Morgenhimmel geht auf, eine Unterschrift
// entsteht, die Ansicht fliegt in ihren letzten Punkt hinein, und auf der Tinte läuft das Schriftband.
// Alles richtet sich nach der Rollposition. Gerechnet wird nur, solange sich etwas bewegt.

const start = $('#start'), title = 'Leg deine PDFs hier ab', FAN = 6
let ui = null // Elemente, sobald die Startseite einmal aufgebaut ist
let size, running = 0, last = 0, born = 0, read = 0 // read: geglättete Rollposition
let seen = false // der große Auftakt läuft einmal je Programmstart
let pointer = null, over = false, dropping = 0, panel = 0, picture = null, skyTime = 0, recents = 0

// Wo auf dem Weg nach unten was geschieht, als Anteil der Strecke
const ways = { scatter: [0.02, 0.09], words: [0.045, 0.075], pile: [0.17, 0.23], wheel: [0.23, 0.31], turn: [0.31, 0.63], sky: [0.66, 0.75], sign: [0.74, 0.87], ink: [0.89, 0.985] }
const at = (p, way) => part(p, ...ways[way])

const word = (text, quiet, i) => h('span', { class: `wort${quiet ? ' leise' : ''}`, style: `--i:${i}` }, text)
/** Ein Satz aus einzelnen Wörtern, die nacheinander erscheinen. Wörter mit * davor sind zurückgenommen. */
const words = (text, from = 0) => text.split(' ').flatMap((w, i) => [i ? ' ' : '', word(w.replace('*', ''), w.startsWith('*'), i + from)])
const image = (name, props) => h('img', { src: stuecke[name], alt: '', draggable: false, ...props })
const svg = (box, inner, cls) => { const el = h('span', { class: cls, 'aria-hidden': 'true' }); el.innerHTML = `<svg viewBox="${box}">${inner}</svg>`; return el } // eigene, mitgelieferte Zeichnung

function build() {
  const letters = [...title].map((c) => h('span', { class: 'buchstabe-flug' }, c === ' ' ? '\u00a0' : c))
  const signs = pixel.map((one) => { const el = h('span', { class: 'pixel' }); el.innerHTML = one; return el })
  const cards = karten.map(({ titel, farbe }, i) => {
    const art = h('div', { class: 'seite-bild', 'aria-hidden': 'true' }, h('canvas', { width: 600, height: 792 }), h('b', { style: `color:${farbe}` }, titel)), body = h('div', { class: 'koerper' }, art)
    return { el: h('div', { class: 'flugkarte' }, body), body, art, i, pose: null, flip: 0, lift: 0 }
  })
  for (const card of cards) {
    card.el.addEventListener('pointerenter', () => { card.hover = true; wake() })
    card.el.addEventListener('pointerleave', () => { card.hover = false; wake() })
  }
  paint(cards)
  const canvas = h('canvas', { 'aria-hidden': 'true' })
  const lines = (list) => list.map(([y, w]) => `<path d="M34 ${y}h${w}"/>`).join('')
  const sheet = svg('0 0 320 420', `<g class="druck"><path class="kopfdruck" d="M34 52h120"/>${lines([[92, 240], [110, 252], [128, 220], [146, 246], [164, 90]])}<path class="linie" d="M34 330h252"/></g>
    <g transform="translate(0 86)"><path class="zug" pathLength="1" d="${unterschrift.zug}"/><circle class="punkt" cx="${unterschrift.punkt[0]}" cy="${unterschrift.punkt[1]}" r="3.4"/></g>`, 'vertrag')
  const live = h('p', { class: 'handgriff', 'aria-hidden': 'true' })
  const track = h('div', { class: 'spur' }, band())
  const hero = h('header', { class: 'auftakt' }, slogan(),
    h('h1', { 'aria-label': title }, h('span', { class: 'zeile-flug', 'aria-hidden': 'true' }, letters), h('span', { class: 'pixelreihe', 'aria-hidden': 'true' }, signs)),
    h('p', {}, 'Zusammenfügen, trennen, ausfüllbar machen, stempeln, unterschreiben. Word und Excel gehen auch.'),
    h('div', { class: 'knopfreihe' }, button('plus', 'Dateien auswählen', pickFiles, { class: 'haupt', title: `Dateien auswählen (${keyOf('O')})` }), deviceButton('Foto oder Scan vom iPhone')),
    h('p', { class: 'klein' }, 'Alles bleibt auf diesem Computer.'))
  const more = button('down', 'Was PaperSkip kann', () => { start.focus({ preventScroll: true }); start.scrollTo({ top: ui.reise.offsetHeight * 0.32, behavior: calm() ? 'auto' : 'smooth' }) }, { class: 'weiter-unten' })
  const recentTitle = h('h2', { class: 'zuletzt-flug', hidden: true }, 'Zuletzt geöffnet')
  const process = h('section', { class: 'vorgang' }, h('h2', { 'aria-label': 'Vom Papier zum PDF, ganz ohne Drucker' },
    h('span', { 'aria-hidden': 'true' }, words('*Vom Papier'), ' ', h('span', { class: 'wort marke', style: '--i:2' }, h('img', { src: karten[9].src, alt: '' })), ' ', words('*zum PDF', 3)), h('span', { 'aria-hidden': 'true' }, words('*ganz *ohne Drucker', 5))), live,
  h('ul', { class: 'nur-vorlesen', 'aria-label': 'Was PaperSkip kann' }, karten.map((k) => h('li', {}, `${k.titel.replace('\u00ad', '')}: ${k.satz}`))))
  const dawn = h('section', { class: 'himmel' }, canvas, sheet, h('h2', { class: 'himmelswort oben' }, words('*Kein Ausdruck. *Kein Scanner.')), h('p', { class: 'himmelswort unten' }, words('*Nur deine Unterschrift.', 4)),
    h('p', { class: 'loslassen', 'aria-hidden': 'true' }, 'Loslassen'))
  const ink = h('div', { class: 'tinte' })
  const deck = h('div', { class: 'faecher', role: 'group', 'aria-label': 'Karten' }, cards.map((card) => card.el))
  const reise = h('div', { class: 'reise' }, hero, h('div', { class: 'buehne' }, process, recentTitle, deck, more, dawn, ink))
  const strip = h('section', { class: 'band', 'aria-label': 'PaperSkip in einem Satz' }, h('div', { class: 'rolle' }, track))
  strip.addEventListener('focusin', () => { start.scrollTop = start.scrollHeight }) // die Knöpfe stehen am Ende des Bands
  const plane = image('flieger', { class: 'flieger' })
  hero.append(plane)
  ui = { dawnWords: dawn.querySelectorAll('.himmelswort'), reise, hero, letters, signs, cards, canvas, sheet, dot: sheet.querySelector('.punkt'), pen: sheet.querySelector('.zug'), live, track, strip, process, dawn, ink, more, plane, recentTitle, deck, items: [...track.querySelectorAll('.stueck')] }
}

/** Malt die Karten einmal auf. Als SVG würde ihr Korn beim Bewegen in jedem Bild neu gerechnet. */
async function paint(cards) {
  const load = async (src) => { const picture = new Image(); picture.src = src; await picture.decode(); return picture }
  const grain = h('canvas', { width: 600, height: 792 })
  grain.getContext('2d').drawImage(await load(korn), 0, 0, 600, 792)
  for (const { art, i } of cards) {
    const picture = await load(karten[i].src)
    for (const layer of [picture, grain]) art.firstChild.getContext('2d').drawImage(layer, 0, 0, 600, 792)
    await new Promise((next) => setTimeout(next, 30)) // dazwischen kommt die Bewegung zum Zug
  }
}

/** Was auf dem Schriftband steht. Jedes `stueck` erscheint, wenn es ins Bild kommt. */
function band() {
  const text = (list) => list.split(' ').map((w) => h('span', { class: `stueck wortfall${w.startsWith('*') ? ' leise' : ''}` }, h('span', { class: 'nur-vorlesen' }, `${w.replace('*', '')} `), h('span', { 'aria-hidden': 'true' }, [...w.replace('*', '')].map((c, i) => h('i', { style: `--i:${i}` }, c)))))
  const label = (words, color, turn) => h('span', { class: 'stueck zettel', style: `--farbe:${color};--dreh:${turn}deg` }, words)
  const thing = (name, turn, wide = 1.25) => image(name, { class: 'stueck ding', style: `--dreh:${turn}deg;--breit:${wide}em` })
  const cta = h('div', { class: 'stueck schluss' }, emblem(), slogan(), h('div', { class: 'knopfreihe' }, button('plus', 'Dateien auswählen', pickFiles, { class: 'haupt', 'data-k': 'unten-auswaehlen' }),
    button('up', 'Nach oben', () => { start.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); ui.hero.querySelector('.haupt').focus({ preventScroll: true }) }, {})))
  return [text('*Nichts drucken. *Nichts scannen.'), thing('flieger', -8, 1.5), text('Zusammenfügen,'), label('einfach hineinziehen', 'var(--sorte-pdf)', -6), thing('klammer', 12), text('trennen,'), thing('schere', -10, 1.35), text('ordnen,'),
    label('leere Seiten fliegen raus', 'var(--sorte-word)', 5), text('ausfüllen,'), text('stempeln'), thing('stempel', -12, 1.3), text('*und unterschreiben.'), label('auch Word und Excel', 'var(--sorte-excel)', -4), isMacApp && label('gern auf dem iPhone', 'var(--zettel)', 6), thing('boot', 6, 1.6),
    text('Alles *bleibt *auf *diesem Computer.'), cta].flat().filter(Boolean)
}

// ---------- Maße ----------

function measure() {
  const w = start.clientWidth, height = start.clientHeight
  size = { w, h: height, card: Math.max(104, Math.min(w / 1440, height / 790) * 236) }
  const set = (name, value) => start.style.setProperty(name, `${value}px`)
  set('--hoch', height)
  set('--karte', size.card)
  set('--titel', Math.min(w * 0.082, height * 0.135))
  const wide = ui.letters.reduce((sum, el) => sum + el.offsetWidth, 0)
  if (wide > w - 48) set('--titel', (Math.min(w * 0.082, height * 0.135) * (w - 48)) / wide)
  set('--satz', Math.min(w * 0.052, height * 0.082))
  set('--wort', Math.min(w * 0.054, height * 0.1))
  set('--schrift-band', Math.min(w * 0.13, height * 0.26))
  set('--blatt', Math.min(w * 0.31, height * 0.42))
  ui.edges = ui.letters.map((el) => el.offsetLeft)
  ui.edges.push(ui.letters.at(-1).offsetLeft + ui.letters.at(-1).offsetWidth)
  ui.sign = ui.signs[0].offsetWidth
  ui.places = ui.items.map((el) => el.offsetLeft)
  ui.length = ui.track.scrollWidth
  ui.x = null
}

// ---------- Auftakt: Papierflieger, Pixel-Zeichen, Überschrift ----------

const LAND = 1.05, SIGNS = 0.05, MORPH = 1.7, STEP = 0.08, headEnd = MORPH + STEP * title.length + 0.5
function drawTitle(t, dt) {
  const { letters, signs, edges, sign, plane } = ui, gap = sign * 0.26, count = clamp(Math.floor((t - MORPH) / STEP) + 1, 0, letters.length)
  const left = Math.ceil((signs.length * (letters.length - count)) / letters.length), used = signs.length - left
  const whole = edges[count] + (left ? (count ? gap * 1.8 : 0) + left * (sign + gap) - gap : 0), from = -whole / 2
  const goal = [from, from + edges[count] + (count ? gap * 1.8 : 0)], k = ui.x && t < headEnd ? chase(0.2, dt) : 1
  ui.x = ui.x ? mix(ui.x, goal, k) : goal
  letters[0].parentNode.style.transform = `translateX(${ui.x[0]}px)`
  letters.forEach((el, i) => { const q = easeOut(part(t, MORPH + i * STEP, MORPH + i * STEP + 0.24)); el.style.clipPath = q < 1 ? `inset(-20% ${(1 - q) * 100}% -30% 0)` : '' })
  signs.forEach((el, i) => {
    const pop = i ? part(t, LAND + i * SIGNS, LAND + i * SIGNS + 0.32) : part(t, LAND - 0.04, LAND + 0.06), gone = i < used
    const since = MORPH + (Math.ceil(((i + 1) * letters.length) / signs.length) - 1) * STEP // mit diesem Buchstaben ist seine Zeit um
    const q = gone ? part(t, since, since + 0.26) : 0, press = Math.min(1, q * 2) // erst zum Strich gedrückt, dann verweht
    const x = gone ? el.x : ui.x[1] + (i - used) * (sign + gap)
    if (!gone) el.x = x
    el.style.transform = `translate(${x}px, ${-sign * 0.08}px) rotate(${-28 * press - 50 * Math.max(0, q * 2 - 1)}deg) scale(${backOut(pop) * (1 + 0.25 * press)}, ${backOut(pop) * (1 - 0.84 * press)})`
    el.style.opacity = Math.min(1, pop * 4) * (1 - Math.max(0, q * 2 - 1))
  })
  plane.hidden = t > LAND + 0.12
  if (plane.hidden) return
  const box = ui.hero.querySelector('h1'), y = box.offsetTop + box.offsetHeight * 0.46, end = size.w / 2 + goal[0] + sign / 2, { w, h: tall } = size
  plane.style.offsetPath = `path("M${-w * 0.08} ${tall * 0.74}C${w * 0.12} ${tall * 0.68} ${w * 0.3} ${tall * 0.42} ${w * 0.4} ${tall * 0.24}S${w * 0.3} ${tall * 0.06} ${w * 0.2} ${tall * 0.2}S${end - w * 0.1} ${y + 30} ${end} ${y}")`
  plane.style.offsetDistance = `${easeInOut(part(t, 0.02, LAND)) * 40 + part(t, 0.02, LAND) * 60}%`
  plane.style.opacity = 1 - part(t, LAND, LAND + 0.1)
  plane.style.scale = 1 - 0.55 * part(t, LAND * 0.55, LAND + 0.05)
}

// ---------- Karten ----------

const rise = [0.3, 0.42, 0.18, 0.5, 0.62, 0.08] // in dieser Folge steigen sie auf
function goalOf(card, p, t) {
  const { i } = card, hidden = [size.w / 2, size.h * 1.45, 0, 1, 0], drift = pointer ? (0.5 - pointer) * 0.22 : 0
  if (state.busy) return pile(i, { ...size, h: size.h * 0.8 })
  const spread = Math.max(easeInOut(at(p, 'scatter')), dropping)
  let pose = i < FAN ? mix(fan(i + drift * (1 - spread), FAN, size), scatter(i, size), spread) : hidden
  const born = i < FAN ? 1 - backOut(part(t, rise[i], rise[i] + 0.75), 1.1) : 0
  if (born) pose = mix(pose, [pose[0], size.h + size.card * 1.6, pose[2] + 9, 1, 1], born)
  const gather = easeInOut(at(p, 'pile'))
  if (gather) pose = mix(i < FAN ? pose : [size.w / 2, size.h * 1.2, 0, 1, 1], pile(i, size), gather)
  const round = easeInOut(at(p, 'wheel'))
  if (round) {
    const to = wheel(i, turnAt(p), karten.length, size)
    pose = mix(pose, to, round)
    if (round === 1) pose = to
  }
  return pose
}
const turnAt = (p) => easeInOut(at(p, 'turn')) * 11 + (pointer && at(p, 'wheel') === 1 ? (pointer - 0.5) * 0.3 : 0)

let calmed = true // alle Karten liegen, wo sie hinsollen
function drawCards(p, t, dt) {
  calmed = true
  const spin = at(p, 'scatter')
  for (const card of ui.cards) {
    const goal = goalOf(card, p, t), direct = t < 1.6 && p < 0.005 && !state.busy && !dropping
    // Kommt eine Karte auf der anderen Seite des Rads wieder herein, soll sie nicht quer durchs Bild gleiten.
    if (!card.pose || direct || Math.abs(card.pose[0] - goal[0]) > size.w * 1.3) card.pose = goal
    else card.pose = mix(card.pose, goal, chase(0.075 + (card.i % 4) * 0.012, dt))
    const away = Math.max(Math.abs(card.pose[0] - goal[0]), Math.abs(card.pose[1] - goal[1]), Math.abs(card.pose[2] - goal[2]) * 3)
    if (away > 0.15) calmed = false
    const lift = card.hover && !card.el.inert ? 1 : 0
    card.lift += (lift - card.lift) * chase(0.16, dt)
    if (Math.abs(lift - card.lift) > 0.004) calmed = false
    const [x, y, turn, grow, seen] = card.pose, shown = seen > 0.02 && Math.abs(x - size.w / 2) < size.w
    card.el.style.visibility = shown ? '' : 'hidden'
    if (!shown) continue
    card.el.style.transform = `translate(${x - size.card / 2}px, ${y - (size.card * TALL) / 2 - card.lift * size.card * 0.13}px) rotate(${turn * (1 - card.lift * 0.6)}deg) scale(${grow * (1 + card.lift * 0.05)})`
    card.el.style.opacity = seen
    card.el.style.zIndex = card.lift > 0.02 ? 30 : p > ways.pile[0] ? 20 - Math.round(Math.abs(turn) / 4) : ''
    if (card.recent) { // vorn die Datei, hinten der Handgriff: Unterwegs dreht sie sich um
      const angle = 180 * easeInOut(clamp(spin * 1.5 - card.i * 0.08)), front = angle < 90
      card.body.style.transform = `rotateY(${front ? angle : angle - 180}deg)`
      card.recent.style.visibility = front ? '' : 'hidden'
      card.art.style.visibility = front ? 'hidden' : ''
      card.el.inert = spin > 0.3
    }
  }
}

// ---------- Ein Bild ----------

const dark = matchMedia('(prefers-color-scheme: dark)')
function frame(now) {
  running = 0
  if (!ui || !state.flight || start.hidden || !ui.reise.isConnected) return
  const dt = Math.min(50, now - last || 16), top = start.scrollTop
  last = now
  if (!size || size.w !== start.clientWidth || size.h !== start.clientHeight) measure()
  const t = (now - born) / 1000, way = ui.reise.offsetHeight - size.h
  read += (top - read) * chase(0.1, dt)
  if (Math.abs(top - read) < 0.3) read = top
  const p = clamp(read / way), wants = over && p < 0.1 ? 1 : 0
  dropping += (wants - dropping) * chase(0.13, dt)
  if (Math.abs(wants - dropping) < 0.002) dropping = wants

  if (t < headEnd || !ui.done) { drawTitle(seen ? 99 : t, dt); ui.done = seen || t >= headEnd }
  if (t >= headEnd) seen = true
  ui.hero.style.opacity = Math.min(1 - dropping, clamp(1 - top / (size.h * 0.2)))
  ui.hero.inert = top > size.h * 0.3
  ui.recentTitle.style.opacity = Math.min(1 - dropping, 1 - at(p, 'scatter') * 3, part(t, 0.7, 1.2))
  ui.more.style.opacity = Math.min(1 - dropping, 1 - at(p, 'scatter') * 2, part(t, 0.9, 1.4))
  ui.more.inert = p > 0.03
  drawCards(p, t, dt)

  const speak = at(p, 'words')
  ui.process.style.opacity = speak
  ui.process.classList.toggle('da', speak > 0.6)
  const now12 = clamp(Math.round(turnAt(p)), 0, 11), told = at(p, 'wheel') > 0.5 ? now12 : -1
  if (told !== ui.told) { ui.told = told; ui.live.replaceChildren(...(told < 0 ? ['Zwölf Handgriffe, ein kleines Programm.'] : [h('b', {}, karten[told].titel.replace('\u00ad', '')), ` ${karten[told].satz}`])) }

  if (t > headEnd + 0.4 && read === top && calmed) warmUp()
  drawSky(p, dt)
  drawBand(top, way)
  const still = t > headEnd + 0.4 && read === top && calmed && dropping === wants && !ui.moving
  if (!still) wake()
}
/** Wo ein Blatt liegt, wenn alle auf dem Stapel in der Mitte warten. */
export function pileSpot(i) {
  const [x, y, turn] = pile(i % 12, { w: innerWidth, h: innerHeight * 0.8, card: 200 })
  return { x, y, turn, w: 210 }
}
export function wake() { if (!running && !calm()) running = requestAnimationFrame(frame) }

/** Der erste Aufruf übersetzt das Programm für die Grafikkarte und stockt. Das passiert, solange noch alles still liegt. */
function warmUp() {
  if (picture) return
  picture = sky(ui.canvas) ?? (() => {})
  picture(0, dark.matches)
}

/** Der Himmel wächst aus der Mitte. Er wartet, bis das Rad steht, und dient beim Hineinziehen einer Datei als Fenster zum Ablegen. */
function drawSky(p, dt) {
  const wants = p > ways.sky[0] && !calmed && !panel ? 0 : at(p, 'sky')
  panel += (wants - panel) * chase(0.12, dt)
  if (Math.abs(wants - panel) < 0.001) panel = wants
  const open = easeInOut(panel), shown = open > 0 || dropping > 0.01, { w, h: tall } = size
  ui.dawn.hidden = !shown
  ui.moving = shown || panel !== wants
  ui.ink.hidden = true
  if (!shown) return document.body.classList.toggle('auf-tinte', false)
  const box = dropping > 0.01 && !open ? { w: 0.46 * dropping, h: 0.5 * dropping, y: 0.48 } : { w: 0.17 + 0.83 * open, h: 0.2 + 0.8 * open, y: 0.38 + 0.12 * open }
  const side = ((1 - box.w) / 2) * w, above = Math.max(0, (box.y - box.h / 2) * tall), below = Math.max(0, (1 - box.y - box.h / 2) * tall)
  ui.dawn.style.clipPath = `inset(${above}px ${side}px ${below}px round ${(1 - open) * 26}px)`
  ui.dawn.classList.toggle('ablage', !open)
  ui.dawn.classList.toggle('da', open > 0.96)
  ui.canvas.style.transform = `scale(${1.18 - 0.18 * open})`
  skyTime += dt / 1000
  picture?.(skyTime * 1.6 + p * 60, dark.matches) // bis dahin steht der Farbverlauf

  const q = at(p, 'ink') ** 1.5, sign = at(p, 'sign'), yaw = -16 + 28 * part(p, ways.sky[0], ways.ink[0])
  ui.pen.style.strokeDashoffset = 1 - easeInOut(sign)
  ui.dot.style.opacity = sign === 1 ? 1 : 0
  ui.sheet.style.transform = `translate(-50%, -50%) translate(${-q * 0.4125 * ui.sheet.offsetWidth}px, ${Math.sin(skyTime * 1.6) * 6 * (1 - q) - q * 0.35 * ui.sheet.offsetWidth}px) perspective(1100px) rotateX(${6 * (1 - q)}deg) rotateY(${yaw * (1 - q)}deg) rotate(${-3 * (1 - q)}deg) scale(${(0.5 + 0.5 * open) * (1 + q * 5)})`
  for (const el of ui.dawnWords) el.style.opacity = 1 - part(q, 0, 0.12)
  if (q > 0 && open === 1) {
    const r = ui.dot.getBoundingClientRect(), edge = start.getBoundingClientRect(), x = r.left - edge.left + r.width / 2, y = r.top - edge.top + r.height / 2, full = Math.hypot(w, tall) * 1.05, small = Math.max(1, r.width / 2)
    ui.ink.hidden = false
    ui.ink.style.clipPath = `circle(${small * (full / small) ** q}px at ${x}px ${y}px)`
  }
  document.body.classList.toggle('auf-tinte', q > 0.8)
}

/** Das Schriftband läuft beim Rollen zur Seite. */
function drawBand(top, way) {
  const from = ui.strip.offsetTop, q = clamp((read - from) / (ui.strip.offsetHeight - size.h)), x = size.w * 0.08 - q * (ui.length - size.w + size.w * 0.08)
  if (top < way) return
  document.body.classList.add('auf-tinte')
  ui.track.style.transform = `translate(${x}px, -50%)`
  if (read < from - size.h * 0.35) return
  ui.items.forEach((el, i) => { if (ui.places[i] + x < size.w * 0.9) el.classList.add('da') })
}

// ---------- Anfang, Ende, Zeiger ----------

function showRecents(list) {
  if (!state.flight || !ui || calm()) return false // ruhig gelesen steht die Liste wie gewohnt unter den Knöpfen
  recents = list.length
  ui.recentTitle.hidden = !recents
  const order = [2, 3, 1, 4, 0] // die neueste liegt in der Mitte
  for (const card of ui.cards) { card.recent?.remove(); card.recent = null; card.body.style.transform = card.art.style.visibility = ''; card.el.inert = false }
  order.slice(0, recents).sort((a, b) => a - b).forEach((place, i) => {
    const card = ui.cards[place], kind = /\.(doc|xls|pdf)\w*$/i.exec(list[i].title)?.[1].toLowerCase() ?? 'pdf'
    card.recent = list[i]
    list[i].classList.add('datei-karte')
    const name = list[i].firstChild
    name.textContent = name.textContent.replace(/\.\w{3,4}$/, '') // die Sorte steht schon darüber
    list[i].prepend(h('span', { class: `sorte ${kind}` }, { doc: 'Word', xls: 'Excel', pdf: 'PDF' }[kind]))
    card.body.prepend(list[i])
  })
  wake()
  return true
}
takeRecent(showRecents)

/** Baut die Startseite auf oder zeigt sie wieder. */
export function openFlight() {
  if (!ui) build()
  start.replaceChildren(ui.reise, ui.strip)
  start.tabIndex = -1
  start.classList.toggle('ruhig-lesen', calm())
  start.scrollTop = read = 0
  document.body.classList.remove('auf-tinte')
  born = performance.now()
  over = false
  dropping = panel = 0
  size = null
  ui.done = false
  for (const card of ui.cards) card.pose = null
  for (const el of ui.items) el.classList.toggle('da', calm())
  if (calm()) { ui.hero.append(recentBox); measure(); ui.live.textContent = 'Zwölf Handgriffe, ein kleines Programm.'; for (const el of [ui.process, ui.dawn]) el.classList.add('da') }
  if (document.activeElement === document.body) start.focus({ preventScroll: true }) // damit Leertaste und Pfeile gleich rollen
  wake()
}
/** Wer etwas tut, wartet nicht auf den Auftakt. */
const hurry = () => { if (!ui || !state.flight || start.hidden) return; if (!seen) { seen = true; ui.done = false } wake() }

start.addEventListener('scroll', () => { if (!state.flight) return; if (start.scrollTop > 4) hurry(); wake() }, { passive: true })
addEventListener('resize', () => { if (!state.flight || !ui || start.hidden) return; if (calm()) measure(); else wake() })
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { if (state.flight && ui && !start.hidden) { openFlight(); showRecent() } })
for (const type of ['pointerdown', 'keydown']) addEventListener(type, hurry, { passive: true })
start.addEventListener('pointermove', (e) => { if (!state.flight || !size) return; pointer = clamp(e.clientX / size.w); wake() }, { passive: true })
start.addEventListener('pointerleave', () => { pointer = null; if (state.flight) wake() })
document.fonts?.addEventListener?.('loadingdone', () => { size = null; if (state.flight) wake() })
new MutationObserver(() => {
  const now = document.body.classList.contains('datei-drueber')
  if (now === over) return
  over = now
  if (over) hurry()
  if (state.flight) wake()
}).observe(document.body, { attributeFilter: ['class'] })

// ---------- Nach dem Sichern fliegt ein Papierflieger davon ----------

addEventListener('gesichert', () => {
  const from = $('#sichern')?.getBoundingClientRect()
  if (!state.flight || calm() || !from?.width) return
  const x = from.left + from.width / 2, y = from.bottom + 6, plane = image('flieger', { class: 'flieger startet' })
  plane.style.offsetPath = `path("M${x} ${y}C${x - 40} ${y + 170} ${x - 300} ${y + 260} ${x - 420} ${y + 150}S${x - 330} ${y - 10} ${x - 210} ${y + 80}S${x + 40} ${y + 60} ${innerWidth + 160} ${-140}")`
  document.body.append(plane)
  plane.animate([{ offsetDistance: '0%', scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.12 }, { offsetDistance: '100%', scale: 1.5, opacity: 1 }], { duration: 1900, easing: 'cubic-bezier(.35,.3,.7,.75)' }).finished.finally(() => plane.remove())
})
