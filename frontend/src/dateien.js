import { finishFit } from './anpassen.js'
import { isMacApp, mailPdfs, openFiles, overwrite, pickFolder, printNative, saveFile, writeInto } from './backend.js'
import { $, choose, problem, progress, toast } from './dom.js'
import { leaveIntro } from './einfuehrung.js'
import { finishText, openEditor } from './editor.js'
import { dressNew, withFields } from './felder.js'
import { inTabOrder } from './fields.js'
import { initLibrary, photoToJpeg } from './library.js'
import { signNow } from './panels.js'
import { openPdf, preview, readPage } from './render.js'
import { t, told } from './sprache.js'
import { base, changed, commit, facts, fileOf, isDirty, isLocked, isPhoto, marksOf, markSaved, newNameOf, officeKind, pageKnown, pages, setFile, sources, state, titleOf, undo } from './store.js'
import { isPlain, pictureOf } from './text.js'
import { uid } from './table.js'
import { onRecent, remember } from './zuletzt.js'

const tape = ['#2456C8', '#1F7A4D', '#C4372B', '#8A4FBF', '#B26A00', '#0E7C86'] // Farbpunkt je Datei

// ---------- Dateien öffnen ----------

export async function pickFiles() {
  const files = await openFiles()
  if (files) addFiles(files)
  else $('#dateien').click()
}
onRecent(addFiles)
$('#dateien').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = '' })

export async function addFiles(files) {
  if (!files.length || state.busy) return
  leaveIntro()
  if (isLocked() && !(await unlock())) return // dazulegen ist auch eine Änderung
  state.busy = t`Öffnet …`
  changed()
  const notes = [], wasEmpty = !state.parts.length, known = new Set(pages().map((p) => p.id))
  for (const file of files) {
    progress(t`Öffnet „${file.name}“ …`)
    try {
      const note = await addFile(file, wasEmpty && files.length === 1)
      if (note) notes.push(note)
    } catch (error) {
      console.error(error)
      notes.push(error.told ? error.message : t`„${file.name}“ lässt sich nicht lesen. Ist die Datei beschädigt?`)
    }
  }
  progress('')
  state.busy = false
  if (wasEmpty && files.length === 1 && !files[0].unsaved) markSaved() // nur geöffnet, noch nichts zu verlieren
  changed()
  const first = pages().find((p) => !known.has(p.id))
  if (!wasEmpty && state.open && first) openEditor(first.id) // zeigen, was dazugekommen ist
  if (notes.length) problem(notes.join('\n'))
}

