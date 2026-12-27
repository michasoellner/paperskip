import { openLink } from './backend.js'
import { $, button, h, keyOf, toast } from './dom.js'
import { goTo, openEditor } from './editor.js'
import { fromPdfRect } from './geometry.js'
import { layText } from './render.js'
import { onLanguage, t } from './sprache.js'
import { findAll, flatten } from './suche.js'
import { facts, pageById, pages, sources, state } from './store.js'

// Lesen: Text markieren und kopieren, Links anklicken, suchen. Der Text liegt unsichtbar über dem Bild der Seite.

/** Lage auf der Seite, für Links und Treffer. */
const placed = (s) => `left:${s.x * 100}%;top:${s.y * 100}%;width:${s.w * 100}%;height:${s.h * 100}%`

/** {content, flat}: Text einer Seite, wie pdf.js ihn liefert, und zum Suchen aufbereitet. */
const wordsOf = (f) => (f.words ??= f.page.getTextContent().then((content) => ({ content, flat: flatten(content.items) })))

const layers = new Map() // Seite -> {root, text, marks, parts}
/** Füllt die Lese-Ebene einer Seite mit Text und Links. */
export async function dress(id, root, scale) {
  const f = facts.get(id), page = pageById(id), { content } = await wordsOf(f)
  const text = h('div', { class: 'text', onpointerdown: () => text.classList.add('markiert') }), marks = h('div', { class: 'treffer', 'aria-hidden': 'true' })
  const parts = await layText(f.page, content, text, scale), jumps = await links(f.page, page.src)
  // pdf.js misst in ungedrehten Punkten, die Drehung macht style.css
  const [x0, y0, x1, y1] = f.page.view
  Object.assign(text.style, { width: `calc(var(--total-scale-factor) * ${Math.abs(x1 - x0)}px)`, height: `calc(var(--total-scale-factor) * ${Math.abs(y1 - y0)}px)` })
  text.append(h('div', { class: 'ende' }))
  root.classList.toggle('nicht-kopieren', !!sources[page.src].noCopy)
  root.replaceChildren(marks, text, ...jumps)
  layers.set(id, { root, text, marks, parts })
  mark(id)
}
export function undress(id) {
  layers.get(id)?.root.replaceChildren()
  layers.delete(id)
}

// ---------- Links ----------

async function links(page, src) {
  const [x0, y0, x1, y1] = page.view, box = { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }
  return (await page.getAnnotations()).filter((a) => a.subtype === 'Link').map((a) => {
    const web = /^(https?|mailto):/i.test(a.url) && a.url
    if (!web && !a.dest) return null
    // Kein echter Link: Den könnte man ins Fenster ziehen, und statt PaperSkip stünde dort eine Webseite.
    return h('button', { type: 'button', role: 'link', class: 'link', title: web || null, 'aria-label': web || t`Zur verlinkten Stelle`, style: placed(fromPdfRect(box, page.rotate, a.rect)), onclick: () => (web ? openLink(web) : follow(src, a.dest)) })
  }).filter(Boolean)
}
/** Löst ein Ziel auf, so wie PDF es beschreibt: [Seite, Art, ...Maße]. Liefert [Nummer der Seite in der Datei, Ziel]. */
export async function locate(src, dest) {
  const { doc } = sources[src], target = typeof dest === 'string' ? await doc.getDestination(dest) : dest
  return [typeof target?.[0] === 'object' ? await doc.getPageIndex(target[0]).catch(() => null) : target?.[0], target] // die Seite kann in der Datei fehlen
}
/** Springt zu einem Ziel im Dokument. */
export async function follow(src, dest) {
  const [index, target] = await locate(src, dest)
  const page = pages().find((p) => p.src === src && p.index === index)
  if (!page) return toast(t`Diese Seite ist nicht dabei.`)
  const f = facts.get(page.id), [, how, ...sizes] = target, top = { XYZ: sizes[1], FitH: sizes[0], FitBH: sizes[0], FitR: sizes[3] }[how?.name]
  goTo(page.id, top == null ? 0 : placeOf(f, sizes[0] ?? 0, top)[1], 0.05)
}
/** Punkt im PDF als Anteil der angezeigten Seite */
function placeOf(f, x, y) {
  const [left, top] = f.page.getViewport({ scale: 1 }).convertToViewportPoint(x, y)
  return [left / f.width, top / f.height]
}

