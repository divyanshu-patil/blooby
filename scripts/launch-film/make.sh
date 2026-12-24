#!/bin/zsh
# A film, from the engine's own characters: film.ts (or rig.ts) is the picture at any second, sound.py the sound.
#
#   scripts/launch-film/make.sh            the launch film, 66 seconds → out/film.mp4 (about six minutes)
#   FILM=rig scripts/launch-film/make.sh   IK, states and a stork, 116 seconds → out/rig.mp4 (about nine)
#   scripts/launch-film/make.sh 4 7        only pieces 4 and 7 again (six seconds each), then the whole film
#   node scripts/launch-film/render.mjs sheet out/look.png 4.5 11.3 40      those seconds side by side (after a build)
#
# Needs Chrome (or CHROME=…), ffmpeg, python3 with numpy, and the typefaces the command line keeps in ~/.blooby/fonts.
# The Studio in them is a recording. When its screens change, delete out/ui and out/take: they are made again from `pnpm dev:web`.
set -e; cd "${0:h}"; export FILM=${FILM:-film}; out=out/$FILM; mkdir -p $out
if [[ $FILM == film ]]; then for page in draw rig animate states; do [[ -d out/ui/$page ]] || node studio.mjs $page; done
else for take in leg copy neck letgo states deliver; do [[ -d out/take/$take ]] || node takes.mjs $take; done; fi
node build.mjs; node render.mjs cues $out/cues.json; python3 sound.py $out/cues.json $out/sound.wav
end=$(python3 -c "import json; print(json.load(open('$out/cues.json'))['end'])"); all=({1..$(((end+5)/6))})
which=($@); (( $#which )) || which=($all)
for j in $which; do echo $out/$j.mp4 $(((j-1)*6)) $((j*6<end ? j*6 : end)); done | nice xargs -P 3 -L 1 node render.mjs clip
for i in $all; do echo "file $i.mp4"; done > $out/list.txt
nice ffmpeg -y -loglevel error -f concat -i $out/list.txt -i $out/sound.wav -map 0:v -map 1:a -vf "settb=1/60,setpts=N,scale=flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,lutyuv=y='if(gte(val,233),235,val)'" -fps_mode passthrough -enc_time_base 1/60 -c:v libx264 -preset medium -crf 16 -color_range tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 -af volume=-1.5dB -c:a aac -b:a 256k -movflags +faststart out/$FILM.mp4 </dev/null
ls -la out/$FILM.mp4
