package main

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework Cocoa -framework ImageIO -framework Quartz -framework UniformTypeIdentifiers
#include "native_darwin.h"
*/
import "C"

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"strings"
	"unsafe"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

var signedApp *App

func setupNative(a *App) {
	signedApp = a
	C.setupNative()
}

func setMenu(open, document bool) { C.setMenu(C.bool(open), C.bool(document)) }

func preferredLanguage() string {
	name := C.preferredLanguage()
	defer C.free(unsafe.Pointer(name))
	return C.GoString(name)
}

func nameMenus(language string, words map[string]string) {
	content, _ := json.Marshal(words)
	name, list := C.CString(language), C.CString(string(content))
	defer C.free(unsafe.Pointer(name))
	defer C.free(unsafe.Pointer(list))
	C.nameMenus(name, list)
}

func wakeDevices() { C.wakeDevices() }
func offerDevices(sketch bool) int {
	title := C.CString(tr("Unterschrift hinzufügen"))
	defer C.free(unsafe.Pointer(title))
	return int(C.offerDevices(C.bool(sketch), title))
}

func isDefault() bool { return bool(C.isDefault()) }

func buttonsRight() bool { return bool(C.buttonsRight()) }

func makeDefault() error {
	// Vom Abbild oder frisch aus „Downloads“ gestartet liegt die App an einem Ort, den es später nicht mehr gibt.
	if exe, _ := os.Executable(); strings.HasPrefix(exe, "/Volumes/") || strings.Contains(exe, "/AppTranslocation/") {
		return errors.New(tr("Zieh PaperSkip zuerst in den Ordner „Programme“ und starte es von dort."))
	}
	if !C.makeDefault() {
		return errors.New(tr("macOS hat die Änderung nicht übernommen."))
	}
	return nil
}

//export signatureArrived
func signatureArrived(png *C.char) {
	image := C.GoString(png)
	go runtime.EventsEmit(signedApp.ctx, "unterschrift", image) // Vom Hauptthread aus gibt Wails den Text doppelt frei und stürzt ab.
}

//export pagesArrived
func pagesArrived(list *C.char, scan C.bool) {
	pages := signedApp.receive(strings.Split(C.GoString(list), "\n"), bool(scan))
	go runtime.EventsEmit(signedApp.ctx, "seiten", pages)
}

//export settingsRequested
func settingsRequested() { go runtime.EventsEmit(signedApp.ctx, "befehl", "settings") }

//export signRequested
func signRequested(paths *C.char) {
	files := signedApp.grant(strings.Split(C.GoString(paths), "\n"))
	go runtime.EventsEmit(signedApp.ctx, "unterschreiben", files)
}

func printPDF(name, data string) error {
	content, err := base64.StdEncoding.DecodeString(data)
	if err != nil {
		return err
	}
	title := C.CString(name)
	defer C.free(unsafe.Pointer(title))
	bytes := C.CBytes(content)
	defer C.free(bytes)
	if !C.printPDF(bytes, C.int(len(content)), title) {
		return errors.New(tr("macOS konnte das PDF nicht lesen."))
	}
	return nil
}

// openMail übergibt die Dateien Outlook, als hätte man sie auf sein Symbol im Dock gezogen. Ohne Outlook übernimmt das Standardprogramm.
func openMail(_ string, paths []string) error {
	if exec.Command("open", append([]string{"-b", "com.microsoft.Outlook"}, paths...)...).Run() == nil {
		return nil
	}
	list := C.CString(strings.Join(paths, "\n"))
	defer C.free(unsafe.Pointer(list))
	C.composeMail(list)
	return nil
}
