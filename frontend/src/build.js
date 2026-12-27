import {
  PDFDocument, PDFObjectCopier, PDFArray, PDFBool, PDFDict, PDFHexString, PDFName, PDFNumber, PDFPageLeaf,
  PDFRef, PDFStream, PDFString, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, degrees, rgb,
} from '@cantoo/pdf-lib'
import { fromPdfRect, quarter, toPdf, toPdfRect, visibleBox, within } from './geometry.js'
import { autoSize, fonts } from './ordnung.js'
import { t } from './sprache.js'
import { BASE, LINE, RULE } from './text.js'

const N = (name) => PDFName.of(name)
const INK = rgb(0.11, 0.137, 0.2)

/**
 * Baut aus den Seiten auf dem Tisch ein PDF. Die erste Quelle ist die Basis, damit Lesezeichen,
 * Metadaten und Formularlogik erhalten bleiben, alle weiteren werden hineinkopiert.
 * @param sources {id: {bytes, password}}
 * @param pages   [{src, index, items, widgets}]; widgets = beim Öffnen vorgefundene Felder
 */
export async function buildPdf({ sources, pages, password }) {
  const docs = new Map()
  for (const { src } of pages) {
    if (docs.has(src)) continue
    const doc = await PDFDocument.load(sources[src].bytes, { password: sources[src].password, updateMetadata: false })
    docs.set(src, { doc, all: doc.getPages(), embedded: new Map() })
  }

  for (const page of pages) {
    const { doc, all, embedded } = docs.get(page.src)
    await applyItems(doc, all[page.index], page, embedded)
  }
  for (const [src, { doc, all }] of docs) {
    keepPages(doc, all, new Set(pages.filter((p) => p.src === src).map((p) => p.index)))
    await doc.flush()
  }

  const base = docs.get(pages[0].src).doc
  const refs = new Map()
  for (const [src, { doc, all }] of docs) {
    const copier = doc === base ? null : PDFObjectCopier.for(doc.context, base.context)
    for (const p of pages) if (p.src === src) refs.set(p, copier ? copier.copy(all[p.index].ref) : all[p.index].ref)
    if (copier) adoptFields(base, doc, copier)
  }
  setPageOrder(base, pages.map((p) => refs.get(p)))
  collectGarbage(base)

  if (password) {
    base.catalog.delete(N('Metadata')) // PDF/A verbietet Verschlüsselung, die Kennung wäre danach falsch
    base.encrypt({
      userPassword: password, ownerPassword: password,
      permissions: {
        printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true,
        contentAccessibility: true, documentAssembly: true,
      },
    })
  }
  return base.save({ rewrite: true, addDefaultPage: false, updateFieldAppearances: false })
}

// ---------- Elemente auf die Seite bringen ----------

async function applyItems(doc, page, { items = [], widgets = [] }, embedded) {
  if (!items.length && !widgets.length) return
  const rotate = quarter(page.getRotation().angle)
  const box = visibleBox(page.getMediaBox(), page.getCropBox())

  const face = async (name) => { if (!embedded.has(name)) embedded.set(name, await doc.embedFont(name)); return embedded.get(name) }

  for (const before of widgets) {
    const now = items.find((i) => i.ref === before.ref)
    if (!now) removeWidget(doc, page, parseRef(before.ref))
    else await changeWidget(doc, before, now, box, rotate, face)
  }
  for (const item of items) {
    if (item.type !== 'image') continue
    if (!embedded.has(item.data)) embedded.set(item.data, await doc.embedPng(item.data))
    page.drawImage(embedded.get(item.data), { ...toPdf(box, rotate, item), rotate: degrees(rotate) })
  }
  const texts = items.filter((i) => i.type === 'text')
  if (texts.length) {
    const [width, height] = rotate % 180 ? [box.height, box.width] : [box.width, box.height]
    for (const { text, size, bold, italic, underline, x, y } of texts) {
      const font = await face(`Helvetica${bold || italic ? '-' : ''}${bold ? 'Bold' : ''}${italic ? 'Oblique' : ''}`)
      for (const [i, line] of text.split('\n').entries()) {
        const at = (right, down) => toPdf(box, rotate, { x: x + right / width, y: y + ((BASE + i * LINE + down) * size) / height, w: 0, h: 0 })
        const { x: left, y: base } = at(0, 0)
        page.drawText(line, { x: left, y: base, size, font, color: INK, rotate: degrees(rotate) })
        // Zeichen für Zeichen gemessen: Der Text steht ohne Unterschneidung da, für die ganze Zeile rechnet pdf-lib sie mit ein.
        const long = underline && [...line].reduce((sum, char) => sum + font.widthOfTextAtSize(char, size), 0)
        if (long) page.drawLine({ start: at(0, RULE.down), end: at(long, RULE.down), thickness: RULE.thick * size, color: INK })
      }
    }
  }
  const fresh = new Set(), refs = []
  for (const item of items.filter((i) => i.type === 'field')) {
    if (!item.ref) {
      addField(doc, page, item, toPdf(box, rotate, item), rotate, toPdfRect(box, rotate, item), await face(fonts[item.font ?? 'klar'].pdf))
      fresh.add(page.node.Annots().asArray().at(-1))
    }
    refs.push(item.ref ? parseRef(item.ref) : page.node.Annots().asArray().at(-1))
  }
  const kept = widgets.filter((w) => items.some((i) => i.ref === w.ref)).map((w) => parseRef(w.ref))
  if (fresh.size || refs.some((ref, i) => ref !== kept[i])) arrange(page, refs, fresh)
}

