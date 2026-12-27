#!/bin/sh
# Baut PaperSkip für macOS und Windows nach fertig/. Läuft auf einem Mac mit Go, Node und Xcode-Befehlszeilenwerkzeugen.
set -e
cd "$(dirname "$0")"
wails() { go run github.com/wailsapp/wails/v2/cmd/wails@v2.17.4 "$@"; }
export MACOSX_DEPLOYMENT_TARGET=13.0

wails build -platform darwin/universal
wails build -s -platform windows/amd64 -webview2 embed

mkdir -p fertig
cp build/bin/PaperSkip.exe fertig/
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R build/bin/PaperSkip.app "$tmp/"
ln -s /Applications "$tmp/Programme"
hdiutil create -quiet -ov -volname PaperSkip -srcfolder "$tmp" -format UDZO fertig/PaperSkip.dmg
ls -lh fertig
