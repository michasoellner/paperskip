import { h } from './dom.js'
import { load } from './render.js'

const DPI = 200

/** Druckt über den Browser: Jede Seite wird ein Bild in ihrer echten Größe. Am Mac druckt stattdessen das System. */
export async function printInBrowser(bytes) {
  const doc = await load(bytes)
  const root = h('div', { id: 'druck' }), style = h('style')
  const urls = []
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const { width, height } = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: DPI / 72 })
      const canvas = h('canvas', { width: Math.round(viewport.width), height: Math.round(viewport.height) })
      await page.render({ canvas, viewport, intent: 'print' }).promise
      const url = URL.createObjectURL(await new Promise((done) => canvas.toBlob(done)))
      canvas.width = 0 // Speicher sofort freigeben
      urls.push(url)
      const img = h('img', { alt: '' })
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url })
      root.append(h('div', { style: `page:s${n};width:${width}pt;height:${height}pt` }, img))
      style.append(`@page s${n}{size:${width}pt ${height}pt;margin:0}`)
    }
    document.head.append(style)
    document.body.append(root)
    const done = new Promise((resolve) => addEventListener('afterprint', resolve, { once: true }))
    window.print()
    await done
  } finally {
    root.remove()
    style.remove()
    urls.forEach((url) => URL.revokeObjectURL(url))
    doc.loadingTask.destroy()
  }
}
