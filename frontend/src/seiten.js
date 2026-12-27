import { toast } from './dom.js'
import { t } from './sprache.js'
import { commit, facts, pages, state, undo } from './store.js'
import { removePages, shiftPages } from './table.js'

export function remove(ids, message) {
  if (!ids.size) return
  if (!commit({ parts: removePages(state.parts, ids) })) return
  toast(message ?? (ids.size === 1 ? t`Seite entfernt.` : t`${ids.size} Seiten entfernt.`), { label: t`Rückgängig`, run: undo })
}
export function shift(ids, step) {
  const parts = shiftPages(state.parts, ids, step)
  if (parts !== state.parts) commit({ parts })
}

export const blankPages = () => pages().filter((p) => facts.get(p.id).blank && !p.items.length)
export function removeBlank() {
  if (pages().some((p) => facts.get(p.id).blank === undefined)) return toast(t`Die Seiten werden noch geprüft. Gleich noch einmal versuchen.`)
  const blank = blankPages()
  if (!blank.length) return toast(t`Keine leeren Seiten gefunden.`)
  if (blank.length === pages().length) return toast(t`Alle Seiten sind leer, da bliebe nichts übrig.`)
  remove(new Set(blank.map((p) => p.id)), blank.length === 1 ? t`Eine leere Seite entfernt.` : t`${blank.length} leere Seiten entfernt.`)
}
