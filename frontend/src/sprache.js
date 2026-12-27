import en from './sprachen/en.json' with { type: 'json' }

// Die Sprache der Oberfläche. Die deutschen Texte stehen im Programm und sind zugleich der Schlüssel: t`Seite ${n}` schlägt „Seite {0}“ nach.
// Jede weitere Sprache ist eine Wortliste in sprachen/, eine Zeile hier und eine in sprache.go. Der Go-Teil nutzt dieselbe Liste.
// Hinter einem | steht, was gemeint ist, wenn andere Sprachen dafür mehrere Wörter haben. Zu sehen ist es nie.
// shortcut: Einzahl und Mehrzahl wie im Deutschen. Sprachen mit mehr Formen, etwa Polnisch, brauchen Intl.PluralRules.
export const languages = {
  de: { name: 'Deutsch', region: 'DE', date: ['de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }] },
  en: { name: 'English', date: ['en-GB', { day: 'numeric', month: 'short', year: 'numeric' }], words: en }, // 27 Dec 2026: 03/04 heißt je nach Land etwas anderes
}

const page = globalThis.document, stored = page ? localStorage : {} // ohne Fenster laufen nur die Tests
const system = () => (page ? navigator.languages.map((one) => one.slice(0, 2)).find((one) => languages[one]) ?? 'en' : 'de')
let now = languages[stored.sprache] ? stored.sprache : system()
const mark = () => { if (page) page.documentElement.lang = now }
mark()

export const language = () => now
/** Sprache und Land für Zahlen und Tage in Excel-Dateien. Gehört zur Sprache kein festes Land, zählt wie in Excel das des Computers. */
export const place = () => `${now}-${languages[now].region ?? /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? 'US'}`
/** Der Text in der eingestellten Sprache, als t`…` mit Werten oder t(Schlüssel). */
export function t(parts, ...values) {
  const key = typeof parts === 'string' ? parts : parts.reduce((text, part, i) => `${text}{${i - 1}}${part}`)
  return (languages[now].words?.[key] ?? key.split('|')[0]).replace(/\{(\d)\}/g, (_, i) => values[i])
}
/** Merkt einen Text nur vor. Übersetzt wird er mit t(…), wenn er zu sehen ist: Was beim Laden feststeht, kennt die Sprache von später nicht. */
export const later = ([key]) => key
/** Ein Fehler, dessen Text für den Menschen am Bildschirm geschrieben ist */
export const told = (message) => Object.assign(new Error(message), { told: true })
export const today = () => new Date().toLocaleDateString(...languages[now].date)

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
