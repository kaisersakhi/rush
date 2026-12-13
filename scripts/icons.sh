#!/usr/bin/env bash
# Regenerates every app icon in src-tauri/icons from icon.svg.
# Needs rsvg-convert and ImageMagick (brew install librsvg imagemagick); iconutil ships with macOS.
set -euo pipefail

cd "$(dirname "$0")/../src-tauri/icons"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

png() { # size output
  rsvg-convert -w "$1" -h "$1" icon.svg -o "$2"
}

# Tauri bundle and Windows store sizes, at the sizes their file names say
png 32 32x32.png
png 128 128x128.png
png 256 128x128@2x.png
png 512 icon.png
png 50 StoreLogo.png
for size in 30 44 71 89 107 142 150 284 310; do
  png "$size" "Square${size}x${size}Logo.png"
done

# macOS .icns
iconset="$work/icon.iconset"
mkdir "$iconset"
for size in 16 32 128 256 512; do
  png "$size" "$iconset/icon_${size}x${size}.png"
  png $((size * 2)) "$iconset/icon_${size}x${size}@2x.png"
done
iconutil -c icns "$iconset" -o icon.icns

# Windows .ico
for size in 16 24 32 48 64 256; do png "$size" "$work/ico-$size.png"; done
magick "$work"/ico-{16,24,32,48,64,256}.png icon.ico

echo "Icons written to $(pwd)"
