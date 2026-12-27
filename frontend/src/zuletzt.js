import { forgetRecent, isApp, isMacApp, openRecent, recentFiles, rememberFile } from './backend.js'
import { h, problem, swap } from './dom.js'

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
export async function showRecent() {
  const files = keepsRecent() ? await recentFiles().catch(() => []) : []
  recentBox.hidden = !files.length
  swap(recentBox, h('h2', { id: 'zuletzt-titel' }, 'Zuletzt geöffnet'), h('ul', {}, files.map(({ name, path }) => h('li', {},
    h('button', { type: 'button', title: path, 'data-k': path, onclick: () => openRecent(path).then((file) => open([file]), (error) => problem(error?.message ?? error)) },
      h('span', {}, name), h('span', { class: 'klein' }, folderOf(path)))))))
}
const folderOf = (path) => {
  const folder = path.replace(/[\\/][^\\/]*$/, '')
  return isMacApp ? folder.replace(/^\/Users\/[^/]+/, '~') : folder
}
