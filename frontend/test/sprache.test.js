import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { parseAst } from 'vite'
import { language, languages, later, setLanguage, t } from '../src/sprache.js'
import { parseChangelog } from '../src/changelog.js'

const root = new URL('../../', import.meta.url), read = (file) => fs.readFileSync(new URL(file, root), 'utf8')
const keyOf = (quasis) => quasis.map((q, i) => `${i ? `{${i - 1}}` : ''}${q.value.cooked}`).join('')
const places = (text) => [...text.matchAll(/\{\d\}/g)].map(String).sort().join()

/** Alle Texte im Programm: übersetzte (t und later), und lose Zeichenketten, die niemand übersetzt. */
const translated = new Map(), loose = []
for (const file of fs.readdirSync(new URL('frontend/src', root)).filter((name) => name.endsWith('.js'))) {
  const visit = (node, parent, key) => {
    if (typeof node?.type !== 'string' || node.type === 'ImportDeclaration') return
    if (node.type === 'TaggedTemplateExpression') {
      translated.set(keyOf(node.quasi.quasis), file)
      return node.quasi.expressions.forEach((one) => visit(one, node))
    }
    const text = node.type === 'TemplateLiteral' ? keyOf(node.quasis) : node.type === 'Literal' && typeof node.value === 'string' ? node.value : null
    if (text && parent.type !== 'BinaryExpression' && !(parent.type === 'Property' && key === 'key')) loose.push([file, text])
    for (const [name, value] of Object.entries(node)) for (const one of [value].flat()) if (one && typeof one === 'object') visit(one, node, name)
  }
  visit(parseAst(read(`frontend/src/${file}`)))
}
const inGo = fs.readdirSync(root).filter((name) => /\.go$/.test(name) && !/_test/.test(name)).flatMap((name) => [...read(name).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(([, text]) => text))

for (const [name, { words }] of Object.entries(languages).filter(([, one]) => one.words)) test(`Wortliste ${name}: vollständig, ohne Überflüssiges, mit denselben Platzhaltern`, () => {
  assert.deepEqual([...translated].filter(([key]) => !words[key]), [], 'ohne Übersetzung')
  const used = new Set([...translated.keys(), ...inGo])
  assert.deepEqual(Object.keys(words).filter((key) => !used.has(key)), [], 'nirgends benutzt')
  assert.deepEqual(Object.entries(words).filter(([key, word]) => places(key) !== places(word)), [], 'andere Platzhalter')
  assert.deepEqual(Object.entries(words).filter(([, word]) => /[äöüß„]/.test(word.replace('é or ü', '').replace('Söllner', ''))), [], 'noch deutsch')
})

test('Kein deutscher Text steht unübersetzt im Programm', () => {
  const german = /[äöüßÄÖÜ„“…]|(^|[ >])(der|die|das|und|oder|ist|nicht|kein|keine|ein|eine|mit|für|von|zum|zur|wird|kann|bitte|Datei|Dateien|Seite|Seiten) /
  assert.deepEqual(loose.filter(([, text]) => text.length > 2 && german.test(text) || languages.en.words[text] !== undefined && /[A-ZÄÖÜ]/.test(text)), [])
})

test('Namen, die nur das Programm liest, bleiben unübersetzt', () => {
  const inJs = fs.readdirSync(new URL('frontend/src', root)).filter((name) => name.endsWith('.js')).flatMap((name) => read(`frontend/src/${name}`).match(/(class|id|type|name|role|className): (t|later)`[^`]*`/g) ?? [])
  assert.deepEqual(inJs, [])
})

test('Texte wechseln mit der Sprache, Hinweise hinter | bleiben unsichtbar', () => {
  assert.equal(language(), 'de')
  assert.equal(t`Seite ${3}`, 'Seite 3')
  assert.equal(t`F|fett`, 'F')
  assert.equal(t(later`Stempel|Mehrzahl`), 'Stempel')
  setLanguage('en')
  assert.deepEqual([t`Seite ${3}`, t`F|fett`, t(later`Stempel|Mehrzahl`), t`gibt es nicht`], ['Page 3', 'B', 'Stamps', 'gibt es nicht'])
  assert.equal(t`„${'{1}'}“: ${'x'}`, '„{1}“: x') // Klammern in Dateinamen sind keine Platzhalter
  setLanguage('de')
})

test('Beide Änderungslisten haben dieselben Versionen und gleich viele Punkte', () => {
  const [de, en] = ['CHANGELOG.md', 'CHANGELOG.en.md'].map((file) => parseChangelog(read(file)).map(({ version, date, blocks }) => [version, !!date, blocks.map((one) => (Array.isArray(one) ? one.length : 'Absatz'))]))
  assert.deepEqual(en, de)
})
