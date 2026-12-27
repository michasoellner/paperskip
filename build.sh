#!/bin/sh
# Baut PaperSkip für macOS und Windows nach fertig/. Läuft auf einem Mac mit Go, Node und Xcode-Befehlszeilenwerkzeugen.
set -e
cd "$(dirname "$0")"
wails() { go run github.com/wailsapp/wails/v2/cmd/wails@v2.17.4 "$@"; }
export MACOSX_DEPLOYMENT_TARGET=13.0

wails build -platform darwin/universal
cp -R build/darwin/*.lproj build/bin/PaperSkip.app/Contents/Resources/ # Finder-Eintrag und Systemfenster in beiden Sprachen
codesign --force --deep --sign - build/bin/PaperSkip.app
codesign --verify --deep --strict build/bin/PaperSkip.app
wails build -s -platform windows/amd64 -webview2 embed

mkdir -p fertig
cp build/bin/PaperSkip.exe fertig/
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R build/bin/PaperSkip.app "$tmp/"
ln -s /Applications "$tmp/Applications"
hdiutil create -quiet -ov -volname PaperSkip -srcfolder "$tmp" -format UDZO fertig/PaperSkip.dmg
ls -lh fertig