/** `file.unsaved`: Foto oder Scan, gibt es noch nirgends als Datei. */
async function addFile(file, alone) {
  const old = /\.(doc|xls)$/i.exec(file.name)?.[1].toLowerCase()
  if (old) throw told(t`„${file.name}“ ist im alten Office-Format. Bitte in ${old === 'doc' ? 'Word' : 'Excel'} als .${old}x sichern.`)
  const kind = officeKind(file.name), photo = isPhoto(file.name)
  if (!kind && !photo && !/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw told(t`„${file.name}“ geht hier nicht. PaperSkip öffnet PDF, Word, Excel und Fotos.`)

  const original = new Uint8Array(await file.arrayBuffer())
  let bytes = original, fields = [], spots
  if (kind === 'word') ({ pdf: bytes, fields, spots } = await (await import('./word.js')).docxToPdf(original))
  if (kind === 'excel') ({ pdf: bytes, fields, spots } = await (await import('./excel.js')).xlsxToPdf(original))
  if (photo) {
    const jpeg = await photoToJpeg(original).catch((error) => {
      console.error(error)
      throw told(/\.(hei[cf]|jxl)$/i.test(file.name) ? t`„${file.name}“: Dieses Fotoformat kann dieser Computer nicht lesen. Sichere das Foto als JPG und öffne es dann.` : t`„${file.name}“ lässt sich nicht lesen. Ist die Datei beschädigt?`)
    })
    bytes = await (await import('./build.js')).photoToPdf(jpeg)
  }
  const opened = await openPdf(file.name, bytes, alone)
  if (!opened) return null
  const { locked, noPrint, noCopy } = opened

  const src = uid()
  const added = []
  for (let index = 0; index < opened.doc.numPages; index++) {
    const page = { id: uid(), src, index }
    const fact = await readPage(opened.doc, index)
    facts.set(page.id, { ...fact, number: index + 1 })
    added.push(page)
    if (opened.doc.numPages > 9) progress(t`Öffnet „${file.name}“ …`, t`${index + 1} von ${opened.doc.numPages}`)
  }
  await sortWidgets(added, { bytes, password: opened.password })
  const drawn = dressNew(new Map(added.map((page) => [page.id, (fields[page.index] ?? []).map((w) => ({ ...w, id: uid() }))])))
  for (const page of added) {
    page.items = facts.get(page.id).widgets.map((w) => ({ ...w, id: uid() }))
    page.items = withFields(page, drawn.get(page.id))
  }
  // Das steht in digital signierten Dateien immer im Klartext.
  const signed = new TextDecoder('latin1').decode(original).includes(kind ? '_xmlsignatures/' : '/ByteRange')
  const office = kind && { kind, bytes: original, spots, items: added.map((p) => p.items) }
  sources[src] = { doc: opened.doc, bytes, password: opened.password, name: file.name, path: file.path, stamp: file.stamp, office, signed, locked, noPrint, noCopy, color: tape[Object.keys(sources).length % tape.length] }

  const parts = state.parts.length
    ? state.parts.map((p, i) => (i === state.parts.length - 1 ? { ...p, pages: [...p.pages, ...added] } : p))
    : [{ id: uid(), title: file.unsaved ? base(file.name) : '', pages: added }]
  const keeps = opened.password && !opened.restricted
  commit({ parts, password: state.password ?? (keeps ? opened.password : null) })
  for (const page of added) preview(facts.get(page.id)).then(() => pageKnown(page.id), console.error)
  remember(file.path)
  if (locked) return // das Schreibzeug sagt, was los ist

  if (signed) return t`„${file.name}“ ist digital signiert. In der gesicherten Datei gilt diese Signatur nicht mehr.`
  if (kind) return t`Unterschrift, Stempel und Text sichert PaperSkip in die ${kind === 'word' ? 'Word' : 'Excel'}-Datei, alles andere als PDF.`
  if (opened.restricted) return t`Der Änderungsschutz ist aufgehoben und fehlt in der gesicherten Datei.`
  if (keeps) return t`Das Passwort bleibt erhalten. Entfernen geht unter „Passwort“.`
}

/** Bringt vorgefundene Felder in die Reihenfolge, in der die Tabulatortaste springt. Je nach Vorgabe der Seite ist das nicht die in der Datei. */
async function sortWidgets(list, source) {
  const several = list.filter((p) => facts.get(p.id).widgets.length > 1)
  if (!several.length) return
  try {
    const tabs = await (await import('./build.js')).tabsOf(source)
    for (const { id, index } of several) {
      const fact = facts.get(id)
      fact.widgets = inTabOrder(fact.widgets, tabs[index], fact, tabs[index] === 'S' && await fact.page.getStructTree())
    }
  } catch (error) {
    console.error(error) // dann gilt die Reihenfolge in der Datei
  }
}

/** Gibt ein schreibgeschütztes PDF zum Bearbeiten frei. Liefert false, wenn das Besitzer-Passwort fehlt. */
export async function unlock() {
  const source = sources[pages()[0].src], opened = await openPdf(source.name, source.bytes)
  if (!opened) return false
  opened.doc.loadingTask.destroy() // gebraucht wird nur das Passwort, die Seiten sind schon da
  Object.assign(source, { password: opened.password, locked: false, noPrint: false, noCopy: false })
  changed()
  problem(t`Du kannst das PDF jetzt bearbeiten. In der gesicherten Datei fehlt der Änderungsschutz.`)
  return true
}

// ---------- Sichern, drucken, verschicken ----------

/** Führt eine längere Arbeit aus und zeigt sie am Hauptknopf an. */
async function working(label, failure, job) {
  finishText()
  await finishFit()
  if (!state.parts.length || state.busy) return
  state.busy = label
  changed()
  await new Promise((done) => setTimeout(done, 30)) // Knopfzustand erst zeichnen lassen
  try {
    return await job()
  } catch (error) {
    console.error(error)
    problem(`${failure}: ${error?.message ?? error}`)
  } finally {
    state.busy = false
    changed()
  }
}

async function build(list, password = state.password) {
  if (isLocked()) return sources[list[0].src].bytes // unverändert weitergeben
  const { buildPdf } = await import('./build.js')
  const drawn = (item, f) => (item.type === 'text' && !isPlain(item.text) ? pictureOf(item, f) : item)
  return buildPdf({ sources, password, pages: list.map((p) => {
    const f = facts.get(p.id)
    return { ...p, items: p.items.map((item) => drawn(item, f)), widgets: f.widgets }
  }) })
}

let lastSaved = null
/** Liegt genau das hier schon in einer Datei? Nur geöffnet zählt nicht. */
export const isSaved = () => state.parts === lastSaved && !isDirty()
const fileName = (path) => path.split(/[\\/]/).pop()
function saved(message) {
  markSaved()
  lastSaved = state.parts
  toast(message)
  dispatchEvent(new Event('gesichert'))
  return true
}

/** Sichert und liefert true, wenn danach nichts mehr offen ist. `ask`: auch dann fragen, wenn das Ziel schon feststeht. */
export async function save(ask) {
  finishText()
  await finishFit()
  if (!state.parts.length || state.busy) return
  if (isLocked()) return toast(t`Hier gibt es nichts zu sichern, das PDF ist nur zum Lesen offen.`)
  if (state.parts.length > 1) return working(t`Sichert …`, t`Sichern hat nicht geklappt`, async () => {
    const dir = await pickFolder()
    if (!dir) return
    for (const part of state.parts) await writeInto(dir, titleOf(part), await build(part.pages))
    return saved(t`${state.parts.length} PDFs in „${fileName(dir)}“ gesichert.`)
  })

  const part = state.parts[0], file = fileOf(part), marks = marksOf(part)
  const source = sources[part.pages[0].src], office = !!marks?.length && source.office
  const content = async (ext) => {
    if (ext === 'pdf') return build(part.pages)
    const { markFor, signOffice } = await import('./office.js')
    const { kind, bytes, spots } = source.office
    return signOffice(kind, bytes, marks.map(({ item, page }) => {
      const f = facts.get(part.pages[page].id)
      return markFor(kind, spots[page], item.type === 'text' ? pictureOf(item, f) : item, f)
    }))
  }
  const extOf = (path) => /\w+$/.exec(path)[0].toLowerCase()
  let how = file ? 'over' : 'new'
  if (file && (ask || !file.chosen)) {
    const mixed = new Set(part.pages.map((p) => p.src)).size > 1
    how = await choose(t`„${fileName(file.path)}“ überschreiben?`, [
      office ? t`Unterschrift, Stempel und Text kommen als Bild hinein, alles andere bleibt unverändert.` : t`Die bisherige Fassung geht dabei verloren.`,
      mixed && t`Die Datei enthält danach alle ${part.pages.length} Seiten, auch die angefügten.`,
      part.pages.some((p) => sources[p.src].signed) && t`Die digitale Signatur darin gilt danach nicht mehr.`,
    ], { over: t`Überschreiben`, new: t`Neue Datei …`, ...(office && { pdf: t`Als PDF …` }) })
  }
  if (!how) return
  return working(t`Sichert …`, t`Sichern hat nicht geklappt`, async () => {
    if (how === 'over') {
      const bytes = await content(extOf(file.path))
      let stamp = await overwrite(file.path, file.stamp, bytes)
      if (!stamp) {
        how = await choose(t`„${fileName(file.path)}“ hat sich geändert`, t`Die Datei wurde nach dem Öffnen woanders geändert, verschoben oder gelöscht.`,
          { new: t`Neue Datei …`, over: t`Trotzdem überschreiben` })
        if (how === 'over') stamp = await overwrite(file.path, '', bytes)
      }
      if (stamp) {
        setFile(part, file.path, stamp)
        return saved(t`„${fileName(file.path)}“ gesichert.`)
      }
    }
    if (how !== 'new' && how !== 'pdf') return
    const beside = source.path?.replace(/[\\/][^\\/]*$/, '') ?? '', ext = how === 'new' && office ? extOf(source.name) : 'pdf'
    const { path, stamp } = await saveFile(newNameOf(part, ext), beside, ext, await content(ext))
    if (!path) return
    const named = { ...part, title: base(fileName(path)) }
    state.parts = [named]
    setFile(named, path, stamp)
    remember(path)
    return saved(t`„${fileName(path)}“ gesichert.`)
  })
}

export const print = () => (sources[pages()[0]?.src]?.noPrint ? problem(t`In diesem PDF ist das Drucken gesperrt. Mit dem Besitzer-Passwort geht es.`) : working(t`Druckt …`, t`Drucken hat nicht geklappt`, async () => {
  const bytes = await build(pages(), null)
  if (isMacApp) return printNative(titleOf(state.parts[0]), bytes)
  const { printInBrowser } = await import('./print.js')
  await printInBrowser(bytes)
}))

export const mail = () => working(t`Hängt an …`, t`Die E-Mail ließ sich nicht öffnen`, async () => {
  const files = []
  for (const part of state.parts) files.push({ name: titleOf(part), bytes: await build(part.pages) })
  await mailPdfs(files)
  toast(files.length > 1 ? t`Neue E-Mail mit ${files.length} PDFs im Anhang.` : t`Neue E-Mail mit „${files[0].name}.pdf“ im Anhang.`)
})

/** Schließt alle Seiten. Liefert false, wenn sie doch offen bleiben sollen. `ask` stellt die Frage davor. */
async function clearTable(ask) {
  finishText()
  await finishFit()
  const answer = state.parts.length ? await ask(isDirty()) : 'drop'
  if (!answer || (answer === 'save' && !(await save()))) return false
  state.hand = null
  state.writes = false
  if (state.parts.length) commit({ parts: [], password: null })
  return true
}

export async function goHome() {
  if (!state.parts.length || state.busy) return
  const ask = (dirty) => (dirty ? choose(t`Änderungen sichern?`, t`Für die Startseite wird das Dokument geschlossen.`, { save: t`Sichern`, drop: t`Nicht sichern` }) : 'drop')
  if (await clearTable(ask)) toast(t`Dokument geschlossen.`, { label: t`Wieder öffnen`, run: undo })
}

// ---------- Dateien vom System ----------

/** Fragt immer, bevor eine Datei von außen das offene Dokument ersetzt. Auch ein gesichertes lässt sich danach nicht mehr so bearbeiten wie jetzt. */
function askToReplace(question, dirty) {
  const { parts } = state, open = parts.length > 1 ? t`Dafür werden die ${parts.length} offenen Dokumente geschlossen.` : t`Dafür wird „${titleOf(parts[0])}“ geschlossen.`
  const placed = pages().some((page) => page.items.some((item) => item.type !== 'field'))
  return choose(question, [open, dirty ? t`Es gibt ungesicherte Änderungen.` : placed && t`Unterschrift, Stempel und Text sind gesichert, lassen sich dann aber nicht mehr ändern.`],
    dirty ? { save: t`Sichern und öffnen`, drop: t`Nicht sichern` } : { drop: t`Öffnen` }, t`Hier bleiben`)
}
/** Macht Platz für Dateien, die von außen kommen. `later` sagt, was nachher noch einmal zu tun ist, wenn es gerade nicht geht. */
async function makeRoom(files, wait) {
  if (!files.length) return problem(t`Die Datei ist nicht mehr da.`)
  leaveIntro()
  if (state.busy || $('#frage').open) return problem(wait)
  return clearTable((dirty) => askToReplace(files.length > 1 ? t`${files.length} Dateien öffnen?` : t`„${files[0].name}“ öffnen?`, dirty))
}

/** Doppelklick oder „Öffnen mit“: gleich zum Lesen aufschlagen. */
export async function openFromSystem(files) {
  if (!(await makeRoom(files, t`Hier ist noch etwas offen. Schließ es ab und öffne die Datei dann noch einmal.`))) return
  await addFiles(files)
  if (!pages().length) return
  openEditor(pages()[0].id)
  $('#mappe').blur()
  $('#mappe').focus({ preventScroll: true, focusVisible: false }) // nach einem Doppelklick im Finder ohne Rahmen
}

// „Mit PaperSkip unterschreiben“ aus dem Finder

const libraryReady = initLibrary().catch((error) => { console.error(error); problem(t`Die hinterlegten Stempel ließen sich nicht laden.`) }).finally(changed)

export async function signFile([file, ...more]) {
  if (!(await makeRoom(file ? [file] : [], t`Hier ist noch etwas offen. Schließ es ab und wähl im Finder noch einmal „Mit PaperSkip unterschreiben“.`))) return
  await libraryReady
  await addFiles([file])
  if (!pages().length) return // den Grund hat addFiles schon gemeldet
  if (isLocked() && !(await unlock())) return
  signNow()
  if (more.length) problem(t`Bitte eine Datei nach der anderen. Geöffnet ist „${file.name}“.`)
}
