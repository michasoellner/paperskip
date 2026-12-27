import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { parseAst } from 'vite'
import { language, languages, later, setLanguage, t } from '../src/sprache.js'
import { parseChangelog } from '../src/changelog.js'

const root = new URL('../../', import.meta.url), read = (file) => fs.readFileSync(new URL(file, root), 'utf8')
const keyOf = (quasis) => quasis.map((q, i) => `${i ? `{${i - 1}}` : ''}${q.value.cooked}`).join('')
const places = (text) => [...text.matchAll(/\{\d\}/g)].map(String).sort().join()
/** Ein Text oder die Formen nach der Zahl. In den Formen für 1 und 2 darf die Zahl fehlen, etwa „صفحتان“ für zwei Seiten. */
const forms = (word) => (typeof word === 'string' ? [['other', word]] : Object.entries(word))
const samePlaces = (key, word) => forms(word).every(([form, text]) => places(key) === places(text) || /one|two/.test(form) && places(key.replace('{0}', '')) === places(text))
const listed = Object.entries(languages).filter(([, one]) => one.words)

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

for (const [name, { words }] of listed) test(`Wortliste ${name}: vollständig, ohne Überflüssiges, mit denselben Platzhaltern`, () => {
  assert.deepEqual([...translated].filter(([key]) => !words[key]), [], 'ohne Übersetzung')
  const used = new Set([...translated.keys(), ...inGo])
  assert.deepEqual(Object.keys(words).filter((key) => !used.has(key)), [], 'nirgends benutzt')
  assert.deepEqual(Object.entries(words).filter(([key, word]) => !samePlaces(key, word)), [], 'andere Platzhalter')
  assert.deepEqual(Object.entries(words).filter(([, word]) => forms(word).some(([, text]) => /(^|[^\p{L}])(der|das|und|oder|ist|nicht|eine?|mit|für|wird|Dateien?|Seiten?)([^\p{L}]|$)|ß/u.test(text))), [], 'noch deutsch')
})

test('Formen nach der Zahl: jede Liste hat genau die, die ihre Sprache kennt, und immer die übrige', () => {
  for (const [name, { words }] of listed) {
    const known = new Intl.PluralRules(name).resolvedOptions().pluralCategories
    for (const [key, word] of Object.entries(words)) if (typeof word !== 'string') assert.ok(word.other && Object.keys(word).every((form) => known.includes(form)), `${name}: ${key}`)
  }
})

test('Hinweise nennen Knöpfe so, wie sie in derselben Sprache heißen', () => {
  const quote = /[„“”«»]\s?([^„“”«»]+?)\s?[„“”«»]/g
  for (const [name, { words }] of listed) for (const [key, word] of Object.entries(words)) {
    for (const [, button] of key.matchAll(/„([^“{]+)“/g)) {
      if (['Fertig', 'Ablage', 'Dienste', 'Einstellungen', 'Informationen', 'Öffnen mit', 'Foto aufnehmen', 'Dokumente scannen'].includes(button)) continue // so beschriftet macOS oder das iPhone
      const names = Object.keys(words).filter((one) => one.split('|')[0] === button).map((one) => words[one])
      if (names.length) for (const [, text] of forms(word)) assert.ok([...text.matchAll(quote)].some(([, said]) => names.includes(said)), `${name}: „${button}“ in „${text}“`)
    }
  }
})

test('Szene „Suchen“: das gesuchte Wort steht in jeder Sprache genau so in seiner Zeile', () => {
  for (const [name, { words }] of listed) assert.ok(words['Die Frist für eine Absage beträgt vier'].includes(words['Frist']), name)
})

test('Kein deutscher Text steht unübersetzt im Programm', () => {
  const german = /[äöüßÄÖÜ„“…]|(^|[ >])(der|die|das|und|oder|ist|nicht|kein|keine|ein|eine|mit|für|von|zum|zur|wird|kann|bitte|Datei|Dateien|Seite|Seiten) /
  assert.deepEqual(loose.filter(([, text]) => text.length > 2 && german.test(text) && !Object.values(languages).some(({ name }) => name === text) || languages.en.words[text] !== undefined && /[A-ZÄÖÜ]/.test(text)), [])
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
  setLanguage('pl')
  assert.deepEqual([1, 3, 5, 22].map((n) => t`${n} Seiten entfernt.`), ['Usunięto 1 stron.', 'Usunięto 3 strony.', 'Usunięto 5 stron.', 'Usunięto 22 strony.'])
  setLanguage('ar')
  assert.deepEqual([2, 3, 12].map((n) => t`${n} Seiten`), ['صفحتان', '3 صفحات', '12 صفحة'])
  setLanguage('de')
})

test('Die Änderungslisten aller Sprachen haben dieselben Versionen und gleich viele Punkte', () => {
  const shape = (file) => parseChangelog(read(file)).map(({ version, date, blocks }) => [version, !!date, blocks.map((one) => (Array.isArray(one) ? one.length : 'Absatz'))])
  for (const [name] of listed) assert.deepEqual(shape(`frontend/src/sprachen/${name}.md`), shape('CHANGELOG.md'), name)
})