/** Ordnet die Felder der Seite so, wie die Tabulatortaste springen soll. Links und Schaltflächen behalten ihren Platz dazwischen. */
function arrange(page, refs, fresh) {
  const old = refs.filter((ref) => !fresh.has(ref)), list = page.node.Annots().asArray().filter((ref) => !fresh.has(ref))
  let next = 0
  for (const [i, ref] of list.entries()) if (old.includes(ref)) list[i] = old[next++]
  refs.forEach((ref, i) => {
    if (!fresh.has(ref)) return
    const at = i ? list.indexOf(refs[i - 1]) + 1 : list.indexOf(old[0])
    list.splice(at < 0 ? list.length : at, 0, ref)
  })
  page.node.set(N('Annots'), page.doc.context.obj(list))
  page.node.set(N('Tabs'), N('W')) // „wie in der Liste“. Ältere Programme kennen das nicht und nehmen die Liste ohnehin.
}

/** Vorgabe je Seite, wie die Tabulatortaste springt: R, C, S, A, W oder nichts. */
export async function tabsOf({ bytes, password }) {
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false })
  return doc.getPages().map((page) => { const tabs = page.node.lookup(N('Tabs')); return tabs instanceof PDFName ? tabs.decodeText() : undefined })
}

export const cleanName = (name) => (name || '').replaceAll('.', ' ').replace(/\s+/g, ' ').trim() || t`Feld`

function uniqueName(doc, wanted) {
  const taken = new Set(rootFields(doc).map(fieldName))
  let name = cleanName(wanted)
  for (let n = 2; taken.has(name); n++) name = `${cleanName(wanted)} ${n}`
  return name
}

function addField(doc, page, item, place, rotate, rect, font) {
  const form = doc.getForm()
  const name = uniqueName(doc, item.name)
  const look = {
    ...place, rotate: degrees(rotate), textColor: INK, backgroundColor: undefined,
    borderColor: item.frame ? INK : undefined, borderWidth: item.frame ? 0.75 : 0,
  }
  if (item.field === 'sign') return addSignatureField(doc, page, name, item, rect)

  let field
  if (item.field === 'check') {
    field = form.createCheckBox(name)
    field.addToPage(page, look)
    if (item.value) field.check()
  } else if (item.field === 'choice') {
    field = form.createDropdown(name)
    field.addOptions(item.options?.length ? item.options : [t`Bitte wählen`])
    field.addToPage(page, look)
    field.setFontSize(item.size || autoSize(place.height))
    if (item.value) field.select(item.value)
  } else {
    field = form.createTextField(name)
    if (item.multiline) field.enableMultiline()
    field.addToPage(page, look)
    field.setFontSize(item.size || (item.multiline ? 11 : autoSize(place.height)))
    if (item.value) field.setText(item.value)
  }
  if (item.required) field.enableRequired()
  field.acroField.dict.set(N('TU'), PDFHexString.fromText(name)) // wird von Vorleseprogrammen genannt
  refresh(doc, field, font)
}

