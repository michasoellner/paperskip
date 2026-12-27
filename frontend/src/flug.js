import { backOut, chase, clamp, easeInOut, fan, mix, part, pile, scatter, TALL, wheel } from './bogen.js'
import { karten, korn, stuecke } from './bilder.js'
import { $, button, calm, emblem, h, keyOf, slogan } from './dom.js'
import { pickFiles } from './dateien.js'
import { deviceButton } from './geraet.js'
import { sky } from './himmel.js'
import { onLanguage, t } from './sprache.js'
import { state } from './store.js'
import { buildStage, END, scenes } from './szenen.js'
import { recentBox, showRecent, takeRecent } from './zuletzt.js'

// Startseite: eine Reise durch Scrollen. Oben liegt alles, was man zum Anfangen braucht. Weiter unten
// streuen sich die Karten, werden ein Stapel, dann ein Rad mit allem, was PaperSkip kann. Der Himmel geht auf, eine Unterschrift
// entsteht, und von dort führt die Reise durch einen Tag lang Himmel von Funktion zu Funktion, siehe szenen.js.
// Alles richtet sich nach der Rollposition. Gerechnet wird nur, solange sich etwas bewegt.

const start = $('#start'), FAN = 6
let ui = null // Elemente, sobald die Startseite einmal aufgebaut ist
let size, running = 0, last = 0, born = 0, read = 0 // read: geglättete Rollposition
let pointer = null, over = false, dropping = 0, panel = 0, picture = null, skyTime = 0, recents = 0, painted = false

// Wo auf dem Weg nach unten was geschieht, gemessen in Fensterhöhen
const ways = { scatter: [0.2, 0.9], words: [0.45, 0.75], pile: [1.7, 2.3], wheel: [2.3, 3.1], turn: [3.1, 6.3], sky: [6.6, 7.5], sign: [7.4, 8.7] }
const JOURNEY = 9, LONG = 1.5 // hier beginnt die Reise nach der Unterschrift, so lang ist eine Szene
const LENGTH = JOURNEY + (END - 1) * LONG
/** Zeit der Szenen: 1, sobald die Unterschrift fertig ist und die nächste beginnt. */
const timeAt = (p) => 1 + (p - JOURNEY) / LONG
const at = (p, way) => part(p, ...ways[way])

const word = (text, quiet, i) => h('span', { class: `wort${quiet ? ' leise' : ''}`, style: `--i:${i}` }, text)
/** Ein Satz aus einzelnen Wörtern, die nacheinander erscheinen. Wörter mit * davor sind zurückgenommen. */
const words = (text, from = 0) => text.split(' ').flatMap((w, i) => [i ? ' ' : '', word(w.replace('*', ''), w.startsWith('*'), i + from)])
const image = (name, props) => h('img', { src: stuecke[name], alt: '', draggable: false, ...props })

