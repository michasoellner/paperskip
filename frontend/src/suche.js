// Suchen im Text einer Seite, ohne Oberfläche.

/** Groß und klein, ß und ss gelten als gleich. */
export const fold = (text) => text.toLowerCase().replaceAll('ß', 'ss').replaceAll('\u00ad', '')

/** Fügt die Textstücke, wie pdf.js sie liefert, zu einer Zeichenkette zusammen und merkt sich zu jedem Zeichen seine Herkunft.
 *  Aus Zeilenenden wird ein Leerzeichen, am Zeilenende getrennte Wörter wachsen wieder zusammen. */
export function flatten(items) {
  let text = ''
  const from = [] // je Zeichen in `text`: [Textstück, Stelle darin]
  const drop = () => { text = text.slice(0, -1); from.pop() }
  const add = (char, place) => {
    if (/\s/.test(char)) { if (text && !text.endsWith(' ')) { text += ' '; from.push(place) } return }
    for (const unit of fold(char).split('')) { text += unit; from.push(place) } // Emojis zählen als zwei
  }
  let split = false // Zeile endete mit Trennstrich
  items.forEach(({ str, hasEOL }, n) => {
    if (split && str) {
      if (/^\p{Ll}/u.test(str)) { drop(); drop() }
      split = false
    }
    let at = 0
    for (const char of str) { add(char, [n, at]); at += char.length }
    if (!hasEOL) return
    split = /\p{L}[-‐]$/u.test(text)
    add(' ', [n, str.length])
  })
  return { text, from }
}

/** Alle Fundstellen als [erstes Zeichen, letztes Zeichen], jeweils [Textstück, Stelle darin]. */
export function findAll({ text, from }, query) {
  const needle = fold(query).replace(/\s+/g, ' ').trim(), found = []
  if (!needle) return found
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) found.push([from[at], from[at + needle.length - 1]])
  return found
}
