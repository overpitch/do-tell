#!/bin/zsh
# Builds Do Tell.app into build/ using the Swift compiler from Apple's command-line
# tools (Xcode isn't needed). Run from anywhere:  zsh app/build.sh
set -e
cd "$(dirname "$0")/.."
APP=${TELL_APP:-"build/Do Tell.app"}   # TELL_APP=... builds a separate copy for testing
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

echo "Compiling…"
swiftc -O -o "$APP/Contents/MacOS/Tell" app/main.swift -framework Cocoa -framework WebKit -framework CryptoKit

echo "Copying the editor page…"
cp -R web "$APP/Contents/Resources/web"

echo "Drawing the icon…"
ICONSET=build/Tell.iconset
rm -rf "$ICONSET"
swift app/make-icon.swift "$ICONSET" >/dev/null
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/Tell.icns"
cp "$ICONSET/icon_256x256.png" "$APP/Contents/Resources/web/icon.png"   # the picture in About Do Tell
rm -rf "$ICONSET"

VERSION=$(date +%Y.%m.%d)
cat > "$APP/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Do Tell</string>
  <key>CFBundleDisplayName</key><string>Do Tell</string>
  <key>CFBundleIdentifier</key><string>local.tell.editor</string>
  <key>CFBundleExecutable</key><string>Tell</string>
  <key>CFBundleIconFile</key><string>Tell</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>CFBundleDocumentTypes</key><array><dict>
    <key>CFBundleTypeName</key><string>Folder</string>
    <key>CFBundleTypeRole</key><string>Editor</string>
    <key>LSItemContentTypes</key><array><string>public.folder</string></array>
  </dict></array>
</dict></plist>
EOF

# A local signature so macOS will run it on this Mac.
codesign --force --deep -s - "$APP"
echo "Built $APP"

# zsh app/build.sh --install  also copies the new version into /Applications (quit Do Tell first).
if [[ "$1" == "--install" ]]; then
  if pgrep -f "/Applications/Do Tell.app/Contents/MacOS/Tell" >/dev/null; then
    echo "Do Tell is open. Quit it (⌘Q), then run this again to install."; exit 1
  fi
  rm -rf "/Applications/Do Tell.app" && cp -R "$APP" "/Applications/Do Tell.app" && echo "Installed /Applications/Do Tell.app"
fi
