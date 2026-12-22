#!/bin/zsh
# The launch film, 66 seconds, from the engine's own characters: film.ts is the picture at any second, sound.py the sound.
#
#   scripts/launch-film/make.sh            all of it → out/blooby-launch.mp4 (about six minutes)
#   scripts/launch-film/make.sh 4 7        only pieces 4 and 7 again (six seconds each), then the whole film
#   node scripts/launch-film/render.mjs sheet out/look.png 4.5 11.3 40      those seconds side by side (after a build)
#
# Needs Chrome (or CHROME=…), ffmpeg, python3 with numpy, and the typefaces the command line keeps in ~/.blooby/fonts.
# The Studio at 31–35 s is a recording. When its screens change, delete out/ui: it is made again from `pnpm dev:web`.
set -e; cd "${0:h}"; mkdir -p out/part
for page in draw rig animate states; do [[ -d out/ui/$page ]] || node studio.mjs $page; done
node build.mjs; node render.mjs cues out/cues.json; python3 sound.py out/cues.json out/sound.wav
which=($@); (( $#which )) || which=({1..11})
for j in $which; do echo $j $(((j-1)*6)) $((j*6)); done | nice xargs -P 3 -L 1 sh -c 'node render.mjs clip out/part/$0.mp4 $1 $2'
for i in {1..11}; do echo "file part/$i.mp4"; done > out/list.txt
nice ffmpeg -y -loglevel error -f concat -i out/list.txt -i out/sound.wav -map 0:v -map 1:a -vf "settb=1/60,setpts=N,scale=flags=bicubic+accurate_rnd+full_chroma_int+full_chroma_inp:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p,lutyuv=y='if(gte(val,233),235,val)'" -fps_mode passthrough -enc_time_base 1/60 -c:v libx264 -preset medium -crf 16 -color_range tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -movflags +faststart out/blooby-launch.mp4 </dev/null
ls -la out/blooby-launch.mp4
