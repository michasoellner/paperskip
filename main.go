package main

import (
	"embed"
	"log"
	"os"
	"path/filepath"
	"runtime"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	setLanguage(preferredLanguage())
	app := &App{}
	if runtime.GOOS == "windows" { // Doppelklick und „Öffnen mit“, macOS meldet Dateien über OnFileOpen
		for _, path := range os.Args[1:] {
			app.open(path)
		}
	}

	// Browserdaten gehören auf Terminalservern nicht ins wandernde Benutzerprofil.
	cache, err := os.UserCacheDir()
	if err != nil {
		cache = os.TempDir()
	}

	// macOS braucht das Menü für Kopieren und Einsetzen, unter Windows wäre es nur eine leere Leiste.
	var appMenu *menu.Menu
	if runtime.GOOS == "darwin" {
		appMenu = menu.NewMenuFromItems(menu.AppMenu(), app.fileMenu(), menu.EditMenu(), menu.WindowMenu())
	}

	err = wails.Run(&options.App{
		Title:            "PaperSkip",
		Width:            1200,
		Height:           820,
		MinWidth:         760,
		MinHeight:        560,
		AssetServer:      &assetserver.Options{Assets: assets, Handler: app},
		DragAndDrop:      &options.DragAndDrop{EnableFileDrop: true},
		BackgroundColour: options.NewRGB(228, 232, 238),
		OnStartup:        app.startup,
		OnBeforeClose:    app.beforeClose,
		Bind:             []any{app},
		Menu:             appMenu,
		Mac:              &mac.Options{TitleBar: mac.TitleBarHiddenInset(), OnFileOpen: app.open},
		Windows: &windows.Options{
			WebviewUserDataPath: filepath.Join(cache, "PaperSkip"),
			Theme:               windows.SystemDefault,
			Messages: &windows.Messages{
				InstallationRequired: tr("PaperSkip braucht die WebView2-Laufzeit von Microsoft. "),
				UpdateRequired:       tr("Die WebView2-Laufzeit von Microsoft ist zu alt für PaperSkip. "),
				MissingRequirements:  tr("PaperSkip: Es fehlt noch etwas"),
				Webview2NotInstalled: tr("Die WebView2-Laufzeit ist nicht installiert."),
				Error:                tr("PaperSkip: Fehler"),
				FailedToInstall:      tr("Die WebView2-Laufzeit ließ sich nicht installieren. Bitte noch einmal versuchen oder die Administration fragen."),
				PressOKToInstall:     tr("Mit OK wird sie jetzt geladen und installiert. Das dauert einen Moment, ohne dass etwas zu sehen ist."),
				ContactAdmin:         tr("PaperSkip braucht die WebView2-Laufzeit von Microsoft. Bitte die Administration fragen."),
				InvalidFixedWebview2: tr("Die angegebene WebView2-Laufzeit passt nicht."),
				WebView2ProcessCrash: tr("Die Anzeige ist abgestürzt. Bitte PaperSkip neu starten."),
			},
		},
	})
	if err != nil {
		log.Fatal(err)
	}
}
