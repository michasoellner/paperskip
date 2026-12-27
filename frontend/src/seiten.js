import { toast } from './dom.js'
import { commit, facts, pages, state, undo } from './store.js'
import { removePages, shiftPages } from './table.js'

export function remove(ids, message) {
  if (!ids.size) return
  if (!commit({ parts: removePages(state.parts, ids) })) return
  toast(message ?? (ids.size === 1 ? 'Seite entfernt.' : `${ids.size} Seiten entfernt.`), { label: 'Rückgängig', run: undo })
}
export function shift(ids, step) {
  const parts = shiftPages(state.parts, ids, step)
  if (parts !== state.parts) commit({ parts })
}

export const blankPages = () => pages().filter((p) => facts.get(p.id).blank && !p.items.length)
export function removeBlank() {
  if (pages().some((p) => facts.get(p.id).blank === undefined)) return toast('Die Seiten werden noch geprüft. Gleich noch einmal versuchen.')
  const blank = blankPages()
  if (!blank.length) return toast('Keine leeren Seiten gefunden.')
  if (blank.length === pages().length) return toast('Alle Seiten sind leer, da bliebe nichts übrig.')
  remove(new Set(blank.map((p) => p.id)), blank.length === 1 ? 'Eine leere Seite entfernt.' : `${blank.length} leere Seiten entfernt.`)
}