/** Zeichnet das Feld neu. Fehlen der Schrift Zeichen (z. B. „ł“), übernimmt das der PDF-Betrachter. */
function refresh(doc, field, font) {
  const form = doc.getForm(), known = formFonts(doc)
  if (!known.get(N(font.name))) known.set(N(font.name), font.ref) // danach sucht der PDF-Betrachter, sobald jemand etwas eintippt
  try {
    field.defaultUpdateAppearances(font)
  } catch {
    for (const widget of field.acroField.getWidgets()) widget.dict.delete(N('AP'))
    form.acroForm.dict.set(N('NeedAppearances'), PDFBool.True)
  }
  if (hasFont(field)) for (const { dict } of field.acroField.getWidgets()) inOneLine(doc, field, dict)
}
const hasFont = (field) => field instanceof PDFTextField || field instanceof PDFDropdown || field instanceof PDFOptionList

/** Schreibt Schrift, Größe und Farbe in einer Zeile direkt ans Feld. Nur so liest sie Apples Vorschau, sonst nimmt sie Helvetica in wechselnder Größe. */
function inOneLine(doc, field, dict, wanted) {
  const given = doc.context.lookup(dict.get(N('DA')) ?? field.acroField.getInheritableAttribute(N('DA')) ?? acroForm(doc).get(N('DA')))?.decodeText?.() ?? ''
  const type = /\/\S+\s+-?[\d.]+\s+Tf/g, look = wanted ?? given.match(type)?.at(-1)
  const rest = given.replace(type, '').trim() || '0 g' // Farbe und alles andere bleibt
  if (look) dict.set(N('DA'), PDFString.of(`${look} ${rest}`.replace(/\s+/g, ' ')))
}

/** Schriften, die das Formular kennt. */
function formFonts(doc) {
  const within = (dict, key) => { if (!dict.lookupMaybe(N(key), PDFDict)) dict.set(N(key), doc.context.obj({})); return dict.lookup(N(key), PDFDict) }
  return within(within(doc.getForm().acroForm.dict, 'DR'), 'Font')
}

function addSignatureField(doc, page, name, item, rect) {
  const { context } = doc
  const w = rect[2] - rect[0], h = rect[3] - rect[1]
  const line = context.register(context.stream(`0.6 G 0.75 w 0 1 m ${w} 1 l S`, {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h],
  }))
  const ref = context.register(context.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Sig', F: 4, P: page.ref, Rect: rect,
    T: PDFHexString.fromText(name), TU: PDFHexString.fromText(name), Ff: item.required ? 2 : 0, AP: { N: line },
  }))
  doc.getForm().acroForm.addField(ref)
  page.node.addAnnot(ref)
}

// ---------- Vorhandene Felder ----------

export function parseRef(id) {
  const [, num, gen] = /^(\d+)R(\d*)$/.exec(id)
  return PDFRef.of(+num, +gen || 0)
}

function removeWidget(doc, page, ref) {
  const annots = page.node.Annots()
  for (let i = annots.size() - 1; i >= 0; i--) if (annots.get(i) === ref) annots.remove(i)
  doc.context.delete(ref)
  pruneFields(doc)
}

async function changeWidget(doc, before, now, box, rotate, face) {
  const moved = ['x', 'y', 'w', 'h'].some((k) => Math.abs(before[k] - now[k]) > 1e-6)
  const changed = (k) => JSON.stringify(before[k] ?? '') !== JSON.stringify(now[k] ?? '')
  const props = ['name', 'value', 'required', 'multiline', 'options', 'size', 'font'].filter(changed)
  if (!moved && !props.length) return

  const { context } = doc
  const dict = context.lookup(parseRef(before.ref), PDFDict)
  const field = doc.getForm().getFields().find((f) => f.acroField.getWidgets().some((w) => w.dict === dict))
  if (moved) dict.set(N('Rect'), context.obj(toPdfRect(box, rotate, now)))
  if (!field) return

  if (props.includes('name')) renameField(doc, field, now.name)
  if (props.includes('required')) now.required ? field.enableRequired() : field.disableRequired()
  if (field instanceof PDFTextField) {
    if (props.includes('multiline')) now.multiline ? field.enableMultiline() : field.disableMultiline()
    if (props.includes('value')) field.setText(now.value || undefined)
  } else if (field instanceof PDFCheckBox) {
    if (props.includes('value')) now.value ? field.check() : field.uncheck()
  } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    if (props.includes('options')) field.setOptions(now.options)
    if (props.includes('value')) now.value ? field.select(now.value) : field.clear()
  } else if (field instanceof PDFRadioGroup) {
    const mine = field.acroField.getWidgets().find((w) => w.dict === dict).getOnValue()
    if (props.includes('value') && now.value) field.acroField.setValue(mine)
    else if (props.includes('value') && field.acroField.getValue() === mine) field.clear()
  }
  if (hasFont(field)) {
    const font = await face(fonts[now.font ?? 'klar'].pdf)
    if (props.includes('size') || props.includes('font')) inOneLine(doc, field, dict, `/${font.name} ${now.size} Tf`)
    refresh(doc, field, font)
  }
}

