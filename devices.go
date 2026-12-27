package main

import (
	"encoding/base64"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// FromDevice holt etwas vom iPhone oder iPad, das mit demselben Apple Account in der Nähe ist: mit sketch eine gezeichnete Unterschrift, sonst Foto oder Scan.
// Die Antwort true heißt: Auf dem einzigen Gerät geht es schon los. Sonst zeigt PaperSkip eine Auswahl am Mauszeiger.
// Was dort entsteht, kommt später als Ereignis „unterschrift“ oder „seiten“.
func (a *App) FromDevice(sketch bool) (bool, error) {
	wakeDevices()
	for range 20 { // macOS sucht im Hintergrund, der erste Blick ist oft noch leer
		if answer := offerDevices(sketch); answer > 0 {
			return answer == 1, nil
		}
		time.Sleep(250 * time.Millisecond)
	}
	return false, errors.New("kein Gerät")
}

// Page ist ein Foto oder ein Scan vom iPhone. Es gibt dazu keine Datei, sie liegt nur im Speicher.
type Page struct {
	Scan bool   `json:"scan"` // PDF, sonst ein Foto als JPEG
	URL  string `json:"url"`
}

const arrivedAt = "/vomgeraet/"

func (a *App) receive(list []string, scan bool) []Page {
	a.mu.Lock()
	defer a.mu.Unlock()
	pages := []Page{}
	for _, data := range list {
		content, err := base64.StdEncoding.DecodeString(data)
		if err != nil {
			continue
		}
		pages = append(pages, Page{Scan: scan, URL: arrivedAt + strconv.Itoa(len(a.arrived))})
		a.arrived = append(a.arrived, content)
	}
	return pages
}

// serveArrived liefert eine Seite vom iPhone genau einmal, danach ist sie aus dem Speicher.
func (a *App) serveArrived(w http.ResponseWriter, path string) {
	id, err := strconv.Atoi(strings.TrimPrefix(path, arrivedAt))
	a.mu.Lock()
	defer a.mu.Unlock()
	if err != nil || id < 0 || id >= len(a.arrived) || a.arrived[id] == nil {
		http.Error(w, "nicht gefunden", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Write(a.arrived[id])
	a.arrived[id] = nil
}

// Print zeigt den Druckdialog des Systems.
func (a *App) Print(name, data string) error { return printPDF(name, data) }
