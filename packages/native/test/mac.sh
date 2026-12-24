#!/bin/sh
# what iOS draws with, built for this Mac: sh test/mac.sh where-to
cd "$(dirname "$0")/.." && c++ -std=c++20 -O2 -ffp-contract=off -fobjc-arc -Wall -Wextra test/paint.mm ios/shared/BloobyMetal.mm ios/shared/BloobyPainter.mm cpp/*.cpp -lz -framework Foundation -framework CoreGraphics -framework ImageIO -framework Metal -o "$1"
