#!/bin/sh
# What phones draw with, built for this Mac: sh test/mac.sh paint|gl where-to
set -e
cd "$(dirname "$0")/.."
FLAGS="-std=c++20 -O2 -ffp-contract=off -Wall -Wextra"
if [ "$1" = gl ]; then c++ $FLAGS -Wno-deprecated-declarations test/gl.cpp android/src/main/cpp/BloobyGL.cpp cpp/*.cpp -lz -framework OpenGL -o "$2"
else c++ $FLAGS -fobjc-arc test/paint.mm ios/shared/BloobyMetal.mm ios/shared/BloobyPainter.mm cpp/*.cpp -lz -framework Foundation -framework CoreGraphics -framework ImageIO -framework Metal -o "$2"; fi