function build() {
  const cards = karten.map(({ titel, farbe }, i) => {
    const art = h('div', { class: 'seite-bild', 'aria-hidden': 'true' }, h('canvas', { width: 600, height: 792 }), h('b', { style: `color:${farbe}` }, t(titel))), body = h('div', { class: 'koerper' }, art)
    return { el: h('div', { class: 'flugkarte' }, body), body, art, i, pose: null, flip: 0, lift: 0 }
  })
  for (const card of cards) {
    card.el.addEventListener('pointerenter', () => { card.hover = true; wake() })
    card.el.addEventListener('pointerleave', () => { card.hover = false; wake() })
  }
  paint(cards)
  const canvas = h('canvas', { 'aria-hidden': 'true' })
  const live = h('p', { class: 'handgriff', 'aria-hidden': 'true' })
  const stage = buildStage()
  const line = h('span', {}, t`Leg deine PDFs hier ab`)
  const hero = h('header', { class: 'auftakt' }, slogan(), h('h1', {}, line),
    h('p', {}, t`Zusammenfügen, trennen, ausfüllbar machen, stempeln, unterschreiben. Word, Excel und Fotos gehen auch.`),
    h('div', { class: 'knopfreihe' }, button('plus', t`Dateien auswählen`, pickFiles, { class: 'haupt', title: t`Dateien auswählen (${keyOf('O')})` }), deviceButton(t`Foto oder Scan vom iPhone`)),
    h('p', { class: 'klein' }, t`Alles bleibt auf diesem Computer.`))
  const more = button('down', t`Was PaperSkip kann`, () => { start.focus({ preventScroll: true }); start.scrollTo({ top: size.h * 3.5, behavior: calm() ? 'auto' : 'smooth' }) }, { class: 'weiter-unten' })
  const recentTitle = h('h2', { class: 'zuletzt-flug', hidden: true }, t`Zuletzt geöffnet`)
  const process = h('section', { class: 'vorgang' }, h('h2', { 'aria-label': t`Vom Papier zum PDF, ganz ohne Drucker` },
    h('span', { 'aria-hidden': 'true' }, words(t`*Vom Papier`), ' ', h('span', { class: 'wort marke', style: '--i:2' }, h('img', { src: karten[9].src, alt: '' })), ' ', words(t`*zum PDF`, 3)), h('span', { 'aria-hidden': 'true' }, words(t`*ganz *ohne Drucker`, 5))), live,
  h('ul', { class: 'nur-vorlesen', 'aria-label': t`Was PaperSkip kann` }, karten.map((k) => h('li', {}, `${plain(k.titel)}: ${t(k.satz)}`))))
  const texts = scenes.map(([above, below, title, sentence]) => h('div', { class: 'szenentext' }, h('h2', { class: 'himmelswort oben' }, words(t(above))), h('p', { class: 'himmelswort unten' }, words(t(below), 3)),
    h('p', { class: 'handgriff-name' }, h('b', {}, t(title)), h('span', {}, t(sentence)))))
  const dawn = h('section', { class: 'himmel', hidden: true }, canvas, stage.el, texts, h('p', { class: 'loslassen', 'aria-hidden': 'true' }, t`Loslassen`))
  const end = h('section', { class: 'schluss' }, emblem(), slogan(), h('p', {}, t`Alles bleibt auf diesem Computer.`), h('div', { class: 'knopfreihe' }, button('plus', t`Dateien auswählen`, pickFiles, { class: 'haupt', 'data-k': 'unten-auswaehlen' }),
    button('up', t`Nach oben`, () => { start.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); ui.hero.querySelector('.haupt').focus({ preventScroll: true }) }, {})))
  end.addEventListener('focusin', () => { start.scrollTop = start.scrollHeight }) // wer mit der Tabulatortaste kommt, sieht die Knöpfe auch
  const deck = h('div', { class: 'faecher', role: 'group', 'aria-label': t`Karten` }, cards.map((card) => card.el))
  const reise = h('div', { class: 'reise' }, hero, h('div', { class: 'buehne' }, process, recentTitle, deck, more, dawn, end))
  const plane = image('flieger', { class: 'flieger' })
  hero.append(plane)
  ui = { reise, hero, line, cards, canvas, stage, texts, live, process, dawn, end, more, plane, recentTitle, deck }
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

// ---------- Maße ----------

function measure() {
  const w = start.clientWidth, height = start.clientHeight
  size = { w, h: height, card: Math.max(104, Math.min(w / 1440, height / 790) * 236) }
  const set = (name, value) => start.style.setProperty(name, `${value}px`)
  set('--hoch', height)
  set('--karte', size.card)
  set('--titel', Math.min(w * 0.082, height * 0.135))
  const wide = ui.line.offsetWidth
  if (wide > w - 48) set('--titel', (Math.min(w * 0.082, height * 0.135) * (w - 48)) / wide)
  set('--satz', Math.min(w * 0.052, height * 0.082))
  set('--wort', Math.min(w * 0.054, height * 0.1))
  size.sheet = Math.min(w * 0.31, height * 0.42)
  set('--blatt', size.sheet)
}

// ---------- Auftakt: Ein Papierflieger zieht durchs Bild, die Überschrift blendet ein (flug.css) ----------

