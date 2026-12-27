import { place } from './sprache.js'

// Zeigt Zellwerte so an wie Excel in der eingestellten Sprache, `where` ist Sprache und Land. shortcut: Brüche und Bedingungen wie [>100] fehlen und
// erscheinen im Standardformat; bei Bedarf hier ergänzen. In der Datei ändert das nichts, es betrifft nur die Ansicht.
// Tag und Währung ohne eigene Angabe in der Datei richten sich nach dem Land. shortcut: Länder, die hier fehlen, bekommen Tag/Monat/Jahr und kein Währungszeichen statt eines falschen.
const dates = { US: 'm/d/yyyy', DE: 'dd.mm.yyyy', AT: 'dd.mm.yyyy', CH: 'dd.mm.yyyy' }
const units = { US: '$', CA: '$', AU: '$', NZ: '$', GB: '£', ...Object.fromEntries('AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ').map((land) => [land, '€'])) }
const builtin = (land) => {
  const unit = units[land], leads = /US|CA|AU|NZ|GB|IE/.test(land), dotted = dates[land]?.includes('.')
  const money = (digits) => (!unit ? digits : leads ? `"${unit}"${digits}` : `${digits}\\ "${unit}"`)
  const accounting = (dec, dress = (digits) => digits) => `_-* ${dress(`#,##0${dec}`)}_-;\\-* ${dress(`#,##0${dec}`)}_-;_-* ${dress(`"-"${dec.replace('.00', '??')}`)}_-;_-@_-`
  const date = dates[land] ?? 'dd/mm/yyyy', day = dotted ? 'd. mmm' : 'd-mmm', gap = dotted ? ' ' : '-'
  return {
    0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: money('#,##0'), 6: `${money('#,##0')};[Red]\\-${money('#,##0')}`, 7: money('#,##0.00'), 8: `${money('#,##0.00')};[Red]\\-${money('#,##0.00')}`,
    9: '0%', 10: '0.00%', 11: '0.00E+00', 12: 'General', 13: 'General', 14: date, 15: `${day}${gap}yy`, 16: day, 17: `mmm${gap}yy`, 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM',
    20: 'hh:mm', 21: 'hh:mm:ss', 22: `${date} hh:mm`, 37: '#,##0;\\-#,##0', 38: '#,##0;[Red]\\-#,##0', 39: '#,##0.00;\\-#,##0.00', 40: '#,##0.00;[Red]\\-#,##0.00',
    41: accounting(''), 42: accounting('', money), 43: accounting('.00'), 44: accounting('.00', money), 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 48: '##0.0E+0', 49: '@',
  }
}
export const formatCode = (id, custom, where = place()) => custom ?? builtin(where.slice(3))[id] ?? 'General'

const colors = { black: '#000000', red: '#FF0000', blue: '#0000FF', green: '#00FF00', white: '#FFFFFF', yellow: '#FFFF00', cyan: '#00FFFF', magenta: '#FF00FF' }
/** Komma und Punkt, wie das Land sie setzt, gleich in welcher Sprache PaperSkip spricht */
const known = {}, signs = (where) => (known[where] ??= Object.fromEntries(new Intl.NumberFormat(`${new Intl.Locale(`und-${where.slice(3)}`).maximize()}-u-nu-latn`).formatToParts(1234567.8).map(({ type, value }) => [type, value])))
const TOKEN = /"([^"]*)"|\\(.)|_(.)|\*(.)|\[([^\]]*)\]|(General)|(AM\/PM|A\/P)|(y+|m+|d+|h+|s+(?:\.0+)?)|([0#?][0#?,]*(?:\.[0#?]*)?(?:E[+-]0+)?|\.[0#?]+)|(.)/gis

const sections = (code) => code.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/) // Semikolons in Anführungszeichen zählen nicht

/** @returns {{text: string, color?: string}} */
export function formatCell(value, code, from1904 = false, where = place()) {
  const parts = sections(code)
  if (typeof value !== 'number') return { text: parts[3] ? fill(parts[3], String(value)) : String(value) }
  let part = parts[0]
  let shown = value
  if (value < 0 && parts.length > 1) { part = parts[1]; shown = -value } else if (value === 0 && parts.length > 2) part = parts[2]
  const tokens = [...part.matchAll(TOKEN)].map(([raw, quoted, escaped, space, , bracket, general, noon, date, digits, other]) => ({ raw, quoted, escaped, space, bracket, general, noon, date, digits, other }))
  const color = colors[tokens.find((t) => t.bracket && colors[t.bracket.toLowerCase()])?.bracket.toLowerCase()]
  const dated = tokens.some((t) => t.date || /^(h+|m+|s+)$/i.test(t.bracket ?? ''))
  const text = dated ? asDate(shown, tokens, from1904, where) : asNumber(shown, tokens, where)
  return color ? { text, color } : { text }
}

