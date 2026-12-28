#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
mkdir -p "$HOME/Applications"
stage=$(mktemp -d "$HOME/Applications/.nexus-build.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/Nexus Chat.app"
dest="$HOME/Applications/Nexus Chat.app"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources/tools/nexus/chat" "$resources/src" "$stage/Nexus.iconset"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.park-ave.nexus-chat</string>
<key>CFBundleName</key><string>Nexus Chat</string>
<key>CFBundleDisplayName</key><string>Nexus Chat</string>
<key>CFBundleExecutable</key><string>NexusChat</string>
<key>CFBundleIconFile</key><string>Nexus.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
plutil -insert NexusNode -string "$(node -p process.execPath)" "$app/Contents/Info.plist"
swift tools/nexus/chat/icon.swift "$stage/Nexus.iconset"
iconutil -c icns "$stage/Nexus.iconset" -o "$resources/Nexus.icns"
swiftc -parse-as-library -O tools/nexus/chat/Nexus.swift -o "$app/Contents/MacOS/NexusChat"
cp tools/nexus/chat/{worker,answer,facts}.mjs "$resources/tools/nexus/chat/"
cp tools/nexus/{memory,profile-data,overnight,voyager}.mjs "$resources/tools/nexus/"
cp tools/{room-history,thermostats}.mjs "$resources/tools/"
cp src/activityWeather.ts "$resources/src/"
codesign -s - --force "$app"
codesign --verify --strict "$app"
if [[ -e "$dest" ]];then
  [[ $(plutil -extract CFBundleIdentifier raw "$dest/Contents/Info.plist") == local.park-ave.nexus-chat ]]
  mv "$dest" "$stage/previous.app"
fi
mv "$app" "$dest" || { mv "$stage/previous.app" "$dest"; exit 1; }