// ---------- Markieren und kopieren ----------

// Neben dem Text fände der Browser das nächste Textstück nur im Quelltext und markierte bis zum Seitenende. Deshalb legt sich
// beim Ziehen eine leere Fläche direkt hinter das zuletzt berührte Stück, so wie es auch der Viewer von pdf.js macht.
const exact = +/\bChrome\/(\d+)/.exec(navigator.userAgent)?.[1] >= 148 // neuere Chromium-Fassungen können es selbst
let before = null
const settle = ({ text }) => {
  const end = text.querySelector('.ende')
  end.removeAttribute('style')
  text.append(end)
  text.classList.remove('markiert')
}
addEventListener('pointerup', () => layers.forEach(settle))
addEventListener('blur', () => layers.forEach(settle))
document.addEventListener('selectionchange', () => {
  const selection = getSelection(), range = selection.rangeCount && !selection.isCollapsed && selection.getRangeAt(0)
  if (!range) return
  for (const layer of layers.values()) range.intersectsNode(layer.text) ? layer.text.classList.add('markiert') : settle(layer)
  if (exact) return
  const start = before && (range.compareBoundaryPoints(Range.END_TO_END, before) === 0 || range.compareBoundaryPoints(Range.START_TO_END, before) === 0)
  before = range.cloneRange()
  let at = start ? range.startContainer : range.endContainer
  if (at.nodeType === Node.TEXT_NODE) at = at.parentNode
  if (!start && range.endOffset === 0) {
    do {
      while (at && !at.previousSibling) at = at.parentNode
      at = at?.previousSibling
    } while (at && !at.childNodes.length)
  }
  const text = at?.parentElement?.closest('.lesen > .text')
  if (!text) return
  const end = text.querySelector('.ende')
  Object.assign(end.style, { width: text.style.width, height: text.style.height, userSelect: 'text', webkitUserSelect: 'text' })
  at.parentElement.insertBefore(end, start ? at : at.nextSibling)
})
// Nur der reine Text: Die Schrift hier ist durchsichtig und wäre es nach dem Einsetzen auch.
document.addEventListener('copy', (e) => {
  const selection = getSelection()
  if (selection.isCollapsed || e.target.matches?.('input, textarea')) return
  e.preventDefault()
  e.clipboardData.setData('text/plain', selection.toString())
})
/** Markiert den ganzen Text der aufgeschlagenen Seite. */
export function selectPage() {
  const layer = layers.get(state.open)
  if (layer && !layer.root.classList.contains('nicht-kopieren')) getSelection().selectAllChildren(layer.text)
}

// ---------- Suchen ----------

let hits = [], at = -1 // {id, span}: Fundstellen im ganzen Dokument und die gerade gezeigte
let run = 0, searched = null // laufende Nummer der Suche; wonach und in welchen Seiten zuletzt gesucht wurde
const input = h('input', { type: 'text', placeholder: () => t`Im Text suchen`, 'aria-label': () => t`Im Text suchen`, spellcheck: false, autocomplete: 'off', oninput: () => { clearTimeout(typing); typing = setTimeout(() => search(), 150) } })
let typing
const count = h('span', { class: 'klein', role: 'status' })
const bar = h('div', {
  id: 'suche', role: 'search', hidden: true, onkeydown: (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeSearch() }
    if (e.key === 'Enter' && e.target === input) { e.preventDefault(); searchAgain(e.shiftKey ? -1 : 1) }
  },
}, input, count, button('up', () => t`Voriger Treffer`, () => searchAgain(-1), { only: true, title: () => t`Voriger Treffer (${keyOf('G', true)})` }), button('down', () => t`Nächster Treffer`, () => searchAgain(1), { only: true, title: () => t`Nächster Treffer (${keyOf('G')})` }),
button('x', () => t`Suche schließen`, () => closeSearch(), { only: true }))
$('#mappe').before(bar)
onLanguage(() => { if (!bar.hidden) search(true) })

