/** Liest CHANGELOG.md: [{ version, date, blocks }], blocks sind Absätze (Text) und Listen (Array). */
export function parseChangelog(text) {
  return text.split(/^## /m).slice(1).map((part) => {
    const [head, ...lines] = part.split('\n'), [, version, date] = /^(.*?)(?: \((.*)\))?$/.exec(head.trim()), blocks = []
    for (const line of lines) {
      if (line.startsWith('- ')) Array.isArray(blocks.at(-1)) ? blocks.at(-1).push(line.slice(2)) : blocks.push([line.slice(2)])
      else if (line.trim()) blocks.push(line.trim())
    }
    return { version, date, blocks }
  })
}
