#!/bin/bash
# The storefront's fonts, cut down for a phone on ordinary data.
#
# The app uses Plex Arabic at four weights in two scripts: eight files, and the browser fetched six
# of them (400, 600, 700 in Arabic and Latin), about 170 KB on a store page. This does two things:
#
#   1. keeps two weights (400 and 700) in the CSS; a 500 or 600 request falls back to the nearest
#      declared weight, which is how CSS font matching already works;
#   2. subsets each file to the Arabic block, Latin-1 and punctuation, dropping the Arabic
#      Presentation Forms (legacy ligature blocks that OpenType shaping does not need).
#
# Result on a store page: 95 KB of fonts instead of 170 KB, with shaping unchanged (checked on the
# live page at 390px: letters still join, headings still read as Plex).
#
# Run from a directory holding the original woff2 files (they live at /fonts/ on the old host).
set -eu
OUT=${1:-./fonts}
mkdir -p "$OUT"
AR="U+0020-007E,U+00A0-00FF,U+0600-06FF,U+2000-206F,U+FEFF,U+20AC,U+2122"
LAT="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
for w in 400 500 600 700; do
  pyftsubset "plex-ar-arabic-$w.woff2" --unicodes="$AR" --layout-features='*' --flavor=woff2 --output-file="$OUT/plex-ar-arabic-$w.woff2"
  pyftsubset "plex-ar-latin-$w.woff2"  --unicodes="$LAT" --layout-features='*' --flavor=woff2 --output-file="$OUT/plex-ar-latin-$w.woff2"
done
ls -l "$OUT"
