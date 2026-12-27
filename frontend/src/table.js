// Der Tisch besteht aus Teilen, jeder Teil wird eine Datei: [{id, title, pages: [{id, src, index, items}]}]
// Alle Funktionen liefern neue Teile zurück, das hält Rückgängig einfach.

export const uid = () => Math.random().toString(36).slice(2, 10)
export const allPages = (parts) => parts.flatMap((p) => p.pages)
const tidy = (parts) => parts.filter((p) => p.pages.length)

export function removePages(parts, ids) {
  return tidy(parts.map((p) => ({ ...p, pages: p.pages.filter((page) => !ids.has(page.id)) })))
}

/** Verschiebt Seiten vor oder hinter eine andere Seite; side: 'before' | 'after' */
export function movePages(parts, ids, targetId, side) {
  if (ids.has(targetId)) return parts
  const moving = allPages(parts).filter((page) => ids.has(page.id))
  return tidy(parts.map((p) => {
    const pages = p.pages.filter((page) => !ids.has(page.id))
    const at = pages.findIndex((page) => page.id === targetId)
    if (at >= 0) pages.splice(side === 'after' ? at + 1 : at, 0, ...moving)
    return { ...p, pages }
  }))
}

/** Rückt Seiten um einen Platz nach vorn (-1) oder nach hinten (1). Am Rand bleibt alles, wie es ist. */
export function shiftPages(parts, ids, step) {
  const list = allPages(parts), at = list.map((p, i) => (ids.has(p.id) ? i : -1)).filter((i) => i >= 0)
  const target = list[step < 0 ? at[0] - 1 : at.at(-1) + 1]
  return target ? movePages(parts, ids, target.id, step < 0 ? 'before' : 'after') : parts
}

/** Schneidet vor der Seite. */
export function cutBefore(parts, pageId) {
  return parts.flatMap((p) => {
    const at = p.pages.findIndex((page) => page.id === pageId)
    return at > 0 ? [{ ...p, pages: p.pages.slice(0, at) }, { id: uid(), title: '', pages: p.pages.slice(at) }] : [p]
  })
}

export const cutEverywhere = (parts) =>
  parts.flatMap((p) => p.pages.map((page, i) => (i ? { id: uid(), title: '', pages: [page] } : { ...p, pages: [page] })))

export function joinWithPrevious(parts, partId) {
  const at = parts.findIndex((p) => p.id === partId)
  if (at < 1) return parts
  const joined = { ...parts[at - 1], pages: [...parts[at - 1].pages, ...parts[at].pages] }
  return [...parts.slice(0, at - 1), joined, ...parts.slice(at + 1)]
}

export function updatePage(parts, pageId, change) {
  return parts.map((p) => ({ ...p, pages: p.pages.map((page) => (page.id === pageId ? { ...page, ...change(page) } : page)) }))
}
