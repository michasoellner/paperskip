import { fromPdfRect } from './geometry.js'

/**
 * Übersetzt ein von pdf.js gelesenes Formularfeld in ein bearbeitbares Element.
 * Liefert null für alles, was PaperSkip nicht anfasst (Schaltflächen, bereits signierte Felder, Links).
 */
export function fromAnnotation(a, view, rotate) {
  if (a.subtype !== 'Widget' || !/^\d+R\d*$/.test(a.id) || a.pushButton) return null
  const [x0, y0, x1, y1] = view
  const box = { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }
  const item = {
    type: 'field', ref: a.id, name: a.fieldName || 'Feld', required: !!a.required,
    ...fromPdfRect(box, rotate, a.rect),
  }
  if (a.fieldType === 'Tx') return { ...item, field: 'text', multiline: !!a.multiLine, value: a.fieldValue || '' }
  if (a.checkBox) return { ...item, field: 'check', value: !!a.fieldValue && a.fieldValue !== 'Off' }
  if (a.radioButton) return { ...item, field: 'radio', option: a.buttonValue, value: a.fieldValue === a.buttonValue }
  if (a.fieldType === 'Ch') {
    return {
      ...item, field: 'choice', options: (a.options || []).map((o) => o.displayValue),
      value: [a.fieldValue].flat()[0] || '',
    }
  }
  if (a.fieldType === 'Sig') return a.fieldValue ? null : { ...item, field: 'sign' }
  return null
}

/** Text samt Lage in Punkten der angezeigten Seite; y ist die Grundlinie. */
export function readTexts(content, viewport) {
  const scale = viewport.scale
  return content.items.filter((t) => t.str?.trim()).map((t) => {
    const [x, y] = viewport.convertToViewportPoint(t.transform[4], t.transform[5])
    return { str: t.str, x: x / scale, y: y / scale, w: t.width, h: t.height || Math.hypot(t.transform[2], t.transform[3]) }
  })
}
