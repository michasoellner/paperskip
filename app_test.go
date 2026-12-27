package main

import (
	"encoding/base64"
	"io"
	"maps"
	"mime"
	"mime/multipart"
	"net/http/httptest"
	"net/mail"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

func TestWriteIntoNeverOverwrites(t *testing.T) {
	dir := t.TempDir()
	app := &App{}
	for i, want := range []string{"Teil- 1.pdf", "Teil- 1 (2).pdf"} {
		path, err := app.WriteInto(dir, "Teil: 1", base64.StdEncoding.EncodeToString([]byte{byte(i)}))
		if err != nil || path != filepath.Join(dir, want) {
			t.Fatalf("Pfad %q, Fehler %v, erwartet %q", path, err, want)
		}
		if content, _ := os.ReadFile(path); len(content) != 1 || content[0] != byte(i) {
			t.Fatalf("falscher Inhalt in %s: %v", path, content)
		}
	}
	if files, _ := os.ReadDir(dir); len(files) != 2 {
		t.Fatalf("Reste im Ordner: %v", files)
	}
}

func TestWriteNewKeepsOfficeEnding(t *testing.T) {
	dir := t.TempDir()
	for _, want := range []string{"Brief.docx", "Brief (2).docx"} {
		path, err := writeNew(dir, "Brief", ".docx", "")
		if err != nil || filepath.Base(path) != want {
			t.Fatalf("%q statt %q (%v)", path, want, err)
		}
	}
}

func TestCleanNameStaysInFolder(t *testing.T) {
	for in, want := range map[string]string{"../../etc/passwd": "-..-etc-passwd", " . ": "Dokument", "Größe 1/2": "Größe 1-2"} {
		if got := cleanName(in); got != want {
			t.Errorf("cleanName(%q) = %q, erwartet %q", in, got, want)
		}
	}
}

func TestLibraryRoundtrip(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("AppData", home)
	t.Setenv("XDG_CONFIG_HOME", home)
	app := &App{}
	if s, err := app.LoadLibrary(); s != "" || err != nil {
		t.Fatalf("erster Start: %q, %v", s, err)
	}
	if err := app.SaveLibrary(`[1]`); err != nil {
		t.Fatal(err)
	}
	if s, _ := app.LoadLibrary(); s != `[1]` {
		t.Fatalf("gelesen: %q", s)
	}
}

// Unterschriften aus der Zeit vor dem heutigen Namen bleiben erhalten, und die alte Datei bleibt unberührt.
func TestLibraryFromFormerName(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("AppData", home)
	t.Setenv("XDG_CONFIG_HOME", home)
	config, _ := os.UserConfigDir()
	app := &App{}
	var former string
	for _, step := range [][2]string{{"Kniff", `[1]`}, {"Paperstack", `[2]`}} { // der jüngere Name geht vor
		former = filepath.Join(config, step[0], "bibliothek.json")
		os.MkdirAll(filepath.Dir(former), 0o700)
		os.WriteFile(former, []byte(step[1]), 0o600)
		if s, err := app.LoadLibrary(); s != step[1] || err != nil {
			t.Fatalf("aus %s übernommen: %q, %v", step[0], s, err)
		}
	}
	if err := app.SaveLibrary(`[]`); err != nil {
		t.Fatal(err)
	}
	if s, _ := app.LoadLibrary(); s != `[]` {
		t.Fatalf("nach dem Sichern gelesen: %q", s)
	}
	if s, _ := os.ReadFile(former); string(s) != `[2]` {
		t.Fatalf("alte Datei verändert: %q", s)
	}
}

func TestOverwriteOnlyKnownAndUnchangedFiles(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "Vertrag.pdf")
	os.WriteFile(path, []byte("alte, längere Fassung"), 0o640)
	link := filepath.Join(dir, "Verweis.pdf")
	os.Symlink(path, link)
	data := base64.StdEncoding.EncodeToString([]byte("neu"))
	app := &App{}
	if _, err := app.Overwrite(link, "", data); err == nil {
		t.Fatal("fremde Datei überschrieben")
	}
	file := app.grant([]string{link})[0]
	stamp, err := app.Overwrite(link, file.Stamp, data)
	if err != nil || stamp == "" {
		t.Fatalf("Stand %q, Fehler %v", stamp, err)
	}
	if content, _ := os.ReadFile(path); string(content) != "neu" {
		t.Fatalf("Inhalt %q", content)
	}
	if info, _ := os.Lstat(link); info.Mode()&os.ModeSymlink == 0 {
		t.Fatal("Verweis durch Datei ersetzt")
	}
	if info, _ := os.Stat(path); info.Mode().Perm() != 0o640 {
		t.Fatalf("Rechte geändert: %v", info.Mode())
	}

	os.WriteFile(path, []byte("von jemand anderem"), 0o640)
	if stamp, err := app.Overwrite(link, stamp, data); stamp != "" || err != nil {
		t.Fatalf("fremde Änderung nicht bemerkt: %q, %v", stamp, err)
	}
	if content, _ := os.ReadFile(path); string(content) != "von jemand anderem" {
		t.Fatalf("fremde Änderung verloren: %q", content)
	}
	if stamp, err := app.Overwrite(link, "", data); stamp == "" || err != nil {
		t.Fatalf("bewusstes Überschreiben: %q, %v", stamp, err)
	}
	if files, _ := os.ReadDir(dir); len(files) != 2 {
		t.Fatalf("Reste im Ordner: %v", files)
	}
}

