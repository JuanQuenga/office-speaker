#!/usr/bin/env bash
# Package the square master for electron-builder, the renderer and native trays.
set -eu
cd "$(dirname "$0")/.."
src=assets/office-speaker.png
magick "$src" -resize 1024x1024 \( -size 1024x1024 xc:none -fill white -draw 'roundrectangle 0,0 1023,1023 228,228' \) -compose CopyOpacity -composite -depth 8 build/icon.png
magick build/icon.png -resize 256x256 assets/icon-256.png
magick build/icon.png -resize 128x128 renderer/src/app-icon.png
# Fit the entire mark to the tray, independent of its aspect ratio or master padding.
bounds=$(magick "$src" -colorspace Gray -threshold 17% -format '%@' info:)
magick "$src" -crop "$bounds" +repage \
  \( +clone -colorspace Gray -threshold 17% \) -compose CopyOpacity -composite \
  -compose Over -resize 28x28 -gravity center -background none -extent 32x32 assets/tray-color.png
magick assets/tray-color.png -define icon:auto-resize=32,24,16 assets/tray.ico
magick assets/tray-color.png -channel RGB -evaluate set 0 +channel assets/trayTemplate@2x.png
magick assets/trayTemplate@2x.png -resize 16x16 assets/trayTemplate.png
