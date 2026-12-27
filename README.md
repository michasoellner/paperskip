<img src="PaperSkip.svg" width="112" alt="">

# PaperSkip

*Keep it simple. Skip the paper*

**Version 1.0 Beta.** Ein kleines PDF-Programm für macOS und Windows. Beim Öffnen zeigt es, wo noch Datum oder Unterschrift fehlt. Dazu: PDFs lesen und durchsuchen, Seiten ordnen, trennen, ausfüllbar machen, beschriften, stempeln, unterschreiben, sichern, drucken, verschicken. Alles bleibt auf dem Computer.

## Stand der Beta

- Auf dem Mac läuft PaperSkip im Alltag. Unter Windows ist es gebaut, aber noch nicht auf einem echten Rechner erprobt.
- Arbeite bei wichtigen Dokumenten mit einer Kopie.
- Was neu ist, steht in [CHANGELOG.md](CHANGELOG.md).

## Installieren

Die fertigen Pakete stehen unter [Releases](../../releases).

| System | Datei | So geht's |
|---|---|---|
| macOS 13 oder neuer | `PaperSkip.dmg` | Öffnen und PaperSkip auf „Programme“ ziehen |
| Windows 10/11, Server 2016 oder neuer (64 Bit) | `PaperSkip.exe` | Irgendwohin kopieren und starten, keine Installation, keine Adminrechte |

**Beim ersten Start warnt das System**, weil die Pakete nicht mit einem Entwicklerzertifikat signiert sind.

- macOS: Warnung schließen, dann Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“.
- Windows: „Weitere Informationen“ → „Trotzdem ausführen“.

Unter Windows braucht PaperSkip die WebView2-Laufzeit von Microsoft. Auf Windows 11 und den meisten Windows-10-Rechnern ist sie schon da. Fehlt sie (häufig auf Servern), bietet PaperSkip an, sie zu laden. Dafür ist einmal Internet nötig. Auf Servern ohne Internet installiert man sie vorher von Hand.

## Der erste Start

PaperSkip beginnt mit einer kurzen Einführung in sieben Schritten. Wer sie überspringt, findet sie in den Einstellungen wieder. Dort stehen auch Antworten auf häufige Fragen, die Änderungen und die Angaben zu Version, Copyright und Lizenzen.

## PDFs öffnen und lesen

Über die Leiste unten rechts blättert, sucht und vergrößert man. Die Seitenzahl darin ist ein Feld: Zahl eintippen, Enter, und die Seite ist da. „Breite anpassen“ macht die Seite so breit wie das Fenster.

- **Suchen:** ⌘F oder Strg+F. Enter springt zum nächsten Treffer, Umschalt+Enter zurück, Esc schließt. Groß- und Kleinschreibung ist egal, „strasse“ findet auch „Straße“.
- **Kopieren:** mit der Maus über den Text ziehen, dann ⌘C oder Strg+C. ⌘A oder Strg+A markiert die ganze Seite.
- **Links** im PDF lassen sich anklicken. Webadressen öffnen sich im Browser, der Mauszeiger zeigt vorher das Ziel.

Eingescannte Seiten sind Bilder. Darin findet die Suche nichts, und es gibt nichts zu kopieren.

**Per Doppelklick:** In den Einstellungen unter „Allgemein“ steht „Als Standardprogramm festlegen“. Unter Windows trägt sich PaperSkip damit ein und öffnet die Windows-Einstellungen, dort wählt man es für `.pdf` aus. Die `PaperSkip.exe` muss danach an ihrem Platz bleiben. Auf dem Mac gibt es immer ein Fenster: Ein neues PDF ersetzt das offene, bei ungesicherten Änderungen fragt PaperSkip vorher. Unter Windows bekommt jede Datei ihr eigenes Fenster.

