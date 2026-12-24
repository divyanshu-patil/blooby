# The command line

Everything Blooby does, on your own computer. No account, and nothing is uploaded.

## Install

```sh
npm install -D @divyanshu-patil/blooby
npx blooby --help
```

You can also skip the install: `npx @divyanshu-patil/blooby --help` fetches it when needed. It needs Node.js 22 or later. `npx blooby doctor` tells you if anything is missing. Only video needs one more thing: [ffmpeg](https://ffmpeg.org) (`brew install ffmpeg` on a Mac).

## The loop

Make it, look at it, change the text, look again, export.

```sh
npx blooby new nori.bloobypuppet --from buddy     # make
npx blooby preview nori.bloobypuppet              # a page that follows the file as you save it
npx blooby look nori.bloobypuppet 0 300ms 600ms --state waves    # a picture of three moments, and what is wrong
npx blooby export nori.bloobypuppet --format web -o src/         # one JavaScript file
```

## Every command

| Command | What it does |
|---|---|
| `new <file>` | Makes a file. `--from buddy` copies a ready character, `--from drawing.svg` turns a drawing into parts |
| `find <words>` | Searches characters, animations and effects: `find celebrate` |
| `preview <file>` | Opens a page to play with it: click it, set its inputs, step through frames |
| `look <file> [moments]` | Chosen moments in one picture, and notes on what is wrong |
| `sheet <file>` | Every state in one picture, a row each |
| `critique <file>` | What is wrong with it, in words |
| `export <file> --format <f>` | Writes it for your app. [All formats](/docs/app) |
| `help puppet [word]` | Explains the file format: `help puppet swing`, `help puppet wave` |
| `keep <file> [name]` | Keeps a character on this computer, to start others from |
| `init` | Teaches the coding agents in this project to use Blooby. [Agents](/docs/agents) |
| `mcp [file]` | Runs a local MCP server. [MCP](/docs/mcp) |
| `doctor` | Checks this computer |
| `report "<problem>"` | Tells us what failed. No account needed |

`npx blooby help <command>` shows all the options of one.

## Looking at the right moment

`look` answers most questions about a character, so it is worth knowing well.

```sh
npx blooby look nori.bloobypuppet                          # eight moments over its length
npx blooby look nori.bloobypuppet 0s..1.2s/150ms --state hops     # every 150 ms of one state
npx blooby look nori.bloobypuppet 0 400ms 900ms --do "wave@100ms look=1,0@600ms"   # play with it on the way
npx blooby look nori.bloobypuppet --part head              # go close
npx blooby look nori.bloobypuppet 0 500ms --against reference.mp4     # how near is it to this?
```

- `420ms` and `1.2s` are times, `12` is a frame, `30..90/5` is every fifth frame between two.
- `--do` is what happens on the way: `wave` fires a trigger, `mood=sad` sets an input, `look=1,0` moves the pointer to the right.
- `--onion` lays the moments over each other, so you see the arc of a movement.
- `--against` puts a picture or a video under yours and says how much of the outline and the colours agree.

## The flat Blooby

A `.blooby.json` file holds the round Blooby and its timeline.

```sh
npx blooby find wave
npx blooby new hello.blooby.json --preset "Hello Wave"
npx blooby sheet hello.blooby.json
npx blooby export hello.blooby.json --format lottie -o assets/hello.json
```

`call` runs any of the editor's tools on it, and `batch` runs many at once:

```sh
npx blooby call hello.blooby.json set_property '{"nodeId":"body","property":"color","value":"#5b8def"}'
```

## With your account

You never need one. If you want your cloud projects here too:

```sh
npx blooby login                    # approve it in your browser
npx blooby cloud                    # your projects
npx blooby pull "Nori"              # copy one here
npx blooby push nori.bloobypuppet   # send it back
```

`pull` and `push` stop when both sides changed, and tell you what to do.

## Settings

| Variable | What it does |
|---|---|
| `BLOOBY_HOME` | Where fonts and kept characters live. `~/.blooby` if you say nothing |
| `BLOOBY_NO_REPORTS=1` | Turns problem reports off |
| `BLOOBY_TOKEN` | A personal token instead of `blooby login`, for a build server |

Add `--json` to any command for one JSON object on standard output.