export function openSearch() {
  if (!pages().length) return
  if (!state.open) openEditor(pages()[0].id)
  bar.hidden = false
  input.focus()
  input.select()
  search()
}
/** Liefert false, wenn die Suche nicht offen war. */
export function closeSearch() {
  if (bar.hidden) return false
  bar.hidden = true
  run++
  show([], '')
  searched = null
  $('#mappe').focus({ preventScroll: true })
  return true
}
/** Seiten sind dazugekommen oder weggefallen: Treffer neu zählen, ohne die Ansicht zu bewegen. */
export function syncSearch() {
  if (bar.hidden) return
  if (!pages().length) closeSearch()
  else if (searched && searched.key !== keyNow()) search(true)
}
const keyNow = () => pages().map((p) => p.id).join()

async function search(still) {
  const mine = ++run, list = pages(), query = input.value, found = []
  searched = { key: keyNow() }
  if (!query.trim()) return show([], '')
  const slow = setTimeout(() => { if (mine === run) count.textContent = t`Sucht …` }, 300)
  let any = false
  for (const { id } of list) {
    const { flat } = await wordsOf(facts.get(id)).catch(() => ({ flat: { text: '', from: [] } })) // eine unlesbare Seite hält die Suche nicht auf
    if (mine !== run) return clearTimeout(slow)
    any ||= flat.text.trim() !== ''
    for (const span of findAll(flat, query)) found.push({ id, span })
  }
  clearTimeout(slow)
  if (!found.length) return show([], any ? t`Nichts gefunden` : t`Kein Text, nur Bilder`)
  // weiter ab der aufgeschlagenen Seite, danach von vorn
  const here = list.findIndex((p) => p.id === state.open), order = new Map(list.map((p, i) => [p.id, i]))
  show(found, null, Math.max(0, found.findIndex((x) => order.get(x.id) >= here)), still)
}
export function searchAgain(step) {
  if (bar.hidden) return openSearch()
  if (hits.length) show(hits, null, (at + step + hits.length) % hits.length)
}
function show(list, message, index = -1, still) {
  hits = list
  at = index
  count.textContent = message ?? t`${at + 1} von ${hits.length}`
  for (const id of layers.keys()) mark(id)
  if (at >= 0 && !still) reveal(hits[at])
}
async function reveal({ id, span: [[part]] }) {
  const f = facts.get(id), { transform } = (await wordsOf(f)).content.items[part], [x, y] = placeOf(f, transform[4], transform[5])
  const box = $('#mappe').getBoundingClientRect(), sheet = layers.get(id)?.root.getBoundingClientRect(), line = sheet && sheet.top + y * sheet.height
  if (line > box.top + 80 && line < box.bottom - 80 && sheet.width <= box.width) return // steht schon vor Augen
  goTo(id, y, 0.4, x)
}
/** Hinterlegt die Fundstellen auf einer Seite, sofern sie gerade gezeichnet ist. */
function mark(id) {
  const layer = layers.get(id)
  if (!layer) return
  const sheet = layer.root.getBoundingClientRect(), range = new Range()
  layer.marks.replaceChildren(...hits.flatMap((hit, n) => (hit.id !== id ? [] : boxes(hit.span, layer, range).map((r) => h('i', {
    class: n === at ? 'jetzt' : '', style: placed({ x: (r.left - sheet.left) / sheet.width, y: (r.top - sheet.top) / sheet.height, w: r.width / sheet.width, h: r.height / sheet.height }),
  })))))
}
function boxes([[first, from], [last, to]], { parts }, range) {
  const list = []
  for (let n = first; n <= last; n++) {
    const node = parts[n]?.firstChild
    if (!node) continue
    range.setStart(node, n === first ? from : 0)
    range.setEnd(node, n === last ? Math.min(node.length, to + 1) : node.length)
    list.push(...range.getClientRects())
  }
  return list
}
