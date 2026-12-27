/** Der Satz über der Leiste im „Karussell“. Er sagt nur, was gerade läuft oder was das Werkzeug in der Hand als Nächstes braucht, sonst bleibt er leer.
 *  stock: wie viele Unterschriften oder Stempel zum geöffneten Werkzeug hinterlegt sind. */
export function sentence({ busy, locked, order, writing, writes, hand, tool, hint, stock }) {
  if (busy) return busy
  if (locked) return 'Nur zum Lesen offen. Zum Bearbeiten brauchst du das Besitzer-Passwort.'
  if (order) return 'Klick die Felder der Reihe nach an. Esc beendet.'
  if (writing) return 'Die Eingabetaste übernimmt den Text.'
  if (writes) return 'Klick dorthin, wo der Text beginnen soll.'
  if (hand) return { field: 'Auf die Seite klicken oder aufziehen. Esc beendet.', sign: 'Klick auf die Linie, an der du unterschreibst.', stamp: 'Klick dorthin, wo der Stempel hin soll.' }[hand]
  if (!tool) return ''
  return (tool === 'sign' && hint) || {
    sign: stock ? 'Welche Unterschrift soll es sein?' : 'Einmal anlegen, dann genügt ein Klick.',
    stamp: stock ? 'Welcher Stempel soll es sein?' : 'Noch ist kein Stempel angelegt.',
    cut: 'Klick auf eine Schere. Dort wird getrennt.',
    form: 'Felder anlegen, die andere am Computer ausfüllen.',
    fit: 'Zieh den Scan bis an den Blattrand.',
    lock: 'Merk es dir gut: Ohne Passwort bleibt die Datei zu, auch für PaperSkip.',
  }[tool]
}
