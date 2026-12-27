package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
	"sync/atomic"
)

//go:embed frontend/src/sprachen/en.json
var english []byte

// words sind die Wortlisten der Oberfläche, die deutschen Texte sind der Schlüssel. Jede weitere Sprache ist hier eine Zeile, dazu eine in sprache.js.
var words = map[string]map[string]string{"de": {}, "en": wordList(english)}

func wordList(content []byte) map[string]string {
	list := map[string]string{}
	if err := json.Unmarshal(content, &list); err != nil {
		panic(err)
	}
	return list
}

// Bis sich die Oberfläche meldet, gilt die Sprache des Systems. Das betrifft das erste Bild der Menüleiste und die Meldungen zu WebView2.
var language atomic.Value

func setLanguage(name string) {
	name, _, _ = strings.Cut(strings.ToLower(name), "-")
	if words[name] == nil {
		name = "en"
	}
	language.Store(name)
}

// tr liefert den Text in der eingestellten Sprache. {0} und {1} sind Plätze für Werte.
func tr(key string, values ...any) string {
	now, _ := language.Load().(string)
	text := wordIn(now, key)
	for i, value := range values {
		text = strings.ReplaceAll(text, fmt.Sprintf("{%d}", i), fmt.Sprint(value))
	}
	return text
}

func wordIn(name, key string) string {
	if word, ok := words[name][key]; ok {
		return word
	}
	key, _, _ = strings.Cut(key, "|") // dahinter steht nur, was gemeint ist
	return key
}

// SetLanguage nimmt die Sprache der Oberfläche für Menü, Dialoge und Meldungen.
func (a *App) SetLanguage(name string) {
	setLanguage(name)
	nameMenus(language.Load().(string), menuWords())
}

// standardMenu sind die Einträge, die Wails nur auf Englisch anlegt.
var standardMenu = map[string]string{
	"Hide PaperSkip": "PaperSkip ausblenden", "Hide Others": "Andere ausblenden", "Show All": "Alle einblenden", "Quit PaperSkip": "PaperSkip beenden",
	"Edit": "Bearbeiten", "Undo": "Widerrufen", "Redo": "Wiederholen", "Cut": "Ausschneiden", "Copy": "Kopieren", "Paste": "Einsetzen",
	"Paste and Match Style": "Einsetzen und Stil anpassen", "Delete": "Löschen", "Select All": "Alles auswählen",
	"Speech": "Sprachausgabe", "Start Speaking": "Sprachausgabe starten", "Stop Speaking": "Sprachausgabe stoppen",
	"Window": "Fenster", "Minimize": "Im Dock ablegen", "Zoom": "Zoomen", "Full Screen": "Vollbild",
}

// menuWords sagt zu jedem Menütitel in jeder Sprache, wie er jetzt heißen soll. So lässt sich das Menü beliebig oft umstellen.
func menuWords() map[string]string {
	list := map[string]string{}
	add := func(key string) {
		for name := range words {
			list[wordIn(name, key)] = tr(key)
		}
	}
	for title, key := range standardMenu {
		add(key)
		list[title] = tr(key)
	}
	for _, c := range fileCommands {
		add(c.label)
	}
	for _, key := range []string{"Ablage", "Einstellungen …", "Vom iPhone oder iPad"} {
		add(key)
	}
	delete(list, "")
	return list
}
