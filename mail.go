package main

import (
	"encoding/base64"
	"fmt"
	"mime"
	"mime/multipart"
	"net/textproto"
	"os"
	"path/filepath"
	"time"
)

// Attachment ist ein fertiges PDF, das an eine E-Mail soll.
type Attachment struct {
	Name string `json:"name"`
	Data string `json:"data"`
}

func outboxPath() (string, error) {
	dir, err := os.UserCacheDir()
	return filepath.Join(dir, "PaperSkip-Versand"), err
}

// Mail legt die PDFs ab und öffnet damit einen neuen E-Mail-Entwurf. Verschickt wird nichts.
func (a *App) Mail(files []Attachment) error {
	outbox, err := outboxPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(outbox, 0o700); err != nil {
		return err
	}
	dir, err := os.MkdirTemp(outbox, "")
	if err != nil {
		return err
	}
	var paths []string
	for _, file := range files {
		path, err := a.WriteInto(dir, file.Name, file.Data)
		if err != nil {
			return err
		}
		paths = append(paths, path)
	}
	return openMail(dir, paths)
}

// cleanOutbox räumt Anhänge weg, die älter als ein Tag sind. Offene Entwürfe sollen ihre Datei noch finden.
func cleanOutbox() {
	outbox, err := outboxPath()
	if err != nil {
		return
	}
	entries, _ := os.ReadDir(outbox)
	for _, entry := range entries {
		if info, err := entry.Info(); err == nil && time.Since(info.ModTime()) > 24*time.Hour {
			os.RemoveAll(filepath.Join(outbox, entry.Name()))
		}
	}
}

// draftMail schreibt eine .eml-Datei. X-Unsent sagt Outlook, dass sie ein Entwurf ist und keine empfangene Nachricht.
func draftMail(dir string, paths []string) (string, error) {
	f, err := os.Create(filepath.Join(dir, tr("Entwurf")+".eml"))
	if err != nil {
		return "", err
	}
	defer f.Close()
	w := multipart.NewWriter(f)
	fmt.Fprintf(f, "X-Unsent: 1\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=%q\r\n\r\n", w.Boundary())
	if _, err := w.CreatePart(textproto.MIMEHeader{"Content-Type": {"text/plain; charset=utf-8"}}); err != nil {
		return "", err
	}
	for _, path := range paths {
		content, err := os.ReadFile(path)
		if err != nil {
			return "", err
		}
		name := mime.QEncoding.Encode("utf-8", filepath.Base(path))
		part, err := w.CreatePart(textproto.MIMEHeader{
			"Content-Type":              {fmt.Sprintf("application/pdf; name=%q", name)},
			"Content-Disposition":       {fmt.Sprintf("attachment; filename=%q", name)},
			"Content-Transfer-Encoding": {"base64"},
		})
		if err != nil {
			return "", err
		}
		for text := base64.StdEncoding.EncodeToString(content); text != ""; {
			n := min(76, len(text))
			if _, err := fmt.Fprintf(part, "%s\r\n", text[:n]); err != nil {
				return "", err
			}
			text = text[n:]
		}
	}
	return f.Name(), w.Close()
}
