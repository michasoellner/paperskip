// Bereitet das XML einer .docx vor, bevor docx-preview sie setzt: Formularfelder und Seitenzahlen bekommen
// unsichtbare Marken aus dem privaten Unicode-Bereich, die word.js nach dem Setzen wiederfindet.

export const START = '\uE000', END = '\uE001', PAGE = '\uE010', PAGES = '\uE011'
export const indexChar = (i) => String.fromCharCode(0xe100 + i)
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

const kids = (el, name) => [...el.childNodes].filter((n) => n.localName === name)
const all = (el, name) => [...el.getElementsByTagNameNS('*', name)]
const attr = (el, name) => el?.getAttributeNS(W, name) || el?.getAttribute(`w:${name}`) || ''

function textRun(doc, text) {
  const run = doc.createElementNS(W, 'w:r'), t = doc.createElementNS(W, 'w:t')
  t.textContent = text
  t.setAttribute('xml:space', 'preserve')
  run.appendChild(t)
  return run
}

/** Markiert Inhaltssteuerelemente und ältere Formularfelder; liefert deren Beschreibung in Dokumentreihenfolge. */
export function markFields(doc) {
  const fields = []
  const open = (field) => { fields.push(field); return START + indexChar(fields.length - 1) }

  for (const sdt of all(doc, 'sdt')) {
    const props = kids(sdt, 'sdtPr')[0], content = kids(sdt, 'sdtContent')[0]
    if (!props || !content || all(content, 'sdt').length) continue
    const has = (name) => kids(props, name)[0]
    if (['docPartObj', 'docPartList', 'picture', 'group', 'citation', 'bibliography', 'equation'].some(has)) continue
    if (all(content, 'tbl').length || all(content, 'drawing').length) continue
    const box = has('checkbox'), list = has('dropDownList') || has('comboBox')
    const placeholder = !!has('showingPlcHdr')
    const texts = all(content, 't')
    if (!texts.length) {
      const run = textRun(doc, '')
      ;(all(content, 'p')[0] || content).appendChild(run)
      texts.push(run.firstChild)
    }
    const shown = texts.map((t) => t.textContent).join('')
    const field = { name: attr(has('alias'), 'val') || attr(has('tag'), 'val'), field: 'text', value: placeholder ? '' : shown.trim() }
    if (box) {
      const checked = kids(box, 'checked')[0]
      const value = checked && ([...checked.attributes].find((a) => a.localName === 'val')?.value ?? '1')
      Object.assign(field, { field: 'check', value: value === '1' || value === 'true' })
    } else if (list) {
      const options = kids(list, 'listItem').map((i) => attr(i, 'displayText') || attr(i, 'value')).filter(Boolean)
      Object.assign(field, { field: 'choice', options, value: options.includes(field.value) ? field.value : '' })
    }
    texts[0].textContent = open(field) + texts[0].textContent
    texts.at(-1).textContent += END
  }

  // Ältere Formularfelder: begin (mit ffData) … separate … Ergebnis … end
  let active = null
  for (const char of [...doc.getElementsByTagNameNS('*', '*')].filter((el) => el.localName === 'fldChar' || el.localName === 't')) {
    if (char.localName === 't') {
      if (!active?.separated) continue
      // Word speichert leere Textfelder als fünf Leerzeichen und lässt sie beim Tippen wachsen. Das PDF braucht den Platz sofort.
      if (!char.textContent.trim() && !active.result.trim()) char.textContent = active.result ? '' : '\u2002'.repeat(16)
      active.result += char.textContent
      continue
    }
    const type = attr(char, 'fldCharType'), run = char.parentNode
    const data = kids(char, 'ffData')[0]
    if (type === 'begin' && data && !active) {
      const field = { name: attr(kids(data, 'name')[0], 'val'), field: 'text', value: '' }
      const box = kids(data, 'checkBox')[0], list = kids(data, 'ddList')[0]
      if (box) {
        const state = kids(box, 'checked')[0] || kids(box, 'default')[0]
        Object.assign(field, { field: 'check', value: !!state && !['0', 'false'].includes(attr(state, 'val')) })
      } else if (list) {
        const options = kids(list, 'listEntry').map((e) => attr(e, 'val'))
        Object.assign(field, { field: 'choice', options, value: options[+attr(kids(list, 'result')[0], 'val') || 0] || '' })
      }
      active = { field, start: open(field), separated: false, result: '' }
    } else if (type === 'separate' && active) {
      run.parentNode.insertBefore(textRun(doc, active.start), run.nextSibling)
      active.separated = true
    } else if (type === 'end' && active) {
      const { field, start, separated, result } = active
      if (field.field === 'text') field.value = result.trim()
      const filler = field.field === 'check' ? '\u2610' : separated ? '' : '\u2002'.repeat(8)
      run.parentNode.insertBefore(textRun(doc, (separated ? '' : start) + filler + END), run)
      active = null
    }
  }
  return fields
}

/** Ersetzt die gespeicherten Ergebnisse von PAGE und NUMPAGES durch Marken. */
export function markPageNumbers(doc) {
  const markFor = (code) => (/^\s*PAGE\b/i.test(code) ? PAGE : /^\s*NUMPAGES\b/i.test(code) ? PAGES : null)
  for (const simple of all(doc, 'fldSimple')) {
    const mark = markFor(attr(simple, 'instr'))
    const texts = mark ? all(simple, 't') : []
    texts.forEach((t, i) => { t.textContent = i ? '' : mark })
  }
  const stack = []
  for (const el of doc.getElementsByTagNameNS('*', '*')) {
    const top = stack.at(-1)
    if (el.localName === 'fldChar') {
      const type = attr(el, 'fldCharType')
      if (type === 'begin') stack.push({ code: '', mark: null })
      else if (type === 'separate' && top) top.mark = markFor(top.code)
      else if (type === 'end') stack.pop()
    } else if (el.localName === 'instrText' && top) top.code += el.textContent
    else if (el.localName === 't' && top?.mark) { el.textContent = top.used ? '' : top.mark; top.used = true }
  }
}