/** Löst ein Feld aus seiner Namenshierarchie („a.b.c“) und hängt es unter neuem Namen direkt ins Formular. */
function renameField(doc, field, wanted) {
  const { dict } = field.acroField
  const { context } = doc
  const parent = dict.lookupMaybe(N('Parent'), PDFDict)
  dict.delete(N('T'))
  const name = uniqueName(doc, wanted)
  if (parent) {
    for (const key of ['FT', 'Ff', 'V', 'DV', 'DA', 'Q', 'MaxLen', 'Opt']) {
      const value = field.acroField.getInheritableAttribute(N(key))
      if (value && !dict.get(N(key))) dict.set(N(key), value)
    }
    const kids = parent.lookup(N('Kids'), PDFArray)
    for (let i = kids.size() - 1; i >= 0; i--) if (kids.get(i) === field.ref) kids.remove(i)
    dict.delete(N('Parent'))
    doc.getForm().acroForm.addField(field.ref)
    pruneFields(doc)
  }
  dict.set(N('T'), PDFHexString.fromText(name))
}

// ---------- Seiten und Formularbaum ----------

const acroForm = (doc) => doc.catalog.lookupMaybe(N('AcroForm'), PDFDict)

function rootFields(doc) {
  const list = acroForm(doc)?.lookupMaybe(N('Fields'), PDFArray)
  return list ? list.asArray().map((r) => doc.context.lookup(r)).filter((d) => d instanceof PDFDict) : []
}

const fieldName = (dict) => dict.lookup(N('T'))?.decodeText?.()

/** Entfernt Seiten samt ihrer Anmerkungen wirklich, nicht nur aus der Seitenliste. */
function keepPages(doc, all, keep) {
  const { context } = doc
  all.forEach((page, i) => {
    if (keep.has(i)) return
    for (const ref of page.node.Annots()?.asArray() ?? []) if (ref instanceof PDFRef) context.delete(ref)
    context.delete(page.ref)
  })
  pruneFields(doc)
}

/** Wirft Felder aus dem Formular, deren Darstellung auf keiner Seite mehr liegt. */
function pruneFields(doc) {
  const { context } = doc
  const prune = (list) => {
    for (let i = list.size() - 1; i >= 0; i--) {
      const dict = context.lookup(list.get(i))
      if (!(dict instanceof PDFDict)) { list.remove(i); continue }
      const kids = dict.lookupMaybe(N('Kids'), PDFArray)
      if (!kids?.size()) continue
      prune(kids)
      if (kids.size()) continue
      if (list.get(i) instanceof PDFRef) context.delete(list.get(i))
      list.remove(i)
    }
  }
  for (const key of ['Fields', 'CO']) {
    const list = acroForm(doc)?.lookupMaybe(N(key), PDFArray)
    if (list) prune(list)
  }
}

function adoptFields(base, doc, copier) {
  const from = acroForm(doc)
  if (!from || !rootFields(doc).length) return
  const target = base.getForm().acroForm.dict
  for (const ref of from.lookup(N('Fields'), PDFArray).asArray()) {
    const copy = copier.copy(ref)
    const dict = base.context.lookup(copy, PDFDict)
    const name = fieldName(dict)
    if (name) dict.set(N('T'), PDFHexString.fromText(uniqueName(base, name)))
    // Ohne eigene Angabe gilt die Vorgabe des Quellformulars, nicht die der Basis.
    if (!dict.get(N('DA')) && from.get(N('DA'))) dict.set(N('DA'), copier.copy(from.get(N('DA'))))
    base.getForm().acroForm.addField(copy)
  }
  if (from.lookup(N('NeedAppearances')) === PDFBool.True) target.set(N('NeedAppearances'), PDFBool.True)

  const fonts = from.lookupMaybe(N('DR'), PDFDict)?.lookupMaybe(N('Font'), PDFDict)
  if (!fonts) return
  const known = formFonts(base)
  for (const [key, font] of fonts.entries()) if (!known.get(key)) known.set(key, copier.copy(font))
}

