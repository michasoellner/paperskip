import { setDirty } from './backend.js'
import { $, button, h, problem, toast } from './dom.js'
import { showPage, unpick } from './editor.js'
import { cropFor, filled, laid, pulled, sheetFor, within } from './geometry.js'
import { itemElement } from './items.js'
import { drawLarge, load, pictured, preview, readPage } from './render.js'
import { later, t } from './sprache.js'
import { changed, commit, facts, isDirty, isLocked, pageById, pageKnown, pages, redo, sources, state, undo } from './store.js'
import { uid } from './table.js'
import { boxOf } from './text.js'

// „Auf A4“: Der Scan liegt auf einem A4-Blatt, und man zieht seine Ecken und Kanten bis an den Rand. Übernommen wird es als neue Fassung der Datei,
// deshalb stimmen danach Vorschau, Suche, Druck und Sichern von selbst, und Rückgängig holt die alte Seite zurück.

let work = null // {page, scan, sheet, to, past, el, show}: `to` ist der Rahmen des Scans auf dem Blatt, `past` seine früheren Lagen

const fits = (page) => !sources[page.src].office // Word- und Excel-Dateien haben ihr eigenes Format
/** Rahmen des Scans auf dieser Seite oder null. Wird beim ersten Mal gesucht. */
const scanOf = (page) => { const f = facts.get(page.id); return fits(page) ? (f.looked ??= pictured(f).then((scan) => { f.scan = scan; return scan })) : null }
/** Sieht auf der aufgeschlagenen Seite nach. Erst wenn dort ein Scan liegt, zeigen die Werkzeuge „Auf A4“. */
export function lookForScan() {
  const page = !isLocked() && pageById(state.open)
  if (page && !facts.get(page.id).looked) scanOf(page)?.then((scan) => { if (scan && state.open === page.id) changed() }, console.error)
}
export const scanHere = () => !!state.open && !isLocked() && !!facts.get(state.open)?.scan

/** Maße der Seite in der Ansicht. Während des Anpassens ist sie schon das A4-Blatt. */
export const paperOf = (id) => (state.fit === id ? { ...facts.get(id), ...work.sheet } : facts.get(id))

export function startFit(e) {
  unpick()
  const page = pageById(state.open), f = facts.get(page.id), sheet = sheetFor(f.scan, f)
  work = { page, scan: f.scan, sheet, to: laid(f.scan, f, sheet), past: [] }
  Object.assign(state, { fit: page.id, hand: null, writes: false, order: false, tool: null })
  changed()
  showPage(page.id)
  if (e.detail === 0) work.el.querySelector('[tabindex]').focus({ preventScroll: true })
}
export function cancelFit() {
  if (state.busy) return
  state.fit = work = null
  changed()
  $('#zeug').focus()
}
/** Nimmt den letzten Zug zurück, sonst wie überall die letzte Änderung. */
export function stepBack() {
  if (!state.fit) return undo()
  if (state.busy) return
  if (!work.past.length) return cancelFit()
  work.to = work.past.pop()
  work.show()
  setDirty(work.past.length > 0 || isDirty())
}
export const stepOn = () => { if (!state.fit) redo() }

/** Was gezogen wurde und noch nicht übernommen ist. */
function pending() {
  const page = work && !work.sent && work.past.length > 0 && pageById(work.page.id)
  return page ? { page, crop: cropFor(work.scan, work.to), sheet: work.sheet } : null
}
const idle = async () => { while (state.busy) await new Promise((done) => setTimeout(done, 100)) }
/** Beendet das Anpassen und übernimmt, was gezogen wurde. */
export async function finishFit() {
  if (!state.fit) return
  await idle()
  const job = state.fit && pending()
  if (job) await apply([job])
  else if (state.fit) cancelFit()
}
/** Ist inzwischen etwas anderes dran, gilt das Anpassen als beendet. Auch dann geht nichts verloren. */
export function leaveFit() {
  if (!state.fit || (state.open === state.fit && !state.hand && !state.writes && !state.reading)) return
  const job = pending()
  state.fit = work = null
  if (job) idle().then(() => apply([job]))
}

/** So groß wie möglich auf A4: der Ausschnitt und das Blatt für diesen Scan. */
function whole(scan, f) {
  const sheet = sheetFor(scan, f), to = filled(scan, f, sheet)
  return { crop: cropFor(scan, to), sheet, odd: to.w < 1 || to.h < 1 }
}
/** Ein neuer Scan vom iPhone füllt von selbst das Blatt. Klappt das nicht, bleibt er, wie er ankam, und geht nicht verloren. */
export async function scanToA4(bytes) {
  let doc
  try {
    const jobs = new Map()
    doc = await load(bytes)
    for (let index = 0; index < doc.numPages; index++) {
      const f = await readPage(doc, index), scan = await pictured(f)
      if (scan) jobs.set(index, whole(scan, f))
    }
    return jobs.size ? await (await import('./build.js')).toA4({ bytes }, jobs) : bytes
  } catch (error) {
    console.error(error)
    return bytes
  } finally {
    doc?.loadingTask.destroy()
  }
}