const literal = (t) => t.quoted ?? t.escaped ?? (t.space ? ' ' : t.bracket !== undefined ? /^\$([^-]*)/.exec(t.bracket)?.[1] ?? '' : t.other ?? '')
const fill = (part, text) => [...part.matchAll(TOKEN)].map(([, quoted, escaped, space, , bracket, , , , , other]) => (other === '@' ? text : literal({ quoted, escaped, space, bracket, other }))).join('')

export function general(value, where = place()) {
  const size = Math.abs(value), { decimal } = signs(where)
  if (size && (size >= 1e11 || size < 1e-9)) return value.toExponential(5).replace(/\.?0+e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2').replace('e', 'E').replace('.', decimal)
  return String(+value.toPrecision(10)).replace('.', decimal)
}

function asNumber(value, tokens, where) {
  let used = false
  const scale = 100 ** tokens.filter((t) => t.other === '%').length
  const text = tokens.map((t) => {
    if (t.general) return general(value, where)
    if (!t.digits) return literal(t)
    if (used || !/[0#?]/.test(t.digits)) return ''
    used = true
    return digits(value * scale, t.digits, signs(where))
  }).join('')
  return /^-[^1-9]*$/.test(text) && /\d/.test(text) ? text.slice(1) : text // kein „-0,00“
}

function digits(value, pattern, { decimal, group }) {
  const [, whole, fraction = '', exponent] = /^([0#?,]*)(?:\.([0#?]*))?(?:E([+-]0+))?$/i.exec(pattern)
  if (exponent) {
    const [mantissa, power] = value.toExponential(fraction.length).split('e')
    return `${mantissa.replace('.', decimal)}E${+power < 0 ? '-' : '+'}${String(Math.abs(+power)).padStart(exponent.length - 1, '0')}`
  }
  const thousands = /,*$/.exec(whole)[0].length // Kommas am Ende teilen durch 1000
  const scaled = Math.abs(value) / 1000 ** thousands
  const factor = 10 ** fraction.length
  let [int, dec = ''] = (Math.round(+(scaled * factor).toPrecision(15)) / factor).toFixed(fraction.length).split('.')
  while (dec && fraction[dec.length - 1] !== '0' && dec.endsWith('0')) dec = dec.slice(0, -1)
  int = int.replace(/^0+/, '').padStart((whole.match(/0/g) ?? []).length, '0')
  if (whole.slice(0, whole.length - thousands).includes(',')) int = int.replace(/\B(?=(\d{3})+$)/g, group)
  return `${value < 0 ? '-' : ''}${int}${dec ? `${decimal}${dec}` : ''}`
}

function asDate(value, tokens, from1904, where) {
  const seconds = Math.round((value + (from1904 ? 1462 : 0)) * 86400)
  const date = new Date((seconds - 25569 * 86400) * 1000)
  // [$-407] im Format heißt: immer auf Deutsch, [$-409] immer auf Englisch
  const fixed = tokens.map((t) => /^\$[^-]*-([\da-f]+)$/i.exec(t.bracket ?? '')?.[1]).find(Boolean), spoken = { 7: 'de', 9: 'en' }[parseInt(fixed, 16) & 0x3ff] ?? where
  const name = (what) => date.toLocaleDateString(spoken, { ...what, timeZone: 'UTC' })
  const two = (n) => String(n).padStart(2, '0')
  const half = tokens.some((t) => t.noon)
  const timed = tokens.filter((t) => t.date || /^[hms]+$/i.test(t.bracket ?? ''))
  return tokens.map((t) => {
    if (t.noon) return date.getUTCHours() < 12 ? 'AM' : 'PM'
    if (/^h+$/i.test(t.bracket ?? '')) return String(Math.floor(seconds / 3600))
    if (/^m+$/i.test(t.bracket ?? '')) return String(Math.floor(seconds / 60))
    if (/^s+$/i.test(t.bracket ?? '')) return String(seconds)
    if (!t.date) return t.digits ? t.raw : literal(t)
    const kind = t.date[0].toLowerCase(), long = t.date.length, at = timed.indexOf(t)
    const pick = (n) => (long > 1 ? two(n) : String(n))
    if (kind === 'y') return long > 2 ? String(date.getUTCFullYear()) : two(date.getUTCFullYear() % 100)
    if (kind === 'd') return long > 2 ? name({ weekday: long > 3 ? 'long' : 'short' }) : pick(date.getUTCDate())
    if (kind === 'h') return pick(half ? date.getUTCHours() % 12 || 12 : date.getUTCHours())
    if (kind === 's') return pick(date.getUTCSeconds())
    const minutes = /h/i.test(timed[at - 1]?.raw ?? '') || /^s/i.test(timed[at + 1]?.raw ?? '')
    if (minutes && long < 3) return pick(date.getUTCMinutes())
    const month = name({ month: 'long' })
    return long > 4 ? month[0] : long === 4 ? month : long === 3 ? month.slice(0, 3) : pick(date.getUTCMonth() + 1)
  }).join('')
}
