import { button, h, palette, pickImage } from './dom.js'
import { addEntry, colors, imageOf, importImage, listOf, removeEntry } from './library.js'
import { changed, state } from './store.js'

const nameOf = (entry) => (entry.text ? `„${entry.text}“` : 'mit eigenem Bild')

/** Bereich „Stempel“ der Einstellungen: Hier werden sie angelegt und gelöscht. Beim Werkzeug liegen sie nur zum Nehmen. */
export function stampArea() {
  const shelf = h('div', { class: 'stempel' }), told = h('div', { class: 'gesagt', role: 'status' })
  const tell = (text, again) => told.replaceChildren(h('span', {}, text), again ? button('undo', 'Rückgängig', again, { class: 'ruhig' }) : '')
  const show = () => {
    const list = listOf('stamp')
    shelf.replaceChildren(...(list.length ? list.map(card) : [h('p', { class: 'klein' }, 'Noch ist kein Stempel angelegt.')]))
    changed() // das Werkzeug dahinter zeigt dieselben
  }
  const card = (entry, at) => h('div', { class: 'karton' }, h('img', { src: imageOf(entry), alt: entry.text ? `Stempel ${entry.text}` : 'Stempel mit eigenem Bild' }),
    button('trash', `Stempel ${nameOf(entry)} löschen`, (e) => remove(entry, at, e.detail === 0), { only: true }))

  async function add(entry) {
    try {
      await addEntry(entry)
      tell(`Stempel ${nameOf(entry)} angelegt.`)
    } catch (error) {
      console.error(error)
      tell('Hinterlegen hat nicht geklappt. Bis zum Beenden ist der Stempel trotzdem da.')
    }
    show()
  }
  async function remove(entry, at, byKeyboard) {
    if (state.hand?.id === entry.id) state.hand = null
    try {
      const restore = await removeEntry(entry.id)
      tell(`Stempel ${nameOf(entry)} gelöscht.`, async () => { await restore(); told.replaceChildren(); show(); input.focus() })
    } catch (error) {
      console.error(error)
      tell('Löschen hat nicht geklappt. Beim nächsten Start ist der Stempel wieder da.')
    }
    show()
    const left = shelf.querySelectorAll('button')
    if (byKeyboard) (left[Math.min(at, left.length - 1)] ?? input).focus()
  }

  const draft = { kind: 'stamp', text: '', color: colors.Rot, date: false }
  const picture = h('img', { alt: 'Vorschau des Stempels' })
  const update = () => { picture.src = imageOf({ ...draft, text: draft.text || 'Text' }) }
  const input = h('input', { id: 'stempeltext', maxLength: 40, required: true, autocomplete: 'off', placeholder: 'z. B. Geprüft', oninput: () => { draft.text = input.value.trim(); update() } })
  const form = h('form', { class: 'neuer-stempel', onsubmit: async (e) => {
    e.preventDefault()
    if (!draft.text) return
    await add({ ...draft })
    input.value = draft.text = ''
    update()
    input.focus()
  } },
    h('div', { class: 'vorschau' }, picture),
    h('div', { class: 'zeile' }, h('label', { htmlFor: 'stempeltext' }, 'Text'), input),
    palette('Farbe', colors, draft.color, (value) => { draft.color = value; update() }),
    h('label', { class: 'schalter' }, h('input', { type: 'checkbox', onchange: (e) => { draft.date = e.target.checked; update() } }), h('span', {}, 'mit Tagesdatum')),
    h('div', { class: 'knopfreihe' }, h('button', { type: 'submit', class: 'haupt' }, 'Stempel anlegen'),
      ...pickImage('Bild laden als Stempel', async (file) => {
        try { await add({ kind: 'stamp', data: await importImage(file) }) } catch (error) { tell(error.message) }
      })))
  update()
  show()
  return [h('p', {}, 'Diese Stempel liegen beim Werkzeug „Stempel“ bereit.'), shelf, told, h('h4', {}, 'Neuer Stempel'), form]
}
