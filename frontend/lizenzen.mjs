// Sammelt die Lizenztexte aller mitgelieferten Bausteine: node lizenzen.mjs → src/lizenzen.txt. Nach jeder Änderung an Abhängigkeiten neu ausführen.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname, texts = new Map() // Lizenztext → Namen der Bausteine
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r/g, '').trim()
const add = (name, text) => texts.set(text, [...(texts.get(text) ?? []), name])
const licences = (dir) => fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying)/i.test(f)).map((f) => [f, read(path.join(dir, f))])

add('PaperSkip', read(path.join(here, '../LICENSE')))

// npm: was im Programm landet, samt allem, was es selbst einbindet
const used = ['@cantoo/pdf-lib', 'docx-preview', 'fontkit', 'jszip', 'pdfjs-dist', '@tabler/icons',
  '@fontsource/arimo', '@fontsource/barlow-semi-condensed', '@fontsource/carlito', '@fontsource/cousine', '@fontsource/tinos']
const seen = new Set()
function walk(name, from) {
  let at = from, dir
  while (!fs.existsSync(dir = path.join(at, 'node_modules', name))) at = path.dirname(at)
  if (seen.has(dir)) return
  seen.add(dir)
  const info = JSON.parse(read(path.join(dir, 'package.json'))), found = licences(dir)
  if (!found.length) add(`${name} ${info.version}`, `Lizenz: ${info.license ?? info.licenses?.map((l) => l.type).join(', ')}. Das Paket enthält keinen eigenen Lizenztext. ${info.author?.name ?? info.author ?? ''}`.replace(/ <.*>/, '').trim())
  for (const [, text] of found) add(`${name} ${info.version}`, text)
  for (const next of Object.keys(info.dependencies ?? {})) walk(next, dir)
}
used.forEach((name) => walk(name, here))
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  for (const [file, text] of licences(path.join(here, 'node_modules/pdfjs-dist', dir))) add(`pdf.js, ${dir}/${file.replace(/^LICENSE_?/, '') || 'Dateien'}`, text)
}
const ofl = read(path.join(here, 'node_modules/@fontsource/barlow-semi-condensed/LICENSE'))
add('Figtree 2.002', ofl.replace(/^Copyright.*$/m, 'Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)'))

// Go: beide Systeme, dazu die Sprache selbst
const go = (...args) => execFileSync('go', args, { cwd: path.join(here, '..'), encoding: 'utf8', env: { ...process.env, ...go.env } })
const modules = new Set()
for (const env of [{ GOOS: 'darwin' }, { GOOS: 'windows', CGO_ENABLED: '0' }]) {
  go.env = env
  for (const line of go('list', '-deps', '-f', '{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{.Dir}}{{end}}{{end}}', '.').split('\n')) if (line) modules.add(line)
}
for (const line of [...modules].sort()) {
  const [name, version, dir] = line.split('\t')
  for (const [, text] of licences(dir)) add(`${name} ${version}`, text)
}
const root = go('env', 'GOROOT').trim()
add('Go', read([root, path.dirname(root)].map((dir) => path.join(dir, 'LICENSE')).find(fs.existsSync))) // Homebrew legt sie eine Ebene höher ab

const rule = '='.repeat(72)
fs.writeFileSync(path.join(here, 'src/lizenzen.txt'), [...texts].map(([text, names]) => `${rule}\n${[...new Set(names)].join('\n')}\n${rule}\n\n${text}\n`).join('\n'))
console.log(`${texts.size} Lizenztexte`)
