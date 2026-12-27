package main

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	goruntime "runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/menu/keys"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App stellt der Oberfläche bereit, was ein Browser nicht darf: Dateien schreiben und die Bibliothek ablegen.
type App struct {
	ctx     context.Context
	dirty   atomic.Bool
	mu      sync.Mutex
	granted []string
	waiting []string // vom System übergeben, aber noch nicht bei der Oberfläche
	arrived [][]byte // vom iPhone gekommen, aber noch nicht bei der Oberfläche
	ready   bool     // die Oberfläche hört zu
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	runtime.OnFileDrop(ctx, func(_, _ int, paths []string) {
		runtime.EventsEmit(ctx, "abgelegt", a.grant(paths))
	})
	go cleanOutbox()
}

// Ready ruft die Oberfläche, sobald sie zuhört. Wails' eigenes OnDomReady kommt früher, dann gingen Aufträge aus dem Finder beim Start verloren.
func (a *App) Ready() {
	setupNative(a)
	time.AfterFunc(gather, a.handOver)
}

// fileCommands sind die Einträge im Mac-Menü „Ablage“. Den Befehl führt die Oberfläche aus, siehe commands in main.js.
var fileCommands = []struct {
	label, command string
	key            *keys.Accelerator
}{
	{"Öffnen …", "open", keys.CmdOrCtrl("o")},
	{"Foto oder Scan vom iPhone …", "device", nil},
	{},
	{"Dokument schließen", "close", keys.CmdOrCtrl("w")},
	{"Sichern", "save", keys.CmdOrCtrl("s")},
	{"Sichern unter …", "saveAs", keys.Combo("s", keys.CmdOrCtrlKey, keys.ShiftKey)},
	{"Per E-Mail teilen …", "mail", nil},
	{},
	{"Suchen …", "find", keys.CmdOrCtrl("f")},
	{"Leseansicht|Menü", "read", keys.CmdOrCtrl("l")},
	{"Drucken …", "print", keys.CmdOrCtrl("p")},
}

func (a *App) fileMenu() *menu.MenuItem {
	file := menu.NewMenu()
	for _, c := range fileCommands {
		if c.command == "" {
			file.AddSeparator()
			continue
		}
		item := file.AddText(tr(c.label), c.key, func(*menu.CallbackData) { runtime.EventsEmit(a.ctx, "befehl", c.command) })
		item.Disabled = true // bis sich die Oberfläche mit SetMenu meldet
	}
	return menu.SubMenu(tr("Ablage"), file)
}

// SetMenu schaltet im Menü „Ablage“ das Öffnen und die Befehle für ein geöffnetes Dokument frei.
func (a *App) SetMenu(open, document bool) { setMenu(open, document) }

// SetDirty merkt, ob es ungesicherte Änderungen gibt.
func (a *App) SetDirty(dirty bool) { a.dirty.Store(dirty) }

func (a *App) beforeClose(ctx context.Context) (prevent bool) {
	if !a.dirty.Load() {
		return false
	}
	quit, stay := tr("Ohne Sichern beenden"), tr("Abbrechen")
	if goruntime.GOOS == "windows" { // zeigt immer Ja/Nein und kennt nur diese Namen
		quit, stay = "Yes", "No"
	}
	answer, err := runtime.MessageDialog(ctx, runtime.MessageDialogOptions{
		Type:          runtime.QuestionDialog,
		Title:         tr("PaperSkip beenden?"),
		Message:       tr("Deine Änderungen sind noch nicht gesichert. Trotzdem beenden?"),
		Buttons:       []string{quit, stay},
		DefaultButton: stay,
		CancelButton:  stay,
	})
	return err != nil || answer != quit
}

var formats = map[string]string{
	".pdf": "PDF-Dokument", ".docx": "Word-Dokument", ".docm": "Word-Dokument mit Makros", ".xlsx": "Excel-Mappe", ".xlsm": "Excel-Mappe mit Makros",
}

