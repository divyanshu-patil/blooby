#!/bin/sh
# What phones draw with, built for this Mac: sh test/mac.sh paint|gl|window where-to
set -e
cd "$(dirname "$0")/.."
FLAGS="-std=c++20 -O2 -ffp-contract=off -Wall -Wextra"
if [ "$1" = gl ]; then c++ $FLAGS -Wno-deprecated-declarations test/gl.cpp android/src/main/cpp/BloobyGL.cpp cpp/*.cpp -lz -framework OpenGL -o "$2"
elif [ "$1" = window ]; then   # an app: the view as an iPhone has it, by way of Catalyst
  SDK=$(xcrun --sdk macosx --show-sdk-path); mkdir -p "$2/Contents/MacOS"
  xcrun clang++ $FLAGS -target arm64-apple-ios15.1-macabi -isysroot "$SDK" -iframework "$SDK/System/iOSSupport/System/Library/Frameworks" -fobjc-arc test/window.mm ios/shared/BloobyCanvas.mm ios/shared/BloobyMetal.mm cpp/*.cpp -lz -framework Foundation -framework UIKit -framework QuartzCore -framework CoreGraphics -framework Metal -o "$2/Contents/MacOS/Window"
  printf '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>Window</string><key>CFBundleIdentifier</key><string>com.bloobynative.window</string><key>CFBundlePackageType</key><string>APPL</string><key>LSMinimumSystemVersion</key><string>12.0</string><key>UIDeviceFamily</key><array><integer>2</integer></array><key>UIApplicationSceneManifest</key><dict><key>UIApplicationSupportsMultipleScenes</key><false/></dict></dict></plist>' > "$2/Contents/Info.plist"
  codesign -s - -f "$2"
else c++ $FLAGS -fobjc-arc test/paint.mm ios/shared/BloobyMetal.mm ios/shared/BloobyPainter.mm cpp/*.cpp -lz -framework Foundation -framework CoreGraphics -framework ImageIO -framework Metal -o "$2"; fi
