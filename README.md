<img src="PaperSkip.svg" width="112" alt="">

# PaperSkip

*Keep it simple. Skip the paper*

**Version 1.5.** Ein kleines PDF-Programm für macOS und Windows. PDFs lesen und durchsuchen, Seiten ordnen, trennen, ausfüllbar machen, beschriften, stempeln, unterschreiben, sichern, drucken, verschicken. Alles bleibt auf dem Computer.

## Stand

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

PaperSkip beginnt mit einer kurzen Einführung in sieben Schritten. Wer sie überspringt, findet sie in den Einstellungen unter „FAQ“ wieder, zusammen mit Antworten auf häufige Fragen. Darunter stehen die Änderungen und unter „Info“ Version, Copyright und Lizenzen.

## PDFs öffnen und lesen

Über die Leiste unten rechts blättert, sucht und vergrößert man. Die Seitenzahl darin ist ein Feld: Zahl eintippen, Enter, und die Seite ist da. „Breite anpassen“ macht die Seite so breit wie das Fenster.

- **Suchen:** ⌘F oder Strg+F. Enter springt zum nächsten Treffer, Umschalt+Enter zurück, Esc schließt. Groß- und Kleinschreibung ist egal, „strasse“ findet auch „Straße“.
- **Kopieren:** mit der Maus über den Text ziehen, dann ⌘C oder Strg+C. ⌘A oder Strg+A markiert die ganze Seite.
- **Inhaltsverzeichnis:** Bringt das PDF eines mit, steht ganz links in der Leiste ein Knopf dafür. Die Einträge führen zur Stelle, der aktuelle Abschnitt ist markiert.
- **Leseansicht:** ⌘L oder Strg+L zeigt nur noch die Seite, im Vollbild und ohne Leisten. Pfeiltasten blättern, Esc beendet.
- **Links** im PDF lassen sich anklicken. Webadressen öffnen sich im Browser, der Mauszeiger zeigt vorher das Ziel.

Eingescannte Seiten sind Bilder. Darin findet die Suche nichts, und es gibt nichts zu kopieren.

**Zuletzt geöffnet:** Die Startseite zeigt die letzten fünf Dateien. PaperSkip merkt sich dafür nur Name und Ort, auf diesem Computer. In den Einstellungen unter „Öffnen“ lässt sich das abschalten, die Liste ist dann gelöscht.

**Per Doppelklick:** In den Einstellungen unter „Öffnen“ steht „Als Standardprogramm festlegen“. Unter Windows trägt sich PaperSkip damit ein und öffnet die Windows-Einstellungen, dort wählt man es für `.pdf` aus. Die `PaperSkip.exe` muss danach an ihrem Platz bleiben. Auf dem Mac gibt es immer ein Fenster: Ist schon ein Dokument offen, fragt PaperSkip immer, bevor ein neues es ersetzt, auch wenn alles gesichert ist. Unter Windows bekommt jede Datei ihr eigenes Fenster.

**Geschützte PDFs:** Ist ein PDF gegen Änderungen geschützt, öffnet PaperSkip es ohne Passwort zum Lesen. Erst „Bearbeiten …“ fragt nach dem Besitzer-Passwort. Ist auch Kopieren oder Drucken gesperrt, hält sich PaperSkip daran.

## Ausfüllen und unterschreiben

Unterschriften, Text und Stempel liegen rechts im Schreibzeug: anklicken, dann auf die Stelle im Dokument klicken. Danach lässt sich alles ziehen, vergrößern und löschen.

**Eigene Stempel** entstehen in den Einstellungen unter „Stempel“, aus Text in vier Farben, auf Wunsch mit Tagesdatum, oder aus einem Bild (PNG, JPEG). Dort lassen sie sich auch löschen. Im Schreibzeug liegen nur die angelegten.

## Formulare einrichten

„Ausfüllbar machen“ macht aus einem PDF ein Formular. „Felder erkennen“ findet gedruckte Linien, Kästen und Tabellen von selbst, alles andere zieht man auf. Das geht auch mit Formularen aus anderen Programmen.