/** Setzt diesen Scan oder alle so groß wie möglich auf A4. */
async function fill(all) {
  if (state.busy) return
  const jobs = [], here = state.fit
  let odd = 0
  try {
    state.busy = t`Passt an …`
    for (const page of all ? pages() : [pageById(here)]) {
      const scan = await scanOf(page), f = facts.get(page.id)
      if (!scan) continue
      const { odd: different, ...job } = whole(scan, f)
      if (different) odd++
      jobs.push({ page, ...job })
    }
  } catch (error) {
    console.error(error)
    return problem(t`Ein Scan ließ sich nicht lesen.`)
  } finally {
    state.busy = false
  }
  if (jobs.length < 2) return apply(jobs, odd ? t`Der Scan ist jetzt A4. Er hat eine andere Form, deshalb bleibt ein Rand.` : t`Der Scan ist jetzt A4.`)
  const done = t`${jobs.length} Scans sind jetzt A4.`
  await apply(jobs, !odd ? done : `${done} ${odd > 1 ? t`${odd} davon haben eine andere Form und deshalb noch einen Rand.` : t`Einer davon hat eine andere Form und deshalb noch einen Rand.`}`)
}

const inside = ({ x, y, w, h }) => { const c = { w: Math.min(1, w), h: Math.min(1, h) }; return { x: Math.max(0, Math.min(1 - c.w, x)), y: Math.max(0, Math.min(1 - c.h, y)), ...c } }
/** Unterschrift, Text und Felder ziehen mit dem Scan mit. */
function moved(item, { crop, sheet }, f) {
  const r = within(item, crop)
  if (item.type !== 'text') return { ...item, ...inside(r) }
  const next = { ...item, x: r.x, y: r.y, size: (item.size * sheet.height) / (crop.h * f.height) }
  return { ...next, ...boxOf(next, sheet) }
}

async function apply(jobs, message = t`Der Scan ist angepasst.`) {
  if (work) work.sent = true
  state.busy = t`Passt an …`
  changed()
  const { open } = state, fresh = new Map(), files = new Map() // alte Seite → neue, alte Datei → neue Fassung
  try {
    const { toA4 } = await import('./build.js')
    for (const src of new Set(jobs.map(({ page }) => page.src))) {
      const mine = jobs.filter(({ page }) => page.src === src), id = uid()
      const bytes = await toA4(sources[src], new Map(mine.map(({ page, ...job }) => [page.index, job]))), doc = await load(bytes)
      sources[id] = { ...sources[src], bytes, doc, password: '' }
      files.set(src, id)
      for (const { page, ...job } of mine) {
        const was = facts.get(page.id), next = { id: uid(), src: id, index: page.index, items: page.items.map((item) => moved(item, job, was)) }
        facts.set(next.id, { ...await readPage(doc, page.index), number: was.number, kept: was.kept })
        fresh.set(page.id, next)
        if (page.id === open) await preview(facts.get(next.id)) // sonst blitzte die Seite kurz leer auf
      }
    }
  } catch (error) {
    console.error(error)
    fresh.clear()
  }
  state.busy = false
  state.fit = work = null
  if (!fresh.size) {
    changed()
    return problem(t`Der Scan ließ sich nicht anpassen. Es ist alles wie vorher.`)
  }
  commit({ parts: state.parts.map((part) => ({ ...part, pages: part.pages.map((p) => fresh.get(p.id) ?? (files.has(p.src) ? { ...p, src: files.get(p.src) } : p)) })) })
  for (const { id } of fresh.values()) if (!facts.get(id).thumb) preview(facts.get(id)).then(() => pageKnown(id), console.error)
  $('#zeug').focus()
  toast(message, { label: t`Rückgängig`, run: undo })
}

// ---------- Das Blatt mit dem Scan darauf ----------

