/** Der Satz in der Leiste auf dem Tisch: [Satz, ...Namen der Knöpfe dazu]. Erst was gerade läuft, dann was als Nächstes kommt.
 *  open, blank und spot.page sind Seitenzahlen ab 1, open ist 0 in der Übersicht. */
export function sentence({ busy, locked, writing, writes, hand, tool, hint, waiting, signs, chosen, picked, saved, open, count, blank, spot, left, filled }) {
  if (busy) return [busy]
  if (locked) return ['Nur zum Lesen offen. Zum Bearbeiten brauchst du das Besitzer-Passwort.']
  if (writing) return [writing === 'spot' ? 'Die Eingabetaste führt zur nächsten Stelle.' : 'Die Eingabetaste übernimmt den Text.']
  if (writes) return ['Klick dorthin, wo der Text beginnen soll.']
  if (hand) return [{ field: 'Auf die Seite klicken oder aufziehen. Esc beendet.', sign: 'Klick auf die Linie, an der du unterschreibst.', stamp: 'Klick dorthin, wo der Stempel hin soll.' }[hand]]
  if (tool === 'sign' && (hint || waiting)) return [hint ?? (signs ? 'Welche soll hier stehen?' : 'Leg jetzt eine an, sie landet gleich an dieser Stelle.')]
  if (tool) return [{
    sign: signs ? 'Welche Unterschrift soll es sein?' : 'Einmal anlegen, dann genügt ein Klick.',
    stamp: 'Welcher Stempel soll es sein?',
    cut: 'Klick auf eine Schere. Dort wird getrennt.',
    form: 'Felder anlegen, die andere am Computer ausfüllen.',
    lock: 'Merk es dir gut: Ohne Passwort bleibt die Datei zu, auch für PaperSkip.',
  }[tool]]
  if (chosen) return [chosen === 1 ? 'Was soll mit der Seite passieren?' : `Was soll mit den ${chosen} Seiten passieren?`]
  if (picked) return [picked === 'field' ? 'Rechts stehen die Eigenschaften des Felds.' : 'Sitzt es? Ziehen verschiebt es, Plus und Minus ändern die Größe.']
  if (saved && !spot) return ['Gesichert. Das war schon alles.']
  if (!saved && blank.length && blank.length < count && (!open || blank.includes(open))) {
    return blank.length === 1 || open ? [`Seite ${open || blank[0]} ist leer. Brauchst du sie?`, 'drop', 'keep'] : [`${blank.length} Seiten sind leer. Brauchst du sie?`, 'drop', 'keep']
  }
  if (spot && spot.page === open) return [`Hier fehlt noch: ${spot.name}.`, spot.sign ? 'sign' : 'fill', 'skip']
  if (spot) return [left === 1 ? `Auf Seite ${spot.page} ist noch eine Stelle offen.` : `Noch ${left} Stellen sind offen, weiter auf Seite ${spot.page}.`, 'show']
  if (filled) return ['Alles ausgefüllt. Jetzt noch sichern.']
  return [open ? 'Nimm dir unten, was du brauchst.' : 'Klick auf eine Seite, um sie groß zu öffnen.']
}
