import assert from 'node:assert/strict'
import test from 'node:test'
import { commit, fileOf, isDirty, marksOf, markSaved, newNameOf, isPhoto, officeKind, onRefused, setFile, sources, state, titleOf, undo } from '../src/store.js'

test('Ungesichert ist auch, wer nur das Passwort ändert', () => {
  commit({ parts: [{ id: 'a', title: '', pages: [{ id: 'p', items: [] }] }] })
  markSaved()
  assert.equal(isDirty(), false)
  commit({ password: 'geheim' })
  assert.equal(isDirty(), true)
  undo()
  assert.equal(isDirty(), false)
  commit({ parts: [...state.parts] })
  assert.equal(isDirty(), true)
})

test('Sichern kennt sein Ziel: erst das Original, dann die zuletzt gewählte Datei', () => {
  sources.v = { name: 'Vertrag.pdf', path: '/a/Vertrag.pdf', stamp: '1' }
  sources.w = { name: 'Brief.docx', path: '/a/Brief.docx', stamp: '1', office: { kind: 'word', spots: [[]], items: [[]] } }
  const part = { id: 't', title: '', pages: [{ id: 'p', src: 'v', items: [] }] }
  commit({ parts: [part] })
  assert.equal(titleOf(part), 'Vertrag')
  assert.equal(newNameOf(part), 'Vertrag bearbeitet')
  assert.deepEqual(fileOf(part), { path: '/a/Vertrag.pdf', stamp: '1', chosen: false })

  setFile(part, '/a/Vertrag.pdf', '2')
  assert.deepEqual(fileOf(part), { path: '/a/Vertrag.pdf', stamp: '2', chosen: true })
  assert.equal(fileOf({ ...part, pages: [...part.pages, { id: 'q', src: 'w' }] }).chosen, true) // Seiten dazu: selbes Dokument
  assert.equal(fileOf({ ...part, title: 'Anders' }).chosen, false) // umbenannt: wieder fragen
  assert.deepEqual(fileOf({ ...part, id: 'neu' }), { path: '/a/Vertrag.pdf', stamp: '2', chosen: false })

  const letter = { id: 'b', title: '', pages: [{ id: 'r', src: 'w', index: 0, items: [] }] }
  assert.equal(fileOf(letter), null) // ohne Unterschrift wird aus Word ein PDF
  assert.equal(newNameOf(letter, 'pdf'), 'Brief')
})

test('Ein Foto wird nie überschrieben, sein PDF heißt wie das Foto', () => {
  for (const name of ['IMG_1.HEIC', 'a.jxl', 'b.jpeg', 'c.JPG', 'd.webp', 'e.avif', 'f.png']) assert.ok(isPhoto(name), name)
  for (const name of ['jpg', 'Foto.pdf', 'jpg.docx', 'a.svg']) assert.equal(isPhoto(name), false, name)
  sources.foto = { name: 'IMG_1.HEIC', path: '/a/IMG_1.HEIC', stamp: '1' }
  const part = { id: 'foto', title: '', pages: [{ id: 'foto1', src: 'foto', items: [] }] }
  commit({ parts: [part] })
  assert.equal(fileOf(part), null)
  assert.equal(newNameOf(part), 'IMG_1')
  setFile(part, '/a/IMG_1.pdf', '2')
  assert.deepEqual(fileOf(part), { path: '/a/IMG_1.pdf', stamp: '2', chosen: true })
})

test('Word und Excel behalten ihr Format, solange nur Unterschriften, Stempel und Text dazukommen', () => {
  const field = { id: 'f', type: 'field' }, image = { id: 'u', type: 'image' }
  sources.x = { name: 'Protokoll.xlsx', path: '/a/Protokoll.xlsx', stamp: '1', office: { kind: 'excel', spots: [{}, {}], items: [[field], []] } }
  const page = (index, items) => ({ id: `x${index}`, src: 'x', index, items })
  const part = (...pages) => ({ id: 'e', title: '', pages })
  const signed = part(page(0, [field]), page(1, [image]))

  assert.deepEqual(marksOf(signed), [{ item: image, page: 1 }])
  assert.deepEqual(fileOf(signed), { path: '/a/Protokoll.xlsx', stamp: '1', chosen: false })
  assert.equal(newNameOf(signed, 'xlsx'), 'Protokoll unterschrieben')
  const typed = { id: 't', type: 'text' }
  assert.deepEqual(marksOf(part(page(0, [field, typed]), page(1, []))), [{ item: typed, page: 0 }])

  assert.equal(marksOf(part(page(1, [image]), page(0, [field]))), null) // Reihenfolge geändert
  assert.equal(marksOf(part(page(0, [field, image]))), null) // Seite entfernt
  assert.equal(marksOf(part(page(0, []), page(1, [image]))), null) // Feld gelöscht
  assert.equal(marksOf(part(page(0, [field]), page(1, [{ ...field, id: 'g' }]))), null) // Feld dazu
  assert.equal(marksOf(part(page(0, [field]), page(1, [image]), { id: 'p', src: 'v', index: 0, items: [] })), null) // andere Datei dazu
  assert.equal(marksOf({ pages: [{ id: 'p', src: 'v', index: 0, items: [image] }] }), null) // PDF
  commit({ password: 'geheim' })
  assert.equal(marksOf(signed), null)
  commit({ password: null })

  setFile(signed, '/a/Protokoll.xlsx', '2')
  const undone = part(page(0, [field]), page(1, []))
  assert.equal(fileOf(undone).chosen, true) // Unterschrift nach dem Sichern wieder entfernt: zurück in dieselbe Datei
  assert.equal(fileOf(part(page(0, [field]))), null) // geht nur noch als PDF
  setFile(signed, '/a/Protokoll.pdf', '3')
  assert.equal(fileOf(part(page(0, [field]))).path, '/a/Protokoll.pdf')

  assert.deepEqual(['a.docx', 'A.DOCM', 'b.xlsx', 'b.xlsm', 'c.doc', 'd.pdf'].map(officeKind), ['word', 'word', 'excel', 'excel', undefined, undefined])
})

test('Ein schreibgeschütztes PDF lässt sich schließen, aber nicht ändern', () => {
  let refused = 0
  onRefused(() => refused++)
  sources.z = { name: 'Zu.pdf', locked: true }
  commit({ parts: [] })
  const parts = [{ id: 'z', title: '', pages: [{ id: 'z1', src: 'z', items: [] }] }]
  assert.equal(commit({ parts }), true)
  assert.equal(commit({ parts: [{ ...parts[0], title: 'Neu' }] }), false)
  assert.equal(commit({ password: 'x' }), false)
  assert.equal(state.parts, parts)
  assert.equal(refused, 2)
  sources.z.locked = false
  assert.equal(commit({ password: 'x' }), true)
  sources.z.locked = true
  assert.equal(commit({ parts: [], password: null }), true)
})