const FLIGHT = 3 // Sekunden
function flyBy() {
  const { plane } = ui, w = start.clientWidth, tall = start.clientHeight, spot = (x, y) => `${x * w} ${y * tall}`
  for (const old of plane.getAnimations()) old.cancel()
  plane.style.offsetPath = `path("M${spot(-0.1, 0.62)}C${spot(0.08, 0.6)} ${spot(0.24, 0.3)} ${spot(0.44, 0.19)}S${spot(0.88, 0.08)} ${spot(0.9, 0.34)}S${spot(0.8, 0.62)} ${spot(0.73, 0.5)}S${spot(0.8, 0.36)} ${spot(1.12, 0.1)}")`
  // `scale` würde die Bahn mit verkleinern, `transform` lässt sie, wie sie ist
  plane.animate([{ offsetDistance: '0%', opacity: 1, transform: 'scale(0.7)' }, { transform: 'scale(1.1)', offset: 0.5 }, { offsetDistance: '100%', opacity: 1, transform: 'scale(0.8)' }], { duration: FLIGHT * 1000, easing: 'cubic-bezier(.3,.35,.6,.8)' })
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
    const goal = goalOf(card, p, t), direct = t < 1.6 && p < 0.05 && !state.busy && !dropping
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

const plain = (title) => t(title).replace('\u00ad', '')
/** Unter dem Rad steht, was die vorderste Karte zeigt. */
const tell = (card) => ui.live.replaceChildren(...(card < 0 ? [t`Zwölf Handgriffe, ein kleines Programm.`] : [h('b', {}, plain(karten[card].titel)), ` ${t(karten[card].satz)}`]))

const dark = matchMedia('(prefers-color-scheme: dark)')
function frame(now) {
  running = 0
  if (!ui || start.hidden || calm()) return
  const dt = Math.min(50, now - last || 16), top = start.scrollTop
  last = now
  if (!size || size.w !== start.clientWidth || size.h !== start.clientHeight) measure()
  const t = (now - born) / 1000
  read += (top - read) * chase(0.1, dt)
  if (Math.abs(top - read) < 0.3) read = top
  const p = clamp(read / size.h, 0, LENGTH), wants = over && p < 1 ? 1 : 0
  dropping += (wants - dropping) * chase(0.13, dt)
  if (Math.abs(wants - dropping) < 0.002) dropping = wants

  ui.hero.style.opacity = Math.min(1 - dropping, clamp(1 - top / (size.h * 0.2)))
  ui.hero.inert = top > size.h * 0.3
  ui.recentTitle.style.opacity = Math.min(1 - dropping, 1 - at(p, 'scatter') * 3, part(t, 0.7, 1.2))
  ui.more.style.opacity = Math.min(1 - dropping, 1 - at(p, 'scatter') * 2, part(t, 0.9, 1.4))
  ui.more.inert = p > 0.3
  if (panel < 1) drawCards(p, t, dt) // sonst liegt der Himmel darüber
  ui.deck.style.visibility = ui.process.style.visibility = panel < 1 ? '' : 'hidden'

  const speak = at(p, 'words')
  ui.process.style.opacity = speak
  ui.process.classList.toggle('da', speak > 0.6)
  const now12 = clamp(Math.round(turnAt(p)), 0, 11), told = at(p, 'wheel') > 0.5 ? now12 : -1
  if (told !== ui.told) { ui.told = told; tell(told) }

  const landed = t > FLIGHT + 0.2 && read === top && calmed
  if (landed) warmUp()
  drawSky(p, dt)
  if (!landed || dropping !== wants || ui.moving) wake()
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
  const wants = p > ways.sky[0] && p < JOURNEY && !calmed && !panel ? 0 : at(p, 'sky')
  panel += (wants - panel) * chase(0.12, dt)
  if (Math.abs(wants - panel) < 0.001) panel = wants
  const open = easeInOut(panel), shown = open > 0 || dropping > 0.01, { w, h: tall } = size
  ui.dawn.hidden = !shown
  ui.moving = shown || panel !== wants
  const u = timeAt(p), done = part(u, END - 0.4, END - 0.1)
  ui.end.style.opacity = done * open
  ui.end.classList.toggle('da', done > 0.3)
  if (!shown) return
  const box = dropping > 0.01 && !open ? { w: 0.46 * dropping, h: 0.5 * dropping, y: 0.48 } : { w: 0.17 + 0.83 * open, h: 0.2 + 0.8 * open, y: 0.38 + 0.12 * open }
  const side = ((1 - box.w) / 2) * w, above = Math.max(0, (box.y - box.h / 2) * tall), below = Math.max(0, (1 - box.y - box.h / 2) * tall)
  ui.dawn.style.clipPath = `inset(${above}px ${side}px ${below}px round ${(1 - open) * 26}px)`
  ui.dawn.classList.toggle('ablage', !open)
  ui.canvas.style.transform = `scale(${1.18 - 0.18 * open})`
  skyTime += dt / 1000
  picture?.(skyTime * 1.6 + Math.min(p, JOURNEY) * 6, dark.matches, clamp((u - 1) / 3.4, 0, 3), Math.max(0, u - 1) * 0.8) // bis dahin steht der Farbverlauf
  ui.stage.show(u, skyTime, size.sheet, { sign: easeInOut(at(p, 'sign')), open, early: -28 * (1 - part(p, ways.sky[0], JOURNEY)) })
  ui.texts.forEach((el, i) => el.classList.toggle('da', open > 0.96 && u < i + (i ? 0.99 : 1.03) && (!i || u > i + 0.1)))
}

// ---------- Anfang, Ende, Zeiger ----------

function showRecents(list) {
  if (calm()) return false // ruhig gelesen steht die Liste wie gewohnt unter den Knöpfen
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
  start.replaceChildren(ui.reise)
  ui.reise.style.setProperty('--lang-weg', LENGTH + 1)
  start.tabIndex = -1
  start.classList.toggle('ruhig-lesen', calm())
  start.scrollTop = read = 0
  born = performance.now()
  over = false
  dropping = panel = 0
  size = null
  for (const card of ui.cards) card.pose = null
  if (calm()) { ui.hero.append(recentBox); measure(); tell(-1); for (const el of [ui.process, ui.end, ...ui.texts]) el.classList.add('da'); freeze() } else flyBy()
  if (document.activeElement === document.body) start.focus({ preventScroll: true }) // damit Leertaste und Pfeile gleich rollen
  wake()
}
/** Ohne Bewegung steht unter den Wörtern jeder Szene ein Standbild. */
function freeze() {
  Object.assign(ui.dawn, { hidden: false }).style.clipPath = ''
  ui.end.style.opacity = ui.process.style.opacity = 1
  ui.deck.style.visibility = ui.process.style.visibility = ''
  if (painted) return
  painted = true
  scenes.forEach(([, , , , moment], i) => {
    ui.stage.show(moment, 0, size.sheet)
    const copy = ui.stage.el.cloneNode(true)
    for (const el of [...copy.children]) if (el.style.visibility === 'hidden') el.remove()
    ui.texts[i].querySelector('.oben').after(copy)
  })
}

start.addEventListener('scroll', wake, { passive: true })
addEventListener('resize', () => { if (!ui || start.hidden) return; if (calm()) measure(); else wake() })
/** Baut alles frisch auf, sonst blieben Stellungen aus der bewegten Fassung oder Wörter der vorigen Sprache stehen. */
function rebuild() {
  ui = picture = null
  painted = false
  if (!start.hidden) { openFlight(); showRecent() }
}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', rebuild)
onLanguage(rebuild)
start.addEventListener('pointermove', (e) => { if (!size) return; pointer = clamp(e.clientX / size.w); wake() }, { passive: true })
start.addEventListener('pointerleave', () => { pointer = null; wake() })
document.fonts?.addEventListener?.('loadingdone', () => { size = null; wake() })
new MutationObserver(() => {
  const now = document.body.classList.contains('datei-drueber')
  if (now === over) return
  over = now
  wake()
}).observe(document.body, { attributeFilter: ['class'] })

// ---------- Nach dem Sichern fliegt ein Papierflieger davon ----------

addEventListener('gesichert', () => {
  const from = $('#sichern')?.getBoundingClientRect()
  if (calm() || !from?.width) return
  const x = from.left + from.width / 2, y = from.bottom + 6, plane = image('flieger', { class: 'flieger startet' })
  plane.style.offsetPath = `path("M${x} ${y}C${x - 40} ${y + 170} ${x - 300} ${y + 260} ${x - 420} ${y + 150}S${x - 330} ${y - 10} ${x - 210} ${y + 80}S${x + 40} ${y + 60} ${innerWidth + 160} ${-140}")`
  document.body.append(plane)
  plane.animate([{ offsetDistance: '0%', transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.12 }, { offsetDistance: '100%', transform: 'scale(1.5)', opacity: 1 }], { duration: 1900, easing: 'cubic-bezier(.35,.3,.7,.75)' }).finished.finally(() => plane.remove())
})
