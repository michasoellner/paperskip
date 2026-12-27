import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { parseChangelog } from '../src/changelog.js'

test('Änderungsprotokoll: Versionen, Absätze und Listen', () => {
  assert.deepEqual(parseChangelog('# Kopf\n\n## 1.1 (1. Mai 2027)\n\nNeu.\n\n- a\n- b\n\n## 1.0 Beta\n\n- c\n'), [
    { version: '1.1', date: '1. Mai 2027', blocks: ['Neu.', ['a', 'b']] },
    { version: '1.0 Beta', date: undefined, blocks: [['c']] },
  ])
})

test('Die Versionen in CHANGELOG.md, wails.json und Info.plist passen zusammen', () => {
  const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
  const [{ version, date }] = parseChangelog(read('CHANGELOG.md'))
  assert.ok(date)
  assert.ok(JSON.parse(read('wails.json')).info.productVersion.startsWith(version.replace(/ .*/, '')))
  assert.ok(read('build/darwin/Info.plist').includes(`<string>${version}</string>`))
  assert.ok(read('build/windows/info.json').includes(`"ProductVersion": "${version}"`))
})
