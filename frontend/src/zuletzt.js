import { forgetRecent, isApp, isMacApp, openRecent, recentFiles, rememberFile } from './backend.js'
import { h, problem, swap } from './dom.js'
import { t } from './sprache.js'

// Zuletzt geöffnete Dateien auf der Startseite. Die Liste liegt bei den Unterschriften, der Schalter wie die Gestaltung im Browserspeicher der App.

export const keepsRecent = () => isApp && localStorage.zuletzt !== 'aus'
export async function keepRecent(on) {
  localStorage.zuletzt = on ? 'an' : 'aus'
  if (!on) await forgetRecent()
  showRecent()
}
export const remember = (path) => { if (path && keepsRecent()) rememberFile(path).catch(console.error) }

export const recentBox = h('section', { class: 'zuletzt', 'aria-labelledby': 'zuletzt-titel', hidden: true })
let open // dateien.js reicht das Öffnen herein
export const onRecent = (fn) => { open = fn }
/** Die letzten Dateien als Knöpfe, leer, wenn es keine gibt oder keine gezeigt werden sollen. */
async function recentButtons() {
  const files = keepsRecent() ? await recentFiles().catch(() => []) : []
  return files.map(({ name, path }) => h('button', { type: 'button', title: path, 'data-k': path, onclick: () => openRecent(path).then((file) => open([file]), (error) => problem(error?.message ?? error)) },
    h('span', {}, name), h('span', { class: 'klein' }, folderOf(path))))
}
let taker = () => false
/** Auf der Startseite liegen sie als Karten im Fächer. `fn` liefert true, wenn es sie nimmt. */
export const takeRecent = (fn) => { taker = fn }
export async function showRecent() {
  const list = await recentButtons()
  if (taker(list)) return
  recentBox.hidden = !list.length
  swap(recentBox, h('h2', { id: 'zuletzt-titel' }, t`Zuletzt geöffnet`), h('ul', {}, list.map((one) => h('li', {}, one))))
}
const folderOf = (path) => {
  const folder = path.replace(/[\\/][^\\/]*$/, '')
  return isMacApp ? folder.replace(/^\/Users\/[^/]+/, '~') : folder
}
