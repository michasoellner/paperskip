import { overlap } from './detect.js'

// Offene Stellen: Schreiblinien und Unterschriftsfelder, an denen in der Datei noch etwas fehlt.
// Die Erkennung merkt sie sich je Seite, erledigt ist eine Stelle, sobald etwas auf ihr liegt. So stimmt der Stand auch nach „Rückgängig“.

const lies = (item, spot) => !(item.field && item.ref) && overlap(item, spot) > 0.25
export const openSpots = (page, spots = []) => spots.filter((s) => !page.items.some((i) => lies(i, s)))
/** Hat hier jemand etwas eingetragen? Ein neues Formularfeld zählt nicht, das füllt später jemand anderes aus. */
export const isFilled = (page, spots = []) => spots.some((s) => page.items.some((i) => i.type !== 'field' && lies(i, s)))

/** Nur diese Fahnen tragen ihren Namen offen. In einem Antrag mit dreißig Linien wäre sonst kein Platz mehr. */
export const isMain = (spot) => spot.field === 'sign' || /\b(ort|datum)\b/i.test(spot.name)

/** Die nächste offene Stelle hinter `visited`, danach wieder von vorn. `list`: [{spot, open}] in Leserichtung */
export function nextOpen(list, visited) {
  const at = list.findIndex((x) => x.spot.id === visited)
  return [...list.slice(at + 1), ...list.slice(0, at + 1)].find((x) => x.open)
}

/** Lage auf der Seite, für die Markierung auf dem Tisch. */
export const spotStyle = (s) => `left:${s.x * 100}%;top:${s.y * 100}%;width:${s.w * 100}%;height:${s.h * 100}%`

/** Unterschrift auf der Linie: so breit wie hinterlegt, aber nie breiter als die Linie, und etwas darüber hinaus nach unten. */
export function signBox(spot, { ratio, points }, f) {
  const free = spot.w * f.width
  const w = Math.min(points, free, 56 * ratio), h = w / ratio
  const x = spot.x * f.width + Math.min(12, (free - w) / 2), y = (spot.y + spot.h) * f.height - h * 0.82
  const clamp = (v, size) => Math.max(0, Math.min(1 - size, v))
  return { w: w / f.width, h: h / f.height, x: clamp(x / f.width, w / f.width), y: clamp(y / f.height, h / f.height) }
}
