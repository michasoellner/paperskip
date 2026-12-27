import { scanToA4 } from './anpassen.js'
import { isMacApp, startDevice } from './backend.js'
import { $, button, problem, toast } from './dom.js'
import { addFiles } from './dateien.js'
import { leaveIntro } from './einfuehrung.js'
import { noDevice } from './panels.js'
import { state } from './store.js'

// Neue Seiten vom iPhone oder iPad: ein Foto oder ein gescanntes Dokument. Die Unterschrift von dort steht in panels.js.

let searching = false
/** Zeigt am Mauszeiger, was die Geräte können: Foto aufnehmen, Dokumente scannen. Was entsteht, landet bei receivePages. */
export async function addFromDevice() {
  if (!isMacApp || searching) return
  searching = true
  toast('Sucht iPhones und iPads in der Nähe …')
  try {
    await startDevice(false)
    toast('Wähl Foto oder Scan, dann geht es auf dem Gerät weiter. Die Seiten erscheinen danach hier.')
  } catch (error) {
    console.error(error)
    problem(noDevice.join('\n'))
  }
  searching = false
}
export const deviceButton = (label, props) => isMacApp && button('camera', label, addFromDevice, { title: 'Foto aufnehmen oder Dokument scannen, mit iPhone oder iPad', ...props })

/** Zu Fotos und Scans gibt es keine Datei. Sie warten deshalb, bis nichts anderes mehr offen ist, statt verloren zu gehen. */
export async function receivePages(list) {
  leaveIntro()
  while (state.busy || $('#frage').open) await new Promise((done) => setTimeout(done, 300))
  const date = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  await addFiles(list.map(({ name, scan, arrayBuffer }) => ({
    name: `${name} ${date}.pdf`, unsaved: true, arrayBuffer: async () => (scan ? scanToA4(await arrayBuffer()) : (await import('./build.js')).photoToPdf(await arrayBuffer())),
  })))
}