func TestServeOnlyGrantedFiles(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Größe 1.pdf")
	os.WriteFile(path, []byte("inhalt"), 0o600)
	app := &App{}
	file := app.grant([]string{path})[0]
	if file.Name != "Größe 1.pdf" || file.Path != path {
		t.Fatalf("%+v", file)
	}
	for url, want := range map[string]int{file.URL: 200, "/datei/1": 404, "/datei/-1": 404, "/datei//etc/hosts": 404, "/": 404} {
		res := httptest.NewRecorder()
		app.ServeHTTP(res, httptest.NewRequest("GET", url, nil))
		if res.Code != want || (want == 200 && res.Body.String() != "inhalt") {
			t.Errorf("%s: %d %q", url, res.Code, res.Body)
		}
	}
}

func TestRecentFiles(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("AppData", home)
	t.Setenv("XDG_CONFIG_HOME", home)
	app := &App{}
	var paths []string
	for i := range recentMax + 2 {
		paths = append(paths, filepath.Join(home, string(rune('a'+i))+".pdf"))
		os.WriteFile(paths[i], []byte("x"), 0o600)
	}
	if err := app.Remember(paths[0]); err == nil {
		t.Fatal("fremde Datei gemerkt")
	}
	app.grant(paths)
	for _, path := range append(paths, paths[4]) { // zweimal geöffnet steht nur einmal da, und zwar oben
		if err := app.Remember(path); err != nil {
			t.Fatal(err)
		}
	}
	names := ""
	for _, file := range app.Recent() {
		names += file.Name[:1]
	}
	if names != "egfdc" {
		t.Fatalf("Reihenfolge %q", names)
	}
	if info, _ := os.Stat(filepath.Join(home, "PaperSkip", recentFile)); info != nil && info.Mode().Perm() != 0o600 {
		t.Fatalf("Rechte: %v", info.Mode())
	}
	fresh := &App{} // nach dem Neustart ist noch nichts freigegeben
	if _, err := fresh.OpenRecent(paths[0]); err == nil || fresh.isGranted(paths[0]) {
		t.Fatal("Datei außerhalb der Liste freigegeben")
	}
	if file, err := fresh.OpenRecent(paths[4]); err != nil || file.Stamp == "" || !fresh.isGranted(paths[4]) {
		t.Fatalf("%+v, %v", file, err)
	}
	os.Remove(paths[3])
	if _, err := fresh.OpenRecent(paths[3]); err == nil {
		t.Fatal("gelöschte Datei geöffnet")
	}
	for range 2 {
		if err := app.ForgetRecent(); err != nil {
			t.Fatal(err)
		}
	}
	if len(app.Recent()) != 0 {
		t.Fatal("Liste nicht gelöscht")
	}
}

// Fotos und Scans vom iPhone liegen nur im Speicher und sind nach dem Abholen weg.
func TestPagesFromDeviceServedOnce(t *testing.T) {
	app := &App{}
	app.receive([]string{base64.StdEncoding.EncodeToString([]byte("erste"))}, false)
	pages := app.receive([]string{"kein Base64", base64.StdEncoding.EncodeToString([]byte("zweite"))}, true)
	if len(pages) != 1 || !pages[0].Scan {
		t.Fatalf("%+v", pages)
	}
	for i, want := range []int{200, 404} {
		res := httptest.NewRecorder()
		app.ServeHTTP(res, httptest.NewRequest("GET", pages[0].URL, nil))
		if res.Code != want || (want == 200 && res.Body.String() != "zweite") {
			t.Errorf("Abruf %d: %d %q", i+1, res.Code, res.Body)
		}
	}
	for _, url := range []string{"/vomgeraet/9", "/vomgeraet/-1", "/vomgeraet/x"} {
		res := httptest.NewRecorder()
		app.ServeHTTP(res, httptest.NewRequest("GET", url, nil))
		if res.Code != 404 {
			t.Errorf("%s: %d", url, res.Code)
		}
	}
}