**Geschützte PDFs:** Ist ein PDF gegen Änderungen geschützt, öffnet PaperSkip es ohne Passwort zum Lesen. Erst „Bearbeiten …“ fragt nach dem Besitzer-Passwort. Ist auch Kopieren oder Drucken gesperrt, hält sich PaperSkip daran.

## Ausfüllen und unterschreiben

An offenen Stellen wie „Ort, Datum“ und an Unterschriftslinien steckt eine Fahne. Fahne anklicken, tippen, Enter, dann geht es zur nächsten. Bei „Hier unterschreiben“ setzt PaperSkip die hinterlegte Unterschrift auf die Linie. Gibt es keine oder mehrere, wählt man sie rechts aus oder legt sie dort neu an. „Noch 2 Stellen“ oben führt zur nächsten offenen Stelle. Das × entfernt eine Fahne, die nicht passt.

PaperSkip erkennt nicht jede Stelle. Unterschriften, Stempel und Text lassen sich deshalb auch frei setzen, sie liegen rechts im Schreibzeug.

## Zwei Gestaltungen zur Wahl

Das Zahnrad oben rechts (⌘ , oder Strg+,) öffnet die Einstellungen. Dort wechselt man jederzeit, auch mit offenem Dokument:

- **Unterschriftsmappe** (voreingestellt): die Seite groß, die Werkzeuge rechts, gelbe Fahnen an offenen Stellen. So ist sie in dieser Anleitung beschrieben.
- **Aufgeräumter Tisch:** alle Seiten im Blick, die Werkzeuge unten. Unten links steht der nächste Schritt, offene Stellen sind gelb angestrichen.

Beide können dasselbe.

## Sichern

Beim ersten Sichern fragt PaperSkip einmal, ob es die geöffnete Datei überschreiben oder eine neue anlegen soll. Danach geht jedes Sichern ohne Frage in dieselbe Datei. Der Pfeil neben „Sichern“ (oder ⇧⌘S / Strg+Umschalt+S) fragt wieder. Auf dem Mac stehen alle Befehle mit ihren Kürzeln im Menü „Ablage“. Hat ein anderes Programm die Datei inzwischen geändert, warnt PaperSkip vor dem Überschreiben.

## Text auf die Seite schreiben

„Text schreiben“ anklicken, auf die Stelle klicken, losschreiben, zum Beispiel Ort und Datum neben der Unterschrift. Klickt man auf eine Linie, steht der Text auf der Linie. Das Feld wächst mit dem Text, Enter beendet, Umschalt+Enter beginnt eine neue Zeile. Danach lässt sich der Text ziehen und am Punkt rechts unten größer oder kleiner machen. Ein Klick wählt ihn aus, ein weiterer öffnet ihn zum Ändern.

Nach dem Sichern und erneuten Öffnen gehört der Text fest zur Seite.

## Word- und Excel-Dateien unterschreiben

`.docx`, `.docm`, `.xlsx` und `.xlsm` öffnen, unterschreiben, stempeln oder beschriften, „Sichern“. Die Datei bleibt eine Word- oder Excel-Datei: PaperSkip setzt Unterschrift, Stempel und Text nur als Bild hinein, alles andere bleibt unverändert. Wer mehr ändert (Formularfelder, Seiten entfernen, Passwort), bekommt ein PDF. Auch Drucken und E-Mail arbeiten mit dem PDF.

Die Datei vorher in Word oder Excel schließen, sonst überschreibt das spätere Sichern dort die Unterschrift.

Hat eine Excel-Tabelle einen festen Druckbereich, druckt Excel nur, was darin liegt, auch bei Unterschriften und Text.

## Direkt aus dem Finder unterschreiben (nur Mac)

Rechtsklick auf eine PDF-, Word- oder Excel-Datei → „Mit PaperSkip unterschreiben“. Bei mehreren Seiten fragt PaperSkip zuerst nach der Seite. Dann geht auf dem iPhone oder iPad gleich die Zeichenfläche auf, bei mehreren Geräten kommt vorher die Auswahl.

