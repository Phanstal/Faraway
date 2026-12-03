#!/bin/bash
# Builds an unsigned universal Faraway.app bundle.
#
# Usage: macos/scripts/build.sh [--skip-web]
# Output: macos/build/Faraway.app, macos/build/Faraway-macos.zip and
#         macos/build/Faraway-macos.dmg
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MACOS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ROOT_DIR="$(cd "$MACOS_DIR/.." && pwd)"
BUILD_DIR="$MACOS_DIR/build"
APP_DIR="$BUILD_DIR/Faraway.app"
WEB_DIR="$MACOS_DIR/web"

SKIP_WEB=0
for arg in "$@"; do
  case "$arg" in
    --skip-web) SKIP_WEB=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

echo "==> Cleaning $BUILD_DIR"
rm -rf "$APP_DIR" "$BUILD_DIR/Faraway-macos.zip" "$BUILD_DIR/Faraway-macos.dmg" "$BUILD_DIR/dmg"
mkdir -p "$BUILD_DIR"

if [ "$SKIP_WEB" -eq 0 ]; then
  echo "==> Building web surface"
  cd "$WEB_DIR"
  if [ ! -d node_modules ]; then
    npm install --no-audit --no-fund
  fi
  npm run build
  cd "$ROOT_DIR"
fi

if [ ! -f "$WEB_DIR/dist/index.html" ]; then
  echo "missing web build: $WEB_DIR/dist/index.html" >&2
  exit 1
fi

echo "==> Compiling universal binary"
mkdir -p "$BUILD_DIR/arm64" "$BUILD_DIR/x86_64"
SOURCES=("$MACOS_DIR"/Sources/Faraway/*.swift)

swiftc -O -whole-module-optimization \
  -target arm64-apple-macos13.0 \
  -o "$BUILD_DIR/arm64/Faraway" \
  "${SOURCES[@]}"

swiftc -O -whole-module-optimization \
  -target x86_64-apple-macos13.0 \
  -o "$BUILD_DIR/x86_64/Faraway" \
  "${SOURCES[@]}"

lipo -create \
  "$BUILD_DIR/arm64/Faraway" \
  "$BUILD_DIR/x86_64/Faraway" \
  -output "$BUILD_DIR/Faraway"

echo "==> Assembling bundle"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"
cp "$BUILD_DIR/Faraway" "$APP_DIR/Contents/MacOS/Faraway"
cp "$MACOS_DIR/Info.plist" "$APP_DIR/Contents/Info.plist"
printf 'APPL????' > "$APP_DIR/Contents/PkgInfo"

echo "==> Building app icon"
ICON_SRC="$MACOS_DIR/assets/icon.png"
ICONSET="$BUILD_DIR/AppIcon.iconset"
rm -rf "$ICONSET"
mkdir -p "$ICONSET"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$ICON_SRC" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$ICON_SRC" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP_DIR/Contents/Resources/AppIcon.icns"

echo "==> Bundling web assets"
mkdir -p "$APP_DIR/Contents/Resources/web"
cp -R "$WEB_DIR/dist/." "$APP_DIR/Contents/Resources/web/"

echo "==> Signing (ad-hoc)"
codesign --force --deep --sign - "$APP_DIR"
codesign --verify --verbose=1 "$APP_DIR" || true

echo "==> Zipping"
ditto -c -k --sequesterRsrc --keepParent "$APP_DIR" "$BUILD_DIR/Faraway-macos.zip"

echo "==> Building disk image"
DMG_STAGE="$BUILD_DIR/dmg"
DMG_PATH="$BUILD_DIR/Faraway-macos.dmg"
rm -rf "$DMG_STAGE" "$DMG_PATH"
mkdir -p "$DMG_STAGE"
cp -R "$APP_DIR" "$DMG_STAGE/Faraway.app"
ln -s /Applications "$DMG_STAGE/Applications"
# UDZO (compressed, read-only) keeps the download small and mounts everywhere.
hdiutil create \
  -volname "Faraway" \
  -srcfolder "$DMG_STAGE" \
  -fs HFS+ \
  -format UDZO \
  -ov \
  "$DMG_PATH" >/dev/null
rm -rf "$DMG_STAGE"

echo "==> Done"
ls -lh "$BUILD_DIR/Faraway-macos.zip" "$DMG_PATH"
hdiutil verify "$DMG_PATH"
lipo -archs "$APP_DIR/Contents/MacOS/Faraway"