/** docx-preview gibt Absätzen ohne Vorlage die Grundschrift des Dokuments. Word nimmt die der Standardvorlage. */
export function markDefaultStyle(doc, styles) {
  const id = attr(all(styles, 'style').find((s) => attr(s, 'type') === 'paragraph' && /^(1|true|on)$/.test(attr(s, 'default'))), 'styleId')
  if (!id) return
  const w = doc.documentElement.namespaceURI
  for (const p of doc.getElementsByTagNameNS(w, 'p')) {
    const props = kids(p, 'pPr')[0] ?? p.insertBefore(doc.createElementNS(w, 'w:pPr'), p.firstChild)
    if (kids(props, 'pStyle').length) continue
    props.insertBefore(doc.createElementNS(w, 'w:pStyle'), props.firstChild).setAttributeNS(w, 'w:val', id)
  }
}

/**
 * Word misst Zeilen an der natürlichen Höhe der Schrift, docx-preview an der Schriftgröße, und „Mindestens“ zählt es dazu.
 * Damit word.js selbst rechnen kann, reist die Angabe als übergroßer Faktor mit: TIMES + Faktor × 100 oder ATLEAST + Punkt × 10.
 */
export const TIMES = 10000, ATLEAST = 20000
export function markLines(doc) {
  for (const spacing of all(doc, 'spacing')) {
    const line = Math.min(parseInt(attr(spacing, 'line')), 20000), rule = attr(spacing, 'lineRule')
    if (!(line > 0) || rule === 'exact') continue
    spacing.setAttributeNS(W, 'w:line', Math.round((rule === 'atLeast' ? ATLEAST + line / 2 : TIMES + line / 2.4) * 240))
    spacing.setAttributeNS(W, 'w:lineRule', 'auto')
  }
}

/** Eine Leerzeile ist so hoch wie ihre Absatzmarke. docx-preview kennt deren Schrift nicht, also bekommt sie ein Zeichen ohne Breite. */
export const NOTHING = '\u200B'
export function markEmptyLines(doc) {
  for (const p of doc.getElementsByTagNameNS(doc.documentElement.namespaceURI, 'p')) {
    if (all(p, 'r').length) continue
    const look = kids(kids(p, 'pPr')[0] ?? p, 'rPr')[0], run = p.appendChild(textRun(doc, NOTHING))
    if (look) run.prepend(look.cloneNode(true))
  }
}

/** Textrichtung und Innenabstand eines Textfelds gehen bei docx-preview verloren. Sie reisen deshalb als CSS an seiner Form mit. */
export const UPWARD = 'rotate(180deg)' // so dreht docx-preview auch Tabellenzellen, die von unten nach oben laufen
export function markDirections(doc) {
  for (const cell of all(doc, 'textDirection')) if (attr(cell, 'val') === 'lrTb') cell.remove() // heißt „normal“, docx-preview dreht es
  for (const box of all(doc, 'textbox')) {
    const flow = box.getAttribute('style') ?? '', [l, t, r, b] = (box.getAttribute('inset') ?? '').split(',')
    const css = [`padding:${t || '3.6pt'} ${r || '7.2pt'} ${b || '3.6pt'} ${l || '7.2pt'}`]
    if (/layout-flow:\s*vertical/.test(flow)) css.push('writing-mode:vertical-rl', /bottom-to-top/.test(flow) ? `transform:${UPWARD}` : '')
    box.parentNode.setAttribute('style', [box.parentNode.getAttribute('style') ?? '', ...css].join(';'))
  }
}

export const MARK = 'paperskip-absatz-'
export const paragraphMark = (i) => MARK + i
export const paragraphOf = (mark) => +mark.slice(MARK.length)

/** Gibt jedem Absatz ein Lesezeichen mit seiner Nummer in der Datei. In Textfeldern darf nichts verankert werden. */
export function markParagraphs(doc) {
  const w = doc.documentElement.namespaceURI
  ;[...doc.getElementsByTagNameNS(w, 'p')].forEach((p, i) => {
    for (let e = p.parentNode; e; e = e.parentNode) if (e.localName === 'txbxContent') return
    const mark = doc.createElementNS(w, 'w:bookmarkStart')
    mark.setAttributeNS(w, 'w:id', 900000 + i)
    mark.setAttributeNS(w, 'w:name', paragraphMark(i))
    p.insertBefore(mark, kids(p, 'pPr')[0]?.nextSibling ?? p.firstChild)
  })
}

/** docx-preview vergisst, worauf sich die Lage frei schwebender Bilder bezieht. Der Bezug (1 Seite, 2 Rand, 3 Text) reist deshalb als großer Aufschlag im Maß mit. */
export const FAR = 100000 // Punkt
export function markFloating(doc) {
  for (const anchor of doc.getElementsByTagNameNS('*', 'anchor')) {
    if (!kids(anchor, 'wrapNone').length) continue
    for (const place of [...kids(anchor, 'positionH'), ...kids(anchor, 'positionV')]) {
      const offset = kids(place, 'posOffset')[0], from = place.getAttribute('relativeFrom')
      if (offset) offset.textContent = Math.round(+offset.textContent + (from === 'page' ? 1 : /margin/i.test(from) ? 2 : 3) * FAR * 12700)
    }
  }
}