Der Eintrag ist da, sobald PaperSkip einmal gestartet wurde. Sind viele solcher Einträge installiert, sammelt der Finder sie unter „Dienste“. Ausblenden lässt er sich unter Systemeinstellungen → Tastatur → Tastaturkurzbefehle → Dienste.

## Auf iPhone oder iPad unterschreiben (nur Mac)

„Neu auf dem iPhone“ → Gerät und „Zeichnung hinzufügen“ wählen → auf dem Gerät unterschreiben → „Fertig“. Wer vorher eine Fahne „Hier unterschreiben“ angeklickt hat, findet die Unterschrift dort. Sonst hängt sie am Mauszeiger und wird mit einem Klick gesetzt.

Das iPhone quer halten, mit der Kamera links. Apple liefert die Zeichnung immer hochkant, PaperSkip stellt sie dann von selbst waagerecht. Steht sie doch einmal falsch, hilft „Drehen“: Unterschrift anklicken, der Knopf steht in der kleinen Leiste daran.

Das übernimmt macOS selbst, auf dem Gerät ist keine App nötig. Es zeigt nur Geräte, die mit demselben Apple Account angemeldet, entsperrt und in der Nähe sind. WLAN, Bluetooth und Handoff müssen auf beiden Seiten an sein. Windows kennt diese Funktion nicht.

## Drucken und E-Mail

„E-Mail“ öffnet in Outlook eine neue Nachricht mit dem PDF im Anhang, bei mehreren Teilen mit allen. Verschickt wird nichts von allein. Am Mac springt das Standard-Mailprogramm ein, wenn Outlook fehlt. Unter Windows ist das klassische Outlook der sichere Weg. Das neue Outlook lässt sich nicht fernsteuern und bekommt stattdessen eine Entwurfsdatei (`.eml`).

## Gut zu wissen

- Unterschriften sind Bilder, keine Zertifikats-Signaturen.
- Ein Passwort lässt sich nur entfernen, wenn man es kennt.
- Word und Excel: nicht die alten Formate `.doc` und `.xls`. Die Ansicht in PaperSkip ist nachgebaut und kann leicht abweichen, vor allem bei Excel (Diagramme und bedingte Formate fehlen dort). In der gesicherten Word- oder Excel-Datei ist alles da. Wird daraus ein PDF, kurz prüfen.
- Gedruckter Text in PDFs lässt sich nicht ändern, Formularfelder schon.
- Unterschriften und Stempel liegen pro Benutzer in `~/Library/Application Support/PaperSkip` bzw. `%AppData%\PaperSkip`.

## Selbst bauen

Auf einem Mac mit Go, Node und den Xcode-Befehlszeilenwerkzeugen:

```bash
./build.sh
```

Tests (nach dem ersten Bauen):

```bash
npm --prefix frontend test
```

```bash
go test .
```

In `frontend/` ausführen, wenn sich etwas davon ändert:

- `node icon.mjs` erzeugt die Programmsymbole aus `PaperSkip.svg`.
- `node lizenzen.mjs` sammelt die Lizenztexte der Bausteine neu ein.

Für eine neue Version: Abschnitt in `CHANGELOG.md` ergänzen und die Nummer in `wails.json`, `build/darwin/Info.plist` und `build/windows/info.json` anpassen. Ein Test prüft, ob alles zusammenpasst.

## Copyright und Lizenzen

© 2026 Michael Söllner. PaperSkip steht unter der [MIT-Lizenz](LICENSE): Du darfst es nutzen, verändern und weitergeben, solange Copyright und Lizenztext dabeibleiben.

PaperSkip nutzt freie Bausteine, darunter Wails, pdf.js, pdf-lib, docx-preview, JSZip, fontkit, Tabler Icons und mehrere Schriften. Alle Lizenztexte stehen in [frontend/src/lizenzen.txt](frontend/src/lizenzen.txt) und in der App unter Einstellungen → Info.
