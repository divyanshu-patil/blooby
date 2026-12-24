#!/bin/zsh
# Blooby × NitroUI × React Native: seventeen seconds of three logos, and the names React Native and blooby-native. logos.html is the picture at any second, logos_sound.py the sound.
#
#   scripts/launch-film/logos.sh                 both cuts → out/logos/logos-1920x1080.mp4 and logos-1080x1080.mp4 (about 25 minutes of the GPU)
#   scripts/launch-film/logos.sh 1920x1080       one of them
#   LOOKS=8 scripts/launch-film/logos.sh 960x540   a draft, in a minute (a frame is the average of LOOKS pictures: 64 in the real one)
#   node scripts/launch-film/logos.mjs sheet look.png 4.5 5:5.5:12        those seconds side by side
#   open scripts/launch-film/logos.html          roughly, as it plays, without the sound
#
# Needs Chrome (or CHROME=…) with a GPU, ffmpeg, and python3 with numpy. OUT=folder puts everything, temporary files too, somewhere else.
set -e; here=${0:A:h}; out=${OUT:-$here/out/logos}; mkdir -p $out/tmp; out=${out:A}; export TMPDIR=$out/tmp
sizes=($@); (( $#sizes )) || sizes=(1920x1080 1080x1080)
node $here/logos.mjs cues $out/cues.json; python3 $here/logos_sound.py $out/cues.json $out/sound.wav
for size in $sizes; do
  export SIZE=$size; parts=($out/$size-{1..6}.mp4)
  for i in {0..5}; do echo $parts[i+1] $((i * 17. / 6)) $(((i + 1) * 17. / 6)); done | nice xargs -P ${JOBS:-2} -L 1 node $here/logos.mjs clip
  for p in $parts; do echo "file '$p'"; done > $out/$size.txt
  ffmpeg -y -loglevel error -f concat -safe 0 -i $out/$size.txt -i $out/sound.wav -map 0:v -map 1:a -c:v libx264 -preset slow -crf 14 -profile:v high -level 4.2 -refs 4 -pix_fmt yuv420p -g 300 -x264-params aq-mode=2:aq-strength=1.2:deblock=-1,-1 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -threads 3 -c:a aac -b:a 256k -t 17 -movflags +faststart $out/logos-$size.mp4 </dev/null
  rm $parts $out/$size.txt; ls -la $out/logos-$size.mp4
done
