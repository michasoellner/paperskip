// Zellbezüge und Seitenaufteilung eines Tabellenblatts. Spalten und Zeilen zählen ab 0.

export function cellAt(ref) {
  const [, letters, row] = /^\$?([A-Z]*)\$?(\d*)$/.exec(ref) ?? [null, '', '']
  return { col: [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, row: +row - 1 }
}

/** „Blatt!$A$1:$F$40“, „$A:$F“ oder „$1:$40“. Ohne gültigen Bezug null. */
export function areaOf(text, used) {
  const [from, to = from] = text.slice(text.lastIndexOf('!') + 1).split(':')
  if (!/^\$?[A-Z]*\$?\d*$/.test(from) || !from) return null
  const a = cellAt(from), b = cellAt(to)
  return { left: Math.max(0, a.col), top: Math.max(0, a.row), right: b.col < 0 ? used.right : b.col, bottom: b.row < 0 ? used.bottom : b.row }
}

/** Teilt `from` bis `to` so auf, dass jedes Stück in `limit` passt. `breaks`: davor beginnt immer eine neue Seite. */
export function chunks(size, from, to, limit, breaks = new Set()) {
  const list = []
  let start = from, sum = 0
  for (let i = from; i <= to; i++) {
    if (i > start && (breaks.has(i) || sum + size(i) > limit)) { list.push([start, i - 1]); start = i; sum = 0 }
    sum += size(i)
  }
  return [...list, [start, to]]
}

/** Excel misst Spalten in Ziffernbreiten der Standardschrift. */
export const columnPixels = (width, digit) => Math.trunc(((256 * width + Math.trunc(128 / digit)) / 256) * digit)
