package main

import (
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// File ist eine Datei, die der Benutzer selbst ausgewählt oder abgelegt hat.
type File struct {
	Name  string `json:"name"`
	Path  string `json:"path"`
	Stamp string `json:"stamp"` // Änderungsstand, erkennt Änderungen durch andere Programme
	URL   string `json:"url"`
}

// OpenFiles fragt nach Dateien. Eine leere Liste heißt: abgebrochen.
func (a *App) OpenFiles() ([]File, error) {
	paths, err := runtime.OpenMultipleFilesDialog(a.ctx, runtime.OpenDialogOptions{
		Title:   tr("Dateien öffnen"),
		Filters: []runtime.FileFilter{{DisplayName: tr("PDF, Word, Excel und Fotos"), Pattern: "*.pdf;*.docx;*.docm;*.doc;*.xlsx;*.xlsm;*.xls;*.jpg;*.jpeg;*.jfif;*.png;*.webp;*.avif;*.heic;*.heif;*.jxl;*.gif;*.bmp"}},
	})
	return a.grant(paths), err
}

const gather = 200 * time.Millisecond

// open nimmt eine Datei an, die per Doppelklick oder „Öffnen mit“ kommt. macOS meldet mehrere einzeln, sie sollen zusammen ankommen.
func (a *App) open(path string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.waiting = append(a.waiting, path)
	if a.ready && len(a.waiting) == 1 {
		time.AfterFunc(gather, a.handOver)
	}
}

// collect liefert, was seit dem letzten Mal gekommen ist.
func (a *App) collect() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	paths := a.waiting
	a.waiting, a.ready = nil, true
	return paths
}

func (a *App) handOver() {
	if paths := a.collect(); len(paths) > 0 {
		runtime.WindowUnminimise(a.ctx)
		runtime.EventsEmit(a.ctx, "geoeffnet", a.grant(paths))
	}
}

// IsDefault meldet, ob PDFs per Doppelklick schon in PaperSkip aufgehen. Unter Windows immer false, dort zeigen es die Einstellungen von Windows.
func (a *App) IsDefault() bool { return isDefault() }

// ButtonsRight meldet, ob macOS die Fensterknöpfe rechts zeigt, wie auf einem arabisch eingestellten Mac.
func (a *App) ButtonsRight() bool { return buttonsRight() }

// MakeDefault macht PaperSkip zum Standardprogramm für PDFs. Unter Windows entscheidet das der Benutzer in den Einstellungen, die dafür aufgehen.
func (a *App) MakeDefault() error { return makeDefault() }

// grant gibt Dateien frei: Nur sie darf die Oberfläche lesen und überschreiben.
func (a *App) grant(paths []string) []File {
	a.mu.Lock()
	defer a.mu.Unlock()
	files := []File{}
	for _, path := range paths {
		if info, err := os.Stat(path); err != nil || info.IsDir() {
			continue
		}
		files = append(files, File{Name: filepath.Base(path), Path: path, Stamp: stampOf(path), URL: "/datei/" + strconv.Itoa(len(a.granted))})
		a.granted = append(a.granted, path)
	}
	return files
}

func (a *App) isGranted(path string) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, known := range a.granted {
		if known == path {
			return true
		}
	}
	return false
}

// ServeHTTP liefert den Inhalt freigegebener Dateien, das spart den Umweg über Base64.
func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, arrivedAt) {
		a.serveArrived(w, r.URL.Path)
		return
	}
	id, err := strconv.Atoi(strings.TrimPrefix(r.URL.Path, "/datei/"))
	a.mu.Lock()
	path := ""
	if err == nil && id >= 0 && id < len(a.granted) {
		path = a.granted[id]
	}
	a.mu.Unlock()
	content, err := os.ReadFile(path)
	if err != nil {
		http.Error(w, "nicht gefunden", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Write(content)
}

func stampOf(path string) string {
	info, err := os.Stat(path)
	if err != nil {
		return ""
	}
	return fmt.Sprintf("%d/%d", info.ModTime().UnixNano(), info.Size())
}

// Overwrite ersetzt den Inhalt einer freigegebenen Datei und liefert ihren neuen Stand.
// Leerer Stand als Antwort: Die Datei wurde inzwischen woanders geändert, nichts ist geschrieben. Leerer Stand als Eingabe überschreibt trotzdem.
func (a *App) Overwrite(path, stamp, data string) (string, error) {
	if !a.isGranted(path) {
		return "", errors.New(tr("Diese Datei wurde nicht mit PaperSkip geöffnet."))
	}
	content, err := base64.StdEncoding.DecodeString(data)
	if err != nil {
		return "", err
	}
	if stamp != "" && stamp != stampOf(path) {
		return "", nil
	}
	// In die Datei hinein statt umbenennen: So bleiben Rechte, Tags und Verweise. Bis das geklappt hat, liegt die neue Fassung vollständig daneben.
	spare, err := writeSpare(filepath.Dir(path), filepath.Ext(path), content)
	if err != nil {
		return "", err
	}
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE, 0o644)
	if err != nil {
		os.Remove(spare)
		if errors.Is(err, os.ErrPermission) {
			return "", errors.New(tr("Die Datei ist schreibgeschützt. Mit „Neue Datei“ geht es trotzdem."))
		}
		return "", fmt.Errorf("%s (%w)", tr("Ist die Datei noch in einem anderen Programm offen?"), err)
	}
	_, err = f.Write(content)
	if err = errors.Join(err, f.Truncate(int64(len(content))), f.Sync(), f.Close()); err != nil {
		return "", fmt.Errorf("%s (%w)", tr("Die neue Fassung liegt vollständig unter {0}", spare), err)
	}
	os.Remove(spare)
	return stampOf(path), nil
}

func writeSpare(dir, ext string, content []byte) (string, error) {
	tmp, err := os.CreateTemp(dir, ".paperskip-*"+ext)
	if errors.Is(err, os.ErrPermission) { // Ordner gesperrt, Datei vielleicht nicht
		tmp, err = os.CreateTemp("", "paperskip-*"+ext)
	}
	if err != nil {
		return "", err
	}
	_, err = tmp.Write(content)
	if err = errors.Join(err, tmp.Sync(), tmp.Close()); err != nil {
		os.Remove(tmp.Name())
		return "", err
	}
	return tmp.Name(), nil
}