func TestDraftMailCarriesAllAttachments(t *testing.T) {
	dir := t.TempDir()
	want := map[string]string{"Größe 1.pdf": strings.Repeat("a", 200), "B.pdf": "b"}
	var paths []string
	for name, content := range want {
		paths = append(paths, filepath.Join(dir, name))
		os.WriteFile(paths[len(paths)-1], []byte(content), 0o600)
	}
	path, err := draftMail(dir, paths)
	if err != nil {
		t.Fatal(err)
	}
	f, _ := os.Open(path)
	defer f.Close()
	msg, err := mail.ReadMessage(f)
	if err != nil || msg.Header.Get("X-Unsent") != "1" {
		t.Fatalf("%v %v", err, msg)
	}
	_, params, _ := mime.ParseMediaType(msg.Header.Get("Content-Type"))
	parts := multipart.NewReader(msg.Body, params["boundary"])
	got := map[string]string{}
	for {
		part, err := parts.NextPart()
		if err != nil {
			break
		}
		if part.FileName() == "" {
			continue
		}
		name, _ := new(mime.WordDecoder).DecodeHeader(part.FileName())
		content, _ := io.ReadAll(base64.NewDecoder(base64.StdEncoding, part))
		got[name] = string(content)
	}
	if !maps.Equal(got, want) {
		t.Fatalf("Anhänge: %v", got)
	}
}

// Jeder Text für den Menschen hat in jeder Sprache ein Wort, und das Menü lässt sich zwischen allen Sprachen umstellen.
func TestWordsAndMenuInEveryLanguage(t *testing.T) {
	defer setLanguage("de")
	sources, _ := filepath.Glob("*.go")
	for _, name := range sources {
		source, _ := os.ReadFile(name)
		for _, match := range regexp.MustCompile(`\btr\("([^"]+)"`).FindAllStringSubmatch(string(source), -1) {
			for language, list := range words {
				if language != "de" && list[match[1]] == "" && !strings.HasSuffix(name, "_test.go") {
					t.Errorf("%s: „%s“ ist nicht übersetzt: %s", name, match[1], language)
				}
			}
		}
	}
	for _, format := range formats {
		if words["en"][format] == "" {
			t.Errorf("„%s“ ist nicht übersetzt", format)
		}
	}
	setLanguage("de-DE")
	german := menuWords()
	for language := range words {
		setLanguage(language)
		for title, now := range menuWords() {
			if back := german[now]; back != german[title] {
				t.Errorf("%s: „%s“ wird „%s“ und zurück „%s“ statt „%s“", language, title, now, back, german[title])
			}
		}
	}
	setLanguage("en-US")
	if got := menuWords()["Ablage"] + german["Copy"] + german["File"]; got != "FileKopierenAblage" {
		t.Error(got)
	}
	if got := tr("„{0}“ ist nicht zu finden. Wurde die Datei verschoben oder gelöscht, oder fehlt gerade das Laufwerk?", "a.pdf"); !strings.HasPrefix(got, "“a.pdf” can’t be found") {
		t.Error(got)
	}
	if setLanguage("fr-FR"); tr("Ablage") != "File" {
		t.Error("eine Sprache, die es nicht gibt, soll Englisch werden")
	}
}

func TestFileMenuMatchesInterface(t *testing.T) {
	source, err := os.ReadFile("frontend/src/main.js")
	if err != nil {
		t.Fatal(err)
	}
	_, list, _ := strings.Cut(string(source), "const commands = {")
	list, _, _ = strings.Cut(list, "}\n")
	for _, c := range fileCommands {
		if c.command != "" && !regexp.MustCompile(`\b`+c.command+`\b[:,]|\b`+c.command+` $`).MatchString(list) {
			t.Errorf("„%s“ ruft „%s“, das kennt die Oberfläche nicht: %s", c.label, c.command, list)
		}
	}
}

// Vor dem Start der Oberfläche und in schneller Folge gemeldete Dateien kommen zusammen und nur einmal an.
func TestFilesFromSystemArriveTogether(t *testing.T) {
	app := &App{}
	app.open("a.pdf")
	app.open("b.pdf")
	if got := strings.Join(app.collect(), " "); got != "a.pdf b.pdf" {
		t.Fatalf("angekommen: %q", got)
	}
	if got := app.collect(); len(got) != 0 {
		t.Fatalf("doppelt angekommen: %q", got)
	}
}
