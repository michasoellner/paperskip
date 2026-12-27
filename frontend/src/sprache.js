import ar from './sprachen/ar.json' with { type: 'json' }
import en from './sprachen/en.json' with { type: 'json' }
import ku from './sprachen/ku.json' with { type: 'json' }
import pl from './sprachen/pl.json' with { type: 'json' }
import ro from './sprachen/ro.json' with { type: 'json' }
import ru from './sprachen/ru.json' with { type: 'json' }
import sq from './sprachen/sq.json' with { type: 'json' }
import tr from './sprachen/tr.json' with { type: 'json' }
import uk from './sprachen/uk.json' with { type: 'json' }

// Die Sprache der Oberfläche. Die deutschen Texte stehen im Programm und sind zugleich der Schlüssel: t`Seite ${n}` schlägt „Seite {0}“ nach.
// Jede weitere Sprache ist eine Wortliste und eine Änderungsliste in sprachen/, eine Zeile hier, eine Flagge und ein Ordner in build/darwin. Der Go-Teil nutzt dieselben Listen.
// Hinter einem | steht, was gemeint ist, wenn andere Sprachen dafür mehrere Wörter haben. Zu sehen ist es nie.
// Hängt ein Wort von der Zahl ab, stehen in der Liste seine Formen, wie Intl.PluralRules sie nennt: 2 strony, 5 stron. `other` gilt, wenn keine passt.
const digits = { day: '2-digit', month: '2-digit', year: 'numeric' }
export const languages = {
  de: { name: 'Deutsch', region: 'DE' },
  en: { name: 'English', date: ['en-GB', { day: 'numeric', month: 'short', year: 'numeric' }], words: en }, // 27 Dec 2026: 03/04 heißt je nach Land etwas anderes
  ku: { name: 'Kurdî', words: ku },
  pl: { name: 'Polski', words: pl },
  ro: { name: 'Română', words: ro },
  sq: { name: 'Shqip', words: sq },
  tr: { name: 'Türkçe', words: tr },
  ru: { name: 'Русский', words: ru },
  uk: { name: 'Українська', words: uk },
  ar: { name: 'العربية', words: ar, date: ['en-GB', digits], rtl: true }, // 27/12/2026, mit denselben Ziffern wie im übrigen Programm
}

const page = globalThis.document, stored = page ? localStorage : {} // ohne Fenster laufen nur die Tests
const system = () => (page ? navigator.languages.map((one) => one.split('-')[0]).find((one) => languages[one]) ?? 'en' : 'de')
let now = languages[stored.sprache] ? stored.sprache : system()
let plural
const mark = () => {
  plural = new Intl.PluralRules(now)
  if (page) Object.assign(page.documentElement, { lang: now, dir: languages[now].rtl ? 'rtl' : 'ltr' })
}
mark()

export const language = () => now
/** Liest man von rechts nach links? */
export const fromRight = () => !!languages[now].rtl
export const number = (value, options) => value.toLocaleString(`${now}-u-nu-latn`, options)
/** Sprache und Land für Zahlen und Tage in Excel-Dateien. Gehört zur Sprache kein festes Land, zählt wie in Excel das des Computers. */
export const place = () => `${now}-${languages[now].region ?? /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? 'US'}`
/** Der Text in der eingestellten Sprache, als t`…` mit Werten oder t(Schlüssel). */
export function t(parts, ...values) {
  const key = typeof parts === 'string' ? parts : parts.reduce((text, part, i) => `${text}{${i - 1}}${part}`)
  const word = languages[now].words?.[key] ?? key.split('|')[0]
  const text = typeof word === 'string' ? word : word[plural.select(values.find(Number.isFinite))] ?? word.other
  return text.replace(/\{(\d)\}/g, (_, i) => values[i])
}
/** Merkt einen Text nur vor. Übersetzt wird er mit t(…), wenn er zu sehen ist: Was beim Laden feststeht, kennt die Sprache von später nicht. */
export const later = ([key]) => key
/** Ein Fehler, dessen Text für den Menschen am Bildschirm geschrieben ist */
export const told = (message) => Object.assign(new Error(message), { told: true })
export const today = () => new Date().toLocaleDateString(...languages[now].date ?? ['de-DE', digits])

const listeners = []
/** `fn` läuft nach jedem Wechsel der Sprache, in der Reihenfolge der Anmeldung. */
export const onLanguage = (fn) => { listeners.push(fn) }
export function setLanguage(name) {
  now = name
  mark()
  for (const fn of listeners) fn()
}

/** Fragt PaperSkip beim Start nach der Sprache? Ja, solange sie niemand dauerhaft gespeichert hat. */
export const asksLanguage = () => stored.sprachfrage !== 'nie'
/** Ob der Haken zum dauerhaften Speichern gesetzt ist. Vor der ersten Antwort ist er es. */
export const keepsLanguage = () => stored.sprachfrage !== 'immer'
/** Merkt sich die Sprache. Ohne `keep` ist sie beim nächsten Start nur der Vorschlag. */
export function keepLanguage(keep) {
  stored.sprache = now
  stored.sprachfrage = keep ? 'nie' : 'immer'
}
