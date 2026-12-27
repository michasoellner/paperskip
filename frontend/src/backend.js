import { t, told } from './sprache.js'

// Brücke zur Go-Seite. Im reinen Browser (npm run dev) ersetzen Downloads und localStorage die Dateizugriffe.
const go = () => globalThis.go?.main?.App

const toBase64 = (bytes) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(new Blob([bytes]))
})

function download(name, bytes, ext = 'pdf') {
  window.lastSaved = { name, ext, bytes }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bytes]))
  a.download = `${name}.${ext}`
  if (!window.noDownload) a.click()
  return `${name}.${ext}`
}

const file = ({ url, ...rest }) => ({
  ...rest,
  arrayBuffer: async () => {
    const answer = await fetch(url)
    if (!answer.ok) throw told(t`„${rest.name}“ ist nicht mehr da.`)
    return answer.arrayBuffer()
  },
})

/** In der App oder nur im Browser? */
export const isApp = !!go()
export const isMacApp = isApp && /Mac/.test(navigator.userAgent)
/** Dateidialog des Systems, nur er verrät den Pfad zum Überschreiben. Im Browser null. */
export const openFiles = async () => (go() ? (await go().OpenFiles()).map(file) : null)
/** Meldet abgelegte Dateien samt Pfad. Liefert false, wenn das hier nicht geht. */
export function onFiles(fn) {
  if (!go() || !(isMacApp || window.runtime.CanResolveFilePaths())) return false
  window.runtime.OnFileDrop(() => {}, false) // unter Windows holt erst das die Pfade
  window.runtime.EventsOn('abgelegt', (files) => fn(files.map(file)))
  return true
}

/** Neue Datei. Liefert {path, stamp}, leerer Pfad heißt abgebrochen. */
export const saveFile = async (name, dir, ext, bytes) => (go() ? go().SaveFile(name, dir, `.${ext}`, await toBase64(bytes)) : { path: download(name, bytes, ext), stamp: 'browser' })
/** Liefert den neuen Stand oder '' wenn die Datei inzwischen woanders geändert wurde. */
export const overwrite = async (path, stamp, bytes) => (go() ? go().Overwrite(path, stamp, await toBase64(bytes)) : download(path.replace(/\.\w+$/, ''), bytes, /\w+$/.exec(path)[0]))
export const pickFolder = async () => (go() ? go().PickFolder() : 'Downloads')
export const writeInto = async (dir, name, bytes) => (go() ? go().WriteInto(dir, name, await toBase64(bytes)) : download(name, bytes))
export async function mailPdfs(files) {
  if (!go()) return files.forEach((f) => download(f.name, f.bytes))
  await go().Mail(await Promise.all(files.map(async (f) => ({ name: f.name, data: await toBase64(f.bytes) }))))
}
export const printNative = async (name, bytes) => go().Print(name, await toBase64(bytes))
/** Vom iPhone oder iPad, mit `sketch` eine Unterschrift, sonst Foto oder Scan. Liefert true, wenn es dort schon losgeht, sonst liegt eine Auswahl am Mauszeiger. */
export const startDevice = (sketch) => go().FromDevice(sketch)
export const onSignature = (fn) => { if (isMacApp) window.runtime.EventsOn('unterschrift', fn) }
/** Fotos und Scans als [{scan, arrayBuffer}] */
export const onPages = (fn) => { if (isMacApp) window.runtime.EventsOn('seiten', (list) => fn(list.map((page) => file({ name: page.scan ? t`Scan` : t`Foto`, ...page })))) }
/** „Mit PaperSkip unterschreiben“ aus dem Rechtsklick-Menü des Finders. */
export function onSignRequest(fn) {
  if (!isMacApp) return
  window.runtime.EventsOn('unterschreiben', (files) => fn(files.map(file)))
}
/** Dateien, die per Doppelklick oder „Öffnen mit“ kommen. Meldet zugleich, dass die Oberfläche zuhört, muss also als Letztes kommen. */
export function onOpened(fn) {
  if (!go()) return
  window.runtime.EventsOn('geoeffnet', (files) => fn(files.map(file)))
  go().Ready()
}
/** Vollbild des Fensters. Im Browser bleibt es beim Fenster. */
export const isFullscreen = async () => !!go() && window.runtime.WindowIsFullscreen()
export const fullscreen = (on) => { if (go()) window.runtime[on ? 'WindowFullscreen' : 'WindowUnfullscreen']() }
/** Zuletzt geöffnete Dateien, nur in der App */
export const recentFiles = () => go().Recent()
export const rememberFile = (path) => go().Remember(path)
export const openRecent = async (path) => file(await go().OpenRecent(path))
export const forgetRecent = () => go().ForgetRecent()
/** Ist PaperSkip das Standardprogramm für PDFs? Unter Windows immer false. */
export const isDefault = () => go().IsDefault()
export const buttonsRight = () => go().ButtonsRight()
export const makeDefault = () => go().MakeDefault()
/** Öffnet einen Link im Browser oder Mailprogramm. Wails lehnt manche erlaubten Zeichen ab, in Prozentschreibweise gehen sie durch. */
export function openLink(url) {
  const safe = url.replace(/[;|`$\\<>*{}[\]()~!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  go() ? window.runtime.BrowserOpenURL(safe) : window.open(safe, '_blank', 'noopener')
}
/** Befehle aus dem Mac-Menü. */
export const onCommand = (fn) => { if (isMacApp) window.runtime.EventsOn('befehl', fn) }
export const setMenu = (open, document) => { if (isMacApp) go().SetMenu(open, document) }
/** Sagt der Go-Seite die Sprache, für Menü, Dialoge und Meldungen. */
export const speak = (language) => go()?.SetLanguage(language)
export const setDirty = (dirty) => go()?.SetDirty(dirty)
export const loadLibrary = async () => JSON.parse((go() ? await go().LoadLibrary() : localStorage.bibliothek) || 'null')
export const saveLibrary = async (list) => {
  const json = JSON.stringify(list)
  if (go()) await go().SaveLibrary(json)
  else localStorage.bibliothek = json
}