- **Aufräumen:** „Alles aufräumen“ macht gleich, was fast gleich ist: Kanten, Breiten, Höhen, Abstände und Schrift. Kurze Felder wie die Postleitzahl bleiben kurz, Felder auf gedruckten Linien und in Kästen bleiben dort.
- **Mehrere auf einmal:** auf einer freien Stelle der Seite einen Rahmen um die Felder ziehen oder sie mit Umschalt anklicken. Schrift, Größe, Breite, Höhe und „Ausrichten“ gelten dann für alle markierten. Ist nichts markiert, gelten sie für das ganze Dokument. Mit der Tastatur: Tabulatortaste zum Feld, Leertaste markiert es dazu.
- **Reihenfolge:** Jedes Feld zeigt seine Nummer, eine Linie den Weg der Tabulatortaste. „Zeile für Zeile“ und „Spalte für Spalte“ sortieren von selbst. Oder man klickt die Felder der Reihe nach an.

## Zwei Gestaltungen zur Wahl

Das Zahnrad oben rechts (⌘ , oder Strg+,) öffnet die Einstellungen. Dort wechselt man jederzeit, auch mit offenem Dokument:

- **Klemmbrett** (voreingestellt): Eine Seite liegt fest vor dir, die übrigen links daneben, die Werkzeuge rechts. So ist PaperSkip in dieser Anleitung beschrieben.
- **Karussell:** Die Seiten liegen auf einem großen Rad. Man dreht es mit Mausrad oder Trackpad, zieht daran oder klickt auf die Nachbarseite. Die Werkzeuge schweben darunter.

Beide können dasselbe und haben dieselbe Startseite. Sie zeigt beim Herunterrollen jede Funktion in einer eigenen Szene. Wer im System „Bewegung reduzieren“ eingeschaltet hat, sieht alles ohne Animationen.

## Sichern

Beim ersten Sichern fragt PaperSkip einmal, ob es die geöffnete Datei überschreiben oder eine neue anlegen soll. Danach geht jedes Sichern ohne Frage in dieselbe Datei. Der Pfeil neben „Sichern“ (oder ⇧⌘S / Strg+Umschalt+S) fragt wieder. Auf dem Mac stehen alle Befehle mit ihren Kürzeln im Menü „Ablage“. Hat ein anderes Programm die Datei inzwischen geändert, warnt PaperSkip vor dem Überschreiben.

## Text auf die Seite schreiben

„Text schreiben“ anklicken, auf die Stelle klicken, losschreiben, zum Beispiel Ort und Datum neben der Unterschrift. Klickt man auf eine Linie, steht der Text auf der Linie. Das Feld wächst mit dem Text, Enter beendet, Umschalt+Enter beginnt eine neue Zeile. Danach lässt sich der Text ziehen. Ein Klick wählt ihn aus, ein weiterer öffnet ihn zum Ändern.

Die kleine Leiste am Text steht schon beim Schreiben da: Das kleine und das große A ändern die Größe, F, K und U machen ihn fett, kursiv und unterstrichen (auch mit ⌘ oder Strg und B, I, U). Das gilt immer für den ganzen Text im Feld. Der nächste neue Text beginnt genauso.

Nach dem Sichern und erneuten Öffnen gehört der Text fest zur Seite.

## Word- und Excel-Dateien unterschreiben

`.docx`, `.docm`, `.xlsx` und `.xlsm` öffnen, unterschreiben, stempeln oder beschriften, „Sichern“. Die Datei bleibt eine Word- oder Excel-Datei: PaperSkip setzt Unterschrift, Stempel und Text nur als Bild hinein, alles andere bleibt unverändert. Wer mehr ändert (Formularfelder, Seiten entfernen, Passwort), bekommt ein PDF. Auch Drucken und E-Mail arbeiten mit dem PDF.

Die Datei vorher in Word oder Excel schließen, sonst überschreibt das spätere Sichern dort die Unterschrift.

Hat eine Excel-Tabelle einen festen Druckbereich, druckt Excel nur, was darin liegt, auch bei Unterschriften und Text.

## Direkt aus dem Finder unterschreiben (nur Mac)

Rechtsklick auf eine PDF-, Word- oder Excel-Datei → „Mit PaperSkip unterschreiben“. Auf dem iPhone oder iPad geht gleich die Zeichenfläche auf, bei mehreren Geräten kommt vorher die Auswahl.

Der Eintrag ist da, sobald PaperSkip einmal gestartet wurde. Sind viele solcher Einträge installiert, sammelt der Finder sie unter „Dienste“. Ausblenden lässt er sich unter Systemeinstellungen → Tastatur → Tastaturkurzbefehle → Dienste.

