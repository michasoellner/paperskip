import { openLink } from './backend.js'
import { $, button, h, swap } from './dom.js'
import { follow, locate } from './lesen.js'
import { onLanguage, t } from './sprache.js'
import { base, pages, sources, state } from './store.js'

// Das Inhaltsverzeichnis eines PDFs (seine Lesezeichen), links neben der Seite. Den Knopf dafür gibt es nur, wenn eines da ist.

const known = new WeakMap() // Datei -> ihre Einträge [{title, index, url, dest, children}], leer, solange sie gelesen werden
let shown = false, drawn = '', chosen = null // zuletzt angeklickter Eintrag: Auf einer Seite können mehrere stehen

const list = h('div', { class: 'eintraege' })
const nav = h('nav', { id: 'inhalt', 'aria-labelledby': 'inhalt-titel', hidden: true, onkeydown: keys },
  h('div', { class: 'kopfzeile' }, h('h2', { id: 'inhalt-titel' }, () => t`Inhalt`), button('x', () => t`Inhaltsverzeichnis schließen`, () => toggle(false), { only: true })), list)
$('#start').after(nav)
const knob = button('list', () => t`Inhaltsverzeichnis`, () => toggle(!shown), { only: true, 'aria-controls': 'inhalt' })
$('#zoom').prepend(knob)
onLanguage(() => { drawn = '' })

function toggle(on) {
  shown = on
  renderOutline()
  if (on) (list.querySelector('[aria-current]') ?? list.querySelector('button'))?.focus()
  else knob.focus()
}

async function read(source, src) {
  known.set(source, [])
  const entry = async ({ title, url, dest, items }) => {
    const web = /^(https?|mailto):/i.test(url) && url
    return { title: title.replace(/\s+/g, ' ').trim() || t`Ohne Titel`, url: web, dest, index: dest ? (await locate(src, dest))[0] : null, children: await Promise.all(items.map(entry)) }
  }
  known.set(source, await Promise.all(((await source.doc.getOutline()) ?? []).map(entry)))
  renderOutline()
}

export function renderOutline() {
  const at = new Map(pages().map((p, i) => [`${p.src}/${p.index}`, i + 1])), files = [...new Set(pages().map((p) => p.src))]
  for (const src of files) if (!known.has(sources[src])) read(sources[src], src).catch(console.error) // ein kaputtes Verzeichnis stört beim Lesen nicht
  // Einträge entfernter Seiten fallen weg, außer sie gliedern noch vorhandene
  const kept = (src, entries) => entries.map((e) => ({ ...e, src, n: at.get(`${src}/${e.index}`), children: kept(src, e.children) })).filter((e) => e.n || e.url || e.children.length)
  const trees = files.map((src) => [src, kept(src, known.get(sources[src]))]).filter(([, tree]) => tree.length)
  knob.hidden = !trees.length
  nav.hidden = !shown || !trees.length || !state.open
  knob.setAttribute('aria-expanded', String(!nav.hidden))
  nav.classList.toggle('darueber', $('#mitte').clientWidth < 44 * parseFloat(getComputedStyle(document.documentElement).fontSize))
  if (nav.hidden) return
  const key = JSON.stringify(trees)
  if (key !== drawn) {
    drawn = key
    swap(list, trees.map(([src, tree]) => [files.length > 1 && h('h3', {}, base(sources[src].name)), branch(tree)]))
  }
  markOutline()
}
// shortcut: Alle Ebenen stehen offen da. Zum Auf- und Zuklappen umbauen, wenn jemand mit Hunderten Einträgen arbeitet.
const branch = (tree) => h('ul', {}, tree.map((e) => h('li', {},
  e.n || e.url ? h('button', { type: 'button', role: e.url ? 'link' : null, title: e.url || null, 'aria-label': e.n ? t`${e.title}, Seite ${e.n}` : null, 'data-k': `${e.src}/${e.index}/${e.title}`, 'data-seite': e.n, tabIndex: -1, onclick: (event) => go(event, e) }, h('span', {}, e.title)) : h('span', {}, e.title),
  e.children.length > 0 && branch(e.children))))

function go({ currentTarget }, { src, url, dest }) {
  if (url) return openLink(url)
  chosen = currentTarget
  follow(src, dest)
  markOutline()
  if (!nav.classList.contains('darueber')) return
  toggle(false) // läge sonst über der Seite, die man gerade sehen will
  $('#mappe').focus({ preventScroll: true })
}

/** Zeigt, in welchem Abschnitt man gerade liest: der angeklickte, sonst der erste auf dieser Seite, sonst der letzte davor. */
export function markOutline() {
  if (nav.hidden) return
  const here = pages().findIndex((p) => p.id === state.open) + 1, all = [...list.querySelectorAll('button')], n = (b) => +b.dataset.seite
  const now = (all.includes(chosen) && n(chosen) === here && chosen) || all.find((b) => n(b) === here) || all.findLast((b) => n(b) < here)
  const was = list.querySelector('[aria-current]')
  was?.removeAttribute('aria-current')
  now?.setAttribute('aria-current', 'location')
  if (!nav.contains(document.activeElement)) for (const b of all) b.tabIndex = b === (now ?? all[0]) ? 0 : -1
  if (now && now !== was) now.scrollIntoView({ block: 'nearest' })
}

/** Pfeiltasten gehen von Eintrag zu Eintrag, mit Tab ist man gleich wieder draußen. */
function keys(e) {
  if (e.key === 'Escape') { e.stopPropagation(); return toggle(false) }
  const all = [...list.querySelectorAll('button')], at = all.indexOf(e.target)
  const next = at >= 0 && all[{ ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key]]
  if (!next) return
  e.preventDefault()
  e.target.tabIndex = -1
  next.tabIndex = 0
  next.focus()
}

new ResizeObserver(() => { if (state.open) renderOutline() }).observe($('#mitte'))
