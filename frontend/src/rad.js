import { chase, mix, onArc, rest, step } from './bogen.js'
import { calm } from './dom.js'

// „Papierflug“: Die Seiten liegen auf einem großen Rad. Die aufgeschlagene steht gerade in der Mitte, ihre Nachbarn neigen sich
// links und rechts davon weg. In Ruhe hat sie keine Verschiebung, deshalb stimmen Klicks, Text und Ziehen wie in den anderen Ansichten.

const REACH = 3 // so viele Nachbarn je Seite sind höchstens zu sehen
let root, list = [], poses = new Map(), on = false, at = 0, goal = 0, radius = 1, angle = 0, running = 0, last = 0, slow = 0, turned = () => {}
export const onWheel = () => on
/** Welche Seiten nah genug sind, um sie scharf zu zeichnen. */
export const isNear = (id, reach = 1) => Math.abs(list.findIndex((p) => p.id === id) - goal) <= reach

/** Legt die Seiten auf das Rad. pages: [{id, el, w, h}], room: {w, top, h} ist der freie Platz, `here` die aufgeschlagene Seite. */
export function layWheel(box, pages, room, here, turn) {
  root = box
  turned = turn
  list = pages
  const wide = Math.max(...pages.map((p) => p.w)), fresh = !on
  radius = 4.2 * wide
  angle = step(radius, wide)
  for (const p of pages) {
    p.x = Math.round((room.w - p.w) / 2)
    p.y = Math.round(room.top + Math.max(0, (room.h - p.h) / 2))
    Object.assign(p.el.style, { left: `${p.x}px`, top: `${p.y}px` })
  }
  on = true
  root.classList.add('bogen')
  if (!spinning) goal = here
  if (fresh || calm()) { at = goal; poses.clear() }
  wake()
  if (fresh || calm()) draw(1e4)
}
export function leaveWheel() {
  if (!on) return
  on = false
  cancelAnimationFrame(running)
  running = 0
  root.classList.remove('bogen', 'dreht')
  for (const { el } of list) { Object.assign(el.style, { left: '', top: '', transform: '', zIndex: '', opacity: '' }); el.classList.remove('fern', 'vorn') }
  poses.clear()
}

const goalOf = (i) => { const [x, y, turn] = onArc(radius, (i - at) * angle); return [x, y, turn, 1, 1] }
function draw(dt) {
  at += (goal - at) * chase(0.17, dt)
  if (Math.abs(goal - at) < 0.0008) at = goal
  slow = Math.max(0, slow - dt)
  let still = at === goal
  list.forEach((p, i) => {
    const { el } = p, far = Math.abs(i - at) > REACH
    el.classList.toggle('fern', far)
    el.classList.toggle('vorn', i === goal)
    if (far) return poses.delete(p.id)
    const to = goalOf(i), was = poses.get(p.id) ?? to
    let now = mix(was, to, chase(slow ? 0.1 + (i % 3) * 0.018 : 0.34 + (i % 3) * 0.05, dt))
    if (to.every((v, k) => Math.abs(v - now[k]) < (k > 2 ? 0.0015 : 0.06))) now = to
    else still = false
    poses.set(p.id, now)
    const [x, y, turn, size, seen] = now, flat = x === 0 && y === 0 && turn === 0 && size === 1
    el.style.transform = flat ? '' : `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${size})`
    el.style.opacity = seen === 1 ? '' : seen
    el.style.zIndex = 10 - Math.round(Math.abs(i - at))
  })
  root.classList.toggle('dreht', !still)
  return still
}
function frame(now) {
  running = 0
  const dt = Math.min(50, now - last || 16)
  last = now
  if (on && !draw(dt)) wake()
}
function wake() {
  if (running) return
  if (calm()) return void draw(1e4)
  running = requestAnimationFrame(frame)
}

/** Dreht zu einer Seite. */
export function wheelTo(index) {
  goal = index
  if (Math.abs(goal - at) > REACH) { at = goal - Math.sign(goal - at) * REACH; poses.clear() } // weite Sprünge beginnen kurz vor dem Ziel
  wake()
}
/** Bringt alles sofort in die Endlage, bevor jemand etwas auf der Seite anfasst. */
export function settle() { if (!on) return; at = goal; poses.clear(); draw(1e4) }
/** Wo die sichtbaren Seiten gerade im Fenster liegen: id → {x, y, w, turn}, x und y sind die Mitte. */
export function placesOnWheel() {
  const box = root.getBoundingClientRect(), places = new Map()
  for (const p of list) { const pose = poses.get(p.id); if (pose) places.set(p.id, { x: box.left + p.x + p.w / 2 + pose[0], y: box.top + p.y + p.h / 2 + pose[1], w: p.w * pose[3], turn: pose[2] }) }
  return places
}
/** Lässt die Seiten von dort kommen, wo sie eben lagen. `from(id, i)` liefert {x, y, w, turn} oder nichts. */
export function landOnWheel(from) {
  if (!on || calm()) return
  const box = root.getBoundingClientRect()
  list.forEach((p, i) => {
    const place = Math.abs(i - goal) <= REACH && from(p.id, i)
    if (place) poses.set(p.id, [place.x - box.left - p.x - p.w / 2, place.y - box.top - p.y - p.h / 2, place.turn ?? 0, place.w / p.w, place.seen ?? 1])
  })
  slow = 900
  draw(0)
  wake()
}

// ---------- Drehen mit Mausrad, Trackpad und Ziehen ----------

let spinning = false, from = 0, quiet
function spin(by) {
  if (!spinning) { spinning = true; from = Math.round(goal); goal = from }
  goal = Math.max(-0.35, Math.min(list.length - 0.65, goal + by))
  wake()
}
function stop() {
  if (!spinning) return
  spinning = false
  goal = Math.max(0, Math.min(list.length - 1, rest(from, goal)))
  wake()
  turned(list[goal].id)
}
export function wheelEvents(box) {
  box.addEventListener('wheel', (e) => {
    if (!on || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    spin((e.deltaMode ? by * 32 : by) / 420)
    clearTimeout(quiet)
    quiet = setTimeout(stop, 110)
  }, { passive: false })
}
/** Ziehen am Rand oder an einer Nachbarseite dreht das Rad, ein Klick auf die Nachbarin schlägt sie auf. */
export function drag(e, id) {
  if (e.button) return
  e.preventDefault()
  const x = e.clientX, start = goal, spacing = radius * Math.sin(angle)
  let moved = false
  const move = (ev) => {
    if (!moved && Math.abs(ev.clientX - x) < 5) return
    moved = true
    spin(start + (x - ev.clientX) / spacing - goal)
  }
  const end = () => {
    removeEventListener('pointermove', move)
    for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, end)
    if (moved) stop()
    else if (id) turned(id)
  }
  addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, end)
}
