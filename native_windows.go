package main

import (
	"errors"
	"os"
	"runtime"

	"github.com/go-ole/go-ole"
	"github.com/go-ole/go-ole/oleutil"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

func setupNative(*App)                    {}
func setMenu(_, _ bool)                   {} // Windows zeigt keine Menüleiste
func nameMenus(string, map[string]string) {}

func preferredLanguage() string {
	if names, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME); err == nil && len(names) > 0 {
		return names[0]
	}
	return "en"
}

// Unter Windows druckt die Oberfläche selbst, und Apples Geräte gibt es nur am Mac.
func printPDF(string, string) error { return errors.ErrUnsupported }
func wakeDevices()                  {}
func offerDevices(bool) int         { return 0 }

func isDefault() bool { return false }

func buttonsRight() bool { return false }

// registration meldet PaperSkip für den angemeldeten Benutzer als Programm für PDFs an: {Schlüssel, Name, Wert}. Es gibt keine Installation, die das täte.
func registration(exe string) [][3]string {
	return [][3]string{
		{`Software\Classes\PaperSkip.pdf`, "", tr("PDF-Dokument")},
		{`Software\Classes\PaperSkip.pdf\DefaultIcon`, "", `"` + exe + `",0`},
		{`Software\Classes\PaperSkip.pdf\shell\open\command`, "", `"` + exe + `" "%1"`},
		{`Software\Classes\.pdf\OpenWithProgids`, "PaperSkip.pdf", ""},
		{`Software\PaperSkip\Capabilities`, "ApplicationName", "PaperSkip"},
		{`Software\PaperSkip\Capabilities`, "ApplicationDescription", tr("PDFs lesen, ausfüllen und unterschreiben")},
		{`Software\PaperSkip\Capabilities\FileAssociations`, ".pdf", "PaperSkip.pdf"},
		{`Software\RegisteredApplications`, "PaperSkip", `Software\PaperSkip\Capabilities`},
	}
}

func makeDefault() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	for _, entry := range registration(exe) {
		key, _, err := registry.CreateKey(registry.CURRENT_USER, entry[0], registry.SET_VALUE)
		if err != nil {
			return err
		}
		if err = errors.Join(key.SetStringValue(entry[1], entry[2]), key.Close()); err != nil {
			return err
		}
	}
	const changed = 0x08000000 // SHCNE_ASSOCCHANGED: „Öffnen mit“ kennt PaperSkip damit sofort
	windows.NewLazySystemDLL("shell32.dll").NewProc("SHChangeNotify").Call(changed, 0, 0, 0)
	page := "ms-settings:defaultapps"
	if windows.RtlGetVersion().BuildNumber >= 22000 { // erst Windows 11 springt gleich zum Programm
		page += "?registeredAppUser=PaperSkip"
	}
	return shellOpen(page)
}

func shellOpen(target string) error {
	verb, _ := windows.UTF16PtrFromString("open")
	file, err := windows.UTF16PtrFromString(target)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, verb, file, nil, nil, windows.SW_SHOWNORMAL)
}

func openMail(dir string, paths []string) error {
	if outlookDraft(paths) == nil {
		return nil
	}
	// Das neue Outlook lässt sich nicht fernsteuern, öffnet aber Entwurfsdateien.
	draft, err := draftMail(dir, paths)
	if err != nil {
		return err
	}
	return shellOpen(draft)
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
