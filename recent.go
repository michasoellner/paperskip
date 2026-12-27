package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"slices"
)

const recentFile, recentMax = "zuletzt.json", 5

func recentPaths() []string {
	paths := []string{}
	if file, err := configPath(recentFile); err == nil {
		if content, err := os.ReadFile(file); err == nil {
			json.Unmarshal(content, &paths) // beschädigt heißt leer, mehr als Komfort geht dabei nicht verloren
		}
	}
	return paths
}

// Recent nennt die zuletzt geöffneten Dateien. Ob es sie noch gibt, zeigt sich erst beim Öffnen: Nachsehen hielte bei getrennten Netzlaufwerken den Start auf.
func (a *App) Recent() []File {
	files := []File{}
	for _, path := range recentPaths() {
		files = append(files, File{Name: filepath.Base(path), Path: path})
	}
	return files
}

// Remember setzt eine freigegebene Datei an die Spitze der Liste.
func (a *App) Remember(path string) error {
	if !a.isGranted(path) {
		return errors.New(tr("Diese Datei wurde nicht mit PaperSkip geöffnet."))
	}
	paths := append([]string{path}, slices.DeleteFunc(recentPaths(), func(known string) bool { return known == path })...)
	content, err := json.Marshal(paths[:min(len(paths), recentMax)])
	if err != nil {
		return err
	}
	return writeConfig(recentFile, content)
}

// OpenRecent gibt eine Datei aus der Liste frei.
func (a *App) OpenRecent(path string) (File, error) {
	if slices.Contains(recentPaths(), path) {
		if files := a.grant([]string{path}); len(files) == 1 {
			return files[0], nil
		}
	}
	return File{}, errors.New(tr("„{0}“ ist nicht zu finden. Wurde die Datei verschoben oder gelöscht, oder fehlt gerade das Laufwerk?", filepath.Base(path)))
}

// ForgetRecent löscht die Liste.
func (a *App) ForgetRecent() error {
	path, err := configPath(recentFile)
	if err == nil {
		err = os.Remove(path)
	}
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}