function setPageOrder(doc, refs) {
  const { context } = doc
  const root = doc.catalog.Pages()
  const rootRef = doc.catalog.get(N('Pages'))
  for (const ref of refs) {
    const page = context.lookup(ref, PDFPageLeaf)
    for (const key of PDFPageLeaf.InheritableEntries.map(N)) {
      const value = page.getInheritableAttribute(key)
      if (value && !page.get(key)) page.set(key, value)
    }
  }
  for (const ref of refs) context.lookup(ref, PDFPageLeaf).setParent(rootRef)
  root.set(N('Kids'), context.obj(refs))
  root.set(N('Count'), PDFNumber.of(refs.length))
}

/** Alles löschen, was vom Dokument aus nicht mehr erreichbar ist, sonst stecken entfernte Seiten weiter in der Datei. */
function collectGarbage(doc) {
  const { context } = doc
  const { Root, Info, ID } = context.trailerInfo
  const seen = new Set()
  const stack = [Root, Info, ID]
  while (stack.length) {
    let object = stack.pop()
    if (object instanceof PDFRef) {
      if (seen.has(object)) continue
      seen.add(object)
      object = context.lookup(object)
    }
    if (object instanceof PDFStream) object = object.dict
    if (object instanceof PDFDict) stack.push(...object.values())
    else if (object instanceof PDFArray) for (const entry of object.asArray()) stack.push(entry)
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref)) context.delete(ref)
}

/** Macht aus Seiten mit einem Scan volle A4-Blätter und lässt alles andere in der Datei, wie es ist.
 *  `jobs`: Seitennummer → {crop, sheet}, der Ausschnitt der angezeigten Seite, der das Blatt {width, height} füllt. Er darf über die Seite hinausreichen.
 *  Was außerhalb liegt, ist nicht mehr zu sehen, bleibt aber in der Datei. */
export async function toA4({ bytes, password }, jobs) {
  const doc = await PDFDocument.load(bytes, { password, updateMetadata: false }), all = doc.getPages()
  for (const [index, { crop, sheet }] of jobs) {
    const page = all[index], rotate = quarter(page.getRotation().angle), box = visibleBox(page.getMediaBox(), page.getCropBox())
    const [x0, y0, x1, y1] = toPdfRect(box, rotate, crop), [width, height] = rotate % 180 ? [sheet.height, sheet.width] : [sheet.width, sheet.height]
    page.translateContent(-x0, -y0)
    page.scaleContent(width / (x1 - x0), height / (y1 - y0))
    for (const ref of page.node.Annots()?.asArray() ?? []) {
      const dict = doc.context.lookup(ref), rect = dict instanceof PDFDict && dict.lookupMaybe(N('Rect'), PDFArray)?.asRectangle()
      if (!rect) continue
      const seen = fromPdfRect(box, rotate, [rect.x, rect.y, rect.x + rect.width, rect.y + rect.height])
      dict.set(N('Rect'), doc.context.obj(toPdfRect({ x: 0, y: 0, width, height }, rotate, within(seen, crop))))
    }
    for (const key of ['BleedBox', 'TrimBox', 'ArtBox', 'UserUnit']) page.node.delete(N(key))
    page.setMediaBox(0, 0, width, height)
    page.setCropBox(0, 0, width, height)
  }
  await doc.flush()
  collectGarbage(doc) // sonst nennt die mitgelesene alte Querverweistabelle noch eine Verschlüsselung
  return doc.save({ rewrite: true, addDefaultPage: false, updateFieldAppearances: false })
}

/** Ein Foto als eigene Seite: A4, hoch oder quer wie das Bild. Der schmale Rand bleibt, damit beim Drucken nichts fehlt. */
export async function photoToPdf(jpeg) {
  const doc = await PDFDocument.create(), image = await doc.embedJpg(jpeg), edge = 24
  const [width, height] = image.width > image.height ? [841.89, 595.28] : [595.28, 841.89]
  const size = image.scaleToFit(width - 2 * edge, height - 2 * edge)
  doc.addPage([width, height]).drawImage(image, { x: (width - size.width) / 2, y: (height - size.height) / 2, ...size })
  return doc.save()
}