// SaveFile fragt nach dem Speicherort und schreibt eine neue Datei. Leerer Pfad heißt: abgebrochen.
// shortcut: Gesicherte Dateien kommen als Base64 über die Wails-Brücke, ab einigen hundert MB wird das träge.
func (a *App) SaveFile(name, dir, ext, data string) (File, error) {
	if formats[ext] == "" {
		return File{}, errors.New(tr("Dieses Dateiformat schreibt PaperSkip nicht."))
	}
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		DefaultDirectory: dir,
		DefaultFilename:  cleanName(name) + ext,
		Filters:          []runtime.FileFilter{{DisplayName: tr(formats[ext]) + " (*" + ext + ")", Pattern: "*" + ext}},
	})
	if err != nil || path == "" {
		return File{}, err
	}
	if strings.EqualFold(filepath.Ext(path), ext) {
		err = writeFile(path, data)
	} else {
		path, err = writeNew(filepath.Dir(path), filepath.Base(path), ext, data) // nach diesem Namen hat der Dialog nicht gefragt
	}
	if err != nil {
		return File{}, err
	}
	return a.grant([]string{path})[0], nil
}

// PickFolder fragt nach einem Ordner für mehrere Teile.
func (a *App) PickFolder() (string, error) {
	return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{Title: tr("Ordner für die Teile wählen")})
}

// WriteInto legt ein PDF in den Ordner und überschreibt dabei nie eine vorhandene Datei.
func (a *App) WriteInto(dir, name, data string) (string, error) {
	return writeNew(dir, name, ".pdf", data)
}

func writeNew(dir, name, ext, data string) (string, error) {
	base := cleanName(name)
	path := filepath.Join(dir, base+ext)
	for n := 2; ; n++ {
		if _, err := os.Lstat(path); errors.Is(err, os.ErrNotExist) {
			return path, writeFile(path, data)
		} else if err != nil {
			return "", err
		}
		path = filepath.Join(dir, fmt.Sprintf("%s (%d)%s", base, n, ext))
	}
}

// writeFile schreibt erst daneben und benennt dann um, damit bei einem Abbruch keine halbe Datei zurückbleibt.
func writeFile(path, data string) error {
	content, err := base64.StdEncoding.DecodeString(data)
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".paperskip-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(content)
	if err = errors.Join(err, tmp.Sync(), tmp.Close()); err != nil {
		return err
	}
	if err = os.Chmod(tmp.Name(), 0o644); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

func cleanName(name string) string {
	name = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune(`<>:"/\|?*`, r) {
			return '-'
		}
		return r
	}, name)
	name = strings.Trim(name, " .")
	if name == "" {
		return tr("Dokument")
	}
	return name
}

const libraryFile = "bibliothek.json"

func configPath(name string) (string, error) {
	dir, err := os.UserConfigDir()
	return filepath.Join(dir, "PaperSkip", name), err
}

// writeConfig schreibt nur für den eigenen Benutzer lesbar, es geht um Unterschriften und Dateinamen.
func writeConfig(name string, content []byte) error {
	path, err := configPath(name)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(path+".neu", content, 0o600); err != nil {
		return err
	}
	return os.Rename(path+".neu", path)
}

// LoadLibrary liefert die hinterlegten Unterschriften und Stempel, leer beim ersten Start.
func (a *App) LoadLibrary() (string, error) {
	path, err := configPath(libraryFile)
	if err != nil {
		return "", err
	}
	content, err := os.ReadFile(path)
	for _, name := range []string{"Paperstack", "Kniff"} { // unter früheren Programmnamen angelegt, gesichert wird nur noch im neuen Ordner
		if errors.Is(err, os.ErrNotExist) {
			content, err = os.ReadFile(filepath.Join(filepath.Dir(path), "..", name, libraryFile))
		}
	}
	if errors.Is(err, os.ErrNotExist) {
		return "", nil
	}
	return string(content), err
}

// SaveLibrary ersetzt die hinterlegten Unterschriften und Stempel.
func (a *App) SaveLibrary(content string) error { return writeConfig(libraryFile, []byte(content)) }
