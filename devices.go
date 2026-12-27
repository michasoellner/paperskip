package main

import (
	"errors"
	"time"
)

// SignOnDevice zeigt Apples Auswahl der iPhones und iPads, die mit demselben Apple Account in der Nähe sind.
// Mit direct geht bei nur einem Gerät dort sofort die Zeichenfläche auf, dann ist die Antwort true.
// Die Zeichnung kommt später als Ereignis „unterschrift“.
func (a *App) SignOnDevice(direct bool) (bool, error) {
	wakeDevices()
	for range 20 { // macOS sucht im Hintergrund, der erste Blick ist oft noch leer
		if deviceChoices() > 0 {
			if direct && startSketch() {
				return true, nil
			}
			showDevices()
			return false, nil
		}
		time.Sleep(250 * time.Millisecond)
	}
	return false, errors.New("kein Gerät")
}

// Print zeigt den Druckdialog des Systems.
func (a *App) Print(name, data string) error { return printPDF(name, data) }
