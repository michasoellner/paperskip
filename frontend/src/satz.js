/** Der Satz über der Leiste im „Karussell“. Er sagt nur, was gerade läuft oder was das Werkzeug in der Hand als Nächstes braucht, sonst bleibt er leer.
 *  stock: wie viele Unterschriften oder Stempel zum geöffneten Werkzeug hinterlegt sind. */
import { t } from './sprache.js'

export function sentence({ busy, locked, order, writing, writes, hand, tool, hint, stock }) {
  if (busy) return busy
  if (locked) return t`Nur zum Lesen offen. Zum Bearbeiten brauchst du das Besitzer-Passwort.`
  if (order) return t`Klick die Felder der Reihe nach an. Esc beendet.`
  if (writing) return t`Die Eingabetaste übernimmt den Text.`
  if (writes) return t`Klick dorthin, wo der Text beginnen soll.`
  if (hand) return { field: t`Auf die Seite klicken oder aufziehen. Esc beendet.`, sign: t`Klick auf die Linie, an der du unterschreibst.`, stamp: t`Klick dorthin, wo der Stempel hin soll.` }[hand]
  if (!tool) return ''
  return (tool === 'sign' && hint) || {
    sign: stock ? t`Welche Unterschrift soll es sein?` : t`Einmal anlegen, dann genügt ein Klick.`,
    stamp: stock ? t`Welcher Stempel soll es sein?` : t`Noch ist kein Stempel angelegt.`,
    cut: t`Klick auf eine Schere. Dort wird getrennt.`,
    form: t`Felder anlegen, die andere am Computer ausfüllen.`,
    fit: t`Zieh den Scan bis an den Blattrand.`,
    lock: t`Merk es dir gut: Ohne Passwort bleibt die Datei zu, auch für PaperSkip.`,
  }[tool]
}