## Auf iPhone oder iPad unterschreiben (nur Mac)

„Neu auf dem iPhone“ → auf dem Gerät unterschreiben → „Fertig“. Bei mehreren Geräten kommt vorher die Auswahl. Danach hängt die Unterschrift am Mauszeiger und wird mit einem Klick gesetzt.

Die Unterschrift bleibt da, bis PaperSkip beendet wird. Auf die Festplatte kommt sie erst mit „Dauerhaft speichern“, sie kann ja von jemand anderem sein.

Das iPhone quer halten, mit der Kamera links. Apple liefert die Zeichnung immer hochkant, PaperSkip stellt sie dann von selbst waagerecht. Steht sie doch einmal falsch, hilft „Drehen“: Unterschrift anklicken, der Knopf steht in der kleinen Leiste daran.

Das übernimmt macOS selbst, auf dem Gerät ist keine App nötig. Es zeigt nur Geräte, die mit demselben Apple Account angemeldet, entsperrt und in der Nähe sind. WLAN, Bluetooth und Handoff müssen auf beiden Seiten an sein. Windows kennt diese Funktion nicht.

## Fotos und Scans vom iPhone oder iPad (nur Mac)

„Vom iPhone“ steht auf der Startseite und überall dort, wo man Dateien anfügt → Gerät und „Foto aufnehmen“ oder „Dokumente scannen“ wählen → auf dem Gerät aufnehmen. Die Aufnahmen kommen als neue Seiten ans Ende. Ein Foto wird eine A4-Seite, hoch oder quer wie das Bild. Ein Scan bringt alle Seiten auf einmal mit und füllt von selbst das A4-Blatt. Für die Geräte gilt dasselbe wie beim Unterschreiben.

## Fotos als Seiten öffnen

Fotos öffnen sich wie PDFs: ins Fenster ziehen oder über „Dateien auswählen“. Jedes wird eine A4-Seite, hoch oder quer wie das Bild. Gesichert wird ein neues PDF, das Foto selbst bleibt unverändert.

JPG, PNG, WebP, AVIF, GIF und BMP gehen auf beiden Systemen. HEIC liest nur der Mac, unter Windows das Foto vorher als JPG sichern. JXL braucht macOS 14 oder neuer, unter Windows kommt es auf die WebView2-Laufzeit an. Kann der Computer ein Format nicht lesen, sagt PaperSkip das.

## Scan auf ganzes A4 bringen

Liegt auf der Seite ein Scan oder Foto, gibt es den Knopf „Auf A4“. „Ganzes A4“ füllt das Blatt mit einem Klick, „Alle Scans“ macht das im ganzen Dokument. Oder du ziehst Ecken und Kanten selbst: Am Blattrand rasten sie ein, weiter gezogen schneiden sie ab, etwa dunkle Ränder. Weicht die Form deutlich von A4 ab, bleibt der Scan bei „Ganzes A4“ unverzerrt und behält einen Rand.

Abgeschnittenes ist nicht mehr zu sehen, steckt aber weiter in der Datei.

## Drucken und E-Mail

„E-Mail“ öffnet in Outlook eine neue Nachricht mit dem PDF im Anhang, bei mehreren Teilen mit allen. Verschickt wird nichts von allein. Am Mac springt das Standard-Mailprogramm ein, wenn Outlook fehlt. Unter Windows ist das klassische Outlook der sichere Weg. Das neue Outlook lässt sich nicht fernsteuern und bekommt stattdessen eine Entwurfsdatei (`.eml`).

## Gut zu wissen

- Unterschriften sind Bilder, keine Zertifikats-Signaturen.
- Ein Passwort lässt sich nur entfernen, wenn man es kennt.
- Word und Excel: nicht die alten Formate `.doc` und `.xls`. Die Ansicht in PaperSkip ist nachgebaut und kann leicht abweichen, vor allem bei Excel (Diagramme und bedingte Formate fehlen dort). In der gesicherten Word- oder Excel-Datei ist alles da. Wird daraus ein PDF, kurz prüfen.
- Gedruckter Text in PDFs lässt sich nicht ändern, Formularfelder schon.
- Unterschriften, Stempel und die Liste der letzten Dateien liegen pro Benutzer in `~/Library/Application Support/PaperSkip` bzw. `%AppData%\PaperSkip`.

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