const edges = { n: later`Oberer Rand`, e: later`Rechter Rand`, s: later`Unterer Rand`, w: later`Linker Rand` }
const place = (el, r) => Object.assign(el.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` })

/** Das Blatt für die Seite in der Ansicht. `scale`: Anzeigegröße eines Punkts */
export function fitFrame(scale) {
  if (work.el) return work.el
  const { page, scan, sheet } = work, f = facts.get(page.id), canvas = h('canvas', { hidden: true, 'aria-hidden': 'true' })
  const picture = h('div', { class: 'scan', style: `background-image:url(${f.thumb})`, onpointerdown: (e) => drag(e, 'nesw') }, canvas, page.items.map((item) => itemElement(item, scale, f.height)))
  const sliders = Object.entries(edges).map(([side, label]) => h('span', {
    class: `kante ${side}`, role: 'slider', tabIndex: 0, 'aria-label': t(label), 'aria-orientation': side === 'n' || side === 's' ? 'vertical' : 'horizontal', 'data-k': side,
    onpointerdown: (e) => drag(e, side), onkeydown: (e) => push(e, side),
  }))
  const frame = h('div', { class: 'scanrahmen' }, sliders, ['nw', 'ne', 'sw', 'se'].map((corner) => h('span', { class: `griff ${corner}`, 'aria-hidden': 'true', onpointerdown: (e) => drag(e, corner) })))
  drawLarge(f, scale * Math.min(3, devicePixelRatio), canvas).then(() => { canvas.hidden = false }, console.error) // bis dahin genügt die Vorschau
  work.show = () => {
    const { to } = work, x = Math.max(0, to.x), y = Math.max(0, to.y)
    place(picture, within({ x: 0, y: 0, w: 1, h: 1 }, cropFor(scan, to)))
    place(frame, { x, y, w: Math.min(1, to.x + to.w) - x, h: Math.min(1, to.y + to.h) - y }) // die Griffe bleiben auf dem Blatt
    const gaps = { n: to.y * sheet.height, e: (1 - to.x - to.w) * sheet.width, s: (1 - to.y - to.h) * sheet.height, w: to.x * sheet.width }
    for (const el of sliders) {
      const side = el.dataset.k, mm = Math.round((gaps[side] / 72) * 25.4), across = side === 'n' || side === 's' ? sheet.height : sheet.width
      for (const [key, value] of Object.entries({ valuemin: -Math.round((across / 72) * 25.4), valuemax: Math.round((across / 72) * 25.4), valuenow: mm, valuetext: mm > 0 ? t`${mm} Millimeter frei` : mm < 0 ? t`${-mm} Millimeter abgeschnitten` : t`am Blattrand` })) el.setAttribute(`aria-${key}`, value)
    }
  }
  work.el = h('div', { class: 'anpassen' }, h('div', { class: 'neues-blatt' }, picture), frame)
  work.show()
  return work.el
}

const NEAR = 12 // Fang am Blattrand in Bildpunkten
function drag(e, sides) {
  if (e.button || state.busy) return
  e.preventDefault()
  e.stopPropagation()
  const job = work, box = job.el.getBoundingClientRect(), from = job.to, near = { x: NEAR / box.width, y: NEAR / box.height }
  let moving = false
  const move = (ev) => {
    if (work !== job || (!moving && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3)) return
    if (!moving) { moving = true; job.past.push(from); setDirty(true) }
    job.to = pulled(from, sides, (ev.clientX - e.clientX) / box.width, (ev.clientY - e.clientY) / box.height, near)
    job.show()
  }
  const end = () => { removeEventListener('pointermove', move); for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, end) }
  addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end)
}
/** Pfeiltasten schieben eine Kante um einen Punkt, mit Umschalttaste um zehn. */
function push(e, side) {
  const step = e.shiftKey ? 10 : 1, upright = side === 'n' || side === 's'
  const by = (upright ? { ArrowUp: -step, ArrowDown: step } : { ArrowLeft: -step, ArrowRight: step })[e.key]
  if (!by || state.busy || e.metaKey || e.ctrlKey || e.altKey) return
  e.preventDefault()
  work.past.push(work.to)
  work.to = pulled(work.to, side, by / work.sheet.width, by / work.sheet.height)
  work.show()
  setDirty(true)
}

// ---------- Knöpfe ----------

/** Der Knopf, der das Anpassen beginnt. Es gibt ihn nur, wenn auf der Seite ein Scan oder Foto liegt. */
export const fitButton = (label, props) => scanHere() && button('fit', label, startFit, { title: t`Scan bis an die Ränder ziehen, damit er ein ganzes A4-Blatt füllt`, ...props })
export const fitTools = () => h('section', { class: 'scan-tafel' }, h('h2', {}, t`Scan auf A4`),
  !state.flight && h('p', { class: 'hinweis', role: 'status' }, t`Zieh die Ecken und Kanten bis an den Blattrand. Was darüber hinausragt, wird abgeschnitten.`),
  h('div', { class: 'paar' },
    button('fit', t`Ganzes A4`, () => fill(false), { class: 'breit' }),
    pages().length > 1 && button('copy', t`Alle Scans`, () => fill(true), { class: 'breit', title: t`Alle Scans im Dokument auf ganzes A4 bringen` })),
  h('div', { class: 'zu-zweit' }, button('check', t`Fertig`, finishFit, { class: 'ruhig' }), !state.flight && button(null, t`Abbrechen`, cancelFit, { class: 'ruhig' })))
