import { fromPdfRect } from './geometry.js'
import { byColumn, byRow } from './ordnung.js'
import { t } from './sprache.js'

/**
 * Übersetzt ein von pdf.js gelesenes Formularfeld in ein bearbeitbares Element.
 * Liefert null für alles, was PaperSkip nicht anfasst (Schaltflächen, bereits signierte Felder, Links).
 */
export function fromAnnotation(a, view, rotate) {
  if (a.subtype !== 'Widget' || !/^\d+R\d*$/.test(a.id) || a.pushButton) return null
  const [x0, y0, x1, y1] = view
  const box = { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }
  const item = {
    type: 'field', ref: a.id, name: a.fieldName || t`Feld`, required: !!a.required,
    ...fromPdfRect(box, rotate, a.rect),
  }
  if (a.fieldType === 'Tx') return { ...item, ...styleOf(a), field: 'text', multiline: !!a.multiLine, value: a.fieldValue || '' }
  if (a.checkBox) return { ...item, field: 'check', value: !!a.fieldValue && a.fieldValue !== 'Off' }
  if (a.radioButton) return { ...item, field: 'radio', option: a.buttonValue, value: a.fieldValue === a.buttonValue }
  if (a.fieldType === 'Ch') {
    return {
      ...item, ...styleOf(a), field: 'choice', options: (a.options || []).map((o) => o.displayValue),
      value: [a.fieldValue].flat()[0] || '',
    }
  }
  if (a.fieldType === 'Sig') return a.fieldValue ? null : { ...item, field: 'sign' }
  return null
}

/** Schrift aus dem Feld. `size` 0: passt sich der Höhe an. `font` fehlt bei Schriften, die PaperSkip nicht anbietet, auch bei fetten. */
function styleOf({ defaultAppearanceData: look }) {
  const name = look?.fontName ?? ''
  const font = /^(Helv|Helvetica|Arial(MT)?)$/i.test(name) ? 'klar' : /^(TiRo|Times(-Roman|NewRoman(PSMT)?)?)$/i.test(name) ? 'klassisch' : /^(Cour|Courier(New(PSMT)?)?)$/i.test(name) ? 'maschine' : undefined
  return { size: Math.round((look?.fontSize ?? 0) * 10) / 10, font }
}

/** Bringt die Felder einer Seite in die Reihenfolge, in der die Tabulatortaste springt. `tabs`: Vorgabe der Seite, R zeilenweise, C spaltenweise,
 *  S nach dem Aufbau des Dokuments (`tree`), sonst gilt die Liste in der Datei. */
export function inTabOrder(widgets, tabs, { width, height }, tree) {
  if (tabs === 'R' || tabs === 'C') {
    const places = widgets.map((w, at) => ({ at, x: w.x * width, y: w.y * height, w: w.w * width, h: w.h * height }))
    return (tabs === 'R' ? byRow : byColumn)(places).map(({ at }) => widgets[at])
  }
  if (tabs !== 'S' || !tree) return widgets
  const ids = [], walk = (node) => { if (node.type === 'annotation') ids.push(node.id.replace(/^.*_/, '')); node.children?.forEach(walk) }
  walk(tree)
  const place = ({ ref }) => (ids.includes(ref) ? ids.indexOf(ref) : Infinity)
  return [...widgets].sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b))) // was im Aufbau fehlt, kommt danach
}

/** Text samt Lage in Punkten der angezeigten Seite; y ist die Grundlinie. */
export function readTexts(content, viewport) {
  const scale = viewport.scale
  return content.items.filter((t) => t.str?.trim()).map((t) => {
    const [x, y] = viewport.convertToViewportPoint(t.transform[4], t.transform[5])
    return { str: t.str, x: x / scale, y: y / scale, w: t.width, h: t.height || Math.hypot(t.transform[2], t.transform[3]) }
  })
}
