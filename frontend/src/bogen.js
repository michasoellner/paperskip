// Rechenkern der Startseite und des „Karussells“: Wo liegt ein Blatt, wenn alle auf einem großen Bogen stehen, verstreut sind oder aufeinander liegen?
// Eine Lage ist [x, y, Drehung in Grad, Größe, Deckkraft], x und y meinen die Mitte des Blatts. size: {w, h, card}, card ist die Breite einer Karte.

const DEG = 180 / Math.PI
export const TALL = 1.32 // Höhe einer Karte zu ihrer Breite

export const clamp = (v, from = 0, to = 1) => Math.max(from, Math.min(to, v))
/** Wie weit ein Abschnitt von `from` bis `to` durchlaufen ist, 0 bis 1. */
export const part = (p, from, to) => clamp((p - from) / (to - from))
export const easeOut = (t) => 1 - (1 - t) ** 3
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
/** Schwingt ein wenig über das Ziel hinaus. */
export const backOut = (t, over = 1.15) => 1 + (over + 1) * (t - 1) ** 3 + over * (t - 1) ** 2
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
/** Lage zur Zeit `u` auf einem Weg aus Halten [Zeit, Lage]. Zwischen zwei Halten geht es sanft los und kommt sanft an. */
export function track(stops, u) {
  const next = stops.findIndex(([time]) => time > u)
  if (next < 1) return stops.at(next)[1] // davor oder danach: am ersten oder letzten Halt
  const [[from, a], [to, b]] = [stops[next - 1], stops[next]]
  return mix(a, b, easeInOut(part(u, from, to)))
}
/** Anteil, um den etwas je Bild seinem Ziel nachgleitet, unabhängig von der Bildrate. `weight` gilt für 60 Bilder je Sekunde. */
export const chase = (weight, dt) => 1 - (1 - weight) ** (dt / (1000 / 60))

/** Winkel zwischen zwei Nachbarn, damit zwischen ihnen immer derselbe schmale Spalt bleibt. */
export const step = (radius, width) => 2 * Math.asin(Math.min(1, (1.05 * width) / (2 * radius)))
/** Lage auf dem Bogen, gemessen vom obersten Punkt. */
export const onArc = (radius, angle) => [radius * Math.sin(angle), radius * (1 - Math.cos(angle)), angle * DEG]

/** Der Fächer am unteren Rand. */
export function fan(i, count, { w, h, card }) {
  const radius = 6 * card, [x, y, turn] = onArc(radius, (i - (count - 1) / 2) * step(radius, card))
  return [w / 2 + x, h * 0.88 + y, turn, 1, 1]
}

// Anteile an Breite und Höhe, dazu die Drehung. Oben in der Mitte steht der Text.
const spots = [[0.09, 0.42, -16], [0.2, 0.87, -11], [0.8, 0.86, 13], [0.4, 0.98, -7], [0.91, 0.4, 15], [0.62, 0.99, 8]]
export function scatter(i, { w, h, card }) {
  const [x, y, turn] = spots[i % spots.length], bottom = y > 0.6, least = 56 + card * 0.86
  return [w * x, bottom ? Math.max(h * y, h * 0.57 + card * 0.86) : Math.max(h * y, least), turn, 1, i < spots.length ? 1 : 0]
}

export const pile = (i, { w, h, card }) => [w / 2 + ((i % 3) - 1) * card * 0.08, h * 0.62 + (((i * 7) % 5) - 2) * card * 0.04, (i % 2 ? 1 : -1) * (4 + i * 1.1), 1, 1]

/** Das Rad mit `count` Plätzen. Bei `turn` = i steht Karte i oben in der Mitte. */
export function wheel(i, turn, count, { w, h, card }) {
  const radius = 5 * card, slot = ((((i - turn + count / 2) % count) + count) % count) - count / 2, angle = slot * step(radius, card), [x, y, lean] = onArc(radius, angle)
  return [w / 2 + x, h * 0.72 + y, lean, 1, Math.abs(lean) < 62 ? 1 : 0]
}
/** Bei welcher Seite das Rad stehen bleibt, wenn es von `from` bis `to` gedreht wurde. */
export const rest = (from, to) => (to > from + 0.12 ? Math.max(from + 1, Math.round(to)) : to < from - 0.12 ? Math.min(from - 1, Math.round(to)) : from)
