package main

import (
	"errors"
	"runtime"

	"github.com/go-ole/go-ole"
	"github.com/go-ole/go-ole/oleutil"
	"golang.org/x/sys/windows"
)

func setupNative(*App)  {}
func setMenu(_, _ bool) {} // Windows zeigt keine Menüleiste

// Unter Windows druckt die Oberfläche selbst, und Apples Geräte gibt es nur am Mac.
func printPDF(string, string) error { return errors.ErrUnsupported }
func wakeDevices()                  {}
func deviceChoices() int            { return 0 }
func showDevices()                  {}
func startSketch() bool             { return false }

func openMail(dir string, paths []string) error {
	if outlookDraft(paths) == nil {
		return nil
	}
	// Das neue Outlook lässt sich nicht fernsteuern, öffnet aber Entwurfsdateien.
	draft, err := draftMail(dir, paths)
	if err != nil {
		return err
	}
	verb, _ := windows.UTF16PtrFromString("open")
	file, err := windows.UTF16PtrFromString(draft)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, verb, file, nil, nil, windows.SW_SHOWNORMAL)
}

// outlookDraft öffnet im klassischen Outlook eine neue Nachricht mit allen Anhängen.
func outlookDraft(paths []string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := ole.CoInitializeEx(0, ole.COINIT_APARTMENTTHREADED); err != nil {
		if code, ok := err.(*ole.OleError); !ok || code.Code() != 1 { // S_FALSE: auf diesem Thread schon geschehen
			return err
		}
	}
	defer ole.CoUninitialize()
	unknown, err := oleutil.CreateObject("Outlook.Application")
	if err != nil {
		return err
	}
	defer unknown.Release()
	app, err := unknown.QueryInterface(ole.IID_IDispatch)
	if err != nil {
		return err
	}
	defer app.Release()
	created, err := oleutil.CallMethod(app, "CreateItem", 0) // olMailItem
	if err != nil {
		return err
	}
	message := created.ToIDispatch()
	defer message.Release()
	list, err := oleutil.GetProperty(message, "Attachments")
	if err != nil {
		return err
	}
	attachments := list.ToIDispatch()
	defer attachments.Release()
	for _, path := range paths {
		if _, err := oleutil.CallMethod(attachments, "Add", path); err != nil {
			return err
		}
	}
	_, err = oleutil.CallMethod(message, "Display", false)
	return err
}
